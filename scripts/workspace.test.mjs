import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { organizationStore, digest } from '../lib/organization.mjs'
import { workspaceApi } from '../lib/workspace-api.mjs'
import { suggestRoles } from '../lib/local-roles.mjs'
import { followUp } from '../lib/local-interviewer.mjs'

const account = name => ({name,email:name+'@example.invalid',password:'Synthetic test passphrase only'})
async function setup(t, suggest = async work=>({suggestions:[{name:'Finance',role:'Analyst',evidence:work}]}), ask) {
  const dir = await mkdtemp(join(tmpdir(),'workspace-test-'))
  const store = organizationStore(dir)
  const handler = workspaceApi(store, suggest, ask)
  const server = createServer((req,res)=>handler(req,res))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(async()=>{
    server.closeAllConnections()
    await new Promise(resolve=>server.close(resolve))
    store.close()
    await rm(dir,{recursive:true,force:true})
  })
  const base = 'http://127.0.0.1:' + server.address().port
  return {store, dir, client() {
    let cookie=''
    return async (path, data, status=200, headers={})=>{
      const response=await fetch(base+'/api/workspace/'+path,{
        method:data?'POST':'GET',body:JSON.stringify(data),
        headers:{'Content-Type':'application/json',Cookie:cookie,Origin:base,...headers}
      })
      const result = await response.json()
      assert.equal(response.status,status,path+' '+JSON.stringify(result.error))
      if(response.headers.has('set-cookie')) {
        const raw=response.headers.get('set-cookie')
        assert.match(raw,/HttpOnly; SameSite=Strict/)
        cookie=raw.split(';')[0]
      }
      return result
    }
  }}
}

test('local accounts persist, reject bad credentials, expire and sign out', async t=>{
  const {store,dir,client}=await setup(t), owner=client(), values=account('Alex')
  await owner('signup',values,403,{Origin:'https://other.invalid'})
  await owner('signup',{...values,password:'x'},400)
  const {user}=await owner('signup',values)
  const dbUser=store.one('SELECT * FROM users')
  assert.notEqual(dbUser.password,values.password)
  assert.equal(user.password,undefined)
  await owner('signup',account('alex'),409)
  const {company}=await owner('companies',{name:'Blank'},201)
  const restarted=organizationStore(dir)
  assert.equal(restarted.snapshot(company,user.id).departments.length,0)
  restarted.close()
  await owner('logout',{})
  await owner('companies/'+company,undefined,401)
  await owner('login',{...values,password:'wrong password'},401)
  assert.equal((await owner('login',values)).companies[0].id,company)
  store.run('UPDATE sessions SET expires=0')
  assert.equal((await owner('session')).user,null)
})

test('a link is email-bound, expiring, single-use and revocable',async t=>{
  const {client,store}=await setup(t), owner=client(), guest=client()
  await owner('signup',account('Owner'))
  const base='companies/'+(await owner('companies',{name:'ABC'},201)).company
  const {email}=account('Pat')
  const invite=()=>owner(base+'/invite',{email})
  const first=await invite()
  assert.equal(store.one('SELECT hash FROM invitations').hash,digest(first.key))
  await owner(base+'/invite',{email},409)
  await owner(base+'/revoke',{id:first.company.invitations[0].id})
  await guest('invitation',{key:first.key},404)
  const expired=await invite()
  store.run('UPDATE invitations SET expires=0')
  await guest('signup',{...account('Pat'),key:expired.key},404)
  const {key}=await invite()
  await guest('signup',{...account('Other'),key},403)
  assert.equal(store.one('SELECT count(*) AS n FROM users').n,1)
  await guest('signup',account('Pat'))
  await guest('accept',{key})
  await guest('accept',{key},404)
  assert.equal((await owner(base)).people.length,2)
})

