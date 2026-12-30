import React, { useEffect, useState } from 'react'
import { ArrowRight, Building2, Check, ChevronDown, GitFork, KeyRound, LogOut, Plus, UsersRound, UserPlus, RefreshCw, Pencil, Network } from 'lucide-react'
import { Editor } from './Editor'
import { Interviews, needsAttention } from './Interviews'
import { MessagesSquare } from 'lucide-react'
import './workspace.css'

async function api(path, data, viewer) {
  const headers = viewer ? { 'X-Workspace-User': viewer } : {}
  const response = await fetch('/api/workspace/' + path, data === undefined ? { headers } : {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  })
  if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Start the AEVN server to use workspaces.')
  const result = await response.json()
  if ((response.status === 401 && path !== 'login') ||
      (response.status === 404 && data === undefined && path.startsWith('companies/'))) location.reload()
  if (!response.ok) throw Error(result.error)
  return result
}

function Brand() {
  return <a href="/" className="brand"><span className="brand-mark" aria-hidden="true"><i/><i/><i/></span>AEVN</a>
}

function Flow({ names }) {
  const teams = names?.length ? names.slice(0, 3) : ['Recruiting','Client Services','Finance']
  const points = teams.map((_, i) => 230 + (i - (teams.length - 1) / 2) * 150)
  return <aside className="org-art" aria-label="Example of a person working across teams">
    <svg viewBox="0 0 460 310" aria-hidden="true">
      <defs><linearGradient id="line" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#b6daff"/><stop offset="1" stopColor="#548bda"/></linearGradient></defs>
      {points.map((x, i) => <g key={i}>
        <path d={`M230 58 C230 114 ${x} 77 ${x} 138`} fill="none" stroke="url(#line)" strokeWidth="1.6"/>
        <path d={`M${x} 168 C${x} 228 ${i < 2 ? 158 : 364} 189 ${i < 2 ? 158 : 364} 248`} fill="none" stroke="#7ba1d5" strokeWidth="1.6"/>
        <rect x={x-68} y="131" width="136" height="40" rx="12" fill="#202a37" stroke="#4c617b"/>
        <text x={x} y="156">{teams[i].length > 16 ? teams[i].slice(0,14)+'…' : teams[i]}</text>
      </g>)}
      <rect x="148" y="21" width="164" height="44" rx="13" fill="#253c59" stroke="#85b6ef"/>
      <text x="230" y="48">Your company</text>
      {(teams.length === 3 ? [158,364] : [158]).map((x,i) => <g key={x}>
        <circle cx={x} cy="260" r="23" fill={i ? '#decbfb' : '#b9e7d6'}/>
        <text x={x} y="265" style={{fill:'#182534',fontWeight:700}}>{i ? 'AK' : 'RS'}</text>
      </g>)}
    </svg>
    <h2>{teams.length === 1 ? 'Start with one team.' : 'One person can span teams.'}</h2>
    <p>Connect people to the roles they actually hold. Add detail as you learn how work moves.</p>
  </aside>
}

