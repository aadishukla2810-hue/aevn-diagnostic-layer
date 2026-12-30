// Run the built app against disposable SQLite and browser profiles only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright'

const live = process.env.AEVN_TEST_OLLAMA === '1'
const password = 'Synthetic password for browser tests'
const founder = 'ada@example.invalid'
const colleague = 'rachel@example.invalid'
const button = (page, name) => page.getByRole('button', {name, exact:typeof name === 'string'})
const click = (page, name) => button(page, name).click()
const field = (page, name) => page.getByLabel(name, {exact:true})
const see = (page, text) => page.getByText(text, {exact:true}).first().waitFor()
const heading = (page, name) => page.getByRole('heading', { name, exact:true }).waitFor()

async function start(folder, port = 0) {
  const child = spawn(process.execPath, ['server.mjs'], {
    env: { NODE_ENV:'production', HOME:folder, PORT:String(port), PATH:process.env.PATH,
      AEVN_WORKSPACE_DATA:join(folder,'accounts'), AEVN_COMPANY_DATA:join(folder,'maps'),
      AEVN_ORG_MODEL: live ? process.env.AEVN_ORG_MODEL || 'qwen3:14b-q4_K_M' : 'offline-test' },
    stdio:['ignore','pipe','inherit']
  })
  const stopped = once(child, 'exit')
  let address
  try {
    address = await new Promise((resolve,reject)=>{
      const timer = setTimeout(()=>reject(Error('Server startup timed out')),10000)
      stopped.then(()=>{clearTimeout(timer); reject(Error('Server exited during startup'))})
      child.stdout.on('data', chunk=>{
        const match = /AEVN is running at (http:\/\/127\.0\.0\.1:\d+)/.exec(String(chunk))
        if(match) { clearTimeout(timer); resolve(match[1]) }
      })
    })
  } catch(error) { child.kill(); throw error }
  return { address, stop:async()=>{child.kill();await stopped} }
}

async function signup(page, name, email) {
  await field(page,'Your name').fill(name)
  if (email) await field(page,'Work email').fill(email)
  await field(page,'Password').fill(password)
  await click(page,email?'Create account':'Create account and join')
}

async function login(page,email,secret=password) {
  await click(page,'Already registered? Sign in')
  await field(page,'Work email').fill(email)
  await field(page,'Password').fill(secret)
  await click(page,'Sign in')
}

async function invite(page, email, roles=[]) {
  await click(page,'Invite someone')
  await field(page,'Work email').fill(email)
  for(const [department,role] of roles) {
    await click(page,'Add role')
    await field(page,'Department').last().fill(department)
    await field(page,'Role').last().fill(role)
  }
  await click(page,'Create invitation link')
  const link = await field(page,'Invitation link').inputValue()
  await click(page,'Close')
  return link
}