test('members, admins and owners have distinct rights and companies stay isolated', async t=>{
  const {client}=await setup(t), owner=client(), member=client(), stranger=client()
  const founder=await owner('signup',account('Owner'))
  const base='companies/'+(await owner('companies',{name:'ABC',departments:['Sales','Client Services']},201)).company
  await stranger('signup',account('Stranger'))
  const outside='companies/'+(await stranger('companies',{name:'Other',departments:['Private']},201)).company
  const foreign=(await stranger(outside)).departments[0]
  await stranger(base,undefined,404)
  await stranger(base+'/department',{name:'Test'},404)
  await owner(base+'/department',{parent:foreign.id,name:'Child'},400)
  const roles=(await owner(base)).departments.map(d=>({department:d.id,role:'Liaison'}))
  const {key}=await owner(base+'/invite',{email:account('Sam').email,assignments:roles,access:'owner'})
  const {user}=await member('signup',{...account('Sam'),key})
  const data=await member(base)
  assert.equal(data.assignments.length,2)
  assert.equal(data.access,'member')
  assert.equal(data.people.find(p=>p.id===founder.user.id).email,null)
  await member(base+'/roles',{id:user.id,access:'admin',assignments:[]},403)
  await member(base+'/intro',{id:founder.user.id,work:'I handle invoices.'})
  assert.equal((await owner(base)).people.find(p=>p.id===founder.user.id).work,'')
  await member(base+'/suggest',{id:user.id},403)
  assert.equal((await owner(base+'/suggest',{id:user.id})).suggestions.length,1)
  assert.equal((await owner(base)).departments.length,2)
  await owner(base+'/roles',{id:user.id,access:'admin',assignments:[{department:foreign.id,role:'A'}]},400)
  assert.equal((await member(base)).access,'member')
  await owner(base+'/roles',{id:user.id,access:'admin',assignments:roles})
  await member(base+'/department',{name:'Support'})
  await member(base+'/remove',{id:founder.user.id},403)
  await owner(base+'/remove',{id:user.id})
  await member(base,undefined,404)
  assert.equal((await owner(base)).assignments.length,0)
})

test('nested teams, parent cycles, leads and deletion invariants',async t=>{
  const {client}=await setup(t), owner=client()
  const {user}=await owner('signup',account('Founder'))
  await owner('companies',{name:'Bad outline',departments:['Design','design']},409)
  assert.equal((await owner('session')).companies.length,0)
  const base='companies/'+(await owner('companies',{name:'ABC',departments:['Design']},201)).company
  const a=(await owner(base)).departments[0]
  const b=(await owner(base+'/department',{name:'Art',parent:a.id})).company.departments[0]
  await owner(base+'/department',{...a,parent:b.id},400)
  await owner(base+'/delete-department',{id:a.id},409)
  await owner(base+'/department',{...b,lead:user.id},400)
  await owner(base+'/roles',{id:user.id,assignments:[{name:'Art',role:'Producer'},{name:'Art',role:'Editor'}]})
  await owner(base+'/department',{...b,lead:user.id})
  await owner(base+'/delete-department',{id:b.id},409)
  await owner(base+'/roles',{id:user.id,assignments:[]})
  assert.equal((await owner(base)).departments[0].lead,null)
  const {company}=await owner(base+'/invite',{email:'a@b.xyz',assignments:[{name:'Art',role:'Test'}]})
  await owner(base+'/delete-department',{id:b.id},409)
  await owner(base+'/revoke',{id:company.invitations[0].id})
  await owner(base+'/delete-department',{id:b.id})
})

test('local inference has no action channel and discards unsupported quotes',async()=>{
  const work='I run Sales.'
  const result=await suggestRoles(work,['Sales'],async(url,options)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat')
    const request=JSON.parse(options.body)
    assert.equal(request.tools,undefined)
    assert.deepEqual(JSON.parse(request.messages[1].content),{work,departments:['Sales']})
    return Response.json({message:{content:JSON.stringify({roles:[
      {department:'Sales',role:'Lead',evidence:work,access:'owner'},
      {department:'Finance',role:'CFO',evidence:'I manage finance.'}
    ]})}})
  })
  assert.deepEqual(result.suggestions,[{name:'Sales',role:'Lead',evidence:work}])
  await assert.rejects(suggestRoles(work,[],async()=>{throw Error('offline')}),{status:503})
})