function Entry({ account, invite, onSubmit, cancel, busy, error, recovery, clearError }) {
  const [signup, setSignup] = useState(true)
  const [reset, setReset] = useState(false)
  const [recovered, setRecovered] = useState(false)
  const [outline, setOutline] = useState('')
  const names = outline.split(/[,\n]/).map(v => v.trim()).filter(Boolean)
  const signedIn = account.user
  const mismatch = signedIn && invite && signedIn.email !== invite.email
  if(reset) return <div className="org-entry"><div className="org-form">
    <h1>Reset your password</h1>
    <p>Use your saved one-time code. Resetting signs you out on every device.</p>
    <form onSubmit={e=>{
      e.preventDefault()
      recovery(Object.fromEntries(new FormData(e.currentTarget)),()=>{setReset(false);setRecovered(true)})
    }}>
      <label>Work email<input name="email" type="email" autoComplete="email" defaultValue={invite?.email} required/></label>
      <label>Recovery code<input type="password" name="code" autoComplete="off" required/></label>
      <label>New password<input name="password" type="password" autoComplete="new-password" required minLength="12" maxLength="256" placeholder="At least 12 characters"/></label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">Reset password <ArrowRight/></button>
    </form>
    <button className="subtle" disabled={busy} onClick={()=>{clearError();setReset(false)}}>Back to sign in</button>
  </div><Flow/></div>
  return <div className="org-entry">
    <div className="org-form">
      <h1>{invite ? 'Join ' + invite.name : signedIn ? 'Set up your company' : signup ? 'Create your account' : 'Welcome back'}</h1>
      <p>{invite ? 'Invitation for ' + invite.email : signedIn ? 'Add a starting structure or leave it blank and build it with your team.' : signup ? 'Start with yourself. Invite your team when you’re ready.' : 'Sign in to your company workspace.'}</p>
      {recovered && <p role="status">Password reset. Sign in and save a new recovery code.</p>}
      <form key={signup?'signup':'login'} onSubmit={e => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(e.currentTarget))
        if (signedIn && !invite) data.departments = names
        onSubmit(signedIn ? invite ? 'accept' : 'companies' : signup ? 'signup' : 'login', data)
      }}>
        {!signedIn ? <>
          {signup && <label>Your name<input name="name" required maxLength="90" autoComplete="name" placeholder="Alex Morgan"/></label>}
          <label>Work email<input name="email" required type="email" autoComplete="email" defaultValue={invite?.email} readOnly={!!invite} placeholder="alex@company.com"/></label>
          <label>Password<input type="password" required minLength="12" maxLength="256" name="password" autoComplete={signup?'new-password':'current-password'} placeholder="At least 12 characters"/></label>
        </> : invite ? <p>Signed in as {signedIn.email}. {mismatch && 'Switch accounts to join.'}</p> : <>
          <label>Company name<input name="name" required maxLength="90" placeholder="ABC Corporation" autoComplete="organization"/></label>
          <label>Departments (optional)<textarea value={outline} onChange={e=>setOutline(e.target.value)} placeholder="Sales, Operations, Finance" rows="3"/></label>
          <small>Separate names with commas or line breaks. You can add teams and department leads later.</small>
        </>}
        {error && <p role="alert">{error}</p>}
        {!mismatch && <button className="primary" disabled={busy}>{busy ? 'Please wait…' : signedIn ? invite ? 'Accept invitation' : 'Create company' : signup ? invite ? 'Create account and join' : 'Create account' : invite ? 'Sign in and join' : 'Sign in'}<ArrowRight/></button>}
      </form>
      {!signedIn && !signup && <button className="subtle" disabled={busy} onClick={()=>{clearError();setReset(true)}}>Use recovery code</button>}
      {!signedIn ? <button className="subtle" disabled={busy} onClick={()=>{clearError();setSignup(!signup);setRecovered(false)}}>{signup ? 'Already registered? Sign in' : 'New to AEVN? Create an account'}</button> :
        cancel && <button className="subtle" onClick={cancel}>Back to workspace</button>}
    </div>
    <Flow names={names}/>
  </div>
}

function Person({ person, org, user, open }) {
  const roles = org.assignments.filter(row=>row.user === person.id)
  const canEdit = org.access === 'owner' || org.access === 'admin' && person.access === 'member'
  return <div className="org-person">
    <span className="org-avatar">{person.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()}</span>
    <div><b>{person.name}{person.id === user.id && ' (you)'}</b> {person.access !== 'member' && <small>{person.access}</small>}
      <p>{roles.map(r=>r.role+' · '+org.departments.find(d=>d.id===r.department).name).join('  /  ') || 'No roles assigned'}</p>
      {person.work && <p className="work-note">{person.work}</p>}
    </div>
    {canEdit && <button onClick={()=>open('roles',person)} aria-label={'Edit roles for '+person.name}><Pencil/> Roles</button>}
  </div>
}