async function exerciseInterviews(t, owner, employee, live) {
  const title='Who can offer 25% off?'
  const openCase=async page=>click(page,new RegExp('Who can offer 25% off'))
  const enter=async (key,text)=>{
    await see(employee,key)
    await field(employee,'Your answer').fill(text)
    await click(employee,'Save answer')
    await employee.locator('.iv fieldset:not([disabled])').waitFor()
  }
  await click(owner,/Interviews/)
  await click(owner,'New interview')
  await owner.getByRole('combobox',{name:/Who handled the decision/}).selectOption({index:1})
  await field(owner,'Decision to discuss').fill(title)
  await owner.getByLabel('Compare two cases',{exact:false}).check()
  await field(owner,'Case A').fill('Annual plan · offered 25%')
  await field(owner,'Case B').fill('Monthly plan · quote on hold')
  await click(owner,'Send request')
  await see(owner,'Request sent.')
  await click(employee,/Interviews/)
  await openCase(employee)
  await employee.getByRole('checkbox').check()
  await click(employee,'Start interview')
  await enter('The case','I sent the annual quote. The monthly one is still on hold.')
  await employee.reload()
  await click(employee,/Interviews/)
  await openCase(employee)
  await enter('Decision','Annual prepayment qualifies automatically. Monthly plans require written Finance approval.')
  await openCase(owner)
  await see(owner,'Answers stay private until Rachel Chen shares them.')
  assert(!(await owner.locator('body').innerText()).includes('Annual prepayment'))
  await click(owner,'All interviews')
  const pending=employee.waitForResponse(async r=>r.url().endsWith('/interview') &&
    r.request().postDataJSON().op==='probe',{timeout:100000})
  await click(employee,'Ask a local follow-up')
  const response=await pending
  if (live) {
    assert.equal(response.status(),200)
    await employee.getByRole('heading',{name:/You mentioned/}).waitFor()
    t.diagnostic(await employee.locator('#iv-question').innerText())
    await enter('Follow-up','We check the signed pricing exception in the deal record.')
  } else {
    assert.equal(response.status(),503)
    await employee.getByText(/No local follow-up available/).waitFor()
  }
  await enter('Exception','Annual prepayment is the only exception to Finance review for this discount.')
  await enter('Responsibility','The Finance lead reviews monthly offers before Sales sends a quote.')
  await enter('Guidance','For 25% off a monthly plan, get written Finance approval first.')
  await see(employee,'Check your answers')
  assert(await employee.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  async function share() {
    await employee.getByRole('combobox',{name:/What does this describe/}).selectOption('rule')
    await employee.getByRole('checkbox').check()
    await click(employee,'Share for review')
    await see(employee,'Proposed team rule')
    await openCase(owner)
    await see(owner,'Proposed team rule')
  }
  await share()
  await field(owner,'Question for Rachel Chen').fill('Where do we record approval?')
  await click(owner,'Request changes')
  await see(owner,'Changes requested.')
  await click(employee,'All interviews')
  await openCase(employee)
  await employee.getByText(/Where do we record approval/).waitFor()
  await click(employee,'Edit Guidance')
  await enter('Guidance','For 25% off a monthly plan, record written Finance approval in the CRM first.')
  await share()
  await click(owner,'Approve rule')
  await heading(owner,'Approved rule')
  await see(owner,'For 25% off a monthly plan, record written Finance approval in the CRM first.')
  await employee.reload()
  await click(employee,/Interviews/)
  await openCase(employee)
  await heading(employee,'Approved rule')
  await click(employee,'Delete interview')
  await click(employee,'Confirm deletion')
  await see(employee,'Interview deleted.')
  await click(owner,'All interviews')
  await heading(owner,'Same request, different outcome?')
  t.diagnostic('Two-case interview, private draft, follow-up, corrections, owner approval and deletion passed.')
}

test('Company workspace and interviews on the production build', {timeout:290000}, async t=>{
  const dir = await mkdtemp(join(tmpdir(),'aevn-phase-one-'))
  let server, browser
  t.after(async()=>{
    await browser?.close()
    await server?.stop()
    await rm(dir,{recursive:true,force:true})
  })
  server = await start(dir)
  const url = server.address + '/workspace'
  browser = await chromium.launch({executablePath:process.env.AEVN_TEST_CHROMIUM || undefined})
  const errors=[]
  async function profile(width) {
    const page=await browser.newPage({viewport:{width,height:860}})
    page.setDefaultTimeout(8000)
    page.on('pageerror',error=>errors.push(error.message))
    page.on('response',response=>{
      const offlineProbe = !live && response.status()===503 && response.url().endsWith('/interview') && response.request().postDataJSON().op==='probe'
      if (response.status()>=500 && !response.url().endsWith('/suggest') && !offlineProbe) errors.push('HTTP '+response.status())
    })
    await page.route('https://**',route=>route.abort())
    await page.addInitScript(()=>localStorage.setItem('aevn-walkthrough-v1',JSON.stringify({status:'complete',index:2})))
    return page
  }
  const owner=await profile(1360), employee=await profile(390), other=await profile(1024)
  const session=async p=>(await p.request.get(server.address+'/api/workspace/session')).json()
  const snapshot=async p=>{
    const id=(await session(p)).companies[0].id
    return (await p.request.get(server.address+'/api/workspace/companies/'+id)).json()
  }

  await owner.goto(server.address)
  await owner.getByRole('link',{name:'Company workspace'}).click()
  await signup(owner,'Ada Patel',founder)
  await field(owner,'Company name').fill('Cedar Studio')
  await field(owner,'Departments (optional)').fill('Sales, Operations, Finance')
  await click(owner,'Create company')
  await heading(owner,'Cedar Studio')
  assert.equal((await snapshot(owner)).departments.length,3)
  const link=await invite(owner,colleague,[['Sales','Client partner'],['Operations','Analyst']])
  await employee.goto(link)
  await heading(employee,'Join Cedar Studio')
  assert.equal(await field(employee,'Work email').inputValue(),colleague)
  await signup(employee,'Rachel Chen')
  await heading(employee,'Cedar Studio')
  assert.equal(employee.url(),url)
  assert.equal(await button(employee,'Invite someone').count(),0)
  await click(employee,'People')
  await see(employee,'Rachel Chen (you)')
  assert.equal((await snapshot(employee)).assignments.length,2)
  await other.goto(link)
  await other.getByRole('alert').waitFor()
  await other.getByRole('link',{name:'Return to workspace'}).click()
  await heading(other,'Create your account')
  await click(employee,'Describe my work')
  const work="I'm a recruiter in Recruiting. I also work as a client liaison in Client Services. I occasionally ask Finance about invoices."
  await field(employee,'Work description').fill(work)
  await click(employee,'Save description')
  await see(employee,'Work description saved.')
  assert(await employee.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  t.diagnostic('Founder outline, employee signup, invitation replay and two initial roles passed.')

  await click(owner,'Refresh workspace')
  await click(owner,'People')
  await click(owner,'Edit roles for Rachel Chen')
  if (live) {
    const result = owner.waitForResponse(r=>r.url().endsWith('/suggest'),{timeout:100000})
    await click(owner,'Suggest roles locally')
    const response=await result
    assert.equal(response.status(),200)
    const {model,suggestions}=await response.json()
    assert.deepEqual(suggestions.map(s=>s.name).sort(),['Client Services','Recruiting'])
    assert(suggestions.every(s=>work.includes(s.evidence)))
    await click(owner.getByRole('dialog').locator('.org-person').filter({hasText:'Recruiting'}),'Add')
    assert.equal((await snapshot(owner)).assignments.length,2)
    await click(owner,'Save roles')
    await see(owner,'Roles saved.')
    assert.equal((await snapshot(owner)).assignments.length,3)
    t.diagnostic(model+' returned both roles, excluded Finance and only saved a reviewed selection.')
  } else {
    await owner.route('**/suggest',route=>route.fulfill({status:503,json:{error:'Test offline'}}),{times:1})
    await click(owner,'Suggest roles locally')
    await see(owner,'Test offline')
    await click(owner,'Add role')
    await field(owner,'Department').last().fill('Recruiting')
    await field(owner,'Role').last().fill('Recruiter')
    await click(owner,'Save roles')
    await see(owner,'Roles saved.')
    assert.equal((await snapshot(owner)).assignments.length,3)
    t.diagnostic('Manual assignment passed with the model unavailable.')
  }

  await click(owner,'Structure')
  await click(owner,/Sales No lead/)
  await click(owner,'Edit department')
  await owner.getByRole('combobox',{name:'Department lead'}).selectOption({label:'Rachel Chen'})
  await click(owner,'Save department')
  await see(owner,'Led by Rachel Chen')
  await click(owner,'Add a team')
  await field(owner,'Department name').fill('Partnerships')
  await click(owner,'Save department')
  await button(owner,/Partnerships/).waitFor()
  const structure=await snapshot(owner)
  const sales=structure.departments.find(d=>d.name==='Sales')
  assert.equal(structure.departments.find(d=>d.name==='Partnerships').parent,sales.id)
  assert.equal(sales.lead,(await session(employee)).user.id)
  await server.stop()
  server=await start(dir,Number(new URL(url).port))
  await owner.reload()
  await button(owner,/Partnerships/).waitFor()
  assert.deepEqual(await snapshot(owner),structure)
  t.diagnostic('Nested teams, leads, sessions and assignments survived a server restart.')
  await exerciseInterviews(t,owner,employee,live)

  await login(other,founder)
  await click(other,'People')
  await click(other,'Edit roles for Rachel Chen')
  await click(owner,'People')
  await click(owner,'Edit roles for Rachel Chen')
  await owner.getByRole('combobox',{name:'Workspace access'}).selectOption('admin')
  await click(owner,'Save roles')
  await see(owner,'Roles saved.')
  await click(other,'Save roles')
  await click(other,'Reload workspace')
  await heading(other,'Cedar Studio')
  await employee.reload()
  await button(employee,'Invite someone').waitFor()
  const withdrawn=await invite(employee,'withdrawn@example.invalid')
  await click(employee,/Invitations/)
  await click(employee,'Revoke')
  await click(employee,'Revoke invitation')
  await see(employee,'Invitation revoked.')
  await other.goto(withdrawn)
  await other.getByRole('alert').waitFor()
  await other.getByRole('link',{name:'Return to workspace'}).click()
  await heading(other,'Cedar Studio')
  await click(owner,'Refresh workspace')
  await owner.waitForFunction(()=>!document.querySelector('[aria-label="Switch company"]').disabled)
  await click(owner,'Edit roles for Rachel Chen')
  await click(owner,'Remove member')
  await click(owner,'Remove member')
  await see(owner,'Member removed.')
  await click(employee,'Refresh workspace')
  await heading(employee,'Set up your company')
  assert((await snapshot(owner)).departments.every(d=>!d.lead))
  assert.equal((await snapshot(owner)).assignments.length,0)
  t.diagnostic('Stale edits, admin permissions, revoked invitations and membership removal passed.')

  await field(employee,'Company name').fill('Empty Studio')
  await click(employee,'Create company')
  await heading(employee,'Start with a person')
  await click(employee,'Describe my work')
  await field(employee,'Work description').fill('I run Design.')
  await click(employee,'Save description')
  await click(employee,'Add role')
  await field(employee,'Department').fill('Design')
  await field(employee,'Role').fill('Designer')
  await click(employee,'Save roles')
  await button(employee,/Design No lead/).waitFor()
  const emptyId=(await snapshot(employee)).id
  const returning=await invite(owner,colleague)
  await employee.goto(returning)
  await click(employee,'Accept invitation')
  await heading(employee,'Cedar Studio')
  assert.equal(await button(employee,/Design No lead/).count(),0)
  await field(employee,'Switch company').selectOption(emptyId)
  await button(employee,/Design No lead/).waitFor()
  assert(await employee.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  t.diagnostic('Blank setup, manual onboarding, existing-account join and workspace switching passed.')

  await click(owner,'Account recovery')
  await field(owner,'Current password').fill(password)
  await click(owner,'Generate recovery code')
  const code=await field(owner,'Recovery code').inputValue()
  await click(owner,'Done')
  await click(owner,'Sign out')
  await click(owner,'Already registered? Sign in')
  await click(owner,'Use recovery code')
  await field(owner,'Work email').fill(founder)
  await field(owner,'Recovery code').fill(code)
  const fresh='New synthetic password for the browser'
  await field(owner,'New password').fill(fresh)
  await click(owner,'Reset password')
  await see(owner,'Password reset. Sign in and save a new recovery code.')
  await other.reload()
  await heading(other,'Create your account')
  await field(owner,'Work email').fill(founder)
  await field(owner,'Password').fill(fresh)
  await click(owner,'Sign in')
  await heading(owner,'Cedar Studio')
  assert.equal((await snapshot(owner)).people.length,2)
  assert.deepEqual(errors,[])
  t.diagnostic('Password reset ended the second session and preserved workspace membership.')
})
