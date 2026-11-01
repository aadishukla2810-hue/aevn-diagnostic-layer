import {icon} from './icons.js';
import {presentMap,mapConnections} from './evidence-map.js';
import {seedNodes} from './seed.js';
import {avatarChoices,avatarSvg} from './avatars.js';
import {loadSharedMap,connectSharedWorkspace} from './live-workspace.js';
import {mountSimulationReview} from './simulation-review.js';
import {createCardMotion} from './card-motion.js';
import {mountModelMapReview} from './model-map-review.js';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
const params=new URLSearchParams(location.search),isEvidence=params.get('example')!=='returns';
let evidenceRoot='../../simulation/evidence/multi-employee-map-20261022';
const revision=params.get('version')==='v1'?'v1':'v2';
let evidence=null,shared=null,sharedClient=null;
if(isEvidence){shared=await loadSharedMap(params);if(shared){evidenceRoot=shared.source_root;evidence=presentMap(shared.map,evidenceRoot)}}
if(isEvidence){
 try{if(!evidence){const response=await fetch(`${evidenceRoot}/maps/workflow.${revision}.json`);if(!response.ok)throw Error('Map unavailable');evidence=presentMap(await response.json(),evidenceRoot)}}
 catch(error){document.querySelector('.document').innerHTML='<h1>Could not load the recorded map</h1><p>Reload this page using the local AEVN preview server.</p>';throw error}
}
const key=evidence?'aevn.workflow-evidence.'+evidence.map.map_id+'.v1':'aevn.workflow-people.v1';
const initialPeople=[{id:'riley',name:'Riley',role:'Returns',avatar:1},{id:'taylor',name:'Taylor',role:'Workshop',avatar:0},{id:'jordan',name:'Jordan',role:'Finance',avatar:3},{id:'casey',name:'Casey',role:'Dispatch',avatar:4},{id:'alex',name:'Alex',role:'Supervisor',avatar:6},{id:'morgan',name:'Morgan',role:'Client',avatar:2,external:true}];
if(evidence)initialPeople.splice(0,initialPeople.length,...evidence.people);
let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
let people=initialPeople.map(p=>({...p,...(Array.isArray(saved.people)?saved.people:[]).find(x=>x?.id===p.id)}));
for(const p of Array.isArray(saved.people)?saved.people:[])if(p?.id?.startsWith('person-')&&typeof p.name==='string'&&!people.some(x=>x.id===p.id))people.push(p);
let contexts=shared?shared.annotations:(Array.isArray(saved.contexts)?saved.contexts.filter(c=>c&&typeof c.node==='string'&&typeof c.answer==='string'):[]);
let added=Array.isArray(saved.added)?saved.added.filter(n=>n&&typeof n.id==='string'&&typeof n.title==='string'&&people.some(p=>p.id===n.actor)):[];
let session=people.some(p=>p.id===saved.session&&!p.external)?saved.session:null;
const person=id=>people.find(p=>p.id===id)||{id,name:evidence&&id===evidence.map.case?.id?'Case outcome':'Unknown participant',role:'Shared state',avatar:7};
const face=(id,cls='')=>`<span class="face ${cls}" title="${esc(person(id).name)}" data-person-avatar="${esc(id)}" data-avatar="${person(id).avatar}">${avatarSvg(person(id).avatar)}</span>`;
const participants={review:['riley','morgan'],ask:['riley','taylor'],proof:['riley','taylor'],correct:['riley','jordan'],customer:['riley','morgan'],handover:['riley','alex'],workshop:['taylor','riley'],finance:['jordan','riley'],stock:['casey','riley']};
const nodes=Object.fromEntries(Object.entries(seedNodes).map(([id,n])=>[id,{...n,id,actor:n.owner.toLowerCase(),participants:participants[id],environment:id==='workshop'?'Off-screen':'On-screen',source:'Riley’s recording',question:id==='finance'?'Was the invoice corrected and the deposit refunded? What confirms completion?':id==='stock'?'Was the inventory entry updated? What confirms availability?':id==='workshop'?'How was the physical inspection carried out, and where was its result recorded?':'What else happened around this step that the screen does not show?'}]));
nodes.return={id:'return',actor:'morgan',participants:['morgan','riley'],title:'Return the drills',short:'An overnight drop, outside the screen',status:'reported',environment:'Off-screen',time:162.6,stamp:'Reported',description:'Morgan’s physical return belongs in the process even though it was not filmed. Workshop’s later message reports receipt of both drills on day three.',facts:[['Actor','Morgan · Client'],['Reported receipt','Day 3 · 20:42'],['Direct footage','Not available']],evidence:'The initial brief describes an authorized overnight drop. Workshop’s later reply reports both drills received at 20:42 on day three.',note:'This represents a reported physical event, not a directly observed action. The exact drop-off procedure is still unknown.',question:'How did the customer drop off the drills, and who first checked the physical return?',source:'Brief and Workshop reply'};
nodes.verify={...nodes.ask,id:'verify',title:'Check the return',short:'Read the case · ask Workshop',description:'Riley reviews the disputed charge and sends Workshop a request for return-time and inspection evidence.',participants:['riley','taylor','morgan']};
if(evidence){for(const id of Object.keys(nodes))delete nodes[id];Object.assign(nodes,evidence.nodes)}
for(const n of added)nodes[n.id]=n;
const defaultPerson=initialPeople[0].id;
let mode=evidence?'company':'employee',focus=evidence?null:session||defaultPerson,selected=evidence?Object.keys(nodes)[0]:'review',scale=1,pan={x:0,y:0},worldWidth=1050,worldHeight=570,transitionTimer,walkTimer,walkIndex=0,visibleIds=[];
const world=$('.graph-world'),viewport=$('.graph-viewport');
const cardMotion=createCardMotion({graph:$('#graph'),viewport,storageKey:key+'.card-layout.v1',getScale:()=>scale,getViewKey:()=>mode==='company'?'company':'employee:'+(focus||defaultPerson),onStart:id=>{stopWalk();selected=id;$$('[data-node]').forEach(b=>{b.classList.toggle('selected',b.dataset.node===id);b.setAttribute('aria-pressed',b.dataset.node===id)});detail()},onStorageError:()=>toast('Layout stays available for this visit; browser storage is unavailable.')});
$('#rotate-cards').onclick=()=>{const enabled=$('#rotate-cards').getAttribute('aria-pressed')!=='true';$('#rotate-cards').setAttribute('aria-pressed',String(enabled));cardMotion.rotate(enabled)};
$('#reset-card-layout').onclick=()=>{cardMotion.reset();draw();toast('This view’s original layout is restored.')};
$$('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
function toast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').hidden=true,3600)}
function persist(){$('#context-count').textContent=contexts.length;try{localStorage.setItem(key,JSON.stringify({people,contexts,added,session}));return true}catch{toast('Browser storage is unavailable. Changes will last for this visit only.');return false}}
function account(){const p=session&&person(session);$('#account-actions').innerHTML=p?`<button class="account-button" id="account-profile" aria-label="Edit your profile">${face(p.id)}<span>${esc(p.name)}</span>${icon('chevron',11)}</button>`:'<button class="text-action" id="sign-in">Sign in</button><button class="outline-btn" id="sign-up">Join workspace</button>';if(p)$('#account-profile').onclick=()=>profileDialog('edit');else{$('#sign-in').onclick=()=>profileDialog('signin');$('#sign-up').onclick=()=>profileDialog('signup')}}
function team(){
 $('#heading-people').innerHTML=people.slice(0,4).map(p=>face(p.id)).join('')+`<span class="people-total">${people.length} people</span>`;
 $('#team').innerHTML=people.map(p=>`<button class="person-chip ${focus===p.id?'active':''}" data-follow="${esc(p.id)}" aria-pressed="${focus===p.id}" aria-label="Follow ${esc(p.name)}">${face(p.id)}<span><b>${esc(p.name)}</b><small>${esc(p.role)}</small></span></button>`).join('');
 $$('[data-follow]').forEach(b=>b.onclick=()=>follow(b.dataset.follow));
}
function follow(id){stopWalk();closePeek(false);dismissMobileSidebar();focus=focus===id&&mode==='company'?null:id;team();draw();}
function employeeIds(){if(evidence){const employee=evidence.map.employees.find(p=>p.id===focus);return employee?[...employee.observed_step_ids_in_local_order,...added.filter(n=>n.participants.includes(focus)).map(n=>n.id)]:Object.values(nodes).filter(n=>n.actor===focus).map(n=>n.id)}if(focus==='riley'||!focus)return ['review','ask','proof','customer','correct','handover',...added.filter(n=>n.participants.includes('riley')).map(n=>n.id)];const list=Object.values(nodes).filter(n=>n.id!=='verify'&&n.participants?.includes(focus));return list.sort((a,b)=>(a.time??9999)-(b.time??9999)).map(n=>n.id)}
function layout(){
 if(evidence&&mode==='company'){
  const groups=evidence.map.employees.map(p=>p.observed_step_ids_in_local_order);
  const included=new Set(groups.flat()),unassigned=Object.keys(nodes).filter(id=>!included.has(id));if(unassigned.length)groups.push(unassigned);
  worldWidth=Math.max(1050,groups.length*330+70);worldHeight=Math.max(...groups.map(g=>g.length))*215+100;
  return groups.flatMap((g,col)=>g.map((id,row)=>[id,40+col*330,65+row*215]));
 }
 worldWidth=1050;
 if(mode==='company'){
 const positions=[['return',40,25],['verify',365,25],['workshop',690,25],['customer',40,270],['correct',365,270],['finance',690,270],['handover',365,515],['stock',690,515]];
 added.forEach((n,i)=>positions.push([n.id,40+(i%3)*325,750+Math.floor(i/3)*245]));worldHeight=added.length?750+Math.ceil(added.length/3)*245:685;return positions;
 }
 const ids=employeeIds();worldHeight=Math.max(600,Math.ceil(ids.length/3)*245+100);return ids.map((id,i)=>[id,(Math.floor(i/3)%2?2-i%3:i%3)*350+40,55+Math.floor(i/3)*245]);
}
function connections(positions){if(evidence)return mapConnections(evidence.map,positions);
 if(mode==='employee'){return positions.slice(1).map(([id,x,y],i)=>{const[a,px,py]=positions[i];if(nodes[id]?.custom){const parent=positions.find(p=>p[0]===nodes[id].from);if(!parent)return null;return{from:parent[0],to:id,d:`M${parent[1]+112} ${parent[2]+146}C${parent[1]+112} ${y-30},${x+112} ${y-30},${x+112} ${y}`,kind:nodes[id].status==='pending'?'pending':'reported',label:''}}const left=x<px,down=y>py;const d=down?(px<350?`M${px} ${py+73}H15V${y+73}H${x}`:`M${px+225} ${py+73}H1025V${y+73}H${x+225}`):`M${px+(left?0:225)} ${py+73}H${x+(left?225:0)}`;return{from:a,to:id,d,kind:'recorded',label:''}}).filter(Boolean)}
 const list=[
 {from:'return',to:'verify',d:'M265 98H365',kind:'reported',label:''},
 {from:'verify',to:'workshop',d:'M590 98H690',kind:'reported',label:''},
 {from:'workshop',to:'correct',d:'M802 171V223Q802 235 790 235H490Q478 235 478 247V270',kind:'reported',label:'Inspection report',x:625,y:224},
 {from:'workshop',to:'customer',d:'M802 171V199Q802 211 790 211H165Q152 211 152 224V270',kind:'reported',label:''},
 {from:'correct',to:'finance',d:'M590 343H690',kind:'pending',label:'Requested',x:640,y:330},
 {from:'correct',to:'handover',d:'M478 416V515',kind:'recorded',label:''},
 {from:'workshop',to:'stock',d:'M915 98H1005Q1020 98 1020 113V573Q1020 588 1005 588H915',kind:'pending',label:'Requested',x:980,y:480},
 ];
 for(const n of added){const sourceId=({review:'verify',ask:'verify',proof:'workshop'})[n.from]||n.from;const a=positions.find(p=>p[0]===sourceId),b=positions.find(p=>p[0]===n.id);if(a&&b)list.push({from:sourceId,to:n.id,d:`M${a[1]+112} ${a[2]+146}C${a[1]+112} ${b[2]-40},${b[1]+112} ${b[2]-40},${b[1]+112} ${b[2]}`,kind:n.status==='pending'?'pending':'reported',label:''})}return list;
}
function fit(overview=false){
 if(overview===true){const bounds=cardMotion.bounds();if(bounds){const width=bounds.right-bounds.left+60,height=bounds.bottom-bounds.top+60;scale=Math.min((viewport.clientWidth-24)/width,(viewport.clientHeight-16)/height,1.2);pan={x:(worldWidth/2-(bounds.left+bounds.right)/2)*scale,y:(worldHeight/2-(bounds.top+bounds.bottom)/2)*scale};applyTransform();return}}
 scale=Math.min((viewport.clientWidth-24)/worldWidth,(viewport.clientHeight-8)/worldHeight,1.2);if(evidence&&!overview&&viewport.clientWidth>=600)scale=Math.max(scale,.72);pan={x:0,y:0};
 // On a small screen, start at a readable scale around the current step.
 // Explicit Fit still provides a complete overview; panning/zooming remain available.
 if(viewport.clientWidth<600&&overview!==true){scale=Math.max(scale,.85);const node=$(`[data-node="${CSS.escape(selected||'')}"]`);if(node)pan={x:(worldWidth/2-parseFloat(node.style.left)-112.5)*scale,y:(worldHeight/2-parseFloat(node.style.top)-73)*scale}}
 if(evidence&&overview!==true&&viewport.clientWidth>=600)pan={x:Math.max(0,(worldWidth*scale-viewport.clientWidth)/2+25),y:(worldHeight*scale-viewport.clientHeight)/2+25};applyTransform();
}
function applyTransform(){world.style.transform=`translate(calc(-50% + ${pan.x}px),calc(-50% + ${pan.y}px)) scale(${scale})`;$('#zoom-label').textContent=Math.round(scale*100)+'%'}
// Presentation cues only: card colors do not change evidence or completion state.
function cardTone(n){
 if(n.status==='pending')return 'peach';
 if(n.environment==='Off-screen')return 'yellow';
 if(n.visualRole==='client')return 'rose';
 if(n.visualRole==='handoff')return 'teal';
 if(['send','reply'].includes(n.icon))return 'blue';
 if(n.icon==='file')return 'sage';
 return 'neutral';
}
function draw(){
 const positions=cardMotion.positions(layout());visibleIds=positions.map(p=>p[0]);if(!visibleIds.includes(selected))selected=visibleIds[0]||null;
 world.style.width=worldWidth+'px';world.style.height=worldHeight+'px';const edges=connections(positions);
 const active=id=>!focus||mode==='employee'||nodes[id]?.participants?.includes(focus);
 const svg=`<svg class="edge-svg" width="${worldWidth}" height="${worldHeight}"><defs>${['recorded','reported','pending'].map(s=>`<marker id="arrow-${s}" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L4 2.5L0 5" fill="none" stroke="${s==='pending'?'#9a8561':'#a6a6a6'}" stroke-width=".8"/></marker>`).join('')}</defs>${edges.map(e=>`<path data-edge-from="${esc(e.from)}" data-edge-to="${esc(e.to)}" class="edge ${e.kind} ${!active(e.from)&&!active(e.to)?'dimmed':''}" d="${e.d}" marker-end="url(#arrow-${e.kind})"/>${e.label?`<text class="edge-label" text-anchor="middle" x="${e.x}" y="${e.y}">${e.label}</text>`:''}`).join('')}</svg>`;
 $('#graph').innerHTML=positions.length?svg+positions.map(([id,x,y,angle=0],i)=>{
 const n=nodes[id],others=(n.participants||[]).filter(p=>p!==n.actor),tone=cardTone(n);
 const kind=n.environment==='Off-screen'?'Physical work':tone==='blue'?'Message':tone==='sage'?'Review & notes':n.environment;
 const glyph=n.status==='pending'?'clock':n.environment==='Off-screen'?'box':n.icon||'file';
 const stamp=n.status==='recorded'?(typeof n.time==='number'?format(n.time):evidence?.map.scope?.synthetic?'Simulated':'Observed'):n.status==='pending'?'Unconfirmed':'Reported';
 return `<button class="node ${mode} ${n.status} ${n.environment==='Off-screen'?'offline':''} ${n.custom?'user-added':''} ${id===selected?'selected':''} ${!active(id)?'dimmed':''}" data-node="${esc(id)}" data-tone="${tone}" style="left:${x}px;top:${y}px;--card-angle:${angle}deg" aria-pressed="${id===selected}" aria-label="${esc(n.title)}, ${esc(person(n.actor).name)}, ${n.status}">
 <div class="node-top"><span class="node-owner">${face(n.actor)}<span class="owner-name"><b>${esc(person(n.actor).name)}</b><small>${esc(person(n.actor).role)}</small></span></span><span class="activity-mark" title="${esc(kind)}">${icon(glyph,17)}</span></div>
 <h3>${esc(n.title)}</h3>
 <div class="node-bottom"><span class="node-collaborators" title="${esc(others.map(p=>person(p).name).join(', '))}">${others.slice(0,2).map(p=>face(p)).join('')}${others.length>2?`<span class="more-people">+${others.length-2}</span>`:''}${others.length?'<span class="with-label">involved</span>':`<span>${esc(kind)}</span>`}</span><span class="time">${icon(n.status==='pending'?'clock':n.status==='reported'?'reply':evidence?.map.scope?.synthetic?'file':'play',11)} ${stamp}</span></div></button>`}).join(''):`<div class="empty-graph">${face(focus,'huge')}<h3>${esc(person(focus).name)}’s story starts here.</h3><p>No activities are mapped for this person yet. Add a step with evidence or leave it clearly unconfirmed.</p><button class="outline-btn" id="empty-add">${icon('plus')} Add first activity</button></div>`;
 $$('[data-node]').forEach(b=>b.onclick=()=>{stopWalk();select(b.dataset.node)});if($('#empty-add'))$('#empty-add').onclick=activityDialog;cardMotion.bind(positions);
 $('#canvas-eyebrow').innerHTML=mode==='employee'?`${face(focus||'riley')} ${esc(person(focus||'riley').name)}’s activity`:`${icon('network',16)} Across the team${focus?` <span class="person-focus-name">Following ${esc(person(focus).name)}</span>`:''}`;
 $('#canvas-subtitle').textContent=mode==='employee'?(focus==='riley'?`${positions.length} grouped steps · From Riley’s recording · Includes the people involved`:'Related activity through Riley’s recording and attributed context · No independent employee recording'):'Recorded steps, reported work and open requests.';
 if(evidence)$('#canvas-subtitle').textContent=mode==='employee'?(evidence.map.scope?.synthetic?`${positions.length} simulated activities · Source datasets, no videos`:`${positions.length} observed steps · Own recording · Times are local to each clip`):evidence.map.employees.length+' employee sequences · Reports and pending work retain their evidence status';
 $('#clear-focus').hidden=mode!=='company'||!focus;
 $('#footer-copy').innerHTML=mode==='employee'?'<b>Every person has a part.</b> Their avatar travels with every handoff.':'<b>The screen is only part of the story.</b> Answers and evidence bring the rest into view.';
 $('#graph').className='graph-inner entering';detail();fit();applySearch();
}
function select(id){if(!nodes[id])return;selected=id;$$('[data-node]').forEach(b=>{b.classList.toggle('selected',b.dataset.node===id);b.setAttribute('aria-pressed',b.dataset.node===id)});$$('[data-edge-from]').forEach(e=>e.classList.toggle('active-edge',e.dataset.edgeFrom===id||e.dataset.edgeTo===id));detail();openPeek();if(evidence){const n=$(`[data-node="${CSS.escape(id)}"]`);if(n){pan={x:(worldWidth/2-parseFloat(n.style.left)-112.5)*scale,y:(worldHeight/2-parseFloat(n.style.top)-73)*scale};applyTransform()}}}
function detail(){
 if(!selected){$('#detail').innerHTML='<div class="member-empty">Select an activity after adding it to the map.</div>';return}
 const n=nodes[selected],notes=contexts.filter(c=>c.node===selected);$('#detail').innerHTML=`<div class="detail-content"><span class="status-label ${n.status}"><i></i>${{recorded:evidence?.map.scope?.synthetic?'Simulated screen activity':'Seen in the recording',reported:n.custom?'Reported in added context':'Reported, not directly filmed',pending:'Awaiting confirmation'}[n.status]}</span><h2>${esc(n.title)}</h2><p>${esc(n.description)}</p><div class="people-in-step"><div class="section-label">The people involved</div><div class="participant-list">${n.participants.map(id=>`<button class="participant" data-participant="${esc(id)}" aria-label="Follow ${esc(person(id).name)} in this step">${face(id)}<span><b>${esc(person(id).name)}</b><small>${esc(person(id).role)}</small></span></button>`).join('')}</div></div><div class="facts">${n.facts.map(([k,v])=>`<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div><div class="evidence"><div class="evidence-label">${icon(n.environment==='Off-screen'?'box':'scan',13)} ${n.environment==='Off-screen'?'Evidence beyond the screen':'Source evidence'}</div><p>${esc(n.evidence)}</p>${typeof n.time==='number'?`<button class="source-link" id="open-evidence">${icon('play',12)} ${esc(evidence?(person(n.actor).name+' · Recording evidence'):'Riley’s recording')} · ${format(n.time)} ${icon('chevron',11)}</button>`:''}</div><div class="detail-note">${esc(n.note)}</div><div class="detail-actions"><button class="outline-btn" id="add-context">${icon('plus',12)} Add evidence</button><button class="outline-btn" id="ask-context">${icon('reply',12)} Ask a question</button></div>${notes.length?`<div class="context-list"><div class="section-label">Added context · ${notes.length}</div>${notes.map(c=>`<div class="context-item"><div class="context-meta">${face(c.author,'tiny')} ${esc(person(c.author).name)} · ${esc(c.type)} · ${new Date(c.created).toLocaleDateString()}</div>${c.question?`<p class="question-line">${esc(c.question)}</p>`:''}<p>${esc(c.answer||'Question saved. No answer yet.')}</p>${c.reference?`<span class="source-ref">Reference: ${esc(c.reference)}</span>`:''}<p class="question-line" style="margin-top:7px">${c.answer?'Attributed context · not independently verified':'Local draft · not sent to anyone'}</p></div>`).join('')}</div>`:''}</div>`;
 $$('[data-participant]').forEach(b=>b.onclick=()=>{focus=b.dataset.participant;team();if(mode==='company'){draw();select(n.id)}else draw()});
 if($('#open-evidence'))$('#open-evidence').onclick=()=>openVideo(n.time,n.title,n.links?.[0]);
 if(evidence){
  const section=document.createElement('section');section.className='evidence-citations';
  section.innerHTML=`<h3>${evidence.map.scope?.synthetic?'Dataset evidence':'Recording evidence'}</h3>${(n.links||[]).map((c,i)=>`<button class="source-link" data-citation="${i}">${c.recording?esc(c.recording)+' · '+format(c.time):esc(c.source_id)+' · '+esc(c.id)} · ${esc(c.title)}</button>`).join('')}<p class="detail-note">${evidence.map.scope?.synthetic?'Sources are invented recording-like observations. No video or media time exists.':'Times locate source states; they are not exact action times. A source may show a report or requested work.'}</p>${n.states?.length?'<h3>Saved states & drafts</h3>'+n.states.map(state=>`<p class="detail-note">${esc(state.label||state.summary||state.id)} · ${esc(state.status||state.state||'')}</p>`).join(''):''}`;
  $('#detail .detail-actions').before(section);
  section.querySelectorAll('[data-citation]').forEach(b=>b.onclick=()=>{const c=n.links[Number(b.dataset.citation)];if(c.recording)openVideo(c.time,c.title,c);else openDatasetSource(c)});
  const applicability=evidence.map.policy_applicability;
  if(applicability&&[applicability.historical_policy.reference_node_id,applicability.historical_policy.decision_node_id].includes(n.id)){
   const update=document.createElement('button');update.className='source-link policy-update-link';update.textContent='Newer policy report · View change and preserved history';update.onclick=()=>$('#map-changes').click();section.prepend(update);
  }
 }

 $('#add-context').onclick=()=>contextDialog(false);$('#ask-context').onclick=()=>contextDialog(true);
}
function changeMode(next){if(mode===next)return;stopWalk();closePeek(false);mode=next;if(mode==='employee'&&!focus)focus=session||defaultPerson;if(mode==='company')focus=null;$('.switch').classList.toggle('company',mode==='company');$$('[data-mode]').forEach(b=>{b.setAttribute('aria-selected',b.dataset.mode===mode);b.tabIndex=b.dataset.mode===mode?0:-1});$('#map-panel').setAttribute('aria-labelledby',mode+'-tab');$('#graph').className='graph-inner leaving';clearTimeout(transitionTimer);transitionTimer=setTimeout(()=>{team();draw()},matchMedia('(prefers-reduced-motion: reduce)').matches?0:160)}
$$('[data-mode]').forEach(b=>{b.onclick=()=>changeMode(b.dataset.mode);b.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?'employee':e.key==='End'?'company':mode==='employee'?'company':'employee';changeMode(next);$('#'+next+'-tab').focus()}}});
$('#clear-focus').onclick=()=>{focus=null;team();draw()};
$('#zoom-in').onclick=()=>{scale=Math.min(scale*1.25,1.7);applyTransform()};$('#zoom-out').onclick=()=>{scale=Math.max(scale/1.25,.15);applyTransform()};$('#fit').onclick=()=>fit(true);
let drag=null;viewport.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={x:e.clientX,y:e.clientY,px:pan.x,py:pan.y};viewport.setPointerCapture(e.pointerId);viewport.classList.add('dragging')});viewport.addEventListener('pointermove',e=>{if(drag){pan={x:drag.px+e.clientX-drag.x,y:drag.py+e.clientY-drag.y};applyTransform()}});['pointerup','pointercancel'].forEach(k=>viewport.addEventListener(k,()=>{drag=null;viewport.classList.remove('dragging')}));new ResizeObserver(()=>fit()).observe(viewport);
function stopWalk(){clearInterval(walkTimer);walkTimer=null;$('#walk').classList.remove('flow-active');$('#walk').innerHTML=icon('play')+'<span>Walk the flow</span>'}
function walkStep(){if(walkIndex>=visibleIds.length){stopWalk();toast('That’s the story so far. Open work remains unconfirmed.');return}select(visibleIds[walkIndex++]);$('#walk').innerHTML=icon('clock')+`<span>Pause · ${walkIndex}/${visibleIds.length}</span>`}
$('#walk').onclick=()=>{if(walkTimer){stopWalk();return}if(!visibleIds.length){toast('Add an activity to start this story.');return}walkIndex=0;$('#walk').classList.add('flow-active');walkStep();walkTimer=setInterval(walkStep,3300)};
const help=$('#help-popover');function toggleHelp(open){help.hidden=!open;$('#help').setAttribute('aria-expanded',open)}$('#help').onclick=()=>toggleHelp(help.hidden);$('#close-help').onclick=()=>{toggleHelp(false);$('#help').focus()};
const dialog=$('#app-modal');let previousFocus=null,chosenAvatar=0;
function openDialog(content){stopWalk();toggleHelp(false);previousFocus=document.activeElement;dialog.hidden=false;document.body.style.overflow='hidden';$('#dialog-content').innerHTML=content;setTimeout(()=>$('#dialog-content input:not([type=checkbox]),#dialog-content button')?.focus(),30)}
function openDatasetSource(c){openDialog(`<div class="dialog-kicker">${c.synthetic?'Synthetic dataset source':'Dataset source'}</div><h2 id="dialog-title">${esc(c.title)}</h2><p class="intro">${esc(c.cue)}</p><div class="facts"><div><span>Observation</span><b>${esc(c.id)}</b></div><div><span>Source</span><b>${esc(c.source_id)}</b></div><div><span>Observed state time</span><b>${esc(c.observed_at)}</b></div></div><a class="source-link" href="${esc(c.url)}" target="_blank" rel="noopener">Open source JSON dataset →</a><p class="form-note">${c.synthetic?'Fictional data; no recording exists.':'Structured source evidence.'} Observation time is not task duration. Physical-work reports are not direct observation.</p>`)}
function closeDialog(){dialog.hidden=true;document.body.style.overflow='';previousFocus?.isConnected&&previousFocus.focus()}
$('#close-dialog').onclick=closeDialog;dialog.onclick=e=>{if(e.target===dialog)closeDialog()};
function avatarPicker(){return `<div class="avatar-grid" role="group" aria-label="Choose your avatar">${avatarChoices.map((a,i)=>`<button type="button" class="avatar-option ${i===chosenAvatar?'selected':''}" data-avatar-choice="${i}" aria-label="${a.name} avatar" aria-pressed="${i===chosenAvatar}">${avatarSvg(i)}</button>`).join('')}</div>`}
function wireAvatarPicker(){
 $$('[data-avatar-choice]').forEach(b=>b.onclick=()=>{chosenAvatar=Number(b.dataset.avatarChoice);$$('[data-avatar-choice]').forEach(x=>{x.classList.toggle('selected',Number(x.dataset.avatarChoice)===chosenAvatar);x.setAttribute('aria-pressed',Number(x.dataset.avatarChoice)===chosenAvatar)});$('#avatar-preview-image').innerHTML=avatarSvg(chosenAvatar)});
}
function profileDialog(view='signup'){
 if(view==='signin'){
 openDialog(`<div class="dialog-kicker">Your workspace</div><h2 id="dialog-title">Welcome back.</h2><p class="intro">Choose a demo profile to try the employee experience.</p><div class="join-tabs"><button id="to-signup">Join workspace</button><button class="active" type="button">Sign in</button></div><div class="directory">${people.filter(p=>!p.external).map(p=>`<div class="directory-card">${face(p.id)}<div><b>${esc(p.name)}</b><p>${esc(p.role)}</p></div><button data-signin="${esc(p.id)}" aria-label="Continue as ${esc(p.name)}">Continue ${icon('chevron',11)}</button></div>`).join('')}</div><p class="form-note">Local demo only. Choosing a profile is not authentication and does not access a real employee account.</p>`);
 $('#to-signup').onclick=()=>profileDialog('signup');$$('[data-signin]').forEach(b=>b.onclick=()=>{session=b.dataset.signin;persist();account();focus=session;team();draw();closeDialog();toast('Demo profile selected. Your avatar follows your work.')});return;
 }
 const p=view==='edit'?person(session):null;chosenAvatar=p?.avatar??1;
 openDialog(`<div class="dialog-kicker">${p?'Your profile':'Welcome to the team'}</div><h2 id="dialog-title">${p?'Make it feel like you.':'Come on in.'}</h2><p class="intro">Choose the face that will represent you in steps, handoffs and shared workflows.</p><form id="profile-form"><div class="form-row"><div><label for="profile-name">Your name</label><input id="profile-name" name="name" required maxlength="50" placeholder="e.g. John" value="${esc(p?.name||'')}" autocomplete="off"></div><div><label for="profile-role">Your role</label><input id="profile-role" name="role" required maxlength="60" placeholder="e.g. Operations" value="${esc(p?.role||'')}" autocomplete="off"></div></div><div class="avatar-preview"><span class="face huge" id="avatar-preview-image">${avatarSvg(chosenAvatar)}</span><div><b id="profile-live-name">${esc(p?.name||'Your next chapter')}</b><p>The same you, in every workflow.</p></div></div><label>Choose your avatar</label>${avatarPicker()}<button class="primary-action" type="submit">${p?'Save my profile':'Create demo profile'} ${icon('chevron',13)}</button><p class="form-note">This preview saves a profile in this browser only. It does not create a real account, ask for a password or send an invitation.</p>${p?'<div class="form-switch"><button type="button" id="sign-out">Sign out of demo</button></div>':'<div class="form-switch">Already have a demo profile? <button type="button" id="to-signin">Sign in</button></div>'}<p class="form-error" id="profile-error" hidden></p></form>`);
 wireAvatarPicker();$('#profile-name').oninput=e=>$('#profile-live-name').textContent=e.target.value.trim()||'Your next chapter';
 if($('#to-signin'))$('#to-signin').onclick=()=>profileDialog('signin');if($('#sign-out'))$('#sign-out').onclick=()=>{session=null;persist();account();closeDialog();toast('Signed out of the local demo.')};
 $('#profile-form').onsubmit=e=>{e.preventDefault();const name=$('#profile-name').value.trim(),role=$('#profile-role').value.trim();if(!name||!role){$('#profile-error').hidden=false;$('#profile-error').textContent='Add your name and role to continue.';return}let id=p?.id||'person-'+crypto.randomUUID();if(p){Object.assign(person(id),{name,role,avatar:chosenAvatar})}else people.push({id,name,role,avatar:chosenAvatar});session=id;persist();account();focus=id;if(!p&&mode!=='employee'){changeMode('employee')}else{team();draw()}closeDialog();toast(p?'Profile updated across the map.':'You’re in. Add your first activity whenever you’re ready.')};
}
function directoryDialog(){openDialog(`<div class="dialog-kicker">Meet the team</div><h2 id="dialog-title">Everyone has a part.</h2><p class="intro">Employees and clients appear wherever they participate. Their identity stays the same across views.</p><div class="directory">${people.map(p=>`<div class="directory-card">${face(p.id)}<div><b>${esc(p.name)}</b><p>${esc(p.role)}${p.external?' · External participant':''}</p></div><button data-directory-follow="${esc(p.id)}">Follow</button></div>`).join('')}</div><button class="primary-action" id="directory-join">Join the team ${icon('plus')}</button>`);$$('[data-directory-follow]').forEach(b=>b.onclick=()=>{focus=b.dataset.directoryFollow;team();draw();closeDialog()});$('#directory-join').onclick=()=>profileDialog('signup')}
$('#people-button').onclick=directoryDialog;$('#join-person').onclick=()=>profileDialog('signup');
const personOptions=(chosen,includeClient=true)=>people.filter(p=>includeClient||!p.external).map(p=>`<option value="${esc(p.id)}" ${chosen===p.id?'selected':''}>${esc(p.name)} · ${esc(p.role)}</option>`).join('');
function contextDialog(questionOnly){const nodeId=selected,n=nodes[nodeId];const author=session||n.actor;
 openDialog(`<div class="dialog-kicker">A little more context</div><h2 id="dialog-title">${questionOnly?'Ask about this moment.':'Add the missing context.'}</h2><p class="intro">${esc(n.title)} · An answer can explain work that never appeared on a screen.</p><form id="context-form"><label for="context-question">Question or context to clarify</label><textarea id="context-question" maxlength="1200">${esc(n.question||'What happened here, and what evidence supports it?')}</textarea><div class="form-row"><div><label for="context-author">Attributed to</label><select id="context-author">${personOptions(author)}</select></div><div><label for="context-type">Source description</label><input id="context-type" list="source-suggestions" value="${questionOnly?'Employee answer':'Observation note'}" maxlength="80"><datalist id="source-suggestions"><option value="Employee answer"><option value="Client answer"><option value="Document reference"><option value="Observation note"></datalist></div></div><label for="context-answer">${questionOnly?'Answer, if you already have it':'What did they say or what does the evidence show?'}</label><textarea id="context-answer" placeholder="Describe the physical step, decision or outcome…" maxlength="5000" ${questionOnly?'':'required'}></textarea><label for="context-reference">Supporting reference <span class="muted">(optional)</span></label><input id="context-reference" placeholder="Document name, link or interview reference" maxlength="500"><button class="primary-action" type="submit">${questionOnly?'Save question / answer':'Save evidence'} ${icon('check',14)}</button><p class="form-note">${shared?'Saved in the shared map history':'Saved in this browser'} with attribution and a timestamp. Questions are not sent. Adding an answer does not automatically verify a claim or mark an action complete.</p><p class="form-error" id="context-error" hidden></p></form>`);
 const requestId=crypto.randomUUID();
 $('#context-form').onsubmit=async e=>{e.preventDefault();const question=$('#context-question').value.trim(),answer=$('#context-answer').value.trim();if((!question&&!answer)||(!questionOnly&&!answer)){$('#context-error').hidden=false;$('#context-error').textContent='Add context, or save a question to answer later.';return}
 const submit=$('#context-form button[type=submit]');submit.disabled=true;
 const note={node:nodeId,author:$('#context-author').value,type:$('#context-type').value.trim()||'Context',question,answer,reference:$('#context-reference').value.trim()};
 try{if(sharedClient){await sharedClient.annotate(note,requestId)}else{contexts.push({...note,id:crypto.randomUUID(),created:new Date().toISOString()});persist()}closeDialog();detail();toast(answer?'Context saved with its source. Confirmation remains separate.':'Question saved. It has not been sent.')}
 catch(error){$('#context-error').hidden=false;$('#context-error').textContent=error.message;submit.disabled=false}
 };
}
function activityDialog(){const from=selected;openDialog(`<div class="dialog-kicker">Add to the story</div><h2 id="dialog-title">Add a moment to the map.</h2><p class="intro">A client visit, a physical check, a conversation, or something else. Keep its people and evidence together.</p><form id="activity-form"><label for="activity-title">What happens?</label><input id="activity-title" required maxlength="100" placeholder="e.g. Inspect the returned equipment"><div class="form-row"><div><label for="activity-actor">Who does it?</label><select id="activity-actor">${personOptions(session||focus||'riley')}</select></div><div><label for="activity-environment">Where does it happen?</label><input id="activity-environment" value="Off-screen" list="environments" maxlength="60"><datalist id="environments"><option value="On-screen"><option value="Off-screen"><option value="Mixed"></datalist></div></div><label>Who else is involved?</label><div class="participants-field">${people.map(p=>`<label><input type="checkbox" name="participant" value="${esc(p.id)}">${esc(p.name)}</label>`).join('')}</div><label for="activity-description">Describe the step</label><textarea id="activity-description" required maxlength="3000" placeholder="What happens, and what is handed to the next person?"></textarea><label for="activity-from">Connect from</label><select id="activity-from"><option value="">No connection yet</option>${Object.values(nodes).filter(n=>n.id!=='verify').map(n=>`<option value="${esc(n.id)}" ${n.id===from?'selected':''}>${esc(n.title)}</option>`).join('')}</select><label for="activity-evidence">Supporting evidence <span class="muted">(optional)</span></label><textarea id="activity-evidence" maxlength="3000" placeholder="What source describes this step? Who said it, and when?"></textarea><button class="primary-action" type="submit">Add to the map ${icon('plus',14)}</button><p class="form-note">Evidence supplied here is attributed context, not independently verified. Without evidence, the step stays unconfirmed.</p><p class="form-error" id="activity-error" hidden></p></form>`);
 $('#activity-form').onsubmit=e=>{e.preventDefault();const title=$('#activity-title').value.trim(),description=$('#activity-description').value.trim();if(!title||!description){$('#activity-error').hidden=false;$('#activity-error').textContent='Add a title and a description.';return}const actor=$('#activity-actor').value,evidence=$('#activity-evidence').value.trim(),id='step-'+crypto.randomUUID(),environment=$('#activity-environment').value.trim()||'Unspecified';const n={id,title,description,short:description.slice(0,60)+(description.length>60?'…':''),actor,participants:[...new Set([actor,...$$('[name=participant]:checked').map(p=>p.value)])],environment,status:evidence?'reported':'pending',time:null,stamp:evidence?'Reported':'Unconfirmed',facts:[['Added by',person(session||actor).name],['Location',environment],['Verification','Not independently verified']],evidence:evidence||'No supporting evidence has been added yet.',note:'A locally added activity. Its position and connection are user-provided, not inferred from the recording.',question:'What confirms this step and its outcome?',from:$('#activity-from').value,custom:true,created:new Date().toISOString()};added.push(n);nodes[id]=n;persist();if(mode==='employee')focus=actor;selected=id;team();draw();closeDialog();toast('Activity added with its participants and evidence status.')};
}
$('#add-activity').onclick=activityDialog;
const videoModal=$('#video-modal'),video=$('#video');let videoFocus=null;
function openVideo(time,title,citation){stopWalk();videoFocus=document.activeElement;videoModal.hidden=false;document.body.style.overflow='hidden';$('#video-title').textContent=title;$('#video-subtitle').textContent=(citation?citation.recording:'Original simulation recording · Riley')+' · '+format(time);$('#video-error').hidden=true;video.onloadedmetadata=()=>video.currentTime=time;const source=citation?.url||'../../simulation/evidence/collection-5fps-20261019/input/5fps/recording.mp4';if(video.getAttribute('src')!==source){video.preload='metadata';video.src=source;video.load()}else if(video.readyState>=1)video.currentTime=time;$('#close-video').focus()}
function closeVideo(){video.pause();videoModal.hidden=true;document.body.style.overflow='';videoFocus?.isConnected&&videoFocus.focus()}
video.onerror=()=>$('#video-error').hidden=false;$('#close-video').onclick=closeVideo;videoModal.onclick=e=>{if(e.target===videoModal)closeVideo()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!dialog.hidden)closeDialog();else if(!videoModal.hidden)closeVideo();else if(!$('#search-results').hidden){$('#search-results').hidden=true;$('#map-query').focus()}else if($('#step-peek').classList.contains('open')){closePeek()}else{toggleHelp(false);dismissMobileSidebar();stopWalk()}}if(e.key==='Tab'){const active=!dialog.hidden?dialog:!videoModal.hidden?videoModal:null;if(!active)return;const elements=[...active.querySelectorAll('button,input,textarea,select,video,a[href]')].filter(e=>!e.disabled&&e.getClientRects().length);const first=elements[0],last=elements.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}});

// Local navigation and discovery. Search reads this map; it is not a simulated AI reply.
let query='',peekOrigin=null;
function openPeek(){peekOrigin=$(`[data-node="${CSS.escape(selected)}"]`);$('#step-peek').inert=false;$('#step-peek').classList.add('open');document.body.classList.add('peek-open')}
function closePeek(restore=true){$('#step-peek').inert=true;$('#step-peek').classList.remove('open');document.body.classList.remove('peek-open');if(restore)peekOrigin?.isConnected&&peekOrigin.focus()}
$('#close-peek').onclick=()=>{stopWalk();closePeek()};
function dismissMobileSidebar(){if(matchMedia('(max-width:850px)').matches)setSidebar(false)}
function setSidebar(open){$('#sidebar').inert=!open;if(matchMedia('(max-width:850px)').matches){document.body.classList.remove('sidebar-collapsed');document.body.classList.toggle('sidebar-mobile-open',open);$('#sidebar-scrim').hidden=!open;$('#open-sidebar').setAttribute('aria-expanded',String(open))}else{document.body.classList.toggle('sidebar-collapsed',!open);$('#open-sidebar').setAttribute('aria-expanded',String(open))}}
$('#open-sidebar').onclick=()=>setSidebar(matchMedia('(max-width:850px)').matches?!document.body.classList.contains('sidebar-mobile-open'):document.body.classList.contains('sidebar-collapsed'));
$('#close-sidebar').onclick=$('#sidebar-scrim').onclick=()=>dismissMobileSidebar();
$('#heading-people').onclick=directoryDialog;
$('#find-map').onclick=()=>{dismissMobileSidebar();$('#map-query').focus()};
$('#map-home').onclick=()=>{query='';$('#map-query').value='';closePeek(false);dismissMobileSidebar();if(mode!=='company')changeMode('company');else{focus=null;team();draw()}window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})};
$('#sources-page').onclick=()=>{dismissMobileSidebar();openDialog(`<div class="dialog-kicker">Source library · 1 recording</div><h2 id="dialog-title">The work, as it happened.</h2><p class="intro">The map is drawn from this recording and attributed context. Other participants do not have their own recordings here.</p><button class="source-recording-row" id="play-source">${face('riley')}<span><b>Riley · Equipment returns</b><small>08:16 · Simulation recording · R41</small></span>${icon('play',20)}</button><p class="form-note">Every recorded step links to a timestamp in this same source.</p>`);$('#play-source').onclick=()=>{closeDialog();openVideo(0,'Riley · Equipment returns')}};
$('#notes-page').onclick=()=>{dismissMobileSidebar();openDialog(`<div class="dialog-kicker">Questions & context</div><h2 id="dialog-title">What the screen can’t tell us.</h2><p class="intro">Keep answers attached to the moment they explain.</p>${contexts.length?contexts.map(c=>`<button class="context-nav-row" data-context-node="${esc(c.node)}"><b>${esc(nodes[c.node]?.title||'Activity')}</b><span>${esc(c.question||c.answer)}</span><small>${esc(person(c.author).name)} · ${c.answer?'Attributed answer':'Unsent question'}</small></button>`).join(''):'<div class="context-empty">No notes yet. Open a step, then choose <b>Ask a question</b> or <b>Add evidence</b>.</div>'}<p class="form-note">These are local notes. Nothing is sent to an employee automatically.</p>`);$$('[data-context-node]').forEach(b=>b.onclick=()=>{const id=b.dataset.contextNode;closeDialog();if(!visibleIds.includes(id)){mode=['review','ask','proof'].includes(id)?'employee':'company';focus=mode==='employee'?defaultPerson:null;$('.switch').classList.toggle('company',mode==='company');$$('[data-mode]').forEach(t=>{t.setAttribute('aria-selected',t.dataset.mode===mode);t.tabIndex=t.dataset.mode===mode?0:-1});$('#map-panel').setAttribute('aria-labelledby',mode+'-tab');team();draw()}select(id)})};
function applySearch(){
 const q=query.toLowerCase().trim(),result=$('#search-results');$('#reset-search').hidden=!q;
 $$('[data-explore]').forEach(b=>b.classList.toggle('active',q===b.dataset.explore));
 $$('[data-node]').forEach(b=>b.classList.remove('search-match','search-muted'));
 if(!q){result.hidden=true;return}
 const hits=visibleIds.filter(id=>{const n=nodes[id];if(q==='off-screen')return n.environment==='Off-screen';if(q==='unconfirmed')return n.status==='pending';return [n.title,n.short,n.description,n.environment,n.status,n.status==='pending'?'unconfirmed':'',...n.participants.map(p=>person(p).name)].join(' ').toLowerCase().includes(q)});
 $$('[data-node]').forEach(b=>b.classList.add(hits.includes(b.dataset.node)?'search-match':'search-muted'));
 result.innerHTML=`<div class="search-heading"><span>${hits.length} ${hits.length===1?'match':'matches'} in this view · Local search</span><button type="button" id="dismiss-results" aria-label="Close search results">×</button></div>${hits.length?hits.map(id=>`<button class="search-result" data-result="${esc(id)}">${face(nodes[id].actor)}<span><b>${esc(nodes[id].title)}</b><small>${esc(person(nodes[id].actor).name)} · ${esc(nodes[id].environment)} · ${nodes[id].status==='pending'?'Unconfirmed':esc(nodes[id].status)}</small></span>${icon('chevron',12)}</button>`).join(''):'<p>No matching steps in this view. Try a person’s name, an activity, or switch to the connected map.</p>'}`;
 result.hidden=false;$('#dismiss-results').onclick=()=>result.hidden=true;
 $$('[data-result]').forEach(b=>b.onclick=()=>{stopWalk();select(b.dataset.result);result.hidden=true});
}
$('#map-search').onsubmit=e=>{e.preventDefault();stopWalk();query=$('#map-query').value;applySearch()};
$('#map-query').oninput=e=>{if(!e.target.value){query='';applySearch()}};
$('#reset-search').onclick=()=>{query='';$('#map-query').value='';applySearch();$('#map-query').focus()};
$$('[data-explore]').forEach(b=>b.onclick=()=>{stopWalk();query=b.dataset.explore;$('#map-query').value=query;if(mode!=='company')changeMode('company');else applySearch()});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.target.closest('input,textarea,select,[contenteditable=true]')&&dialog.hidden&&videoModal.hidden){e.preventDefault();$('#map-query').focus()}});
const mobileSidebar=matchMedia('(max-width:850px)');function syncSidebar(){document.body.classList.remove('sidebar-mobile-open');$('#sidebar-scrim').hidden=true;setSidebar(!mobileSidebar.matches)}mobileSidebar.addEventListener('change',syncSidebar);syncSidebar();
$('#context-count').textContent=contexts.length;
if(evidence){
 const m=evidence.map;document.title=(m.title||m.map_id)+' · AEVN workflow map';
 $('.sidebar-brand small').textContent=m.scope.organization_as_displayed;
 $('.breadcrumb').children[1].textContent=m.scope?.organization_as_displayed||'Company';$('.breadcrumb b').textContent=m.case?.order_reference||m.map_id;
 $('.document-heading h1').textContent=shared?'The work, across your team.':'An order, across the team.';$('.document-heading p').textContent=m.title||m.map_id;
 $('#map-home').innerHTML=icon('network')+(m.scope?.synthetic?' Company process ':' Recorded order ')+'<span class="nav-count">'+esc(m.case?.order_reference||m.map_id)+'</span>';
 $('#sources-page').innerHTML=icon('play')+(m.scope?.synthetic?' Activity datasets ':' Source recordings ')+'<span class="nav-count">'+new Set(Object.values(m.evidence_registry).map(c=>c.source_id||c.recording_id).filter(Boolean)).size+'</span>';
 $('.bottom-note').textContent='Simulated company · 3 recordings · 30 observations · Employee reports remain attributed. Local notes do not revise the source map.';
 $('.preview-label').textContent='Recorded test · '+revision;
 const controls=document.createElement('div');controls.className='map-evidence-controls';
 controls.innerHTML=`<label>Map <select id="dataset-select"><option value="cedar">Cedar · 3 employees</option><option value="returns">Equipment returns · earlier example</option></select></label><label>History <select id="revision-select"><option value="v2" ${revision==='v2'?'selected':''}>Updated · employee report</option><option value="v1" ${revision==='v1'?'selected':''}>Original · recordings</option></select></label><button class="outline-btn" id="map-changes">${icon('clock',14)} What changed?</button>`;
 $('.document-heading').after(controls);
 $('#dataset-select').onchange=e=>location.search=e.target.value==='returns'?'?example=returns':'';
 $('#revision-select').onchange=e=>location.search='?version='+e.target.value;
 $('#map-changes').onclick=()=>{
 const m=evidence.map,update=m.policy_updates?.[0];openDialog(`<div class="dialog-kicker">Map history · ${esc(revision)}</div><h2 id="dialog-title">${update?'A new rule, with its source.':'The original recorded case.'}</h2>${update?`<p class="intro">${esc(m.update_source_registry[update.source_id].verbatim_text)}</p><p>Reported by ${esc(person(update.attributed_actor_id).name)} · Synthetic employee answer</p><div class="facts"><div><span>Effective, as reported</span><b>${esc(update.effective_at)}</b></div><div><span>Reported</span><b>${esc(update.reported_at)}</b></div><div><span>Independent confirmation</span><b>Not supplied</b></div></div><p class="detail-note">The original decision is preserved. Stock, credit and customer consent were not rechecked by this report.</p>`:'<p class="intro">This version contains the three recordings before the later policy report was added.</p>'}<p class="form-note">This is a saved test revision. Automatic background updates are not connected.</p>`);
 };
 $('#sources-page').onclick=()=>{const m=evidence.map;if(m.scope?.synthetic){const sources=[...new Map(Object.values(m.evidence_registry).map(c=>[c.source_id,c])).values()];openDialog(`<div class="dialog-kicker">Source library · ${sources.length} datasets</div><h2 id="dialog-title">Explore the employee activity.</h2><div class="loop-list">${sources.map(c=>`<article><b>${esc(c.source_id)}</b><p>${esc(c.observed_at)}</p><a class="source-link" href="${esc(c.artifact_url)}" target="_blank" rel="noopener">Open activity JSON →</a></article>`).join('')}</div><p class="form-note">These are fictional recording-like datasets. No videos exist and no real personal data is included.</p>`);return}openDialog(`<div class="dialog-kicker">Source library · 3 recordings</div><h2 id="dialog-title">Watch each person’s work.</h2>${m.employees.map(p=>{const c=m.evidence_registry[p.observation_ids[0]];return `<button class="source-recording-row" data-recording="${esc(c.recording_id)}">${face(p.id)}<span><b>${esc(p.display_name)}</b><small>${esc(c.recording_id)} · ${esc(p.displayed_role)}</small></span>${icon('play',18)}</button>`}).join('')}<p class="form-note">1080p, encoded at 5 FPS. Fresh capture averaged about 1 FPS. Maya’s clip has a 3.6-second capture gap. This run did not test sensitive-field masking.</p>`);$$('[data-recording]').forEach(b=>b.onclick=()=>{const id=b.dataset.recording;closeDialog();openVideo(0,id,{recording:id,url:evidenceRoot+'/input/'+id+'/recording.mp4'})})};
 $('.switch').classList.add('company');$$('[data-mode]').forEach(b=>{b.setAttribute('aria-selected',b.dataset.mode===mode);b.tabIndex=b.dataset.mode===mode?0:-1});$('#map-panel').setAttribute('aria-labelledby','company-tab');
}else{
 const link=document.createElement('a');link.href='./';link.className='outline-btn';link.textContent='Open three-employee test';$('.document-heading').after(link);
}
account();team();draw();


if(shared){
 let modelReview=null;
 const applyShared=next=>{
  const priorScale=scale,priorPan={...pan};
  const mapChanged=JSON.stringify(evidence.map)!==JSON.stringify(next.map)||evidenceRoot!==next.source_root;
  shared=next;contexts=next.annotations;$('#context-count').textContent=contexts.length;
  if(mapChanged){
   evidenceRoot=next.source_root;evidence=presentMap(next.map,evidenceRoot);
   people=evidence.people.map(p=>({...p,...people.find(old=>old.id===p.id)}));
   for(const id of Object.keys(nodes))delete nodes[id];Object.assign(nodes,evidence.nodes);
   for(const n of added)nodes[n.id]=n;
   if(focus&&!people.some(p=>p.id===focus))focus=null;
   if(!nodes[selected])selected=Object.keys(nodes)[0];
   $('.document-heading p').textContent=next.map.title||next.map.map_id;
   document.title=(next.map.title||next.map.map_id)+' · AEVN workflow map';
   $('.breadcrumb b').textContent=next.map.case?.order_reference||next.map.map_id;
   $('#map-home .nav-count').textContent=next.map.case?.order_reference||next.map.map_id;
   $('#sources-page .nav-count').textContent=new Set(Object.values(next.map.evidence_registry).map(c=>c.source_id||c.recording_id).filter(Boolean)).size;
   const currentDataset=$('#dataset-select').selectedOptions[0];if(currentDataset?.value===next.map.map_id)currentDataset.textContent=next.map.title||next.map.map_id;
   team();draw();scale=priorScale;pan=priorPan;applyTransform();
  }else detail();
  modelReview?.refresh();
 };
 sharedClient=connectSharedWorkspace(shared,{apply:applyShared,openDialog,toast});
 await mountSimulationReview(shared,{openDialog,toast});
 modelReview=mountModelMapReview(()=>shared,{openDialog,toast});
}