function Structure({ org, user, open }) {
  const [focus, setFocus] = useState(null)
  const managed = org.access !== 'member'
  const active = org.departments.find(d=>d.id===focus)
  const unassigned = org.people.filter(p=>!org.assignments.some(r=>r.user===p.id))
  function branch(parent) {
    return org.departments.filter(d=>d.parent===parent).map(d=>{
      const lead = org.people.find(p=>p.id===d.lead)
      const count = new Set(org.assignments.filter(r=>r.department===d.id).map(r=>r.user)).size
      return <li key={d.id}>
        <button aria-pressed={d===active} onClick={()=>setFocus(d===active?null:d.id)}>
          <GitFork/><span>{d.name}<small>{lead ? 'Led by '+lead.name : 'No lead assigned'}</small></span><em>{count}</em>
        </button>
        <ul>{branch(d.id)}</ul>
      </li>
    })
  }
  const people = active ? org.people.filter(p=>org.assignments.some(r=>r.department===active.id && r.user===p.id)) : unassigned
  return <div className="org-layout">
    <div className="org-tree">
      <button aria-pressed={!active} onClick={()=>setFocus(null)}><Building2/><span>{org.name}<small>All departments</small></span><em>{org.people.length}</em></button>
      <ul>{branch(null)}</ul>
      {managed && <button className="org-add" onClick={()=>open('department')}><Plus/> Add department</button>}
    </div>
    <section className="org-detail">
      {active ? <>
        <div className="org-row"><h2>{active.name}</h2>{managed && <button onClick={()=>open('department',active)}><Pencil/> Edit department</button>}</div>
        {managed && <button className="org-add" onClick={()=>open('department',{parent:active.id})}><Plus/> Add a team</button>}
      </> : <>
        <h2>{org.departments.length ? 'Unassigned people' : 'Start with a person'}</h2>
        <p>{org.departments.length ? 'Select a department to see its people. Anyone without a role appears here.' : 'Describe what you do or invite a colleague. Each person can belong to several departments.'}</p>
      </>}
      {people.map(p=><Person key={p.id} {...{org,user,open}} person={p}/>)}
      {!people.length && <p className="org-empty"><Check/>{active ? 'No roles here yet. Assign people from the People tab.' : 'Everyone has a role.'}</p>}
    </section>
  </div>
}

function Directory({ org, user, open, refresh }) {
  const [tab,setTab] = useState('Structure')
  const [pending,setPending] = useState(0)
  useEffect(()=>{
    if (tab === 'Interviews') return
    let active = true
    api('companies/'+org.id+'/interviews', undefined, user.id).then(items=>{
      if (active) setPending(items.filter(i=>needsAttention(i,org,user)).length)
    }).catch(()=>{if (active) setPending(0)})
    return ()=>{active=false}
  },[org,user.id,tab])
  const me = org.people.find(p=>p.id===user.id)
  const managed = org.access !== 'member'
  return <>
    <div className="org-row org-heading">
      <div><h1>{org.name}</h1><p>{org.people.length} {org.people.length===1?'person':'people'} · {org.departments.length} {org.departments.length===1?'department':'departments'} · {org.assignments.length} role assignments</p></div>
      <div className="org-actions">
        <button onClick={()=>open('intro',me)}><Pencil/> {me.work?'Edit my work':'Describe my work'}</button>
        {managed && <button className="primary" onClick={()=>open('invite')}><UserPlus/> Invite someone</button>}
      </div>
    </div>
    <nav className="org-nav" aria-label="Company">
      {['Structure','People','Interviews',...(managed?['Invitations']:[])].map((label,i)=>{
        const Icon=[Network,UsersRound,MessagesSquare,UserPlus][i]
        const count = label==='Interviews' ? pending : label==='Invitations' ? org.invitations.length : 0
        return <button key={label} aria-pressed={tab===label} onClick={()=>setTab(label)}><Icon/>{label}{count>0?' ('+count+')':''}</button>
      })}
      <button onClick={refresh} title="Refresh workspace" aria-label="Refresh workspace"><RefreshCw/></button>
    </nav>
    {tab==='Interviews' ? <Interviews {...{org,user,api,setPending}}/> :
      tab==='Structure' ? <Structure {...{org,user,open}}/> : tab==='People' ? org.people.map(p=><Person key={p.id} {...{org,user,open}} person={p}/>) :
      org.invitations.length ? org.invitations.map(i=><div key={i.id} className="org-person"><div><b>{i.email}</b><p>Expires {new Date(i.expires).toLocaleString()}</p></div><button onClick={()=>open('revoke',i)}>Revoke</button></div>) : <p className="org-empty">No pending invitations. Create a link to bring someone into {org.name}.</p>}
    {org.access === 'owner' && tab!=='Interviews' && <button className="subtle" onClick={()=>open('rename',org)}>Rename company</button>}
  </>
}

