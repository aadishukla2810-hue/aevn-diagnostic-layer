import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createDetector} from './rules.mjs';
import {createPagePrivacy} from './page.mjs';
import {createMaskTracker,geometryFingerprint} from './shared/masking.js';
import {isSensitiveField} from './shared/signals.js';
import {createPixelWorker} from './pixel-worker.mjs';
const exec=promisify(execFile);
const manifest=JSON.parse(await fs.readFile(new URL('./rules.json',import.meta.url),'utf8'));
const detector=createDetector(manifest);
let lastOCR=null;
let lastTiles=new Map(); // Geometry only, keyed by exact already-DOM-masked pixels.
export function reusableOCR(previous,key){return previous?.key===key?previous.masks:null;}
const setup=`(()=>{const FIELD_RULES=${JSON.stringify(manifest.fieldRules)}.map(r=>({...r,pattern:new RegExp(r.pattern,'i')}));const sensitiveAutocomplete=/^(?:cc-|one-time-code|current-password|new-password|username|email|tel(?:-|$))/i;const isSensitiveField=${isSensitiveField.toString()};const geometryFingerprint=${geometryFingerprint.toString()};const createMaskTracker=${createMaskTracker.toString()};const createDetector=${createDetector.toString()};globalThis.__aevnProbe=(${createPagePrivacy.toString()})(createMaskTracker,isSensitiveField,createDetector,${JSON.stringify(manifest)});})()`;
export function sameGeometry(a,b){return JSON.stringify([a.rects,a.metrics,a.position,a.location,a.chrome,a.visibility,a.focus,a.incomplete])===JSON.stringify([b.rects,b.metrics,b.position,b.location,b.chrome,b.visibility,b.focus,b.incomplete]);}
export function screenMasks(probe){
 const [sx,sy,ow,oh,iw,ih,dpr,scale]=probe.metrics;
 if(!probe.metrics.every(Number.isFinite)||dpr!==1||scale!==1||ow<iw||oh<ih||iw<100||ih<100)throw Error('Unsupported viewport');
 const ox=sx+(ow-iw)/2,oy=sy+oh-ih;
 const masks=probe.rects.map(r=>({rule:r.rule,box:[r.box[0]+ox,r.box[1]+oy,r.box[2],r.box[3]]}));
 // This image has a fixed Chromium chrome layout at scale 1. Keep ordinary
 // tabs visible; protect a header row only when its metadata contains secrets.
 if(probe.chrome?.title)masks.push({rule:'browser-title',box:[sx,sy,ow,45]});
 if(probe.chrome?.url)masks.push({rule:'browser-address',box:[sx,sy+40,ow,50]});
 return masks;
}
const pixelWorker=createPixelWorker();
const pixels=request=>pixelWorker.request(request);
export function closeCapture(){pixelWorker.close();lastOCR=null;lastTiles=new Map();}
export function ocrMasks(words){
 const groups=new Map();for(const w of words){const key=w.line.join(':');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(w);}
 const masks=[];
 for(const group of groups.values()){
  let text='',spans=[];for(const w of group){if(text)text+=' ';spans.push({...w,start:text.length,end:text.length+w.text.length});text+=w.text;}
  for(const m of detector.matches(text))for(const w of spans)if(w.end>m.start&&w.start<m.end)masks.push({rule:m.rule,box:[w.box[0]-3,w.box[1]-3,w.box[2]+6,w.box[3]+6]});
 }
 return masks;
}
// Cache only mask geometry for byte-identical, position-qualified tiles.
export function resolveTiles(tiles,previous=new Map()){
 if(!Array.isArray(tiles)||!tiles.length)throw Error('Missing OCR regions');
 const masks=[],cache=new Map(),degraded=[];let reused=0;
 for(const tile of tiles){
  let found;
  if(tile.error){found=[{rule:'ocr-region-unavailable',box:tile.box}];degraded.push({box:tile.box,reason:tile.error});}
  else if(tile.reused){found=previous.get(tile.key);if(!found)throw Error('Unknown OCR cache key');reused++;}
  else found=ocrMasks(tile.words);
  masks.push(...found);if(!tile.error)cache.set(tile.key,found);
 }
 return {masks,cache,degraded,reused};
}
// One persistent CDP connection per capture pins all operations to one tab.
async function connection(){
 const tabs=await(await fetch('http://127.0.0.1:9222/json',{signal:AbortSignal.timeout(3000)})).json();
 const pages=tabs.filter(t=>t.type==='page');if(!pages.length)throw Error('No page');
 // Select by document visibility, not tab enumeration order.
 for(const page of pages){
  const ws=new WebSocket(page.webSocketDebuggerUrl);let seq=0;const pending=new Map();
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>{ws.close();reject(Error('Browser timeout'));},3000);ws.onopen=()=>{clearTimeout(t);resolve();};ws.onerror=()=>{clearTimeout(t);reject(Error('Browser unavailable'));};});
  ws.onmessage=e=>{const d=JSON.parse(e.data),p=pending.get(d.id);if(p){clearTimeout(p.timer);pending.delete(d.id);d.error?p.reject(Error('Browser protocol failed')):p.resolve(d.result);}};
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('Browser operation timeout'));},3500);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
  const close=()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Browser closed'));}pending.clear();ws.close();};
  try{const v=await call('Runtime.evaluate',{expression:'document.visibilityState',returnByValue:true});if(v.result?.value!=='visible'){close();continue;}
   const tree=await call('Page.getFrameTree');const world=await call('Page.createIsolatedWorld',{frameId:tree.frameTree.frame.id,worldName:'AEVN capture privacy'});
   const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,contextId:world.executionContextId,returnByValue:true});if(r.exceptionDetails)throw Error('Privacy probe failed');return r.result?.value;};
   await evaluate(`if(!globalThis.__aevnProbe){${setup}}`);
   return {evaluate,close};
  }catch(e){close();throw e;}
 }
 throw Error('No visible browser page');
}
export async function protectedFrame(){
 const started=Date.now();let browser,phase='browser_connection';
 try{
  browser=await connection();
  for(let attempt=0;attempt<3;attempt++){
   phase='page_inspection';const before=await browser.evaluate('__aevnProbe()');
   if(!before||before.incomplete||before.visibility!=='visible')throw Error('Incomplete page inspection');
   phase='viewport_validation';const masks=screenMasks(before);
   phase='active_window';const active=(await exec('xdotool',['getactivewindow'])).stdout.trim();const windowClass=(await exec('xprop',['-id',active,'WM_CLASS'])).stdout;if(!/chromium/i.test(windowClass))throw Error('Unsupported foreground app');
   phase='pixel_capture';let captured;const capturedAt=new Date().toISOString();try{captured=await pixels({mode:'capture'});}catch(error){if(attempt<2)continue;throw error;}
   phase='page_reinspection';const after=await browser.evaluate('__aevnProbe()');
   if((await exec('xdotool',['getactivewindow'])).stdout.trim()!==active){phase='active_window_changed';continue;}
   if(!sameGeometry(before,after)){phase='geometry_changed';continue;}
   phase='pixel_processing';const checked=masks.length?await pixels({mode:'mask',png:captured.png,rects:masks.map(m=>m.box)}):captured;
   const key=createHash('sha256').update(Buffer.from(checked.png,'base64')).digest('hex');
   let extra=reusableOCR(lastOCR,key);const ocrReused=extra!==null;
   let degraded=[],tileReused=0;
   if(!ocrReused){
    const read=await pixels({mode:'ocr',png:checked.png,cachedTileKeys:[...lastTiles.keys()]});
    const resolved=resolveTiles(read.tiles,lastTiles);extra=resolved.masks;lastTiles=resolved.cache;
    degraded=resolved.degraded;tileReused=resolved.reused;
    // Never reuse a degraded result forever on an unchanged screen.
    lastOCR=degraded.length?null:{key,masks:extra};
   }
   const final=extra.length?await pixels({mode:'mask',png:checked.png,rects:extra.map(m=>m.box)}):checked;
   return {png:final.png,text:JSON.stringify(after.text),audit:{status:'protected',captureBackend:'persistent-xcb-memory',capturedAt,rules:[...new Set([...masks,...extra].map(m=>m.rule))],ocrReused,tileReused,degradedRegions:degraded,maskCount:masks.length+extra.length,masks:[...masks,...extra],elapsedMs:Date.now()-started,frameSha256:createHash('sha256').update(Buffer.from(final.png,'base64')).digest('hex')}};
  }
  throw Error('Page geometry changed during capture');
 }catch(error){
  const safe=await pixels({mode:'placeholder'});
  return {png:safe.png,text:JSON.stringify({note:'Capture protection unavailable. No unverified screen content was returned.'}),audit:{status:'unavailable',reason:phase,failureKind:error?.code==='ETIMEDOUT'?'operation_timeout':error?.code==='ERR_CHILD_PROCESS_STDIO_MAXBUFFER'?'buffer_limit':'operation_failed',elapsedMs:Date.now()-started}};
 }finally{browser?.close();}
}