test('recovery codes require the password, rotate, work once and end every session', async t => {
  const { client, store } = await setup(t)
  const owner = client(), other = client(), reset = client()
  const initial = account('Alex')
  await owner('signup', initial)
  await other('login', initial)
  const { company } = await owner('companies', { name:'Cedar' }, 201)
  await reset('recovery-code', initial, 401)
  await other('recovery-code', { password:'incorrect test password' }, 403)
  const first = await owner('recovery-code', initial)
  const second = await owner('recovery-code', initial)
  assert.equal(store.one('SELECT hash FROM recovery_codes').hash, digest(second.code))
  const credentials = { email: initial.email, password:'New synthetic password for verification' }
  await reset('recover', { ...credentials, code:first.code }, 400)
  await reset('recover', { ...credentials, code:second.code, email:'other@example.invalid' }, 400)
  await reset('recover', { ...credentials, code:second.code })
  await reset('recover', { ...initial, code:second.code }, 400)
  for (const session of [owner, other]) await session('companies/'+company, undefined, 401)
  await reset('login', initial, 401)
  assert.equal((await reset('login', credentials)).companies[0].id, company)
})

test('stale assignments cannot recreate a renamed department or replace a new role', async t => {
  const { client } = await setup(t)
  const owner = client()
  const { user } = await owner('signup', account('A'))
  const base = 'companies/'+(await owner('companies', {name:'Cedar',departments:['Sales']}, 201)).company
  const initial = await owner(base)
  const { company } = await owner(base+'/department', { ...initial.departments[0], name:'Accounts', revision:initial.revision })
  const stale = { id:user.id, assignments:[{name:'Sales',role:'Partner'}],revision:initial.revision }
  await owner(base+'/roles', stale, 409)
  await owner(base+'/department', {name:'Accounts', revision:company.revision}, 409)
  assert.deepEqual(await owner(base), company)
  await owner(base+'/roles', {...stale, revision:company.revision, assignments:[{name:'Accounts', role:'Lead'}]})
  await owner(base+'/roles', {...stale,revision:company.revision}, 409)
  assert.deepEqual((await owner(base)).assignments.map(a=>a.role),['Lead'])
  await owner(base, undefined, 401, {'X-Workspace-User':'previous-account'})
})

test('the previous company schema upgrades in place and reopens without losing memberships', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'workspace-upgrade-'))
  t.after(() => rm(dir, {recursive:true,force:true}))
  const old = new DatabaseSync(join(dir,'workspace.sqlite'))
  old.exec(`
    CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL);
    CREATE TABLE members (company TEXT, user TEXT, access TEXT, work TEXT, PRIMARY KEY(company,user));
    INSERT INTO companies VALUES('c1','Cedar');
    INSERT INTO users VALUES('u1','a@example.invalid','A','unused');
    INSERT INTO members VALUES('c1','u1','owner','I help customers.');
  `)
  old.close()
  for (let pass=0; pass<2; pass++) {
    const store = organizationStore(dir)
    try {
      const state = store.snapshot('c1','u1')
      assert.equal(state.revision,1 + pass)
      assert.equal(state.people[0].work,'I help customers.')
      assert.equal(state.departments.length,pass)
      if (!pass) store.atomic(()=>store.change('c1','u1','department',{name:'Support',revision:1}))
    } finally { store.close() }
  }
})

test('a model response is withheld if its requesting admin loses access while it runs', async t => {
  const start = Promise.withResolvers(), finish = Promise.withResolvers()
  const {client} = await setup(t, async () => {start.resolve(); return finish.promise})
  const owner=client(), admin=client()
  const {user}=await owner('signup',account('Owner'))
  const base='companies/'+(await owner('companies',{name:'ABC'},201)).company
  await owner(base+'/intro',{work:'I help customers.'})
  const {key}=await owner(base+'/invite',{email:account('Admin').email})
  const joined=await admin('signup',{...account('Admin'),key})
  await owner(base+'/roles',{id:joined.user.id,access:'admin',assignments:[]})
  const pending=admin(base+'/suggest',{id:user.id},403)
  await start.promise
  await owner(base+'/roles',{id:joined.user.id,access:'member',assignments:[]})
  finish.resolve({suggestions:[{role:'Support'}]})
  assert.deepEqual(await pending,{error:'Access changed.'})
})

