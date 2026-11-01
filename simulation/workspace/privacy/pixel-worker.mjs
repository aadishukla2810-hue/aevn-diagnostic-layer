import {spawn} from 'node:child_process';

// Single in-flight request. A failed/timed-out worker is destroyed; the next
// request starts a new one and cannot consume a late response from the old one.
export function createPixelWorker({file=new URL('./frame.py',import.meta.url),timeoutMs=10000}={}){
 let child=null,pending=null,buffer='';
 function stop(){const p=child;child=null;buffer='';if(p)p.kill('SIGKILL');if(pending){clearTimeout(pending.timer);pending.reject(Error('Pixel worker unavailable'));pending=null}}
 function start(){
  const p=spawn('python3',[file instanceof URL?file.pathname:file],{stdio:['pipe','pipe','ignore'],env:{...process.env,OMP_THREAD_LIMIT:'1',OMP_NUM_THREADS:'1'}});child=p;
  p.on('error',()=>{if(child===p)stop()});p.on('exit',()=>{if(child===p)stop()});
  p.stdin.on('error',()=>{if(child===p)stop()});
  p.stdout.on('data',chunk=>{
   if(child!==p)return;buffer+=chunk;
   if(buffer.length>20e6)return stop();
   const end=buffer.indexOf('\n');if(end<0)return;
   const line=buffer.slice(0,end);buffer=buffer.slice(end+1);
   if(!pending||buffer.length)return stop();
   try{const value=JSON.parse(line);if(value.error)throw Error();const q=pending;pending=null;clearTimeout(q.timer);q.resolve(value)}catch{stop()}
  });
 }
 function request(payload){
  if(pending)return Promise.reject(Error('Pixel worker busy'));
  if(!child)start();
  return new Promise((resolve,reject)=>{
   pending={resolve,reject,timer:setTimeout(stop,payload.mode==='ocr'?Math.max(timeoutMs,28000):timeoutMs)};
   child.stdin.write(JSON.stringify(payload)+'\n');
  });
 }
 return {request,close:stop};
}
