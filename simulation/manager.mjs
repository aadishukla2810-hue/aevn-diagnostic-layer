// Resource lifecycle only. Hermes/Agent Manager/Paperclip remain the agent and task authorities.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {id,pack as validatePack} from './contracts.mjs';
import {publicError,checkViewerAction} from './errors.mjs';
import {CODEX_OWNER,coordinatorRequest,checkEmployeeRequest} from './codex-access.mjs';
import {recordingFPS,probedFPS} from './workspace/recording-format.mjs';
const exec=promisify(execFile), root=process.env.SIMULATION_ROOT||'/var/lib/aevn-simulation';
const image=process.env.SIMULATION_IMAGE||'aevn-simulation-workspace:v1';
const reserve=8*2**30, label='aevn.simulation', port=Number(process.env.SIMULATION_PORT||8795);
await fs.mkdir(root,{recursive:true,mode:0o700});
const keyFile=path.join(root,'manager.key');
try{await fs.writeFile(keyFile,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
const key=(await fs.readFile(keyFile,'utf8')).trim();
const docker=async(args,timeout=30000)=>(await exec('docker',args,{timeout,maxBuffer:4*1024*1024})).stdout.trim();
const atomic=async(p,obj)=>{await fs.writeFile(p+'.tmp',JSON.stringify(obj,null,2),{mode:0o600});await fs.rename(p+'.tmp',p);};
const dir=r=>path.join(root,'runs',id(r));
const load=async r=>JSON.parse(await fs.readFile(path.join(dir(r),'run.json'),'utf8'));
const save=async r=>atomic(path.join(dir(r.id),'run.json'),r);
const equal=(a,b)=>{const x=Buffer.from(a||''),y=Buffer.from(b||'');return x.length===y.length&&timingSafeEqual(x,y);};
const receipt=async(run,action,detail={})=>fs.appendFile(path.join(dir(run),'receipts.jsonl'),JSON.stringify({at:new Date().toISOString(),action,...detail})+'\n');
async function workEvidence(run,e){
 try {const state=JSON.parse(await fs.readFile(path.join(dir(run.id),'world','state.json'),'utf8'));
  return {committedChanges:state.changes?.[e.id]||0,sentMessages:state.messages.filter(m=>m.from===e.id).length,hasSavedNote:!!state.notes[e.id]};
 }catch(error){if(error.code==='ENOENT')return {committedChanges:0,sentMessages:0,hasSavedNote:false};throw error;}
}
const capacity=async()=>{const s=await fs.statfs(root);const free=s.bavail*s.bsize;if(free<reserve)throw Error('Storage reserve reached: preserve 8 GiB free');return free;};
const owned=async name=>{const d=JSON.parse(await docker(['inspect',name]))[0];if(d.Config.Labels?.[label]!=='true')throw Error('Refusing unrelated container');return d;};
async function stopEmployee(run,e,reason='operator'){
 if(e.status!=='running')return;
 await owned(e.container);await docker(['stop','-t','15',e.container],25000);
 e.status='stopped';e.lease=null;e.codexWorkerKey=null;await save(run);await receipt(run.id,'employee_stopped',{employee:e.id,reason});
}
async function startEmployee(run,e){
 await capacity();
 const active=(await docker(['ps','-q','--filter',`label=${label}=true`,'--filter','label=aevn.kind=desktop'])).split('\n').filter(Boolean);
 if(e.status==='running'){await owned(e.container);return e;}
 if(active.length)throw Error('One active desktop allowed on this VPS; stop the current employee first');
 const container=`aevn-sim-${run.id}-${e.id}`;e.container=container;
 try {await owned(container);await docker(['rm',container]);}catch(error){if(!/no such object/i.test(String(error.message)))throw error;}
 const home=path.join(dir(run.id),'employees',e.id,'home'), recordings=path.join(dir(run.id),'employees',e.id,'recordings');
 for(const p of [home,recordings]){await fs.mkdir(p,{recursive:true,mode:0o700});await fs.chown(p,1000,1000);}
 e.workspaceKey=randomBytes(32).toString('hex');
 e.recordingFPS=recordingFPS(run.recordingFPS??1); // Existing runs retain their original cadence.
 await docker(['run','-d','--name',container,'--label',`${label}=true`,'--label','aevn.kind=desktop','--label',`aevn.run=${run.id}`,'--network',run.network,'--memory','1536m','--memory-swap','1536m','--cpus','0.85','--pids-limit','256','--cap-drop','ALL','--security-opt','no-new-privileges','--read-only','--tmpfs','/tmp:rw,nosuid,size=256m','--shm-size','256m','--mount',`type=bind,src=${home},dst=/home/node`,'--mount',`type=bind,src=${recordings},dst=/recordings`,'-e',`RECORDING_FPS=${e.recordingFPS}`,'-e',`WORKSPACE_TOKEN=${e.workspaceKey}`,'-e',`START_URL=http://world:8080/?key=${e.worldKey}`,image]);
 await owned(container);e.status='running';
 e.expiresAt=Date.now()+run.durationSeconds*1000;e.lease=randomBytes(32).toString('hex');
 if(run.owner===CODEX_OWNER)e.codexWorkerKey=randomBytes(32).toString('hex');
 await save(run);
 for(let n=0;n<60;n++){try{const h=await workspaceRequest(e,'/health');if(h.recording){await receipt(run.id,'employee_started',{employee:e.id});return e;}}catch{}await new Promise(r=>setTimeout(r,500));}
 await stopEmployee(run,e,'startup_failed');throw Error('Desktop or recorder failed to start');
}
async function workspaceRequest(e,route,body){
 const script="const body=JSON.parse(process.argv[1]); const r=await fetch('http://127.0.0.1:7900'+process.argv[2],{method:body===null?'GET':'POST',headers:{Authorization:'Bearer '+process.env.WORKSPACE_TOKEN,'Content-Type':'application/json'},...(body===null?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(65000)});console.log(JSON.stringify({ok:r.ok,body:await r.json()}));";
 const result=JSON.parse(await docker(['exec',e.container,'node','--input-type=module','-e',script,JSON.stringify(body??null),route],70000));
 if(!result.ok)throw Error(result.body.error||'Computer action failed');return result.body;
}
async function recordingManifest(run){
 const result=[];
 for(const e of run.employees){
  const recordings=path.join(dir(run.id),'employees',e.id,'recordings');
  let files=[];try{files=(await fs.readdir(recordings)).filter(f=>/^[0-9TZ-]+-\d{4}\.mkv$/.test(f)).sort();}catch{}
  const segments=[];
  for(const f of files){
   const p=path.join(recordings,f),stat=await fs.lstat(p);if(!stat.isFile()||stat.isSymbolicLink())continue;
   try {const probe=JSON.parse((await exec('ffprobe',['-v','error','-show_format','-show_streams','-of','json',p],{timeout:20000})).stdout);const v=probe.streams.find(s=>s.codec_type==='video');const fps=probedFPS(v);if(v.width!==1920||v.height!==1080||fps!==(e.recordingFPS??run.recordingFPS??1))throw Error('Unexpected recording format');segments.push({file:f,bytes:stat.size,durationSeconds:Number(probe.format.duration),width:v.width,height:v.height,fps});}
   catch{segments.push({file:f,bytes:stat.size,status:'needs_recovery'});}
  }
  const valid=segments.filter(s=>!s.status);let review=null;
  if(valid.length){
   const listing=path.join(recordings,'concat.txt');await fs.writeFile(listing,valid.map(s=>`file '${s.file}'`).join('\n')+'\n');
   const target=path.join(recordings,'review.mp4');
   await exec('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-f','concat','-safe','1','-i',listing,'-c','copy','-movflags','+faststart','-y',target],{timeout:120000});
   review={path:target,bytes:(await fs.stat(target)).size};
  }
  result.push({employeeId:e.id,segments,review});
 }
 await atomic(path.join(dir(run.id),'recordings.json'),result);return result;
}
async function createRun(input){
 const p=validatePack(input.pack), owner=id(input.owner);
 await capacity();
 const runId=p.id+'-'+randomBytes(4).toString('hex');if(runId.length>40)throw Error('Pack id must be at most 31 characters');
 const d=dir(runId);await fs.mkdir(d,{recursive:true,mode:0o700});
 const network=`aevn-sim-${runId}`;
 const employees=p.employees.map(e=>({...e,worldKey:randomBytes(24).toString('hex'),status:'created'}));
 const run={id:runId,owner,company:p.company,durationSeconds:p.durationSeconds,recordingFPS:recordingFPS(process.env.RECORDING_FPS),createdAt:new Date().toISOString(),packSha256:createHash('sha256').update(JSON.stringify(p)).digest('hex'),network,employees,status:'created'};
 await fs.mkdir(path.join(d,'world'),{mode:0o700});await fs.chown(path.join(d,'world'),1000,1000);
 const worldPack={...p,employees};await fs.writeFile(path.join(d,'world','pack.json'),JSON.stringify(worldPack),{mode:0o600});await fs.chown(path.join(d,'world','pack.json'),1000,1000);
 await save(run);
 try {
  await docker(['network','create','--internal','--opt','com.docker.network.bridge.gateway_mode_ipv4=isolated','--label',`${label}=true`,network]);
  await docker(['run','-d','--name',`${network}-world`,'--label',`${label}=true`,'--label','aevn.kind=world','--network',network,'--network-alias','world','--memory','128m','--memory-swap','128m','--cpus','0.15','--pids-limit','64','--cap-drop','ALL','--security-opt','no-new-privileges','--read-only','--tmpfs','/tmp:size=16m','--mount',`type=bind,src=${d}/world,dst=/world`,image,'node','world.mjs']);
  run.status='ready';await save(run);await receipt(runId,'run_created',{owner,employees:employees.map(e=>e.id),packSha256:run.packSha256});
 }catch(error){run.status='failed';await save(run);throw error;}
 return publicRun(run);
}
function publicRun(run){return {id:run.id,owner:run.owner,company:run.company,status:run.status,recordingFPS:run.recordingFPS??1,packSha256:run.packSha256,employees:run.employees.map(({id,name,role,status,workEvidence})=>({id,name,role,status,...(workEvidence?{workEvidence}:{})}))};}
async function dispatch(input,auth){
 let coordinator=false;
 try {coordinator=equal(auth,(await fs.readFile(process.env.SIMULATION_CODEX_KEY_FILE||'/var/lib/aevn-codex/runner.key','utf8')).trim());}catch{}
 if(coordinator)input=coordinatorRequest(input);
 const admin=equal(auth,key)||coordinator;
 if(input.action==='health'){if(!admin)throw Error('Unauthorized');return {ok:true,freeGiB:Math.round(await capacity()/2**30*100)/100,maxActiveDesktops:1};}
 if(input.action==='create'){if(!admin)throw Error('Unauthorized');return createRun(input);}
 const run=await load(input.runId);const e=run.employees.find(e=>e.id===input.employeeId);
 if(!admin){
  if(e?.codexWorkerKey&&equal(auth,e.codexWorkerKey))checkEmployeeRequest(input,run,e);
  else {if(!e||e.status!=='running'||!equal(auth,e.lease)||Date.now()>e.expiresAt)throw Error('Unauthorized or expired employee lease');checkViewerAction(input);}
 }
 if(admin&&input.owner!==run.owner)throw Error('Run owner mismatch');
 if(input.action==='status'){
  if(coordinator)for(const emp of run.employees)emp.workEvidence=await workEvidence(run,emp);
  return publicRun(run);
 }
 if(input.action==='start'){
  if(!e||run.status!=='ready')throw Error('Unknown employee or run closed');await startEmployee(run,e);
  return {runId:run.id,employeeId:e.id,lease:e.lease,...(coordinator?{workerToken:e.codexWorkerKey,workEvidence:await workEvidence(run,e)}:{}),expiresAt:e.expiresAt,endpoint:`http://127.0.0.1:${port}`,instructions:e.instructions,viewer:`http://127.0.0.1:${port}/viewer#${run.id}/${e.id}/${e.lease}`};
 }
 if(input.action==='stop'){if(!e)throw Error('Unknown employee');await stopEmployee(run,e);return publicRun(run);}
 if(input.action==='finish'){
  for(const emp of run.employees)await stopEmployee(run,emp,'run_finished');
  await owned(`${run.network}-world`);await docker(['stop','-t','5',`${run.network}-world`]);
  run.status='finished';await save(run);const recordings=await recordingManifest(run);await receipt(run.id,'run_finished');return {...publicRun(run),recordings};
 }
 if(input.action==='computer'){
  if(!e||e.status!=='running')throw Error('Employee is not active');
  if(Date.now()>e.expiresAt)throw Error('Employee time budget reached');
  await capacity();
  return workspaceRequest(e,'/action',input.command);
 }
 throw Error('Unsupported manager action');
}
let serial=Promise.resolve();
function enqueue(input,auth){const next=serial.then(()=>dispatch(input,auth));serial=next.catch(()=>{});return next;}
http.createServer(async(req,res)=>{
 if(req.method==='GET'&&req.url==='/viewer'){
  res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  return res.end(`<!doctype html><title>AEVN simulation desktop</title><style>body{margin:0;background:#111;color:#eee;font:16px system-ui}header{padding:14px}img{width:100%;display:block}</style><header>Live employee desktop · 1 FPS preview · read only <span id=status></span></header><img id=screen><script>const [runId,employeeId,token]=location.hash.slice(1).split('/');history.replaceState(null,'','/viewer');async function tick(){try{const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'computer',runId,employeeId,command:{action:'observe'}})});const d=await r.json();if(!r.ok)throw Error(d.error);document.querySelector('#screen').src='data:image/png;base64,'+d.png;document.querySelector('#status').textContent='';setTimeout(tick,1000);}catch(e){document.querySelector('#status').textContent=e.message;}}tick();</script>`);
 }
 if(req.method!=='POST'||req.url!=='/api'){res.writeHead(404);return res.end();}
 try{
  let body='';for await(const c of req){body+=c;if(body.length>4*1024*1024)throw Error('Request too large');}
  const result=await enqueue(JSON.parse(body),(req.headers.authorization||'').replace(/^Bearer /,''));
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(result));
 }catch(e){res.writeHead(/Unauthorized|owner mismatch|read only/.test(e.message)?403:400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:publicError(e)}));}
}).listen(port,'127.0.0.1');
// Safety janitor, not an alternative task scheduler. No automatic recording deletion.
setInterval(()=>{
 const next=serial.then(async()=>{
  let entries=[];try{entries=await fs.readdir(path.join(root,'runs'));}catch{}
  let low=false;try{await capacity();}catch{low=true;}
  for(const name of entries){const run=await load(name);for(const e of run.employees){if(e.status!=='running')continue;
   let dead=false;try{dead=!(await owned(e.container)).State.Running;}catch{dead=true;}
   if(dead){e.status='interrupted';e.lease=null;await save(run);await receipt(run.id,'employee_interrupted',{employee:e.id});}
   else if(low||Date.now()>e.expiresAt)await stopEmployee(run,e,low?'storage_reserve':'time_limit');
  }}
 });serial=next.catch(e=>console.error('Janitor:',publicError(e)));
},5000).unref();
