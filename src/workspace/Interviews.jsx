import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronRight, GitFork, LockKeyhole, MessagesSquare, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import './interviews.css'

const states = {requested:'Requested',draft:'In progress',submitted:'Awaiting review',returned:'Changes requested',approved:'Approved rule'}
const kinds = {rule:'Proposed team rule',habit:'Personal practice',uncertain:'Uncertain or incomplete'}
const when = timestamp => new Date(timestamp).toLocaleString(undefined, {dateStyle:'medium',timeStyle:'short'})
export const needsAttention = (item,org,user) =>
  (item.respondent===user.id && ['requested','returned'].includes(item.status)) ||
  (org.access==='owner' && item.status==='submitted')

function Consent() {
  return <label className="iv-check"><input required type="checkbox"/>Save my answers privately on this Mac. I’ll choose when to share them with the company owner.</label>
}

function NewInterview({org,user,send}) {
  const [person,setPerson] = useState(user.id)
  const mine = person === user.id
  const [pair,setPair] = useState(false)
  function create(e) {
    e.preventDefault()
    send('create',{...Object.fromEntries(new FormData(e.currentTarget)),respondent:person,consent:mine},!mine)
  }
  const roles = org.assignments.filter(a=>a.user===person).map(a=>a.role+' · '+org.departments.find(d=>d.id===a.department)?.name)
  return <form className="iv-form" onSubmit={create}>
    <h2>New interview</h2>
    {org.access==='owner' && <label>Who handled the decision?
      <select value={person} onChange={e=>setPerson(e.target.value)}>
        {org.people.map(p=><option key={p.id} value={p.id}>{p.id===user.id?'Me':p.name+' · '+p.email}</option>)}
      </select>
    </label>}
    {!mine && roles.length>0 && <small>{roles.join(' / ')}</small>}
    <label>Decision to discuss<input name="title" maxLength={120} required placeholder="e.g. When can Sales offer a discount?"/></label>
    <label className="iv-check"><input type="checkbox" checked={pair} onChange={e=>setPair(e.target.checked)}/>Compare two cases with different outcomes</label>
    {pair && <div className="iv-cases">
      <label>Case A<textarea name="firstCase" rows={3} required maxLength={500} placeholder="Annual plan · 25% offered"/></label>
      <label>Case B<textarea name="secondCase" rows={3} required maxLength={500} placeholder="Monthly plan · 25% held for review"/></label>
    </div>}
    <p>Use case references and outcomes. Leave out personal details, passwords and client names.</p>
    {mine ? <Consent/> : <p>Only you and this person see the request. They can decline or share their answers when ready. Requests appear in Interviews.</p>}
    <button className="primary">{mine?'Start interview':'Send request'}<ArrowRight/></button>
  </form>
}

function CasePair({item}) {
  return item.firstCase && <div className="iv-cases">
    {[item.firstCase,item.secondCase].map((text,i)=><div key={i}><small>Case {i?'B':'A'}</small><div>{text}</div></div>)}
  </div>
}

function Question({item,step,send,choose,busy}) {
  const index = item.steps.indexOf(step)
  const [text,setText]=useState(step.text || '')
  const reason = item.steps.find(s=>s.key==='reason')
  const probe = item.steps.find(s=>s.key==='probe')
  function save(skip) {
    send('answer',{key:step.key,text,skip})
  }
  return <div className="iv-question">
    <div>
      <small>{step.label} · {index+1} of {item.steps.length}{step.model && ' · '+step.model}</small>
      <h2 id="iv-question">{step.prompt}</h2>
      <form onSubmit={e=>{e.preventDefault();save(false)}}>
        <textarea key={step.key} aria-label="Your answer" aria-describedby="iv-question" rows={5} maxLength={2000}
          placeholder="Explain it in your own words…" value={text} onChange={e=>setText(e.target.value)} required/>
        {step.key==='reason' && probe && <p>Changing this answer removes the local follow-up and its reply.</p>}
        <div className="org-actions">
          <button className="primary" disabled={!text.trim()}>Save answer<ArrowRight/></button>
          <button type="button" className="subtle" onClick={()=>save(true)}>Skip as unknown</button>
        </div>
      </form>
      {step.key==='exception' && reason.text && !probe && <div className="iv-probe">
        <button disabled={text!==(step.text || '')} onClick={()=>send('probe',{consent:true})}><Sparkles/>{busy==='probe'?'Asking locally…':'Ask a local follow-up'}</button>
        <p>Optional. Send only your saved decision explanation to Ollama on this Mac. Use before typing an exception.</p>
      </div>}
    </div>
    <div className="iv-trail">
      {item.steps.map(s=><button key={s.key} aria-current={step===s?'step':undefined}
        disabled={step===s || !s.at} onClick={()=>choose(s.key)}>
        {s.at && s.text ? <Check/> : <span className="iv-dot"/>}{s.label}{s.at && !s.text && ' · Unknown'}
      </button>)}
      <p><LockKeyhole/> Private until shared. Each saved answer is kept when you leave.</p>
    </div>
  </div>
}

