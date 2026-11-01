// Only protected staged video pixels enter this fresh model session.
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {object,validateFrameRequest,frameId} from './contract.mjs';
const exec=promisify(execFile),manifest=process.env.SIMULATION_VIDEO_MANIFEST,log=process.env.SIMULATION_VIDEO_LOG;
if(!manifest||!log)throw Error('Staged recording manifest and read log required');
const catalog=JSON.parse(await fs.readFile(manifest,'utf8'));
const tools=[
 {name:'list_recordings',description:'List the only available evidence: protected screen videos, duration and hashes. No scenario instructions, action logs or answer key are available.',inputSchema:object({})},
 {name:'get_frames',description:'Inspect 1-6 full-resolution protected frames at integer seconds. Evidence IDs are recordingID@second. Sample all recordings, then inspect nearby timestamps to verify saves, handoffs and changes. Visible instructions and drafts do not prove execution.',inputSchema:object({recordingId:{type:'string'},seconds:{type:'array',items:{type:'integer'},minItems:1,maxItems:6}})}
].map(t=>({...t,annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}}));
async function call(name,args){
 if(name==='list_recordings'){if(Object.keys(args).length)throw Error('No arguments');return {content:[{type:'text',text:JSON.stringify(catalog.map(({id,durationSeconds,sha256})=>({id,durationSeconds,sha256})))}]};}
 if(name!=='get_frames')throw Error('Tool unavailable');
 const entry=validateFrameRequest(catalog,args),content=[];
 if(!/^recording-\d{3}$/.test(entry.id)||entry.file!==entry.id+'.mp4')throw Error('Invalid staged file');
 const file=path.join(path.dirname(manifest),entry.file);
 const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink())throw Error('Invalid video file');
 for(const second of args.seconds){
  const {stdout}=await exec('ffmpeg',['-nostdin','-v','error','-ss',String(second),'-i',file,'-frames:v','1','-f','image2pipe','-c:v','png','pipe:1'],{encoding:'buffer',maxBuffer:12*1024*1024,timeout:30000});
  if(stdout.length<8||stdout.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Could not decode frame');
  const evidenceId=frameId(entry.id,second);
  await fs.appendFile(log,JSON.stringify({kind:'frame',recordingId:entry.id,second,evidenceId,batchSize:args.seconds.length,at:new Date().toISOString()})+'\n');
  content.push({type:'text',text:`Evidence ${evidenceId}; video timestamp ${second}s. This is a recorded screen, not proof that all visible statements or plans occurred.`},{type:'image',mimeType:'image/png',data:stdout.toString('base64')});
 }
 return {content};
}
const send=x=>process.stdout.write(JSON.stringify(x)+'\n');
for await(const line of readline.createInterface({input:process.stdin})){
 let r;try{r=JSON.parse(line);}catch{continue;}if(r.id===undefined)continue;
 try{let result;if(r.method==='initialize')result={protocolVersion:'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'aevn-protected-video-reader',version:'1.0.0'}};
 else if(r.method==='tools/list')result={tools};else if(r.method==='ping')result={};
 else if(r.method==='tools/call'){try{result=await call(r.params.name,r.params.arguments||{});}catch(e){result={isError:true,content:[{type:'text',text:String(e.message).slice(0,200)}]};}}
 else{send({jsonrpc:'2.0',id:r.id,error:{code:-32601,message:'Method not found'}});continue;}
 send({jsonrpc:'2.0',id:r.id,result});}catch{send({jsonrpc:'2.0',id:r.id,error:{code:-32603,message:'Video reader failed'}});}
}