async function interviewTeam(t, ask) {
  const {store,client,dir}=await setup(t,undefined,ask)
  const owner=client(), staff=client(), admin=client()
  const founder=(await owner('signup',account('Alex'))).user.id
  const {company}=await owner('companies',{name:'Cedar'},201)
  const base='companies/'+company
  async function invite(name,person) {
    const {key}=await owner(base+'/invite',{email:account(name).email})
    return (await person('signup',{...account(name),key})).user.id
  }
  const respondent=await invite('Rachel',staff)
  const manager=await invite('Pat',admin)
  await owner(base+'/roles',{id:manager,assignments:[],access:'admin'})
  const path=base+'/interview'
  const create={op:'create',respondent,title:'Pricing',firstCase:'A · offered',secondCase:'B · pending'}
  const {id}=await owner(path,create)
  const read={op:'read',id}
  const act=async (who,op,fields={},status=200)=>{
    const {revision}=await who(path,read)
    return who(path,{id,op,revision,...fields},status)
  }
  const answer=(key,text)=>act(staff,'answer',{key,text})
  return {owner,staff,admin,base,company,founder,path,create,id,read,act,answer,respondent,store,dir}
}

test('interviews require consent, restrict the transcript and check company, revision and role on every transition',async t=>{
  const {owner,staff,admin,base,path,create,id,read,act,answer,respondent,founder,dir,company}=await interviewTeam(t)
  await admin(path,create,403)
  await staff(path,{...create,respondent:founder},403)
  await owner(path,{...create,secondCase:''},400)
  const other='companies/'+(await owner('companies',{name:'Other'},201)).company
  await owner(other+'/interview',read,404)
  await owner(other+'/interview',create,404)
  assert.deepEqual(await admin(path+'s'),[])
  await admin(path,read,404)
  await act(staff,'begin',{},403)
  await act(staff,'answer',{key:'event',text:'private'},403)
  await act(staff,'begin',{consent:true})
  const before=await staff(path,read)
  await answer('event','Private case detail')
  await staff(path,{id,op:'answer',key:'event',text:'late',revision:before.revision},409)
  await act(staff,'share',{kind:'rule',confirm:true},400)
  await act(owner,'answer',{key:'event',text:'forged'},403)
  await act(owner,'delete',{},403)
  assert.equal((await owner(path,read)).steps,undefined)
  for(const view of [await owner(base),await owner(path+'s'),await owner(path,read)]) {
    assert(!JSON.stringify(view).includes('Private case detail'))
  }
  await answer('reason','Annual prepayment')
  await answer('exception','Only for prepaid deals')
  await answer('handoff','Finance signs off')
  await answer('guidance','Check the term')
  await act(staff,'share',{kind:'rule'},403)
  await act(staff,'share',{kind:'rule',confirm:true})
  await admin(path,read,404)
  await act(staff,'approve',{},403)
  await act(owner,'approve')
  const saved=await owner(path,read)
  assert.equal(saved.reviewer,founder)
  assert.equal(saved.respondent,respondent)
  assert.equal(saved.status,'approved')
  assert(saved.reviewed>=saved.shared && saved.shared>=saved.consented)
  assert.equal(saved.steps[0].text,'Private case detail')
  assert.match(saved.steps[1].question,/between these two cases/)
  await act(staff,'answer',{key:'event',text:'replace'},403)
  const restarted=organizationStore(dir)
  try {assert.equal(restarted.one('SELECT status FROM interviews WHERE company=? AND id=?',company,id).status,'approved')}
  finally {restarted.close()}
  await act(owner,'return',{feedback:'What proof?'})
  assert.equal((await owner(path,read)).steps,undefined)
  assert.equal((await staff(path,read)).feedback,'What proof?')
  await act(staff,'delete')
  await owner(path,read,404)
})

