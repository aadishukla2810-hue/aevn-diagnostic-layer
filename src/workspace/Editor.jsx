import React, { useEffect, useRef, useState } from 'react'
import { Copy, Plus, Sparkles, Trash2, X } from 'lucide-react'

function Roles({ org, rows, setRows, editor, save, busy }) {
  const update = (i, change) => setRows(rows.map((r,index)=>index===i?{...r,...change}:r))
  const { item, suggestions, model } = editor
  const has = s => rows.some(r=>r.name.toLowerCase() === s.name.toLowerCase() && r.role.toLowerCase() === s.role.toLowerCase())
  return <>
    {item.work && <div className="org-insight">
      <p>{item.work}</p>
      <button type="button" disabled={busy} onClick={()=>save('suggest',{id:item.id})}>
        <Sparkles/>{busy?'Working…':'Suggest roles locally'}
      </button>
      <small>Only this description and department names go to Ollama on this Mac. Check suggestions before saving.</small>
      {suggestions && <div role="status">
        <small>{model} · {suggestions.length ? 'Draft suggestions' : 'No supported roles found. Add a role below.'}</small>
        {suggestions.map((s,i)=><div className="org-person" key={i}><div><b>{s.role} · {s.name}</b><p>“{s.evidence}”</p></div>
          <button type="button" disabled={has(s)} onClick={()=>setRows([...rows,s])}>{has(s)?'Added':'Add'}</button>
        </div>)}
      </div>}
    </div>}
    <datalist id="org-departments">{org.departments.map(d=><option value={d.name} key={d.id}/>)}</datalist>
    {rows.map((r,i)=><div className="org-assignment" key={i}>
      <label>Department<input required list="org-departments" maxLength="90" value={r.name} placeholder="Choose or create" onChange={e=>update(i,{name:e.target.value})}/></label>
      <label>Role<input required maxLength="90" value={r.role} placeholder="Job title" onChange={e=>update(i,{role:e.target.value})}/></label>
      <button type="button" aria-label={'Remove role '+(i+1)} onClick={()=>setRows(rows.filter((_,j)=>i!==j))}><Trash2/></button>
    </div>)}
    <button type="button" disabled={busy} onClick={()=>setRows([...rows,{name:'',role:''}])}><Plus/> Add role</button>
    <small>New department names create top-level departments on save. Roles describe work and grant no admin access.</small>
    {org.departments.some(d=>d.lead===item.id && !rows.some(r=>r.name.toLowerCase()===d.name.toLowerCase())) &&
      <small>Removing the last role in a department also clears that person as its lead.</small>}
  </>
}

