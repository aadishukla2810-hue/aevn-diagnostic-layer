import http from 'node:http';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import {timingSafeEqual} from 'node:crypto';
import {focusedEditable} from './visible.mjs';
import {protectedFrame,closeCapture} from './privacy/capture.mjs';
import {recordingFPS,captureTiming,encoderArguments} from './recording-format.mjs';
const fps=recordingFPS(process.env.RECORDING_FPS), intervalMs=1000/fps;
const exec = promisify(execFile), children = [];
const token = process.env.WORKSPACE_TOKEN;
if (!token || token.length < 32) throw Error('Missing workspace credential');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const launch = (name, args) => { const p=spawn(name,args,{stdio:['ignore','ignore','inherit']}); children.push(p); return p; };
await fs.mkdir('/home/node/profile',{recursive:true});
await fs.mkdir('/recordings',{recursive:true});
launch('Xvfb',[':99','-screen','0','1920x1080x24','-nolisten','tcp','-ac']);
await sleep(700);
launch('openbox',[]);
launch('chromium',['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check','--password-store=basic','--window-size=1920,1080','--start-maximized','--user-data-dir=/home/node/profile','--remote-debugging-address=127.0.0.1','--remote-debugging-port=9222',process.env.START_URL]);
await sleep(1500);
// Do not start a session with browser-startup placeholders. Tools become ready
// only after the first verified capture; later failures preserve the timeline.
let startupFrame=null;
const startupDeadline=Date.now()+30000;
while(Date.now()<startupDeadline){const f=await protectedFrame();if(f.audit.status==='protected'){startupFrame=f;break;}console.error('Protected startup retry:',f.audit.reason);await sleep(500);}
if(!startupFrame){closeCapture();throw Error('Privacy capture failed startup verification');}
const prefix = new Date().toISOString().replace(/[:.]/g,'-');
// Only already-protected PNGs enter the encoder. There is no raw recording file.
const recorder = spawn('ffmpeg',encoderArguments(`/recordings/${prefix}-%04d.mkv`,fps),{stdio:['pipe','ignore','inherit']});
children.push(recorder);
recorder.stdin.on('error',()=>{});
let latestFrame=null,captureTask=null,frameNumber=0,previousAcquiredAt=null;
async function capture(){
 const frame=startupFrame||await protectedFrame();startupFrame=null;latestFrame=frame;
 if(!stopped){
  await new Promise((resolve,reject)=>recorder.stdin.write(Buffer.from(frame.png,'base64'),e=>e?reject(e):resolve()));
  const completedAt=Date.now();
  await fs.appendFile('/recordings/privacy.jsonl',JSON.stringify({frame:++frameNumber,at:new Date(completedAt).toISOString(),...frame.audit,...captureTiming(previousAcquiredAt,frame.audit,completedAt,fps)})+'\n');
  if(frame.audit.capturedAt)previousAcquiredAt=frame.audit.capturedAt;
 }
 return frame;
}
function nextCapture(){
 if(!captureTask)captureTask=capture().finally(()=>{captureTask=null;});return captureTask;
}
async function captureLoop(){
 while(!stopped){const started=Date.now();try{await nextCapture();}catch{console.error('Protected capture unavailable');await stop();break;}await sleep(Math.max(1,intervalMs-(Date.now()-started)));}
}
let stopped = false, sequence = 0, queue = Promise.resolve();
const audit = async (action,details={}) => fs.appendFile('/recordings/actions.jsonl',JSON.stringify({at:new Date().toISOString(),sequence:++sequence,action,...details})+'\n');
recorder.on('exit',code => { if(!stopped) { console.error('Recorder exited',code); process.exitCode=1; server.close(); for(const p of children) p.kill('SIGTERM'); } });
async function cdp(method, params={}) {
  const tabs=await (await fetch('http://127.0.0.1:9222/json')).json();
  const tab=tabs.find(t=>t.type==='page'); if(!tab) throw Error('No browser tab');
  return new Promise((resolve,reject)=>{
    const ws=new WebSocket(tab.webSocketDebuggerUrl), timer=setTimeout(()=>{ws.close();reject(Error('Browser timeout'));},5000);
    ws.onopen=()=>ws.send(JSON.stringify({id:1,method,params}));
    ws.onmessage=e=>{const d=JSON.parse(e.data);if(d.id===1){clearTimeout(timer);ws.close();d.error?reject(Error(d.error.message)):resolve(d.result);}};
    ws.onerror=()=>{clearTimeout(timer);reject(Error('Browser unavailable'));};
  });
}
const boundedInt=(n,min,max)=>{if(!Number.isInteger(n)||n<min||n>max)throw Error('Coordinate out of bounds');return n;};
async function action(a) {
  if(stopped)throw Error('Workspace stopped');
  if(a.action==='observe') {
    // Observations and viewer snapshots use the same protected result as video.
    // Await the next completed capture; never serve a raw or stale screenshot.
    const frame=await nextCapture();
    return {width:1920,height:1080,png:frame.png,text:frame.text,privacy:frame.audit.status};
  }
  if(a.action==='click')await exec('xdotool',['mousemove','--sync',String(boundedInt(a.x,0,1919)),String(boundedInt(a.y,0,1079)),'click',a.button==='right'?'3':'1']);
  else if(a.action==='type') {if(typeof a.text!=='string'||a.text.length>12000)throw Error('Invalid text');
    const focus=await cdp('Runtime.evaluate',{expression:`(${focusedEditable.toString()})()`,returnByValue:true});
    if(focus.result?.value!==true)throw Error('No visible editable field is focused. Observe, scroll if necessary, and click the actual input before typing.');
    await exec('xdotool',['type','--clearmodifiers','--delay','3','--',a.text],{timeout:60000});}
  else if(a.action==='key') {if(!/^(?:(?:ctrl|alt|shift)\+){0,3}(?:[a-zA-Z0-9]|Return|Tab|Escape|BackSpace|Delete|Home|End|Left|Right|Up|Down|Page_Up|Page_Down|F[1-9]|F1[0-2])$/.test(a.key||''))throw Error('Invalid key');await exec('xdotool',['key','--clearmodifiers',a.key]);}
  else if(a.action==='scroll') {const steps=boundedInt(a.steps??3,1,20);await exec('xdotool',['click','--repeat',String(steps),'--delay','90',a.direction==='up'?'4':'5']);}
  else if(a.action==='navigate') {const u=new URL(a.url);if(u.origin!==new URL(process.env.START_URL).origin)throw Error('Only this simulation world is permitted');await exec('xdotool',['key','ctrl+l']);await exec('xdotool',['type','--clearmodifiers','--',u.href]);await exec('xdotool',['key','Return']);}
  else throw Error('Unsupported action');
  await audit(a.action,{...(a.action==='type'?{characters:a.text.length}:{}),...(a.action==='click'?{x:a.x,y:a.y}:{})});
  await sleep(300);return {ok:true,sequence};
}
const server=http.createServer(async(req,res)=>{
  const supplied=Buffer.from((req.headers.authorization||'').replace(/^Bearer /,'')),expected=Buffer.from(token);
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){res.writeHead(401);return res.end();}
  try {
    if(req.url==='/health'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({ok:!stopped,recording:recorder.exitCode===null&&latestFrame?.audit.status==='protected',width:1920,height:1080,fps,targetCaptureFps:fps,lastCaptureElapsedMs:latestFrame?.audit.elapsedMs??null,privacy:latestFrame?.audit.status||'initializing'}));}
    if(req.method!=='POST'||req.url!=='/action'){res.writeHead(404);return res.end();}
    let body='';for await(const c of req){body+=c;if(body.length>40000)throw Error('Request too large');}
    const request=JSON.parse(body);const next=queue.then(()=>action(request));queue=next.catch(()=>{});
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify(await next));
  }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.cmd||e.stdout!==undefined||e.stderr!==undefined?'Computer operation failed; inspect the current screen before retrying.':String(e.message).slice(0,300)}));}
});
server.listen(7900,'0.0.0.0');
captureLoop();
async function stop(){if(stopped)return;stopped=true;if(captureTask)await Promise.race([captureTask.catch(()=>{}),sleep(7000)]);recorder.stdin.end();await Promise.race([new Promise(r=>recorder.once('exit',r)),sleep(5000)]);await audit('recording_stopped');server.close();closeCapture();for(const p of children)if(p!==recorder)p.kill('SIGTERM');process.exit(0);}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