const joinKey = new URLSearchParams(location.hash.slice(1)).get('join')
export function Workspace() {
  const [account,setAccount] = useState(null)
  const [invite,setInvite] = useState(null)
  const [org,setOrg] = useState(null)
  const [editor,setEditor] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [creating,setCreating] = useState(false)
  const [message,setMessage] = useState('')
  const open = (mode, item={}) => {setError('');setMessage('');setEditor({mode,item})}
  function update(data) {
    setOrg(data)
    setAccount(a=>({...a,companies:a.companies.map(c=>c.id===data.id?{...c,name:data.name}:c)}))
  }
  async function run(fn) {
    setBusy(true);setError('');setMessage('')
    try { await fn() } catch(e) { setError(e.message) } finally { setBusy(false) }
  }
  useEffect(()=>{
    document.title='Company workspace · AEVN'
    const reload = () => location.reload()
    window.addEventListener('hashchange', reload)
    let alive = true
    async function load() {
      const a = await api('session')
      const incoming = joinKey && await api('invitation',{key:joinKey})
      const id = a.companies.find(c=>c.id===sessionStorage.getItem('company'))?.id || a.companies[0]?.id
      const initial = !incoming && id && await api('companies/'+id, undefined, a.user.id)
      if (!alive) return
      setAccount(a);setInvite(incoming);setOrg(initial || null)
    }
    load().catch(e=>{if(alive)setError(e.message)})
    return ()=>{alive=false;window.removeEventListener('hashchange', reload)}
  },[])
  useEffect(()=>{
    if (!account) return
    let active = true
    async function checkAccess() {
      if (document.hidden) return
      try {
        const next = await api('session')
        if (active && (next.user?.id !== account.user?.id ||
            (org && next.companies.find(c=>c.id===org.id)?.access !== org.access))) location.reload()
      } catch { /* The next request will report a connection error. */ }
    }
    const timer = setInterval(checkAccess, 30000)
    document.addEventListener('visibilitychange', checkAccess)
    window.addEventListener('pageshow', checkAccess)
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',checkAccess);window.removeEventListener('pageshow',checkAccess)}
  }, [account,org])
  function select(id) {
    run(async()=>{
      const result = await api('companies/'+id, undefined, account.user.id)
      sessionStorage.setItem('company',id)
      update(result)
    })
  }
  function enter(action, data) {
    run(async()=>{
      const a = await api(action, {...data, key:invite ? joinKey : undefined}, account.user?.id)
      const id = a.company || a.companies[0]?.id
      if(id) sessionStorage.setItem('company',id)
      if(invite) history.replaceState(null,'','/workspace')
      location.reload()
    })
  }
  const logout = ()=>run(async()=>{await api('logout',{});sessionStorage.removeItem('company');location.reload()})
  function save(action, data) {
    run(async()=>{
      if(action==='recovery-code') {
        const {code} = await api('recovery-code', data, account.user.id)
        open('code',{code})
        return
      }
      const result = await api('companies/'+org.id+'/'+action,{...data,revision:org.revision},account.user.id)
      if(action==='suggest') {
        setEditor(old=>({...old, ...result}))
        return
      }
      update(result.company)
      if(result.key) return open('link',{email:data.email,url:location.origin+'/workspace#join='+result.key})
      if(action==='intro' && data.work && org.access==='owner') return open('roles',result.company.people.find(p=>p.id===account.user.id))
      setEditor(null)
      setMessage(({intro:'Work description saved.',roles:'Roles saved.',revoke:'Invitation revoked.',remove:'Member removed.',department:'Department saved.'})[action] || 'Changes saved.')
    })
  }
  const ready = org && !creating && !invite
  return <div className="org">
    <header><Brand/>
      {!ready && <small>Local workspace</small>}
      {ready && <div className="org-switch"><Building2/><select aria-label="Switch company" value={org.id} disabled={busy} onChange={e=>e.target.value==='new'?setCreating(true):select(e.target.value)}>
        {account.companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}<option value="new">+ Create company</option>
      </select><ChevronDown/></div>}
      {account?.user && <button className="org-key" aria-label="Account recovery" title="Account recovery" disabled={busy} onClick={()=>open('recovery-code')}><KeyRound/></button>}
      {account?.user && <button className="subtle" disabled={busy} onClick={logout} title={account.user.email}><LogOut/> Sign out</button>}
    </header>
    <main>
      {!account ? error ? <div className="org-empty"><p role="alert">{error}</p><a href="/workspace">Return to workspace</a></div> : <p>Opening workspace…</p> :
      !ready ? <Entry {...{account,invite,busy}} error={editor?'':error} clearError={()=>setError('')} onSubmit={enter}
        recovery={(data,done)=>run(async()=>{await api('recover',data);done()})}
        cancel={creating?()=>{setError('');setCreating(false)}:null}/> :
      <>
        {!!error && !editor && <p role="alert">{error}</p>}
        {message && <p className="org-message" role="status">{message}</p>}
        <Directory key={org.id+org.access} org={org} user={account.user} open={open} refresh={()=>select(org.id)}/>
      </>}
      {editor && <Editor key={editor.mode} {...{org,editor,open,save,busy,error}} close={()=>{setError('');setEditor(null)}}/>}
    </main>
  </div>
}