export function Editor({ org, editor, save, open, busy, error, close }) {
  const { mode, item } = editor
  const dialog = useRef(null)
  const [copied,setCopied] = useState('')
  const [rows,setRows] = useState(()=>org?.assignments.filter(a=>a.user===item.id).map(a=>({
    name:org.departments.find(d=>d.id===a.department).name, role:a.role
  })))
  useEffect(()=>{
    const current = dialog.current
    current.showModal()
    return ()=>current.close()
  },[])
  const title = {
    'recovery-code':'Account recovery', code:'Save your recovery code',
    intro:'What do you do?', roles:'Roles for '+item.name, invite:'Invite a colleague',
    link:'Invitation ready', department:item.id?'Edit department':'Add department',
    rename:'Rename company', remove:'Remove '+item.name+'?', 'delete-department':'Delete '+item.name+'?', revoke:'Revoke invitation?'
  }[mode]
  const submit = {
    'recovery-code':'Generate recovery code',
    intro:'Save description', roles:'Save roles', invite:'Create invitation link', department:'Save department',
    rename:'Save name', remove:'Remove member', 'delete-department':'Delete department', revoke:'Revoke invitation'
  }[mode]
  const danger = ['revoke','remove','delete-department'].includes(mode)
  const leads = org?.people.filter(p=>org.assignments.some(a=>a.user===p.id && a.department===item.id))
  function send(e) {
    e.preventDefault()
    if(busy) return
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if(mode==='roles'||mode==='invite') data.assignments = rows.map(({name,role})=>({name,role}))
    save(mode, { ...data, id:item.id })
  }
  return <dialog ref={dialog} aria-labelledby="org-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <div className="org-row"><h2 id="org-title">{title}</h2><button className="subtle" aria-label="Close" disabled={busy} onClick={close}><X/></button></div>
    {mode==='code' ? <>
      <p>Save this code in your password manager before closing. It works once, with your email address. It replaces any earlier code.</p>
      <label>Recovery code<input readOnly value={item.code} onFocus={e=>e.target.select()}/></label>
      <small>You can generate a replacement whenever you know your password. Keep this code private.</small>
      <button className="primary" onClick={close}>Done</button>
    </> : mode==='link' ? <>
      <p>Share this one-time link privately with {item.email}. It expires in seven days. No email was sent.</p>
      <label>Invitation link<input readOnly value={item.url} onFocus={e=>e.target.select()}/></label>
      <small>This local server is accessible on this Mac only. Try a separate browser profile. Closing this window hides the link permanently.</small>
      <button className="primary" onClick={async()=>{
        try {await navigator.clipboard.writeText(item.url);setCopied('Copied')} catch {setCopied('Select the link to copy manually')}
      }}><Copy/>{copied||'Copy link'}</button>
    </> : <form onSubmit={send}>
      {mode==='recovery-code' && <>
        <p>Create a one-time code now so you can reset your password later. Generating a code invalidates your previous one.</p>
        <label>Current password<input type="password" name="password" required autoComplete="current-password"/></label>
      </>}
      {mode==='intro' && <>
        <label>Work description<textarea name="work" rows="5" maxLength="2000" defaultValue={item.work} placeholder="I’m a recruiter in Recruiting and a client liaison in Client Services."/></label>
        <small>Your company can read this. A manager can use the local model to suggest roles. Leave out confidential details.</small>
      </>}
      {mode==='invite' && <>
        <label>Work email<input type="email" name="email" required maxLength="254" placeholder="colleague@company.com"/></label>
        <p>Invite them as a member. Assign roles now or wait until they describe their work.</p>
      </>}
      {(mode==='roles'||mode==='invite') && <Roles {...{org,rows,setRows,editor,save,busy}}/>}
      {mode==='roles' && org.access==='owner' && item.access!=='owner' && <>
        <label>Workspace access<select name="access" defaultValue={item.access}><option value="member">Member</option><option value="admin">Admin</option></select></label>
        <small>Admins manage departments, invitations and members. Only the owner can manage admins.</small>
      </>}
      {mode==='rename' && <label>Company name<input required name="name" maxLength="90" defaultValue={item.name}/></label>}
      {mode==='department' && <>
        <label>Department name<input name="name" required maxLength="90" defaultValue={item.name} placeholder="Operations"/></label>
        <label>Parent department<select name="parent" defaultValue={item.parent||''}>
          <option value="">Top level</option>
          {org.departments.filter(d=>d.id!==item.id).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
        </select></label>
        {item.id && <label>Department lead<select name="lead" defaultValue={item.lead||''}><option value="">Unassigned</option>
          {leads.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <small>Assign a role from People before naming a lead. A lead does not gain admin access.</small>
      </>}
      {mode==='delete-department' && <p>Only empty departments can be deleted. Check for child teams, roles and pending invitations.</p>}
      {mode==='remove' && <p>This person will lose access to {org.name}. This also deletes their assignments, work description and interviews here, including approved rules from those interviews.</p>}
      {mode==='revoke' && <p>The invitation link for {item.email} will stop working immediately.</p>}
      {error && <p role="alert">{error}</p>}
      {error?.includes('Reload before editing') && <button type="button" onClick={()=>location.reload()}>Reload workspace</button>}
      <div className="org-row org-footer">
        {mode==='roles' && item.access!=='owner' && <button type="button" disabled={busy} className="danger" onClick={()=>open('remove',item)}>Remove member</button>}
        {mode==='department' && item.id && <button type="button" disabled={busy} className="danger" onClick={()=>open('delete-department',item)}>Delete</button>}
        {danger && <button type="button" disabled={busy} onClick={close}>Cancel</button>}
        <button type="submit" disabled={busy} className={danger?'danger':'primary'}>{submit}</button>
      </div>
    </form>}
  </dialog>
}