function Review({item,org,user,send,choose,name}) {
  const [kind,setKind] = useState('')
  const draft = ['draft','returned'].includes(item.status)
  const complete = item.steps.every(s=>s.text)
  const owner = org.access==='owner'
  const approved = item.status==='approved'
  const evidence = approved ? [item.steps.at(-1),...item.steps.slice(0,-1)] : item.steps
  return <div className="iv-review">
    <div>
      <h2>{draft?'Check your answers':approved?'Approved rule':kinds[item.kind]}</h2>
      {draft && <p>Edit or remove sensitive details before sharing. Skipped answers stay unknown.</p>}
      {approved && <p className="iv-approved">Approved by {name(item.reviewer)} · {when(item.reviewed)}</p>}
      {evidence.map(s=><section key={s.key} className="iv-source">
        <div className="org-row"><b>{s.label}</b>{draft && <button className="subtle" aria-label={'Edit '+s.label} onClick={()=>choose(s.key)}><Pencil/> Edit</button>}</div>
        <small>{s.question}{s.model && ' · '+s.model}</small>
        <p>{s.text || 'Unknown'}</p>
        <small>{name(item.respondent)} · {when(s.at)}</small>
      </section>)}
    </div>
    <div className="iv-review-actions">
      {draft ? <form onSubmit={e=>{e.preventDefault();send('share',{kind,confirm:true})}}>
        <label>What does this describe?
          <select value={kind} onChange={e=>setKind(e.target.value)} required>
            <option value="">Choose one</option>
            {Object.entries(kinds).map(([key,label])=><option key={key} value={key} disabled={key==='rule' && !complete}>{label}</option>)}
          </select>
        </label>
        {!complete && <p>Answer every question to propose a team rule.</p>}
        <label className="iv-check"><input type="checkbox" required/>Share this case and all answers with {org.people.find(p=>p.access==='owner').name}, the company owner.</label>
        <button className="primary" disabled={!kind || !item.steps.some(s=>s.text)}>Share for review<ArrowRight/></button>
      </form> : <>
        <small>Shared {when(item.shared)}</small>
        <p>Visible only to the respondent and company owner. No external agent has access.</p>
        {owner && <>
          {!approved && item.kind==='rule' && <button className="primary" onClick={()=>send('approve')}><Check/> Approve rule</button>}
          {!approved && item.kind!=='rule' && <p>Personal practices and uncertain accounts can’t become approved rules.</p>}
          <form onSubmit={e=>{e.preventDefault();send('return',{feedback:e.currentTarget.feedback.value},true)}}>
            <label>Question for {name(item.respondent)}<textarea rows={3} name="feedback" maxLength={500} required/></label>
            <button>{approved?'Revoke and request changes':'Request changes'}</button>
          </form>
        </>}
        {item.respondent===user.id && <button className="subtle" onClick={()=>send('reopen')}>Withdraw and edit</button>}
      </>}
    </div>
  </div>
}

