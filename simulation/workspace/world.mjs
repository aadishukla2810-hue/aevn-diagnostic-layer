import http from 'node:http';
import fs from 'node:fs/promises';
const pack=JSON.parse(await fs.readFile('/world/pack.json','utf8'));
let state;try{state=JSON.parse(await fs.readFile('/world/state.json','utf8'));}catch(error){if(error.code!=='ENOENT')throw error;state={messages:(pack.inbox||[]).map(m=>({...m,at:new Date().toISOString(),source:'fixture_initial'})),notes:{}};}
state.changes ||= {};
state.noteSavedAt ||= {};
state.noteHistory ||= [];
state.firedReplies ||= [];
const contacts=[...pack.employees,...(pack.contacts||[])];
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let queue=Promise.resolve();
http.createServer(async(req,res)=>{
 try {
  const u=new URL(req.url,'http://world:8080');const supplied=u.searchParams.get('key');const cookie=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('aevn_world='))?.slice(11);const token=supplied||cookie;
  const employee=pack.employees.find(e=>e.worldKey===token);
  if(!employee){res.writeHead(403);return res.end('Simulation login required');}
  if(supplied){res.writeHead(303,{'Set-Cookie':`aevn_world=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/`,Location:'/'});return res.end();}
  if(req.method==='POST'){
   let raw='';for await(const c of req){raw+=c;if(raw.length>30000)throw Error('Too large');}const form=new URLSearchParams(raw);
   const next=queue.then(async()=>{if(form.get('kind')==='note'){state.notes[employee.id]=form.get('text')?.slice(0,12000)||'';state.noteSavedAt[employee.id]=new Date().toISOString();state.noteHistory.push({employeeId:employee.id,text:state.notes[employee.id],at:state.noteSavedAt[employee.id]});}else if(form.get('kind')==='message'){
    const to=form.get('to');if(!contacts.some(e=>e.id===to))throw Error('Unknown recipient');
    state.messages.push({from:employee.id,to,text:form.get('text')?.slice(0,12000)||'',at:new Date().toISOString()});
   }else throw Error('Unsupported form');
   for(const r of pack.replies||[]){if(!state.firedReplies.includes(r.id)&&r.afterMessages.every(t=>state.messages.some(m=>m.from===t.from&&m.to===t.to&&m.text.toLowerCase().includes(t.includes.toLowerCase())))){
    state.messages.push({...r.message,at:new Date().toISOString(),source:'fixture_reply',fixtureId:r.id});state.firedReplies.push(r.id);
   }}
   state.changes[employee.id]=(state.changes[employee.id]||0)+1;
   await fs.writeFile('/world/state.json.tmp',JSON.stringify(state));await fs.rename('/world/state.json.tmp','/world/state.json');});queue=next.catch(()=>{});await next;
   res.writeHead(303,{Location:form.get('kind')==='note'?'/#work-notes':'/#team-inbox'});return res.end();
  }
  const docs=pack.documents.filter(d=>d.readers.includes('*')||d.readers.includes(employee.id));
  const messages=state.messages.filter(m=>m.to===employee.id||m.from===employee.id);
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"});
  res.end(`<!doctype html><title>${escape(pack.company)} · ${escape(employee.name)}</title><style>body{font:18px system-ui;background:#121315;color:#eee;margin:0}header{padding:24px 40px;background:#1c1e21;border-bottom:1px solid #333}main{max-width:1160px;margin:32px auto}section{background:#1c1e21;border:1px solid #303238;border-radius:12px;padding:24px;margin:20px 0}pre{white-space:pre-wrap;font:inherit;line-height:1.6}textarea{display:block;width:94%;min-height:100px;background:#101113;color:white;padding:14px;border:1px solid #555;border-radius:8px;margin:12px 0}button,select{font:inherit;padding:10px 18px;border-radius:8px}small{color:#999}h1{font-size:26px}h2{font-size:21px}</style><header>${escape(pack.company)} <small>SIMULATED COMPANY</small><h1>${escape(employee.name)} — ${escape(employee.role)}</h1></header><main>${docs.map(d=>`<section><h2>${escape(d.title)}</h2><pre>${escape(d.text)}</pre></section>`).join('')}<section id="team-inbox"><h2>Team inbox</h2>${messages.map(m=>`<p><strong>${escape(m.from)} → ${escape(m.to)}</strong></p><pre>${escape(m.text)}</pre>`).join('')||'<p>No messages yet.</p>'}<form method=post><input type=hidden name=kind value=message><label>Send to <select name=to>${contacts.filter(e=>e.id!==employee.id).map(e=>`<option value="${escape(e.id)}">${escape(e.name)}</option>`).join('')}</select></label><textarea name=text aria-label="Message" placeholder="Write a handoff or ask a question" required></textarea><button>Send message</button></form></section><section id="work-notes"><h2>Work notes</h2><form method=post><input type=hidden name=kind value=note><textarea name=text aria-label="Work notes">${escape(state.notes[employee.id]||'')}</textarea><button>Save notes</button></form>${state.noteSavedAt[employee.id]?`<p role="status">Saved at ${escape(state.noteSavedAt[employee.id])}</p><h3>Last saved version</h3><pre>${escape(state.notes[employee.id]||'')}</pre>`:'<p>No saved note yet.</p>'}</section></main>`);
 }catch{res.writeHead(400);res.end('Invalid request');}
}).listen(8080,'0.0.0.0');