test('self interviews stay hidden until shared and neither a habit nor missing evidence can become a rule',async t=>{
  const {owner,staff,path,respondent,create}=await interviewTeam(t)
  const input={op:'create',title:'Private decision',respondent}
  await staff(path,input,400)
  const {id}=await staff(path,{...input,consent:true})
  const read={op:'read',id}
  await owner(path,read,404)
  assert.deepEqual((await owner(path+'s')).map(i=>i.title),[create.title])
  for(const {key} of (await staff(path,read)).steps) {
    const {revision}=await staff(path,read)
    await staff(path,{id,revision,op:'answer',key,text:'A personal preference',skip:key==='exception'})
  }
  const {revision}=await staff(path,read)
  const share={id,revision,op:'share',kind:'rule',confirm:true}
  await staff(path,share,400)
  await staff(path,{...share,kind:'uncertain'})
  const submission=await owner(path,read)
  assert.equal(submission.steps.find(s=>s.key==='exception').text,null)
  await owner(path,{id,op:'approve',revision:submission.revision},400)
  await staff(path,{id,op:'reopen',revision:submission.revision})
  await owner(path,read,404)
  await staff(path,{id,op:'answer',key:'exception',text:'Just for me',revision:(await staff(path,read)).revision})
  await staff(path,{...share,kind:'habit',revision:(await staff(path,read)).revision})
  await owner(path,{id,op:'approve',revision:(await owner(path,read)).revision},400)
})

test('local follow-ups use only a saved reason, lose stale quotes on correction and cannot survive removal',async t=>{
  const start=Promise.withResolvers(), finish=Promise.withResolvers()
  let calls=0
  const probe={model:'fixture',question:'You mentioned “a private detail”. Why?'}
  const {owner,staff,base,path,read,act,answer,respondent,store}=await interviewTeam(t,async reason=>{
    assert.equal(reason,'a private detail')
    if(++calls===1) return probe
    start.resolve()
    return finish.promise
  })
  await act(staff,'begin',{consent:true})
  await answer('reason','a private detail')
  await act(staff,'probe',{},403)
  await act(owner,'probe',{consent:true},403)
  await act(staff,'probe',{consent:true})
  await answer('probe','confidential')
  await answer('reason','corrected')
  assert(!JSON.stringify(await staff(path,read)).includes('private detail'))
  assert(!JSON.stringify(await staff(path,read)).includes('confidential'))
  await answer('reason','a private detail')
  const pending=act(staff,'probe',{consent:true},404)
  await start.promise
  await owner(base+'/remove',{id:respondent})
  finish.resolve(probe)
  await pending
  assert.equal(store.one('SELECT count(*) AS n FROM interviews').n,0)
  await staff(path,read,404)
})

test('Ollama must be local and can only select a question with an exact quote',async()=>{
  const reason='I wait for a signed order.'
  const model=process.env.AEVN_ORG_MODEL || 'qwen3:14b-q4_K_M'
  const request=(quote,gap,remote=false)=>async (url,options)=>{
    assert.equal(options.redirect,'error')
    if(url==='http://127.0.0.1:11434/api/tags') return Response.json({models:[{name:model,size:123,remote_host:remote?'remote':''}]})
    assert.equal(url,'http://127.0.0.1:11434/api/chat')
    assert(!remote)
    const body=JSON.parse(options.body)
    assert.deepEqual(body.messages.slice(1),[{role:'user',content:reason}])
    assert.equal(body.tools,undefined)
    return Response.json({message:{content:JSON.stringify({quote,gap,question:'untrusted'})}})
  }
  const ok=await followUp(reason,request('signed order','authority'))
  assert.match(ok.question,/signed order/)
  assert(!ok.question.includes('untrusted'))
  for(const bad of [request('made up','authority'),request('signed order','invent'),request('signed order','authority',true)]) {
    await assert.rejects(followUp(reason,bad),{status:503})
  }
})