function Detail({item,org,user,send,choose,selected,busy,name}) {
  const mine = item.respondent===user.id
  const [deleting,setDeleting]=useState(false)
  const editing = mine && ['draft','returned'].includes(item.status)
  const step = editing && (item.steps.find(s=>s.key===selected) || item.steps.find(s=>!s.at))
  return <>
    <div className="org-row iv-heading"><h2>{item.title}</h2><small>{states[item.status]} · {name(item.respondent)}</small></div>
    <CasePair item={item}/>
    {item.feedback && <p className="iv-note">Owner’s question · {item.feedback}</p>}
    {item.status==='requested' && mine ? <form className="iv-form" onSubmit={e=>{e.preventDefault();send('begin',{consent:true})}}>
      <p>{name(item.creator)} asked about this decision. Leave out personal details and secrets. You can skip a question or delete the interview.</p>
      <Consent/><button className="primary">Start interview<ArrowRight/></button>
    </form> : !item.steps ? <p>Answers stay private until {name(item.respondent)} shares them.</p> :
      step ? <Question key={step.key} {...{step,item,send,choose,busy}}/> :
      <Review {...{item,user,org,send,choose,name}}/>}
    {(mine || item.status==='requested') && <div className="iv-remove">
      {deleting ? <><p>This permanently removes the interview, all answers and any approval from this workspace.</p>
        <button className="danger" onClick={()=>send('delete',{},true)}>Confirm deletion</button> <button onClick={()=>setDeleting(false)}>Cancel</button></> :
        <button className="subtle" onClick={()=>setDeleting(true)}><Trash2/>{item.status==='requested' ? mine?'Decline request':'Cancel request' : 'Delete interview'}</button>}
    </div>}
  </>
}

export function Interviews({org,user,api,setPending}) {
  const [items,setItems]=useState([])
  const [item,setItem]=useState(null)
  const [creating,setCreating]=useState(false)
  const [selected,choose]=useState('')
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const start=useRef(null)
  const incoming=useRef(0)
  const base='companies/'+org.id+'/interview'
  const call = data=>api(base,data,user.id)
  const name = id=>org.people.find(p=>p.id===id)?.name || 'Former member'
  async function list(current) {
    const request=++incoming.current
    const rows=await api(base+'s',undefined,user.id)
    if (incoming.current!==request) return
    setItems(rows)
    setPending(rows.filter(i=>needsAttention(i,org,user)).length)
    if (current && rows.find(i=>i.id===current.id)?.status!==current.status) {
      reset()
      setNotice('The interview changed or is no longer available. Check the list for updates.')
    }
  }
  useEffect(()=>{
    if (busy || creating) return
    function refresh() {
      if (!document.hidden) list(item).catch(e=>setError(e.message))
    }
    refresh()
    const timer=setInterval(refresh,15000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      ++incoming.current
      clearInterval(timer)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[org,item,busy,creating])
  function reset() {
    setCreating(false); setItem(null); setError(''); setNotice(''); choose('')
  }
  async function send(op,fields={},back=false) {
    if(busy) return
    ++incoming.current
    setBusy(op); setError(''); setNotice('')
    try {
      const result=await call({op,id:item?.id,revision:item?.revision,...fields})
      if(back) {
        reset()
        setNotice(({create:'Request sent.',delete:'Interview deleted.',return:'Changes requested.'})[op])
      } else {
        const next=op==='read' ? result : await call({op:'read',id:result.id})
        setCreating(false);setItem(next);choose(op==='probe'?'probe':'')
      }
      start.current?.scrollIntoView({block:'start',behavior:'instant'})
    } catch(e) {
      setError(e.message)
      start.current?.scrollIntoView({block:'start',behavior:'instant'})
    } finally {setBusy('')}
  }
  return <div className="iv" ref={start}>
    {error && <p role="alert">{error}</p>}
    {notice && <p className="org-message" role="status">{notice}</p>}
    <fieldset disabled={!!busy}>
      {creating || item ? <>
        <button className="subtle iv-back" onClick={reset}><ArrowLeft/> All interviews</button>
        {creating ? <NewInterview {...{org,user,send}}/> :
          <Detail key={item.id+item.revision} {...{item,org,user,send,choose,selected,busy,name}}/>}
      </> : <>
        <div className="org-row iv-heading">
          <div><h2>Decision interviews</h2><p>Capture the reasons behind a decision that the records leave out.</p></div>
          <button className="primary" onClick={()=>{reset();setCreating(true)}}><Plus/> New interview</button>
        </div>
        {items.map(i=><button className="iv-row" key={i.id} onClick={()=>send('read',{id:i.id})}>
          <MessagesSquare/><span><b>{i.title}</b><small>{i.respondent===user.id?'You':name(i.respondent)} · {when(i.created)}</small></span>
          <small className={needsAttention(i,org,user)?'iv-attention':''}>{states[i.status]}</small><ChevronRight/>
        </button>)}
        {!items.length && <div className="iv-empty"><GitFork/><h2>Same request, different outcome?</h2>
          <p>Compare two real cases. Find out what changed the decision, when the exception applies and who can make the call.</p>
          <small>No screen recording required.</small></div>}
      </>}
    </fieldset>
  </div>
}
