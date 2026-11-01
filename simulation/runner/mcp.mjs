// Small stdio MCP adapter. It transports tools; Codex owns every model loop.
import readline from 'node:readline';
import fs from 'node:fs/promises';
import {managerRequest,runCodex} from './runtime.mjs';
import {employeeCompleted} from './evidence.mjs';
const role=process.argv[2];
if(!['coordinator','employee'].includes(role))throw Error('Unknown MCP role');
const employee=role==='employee',jobLog=process.env.SIMULATION_JOB_LOG;
const schema=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const str={type:'string'},num={type:'integer'};
const tools=employee?[
 {name:'observe',description:'See your assigned desktop and its browser accessibility text.',inputSchema:schema({})},
 {name:'click',description:'Click a location observed on your desktop.',inputSchema:schema({x:num,y:num})},
 {name:'type',description:'Type into the focused control. Use only fictional scenario data.',inputSchema:schema({text:str})},
 {name:'key',description:'Press a key, for example ctrl+a, Return, Tab or Page_Down.',inputSchema:schema({key:str})},
 {name:'scroll',description:'Scroll your assigned desktop.',inputSchema:schema({direction:{enum:['up','down'],type:'string'},steps:num})},
 {name:'navigate',description:'Navigate inside this simulation world only.',inputSchema:schema({url:str})}
]:[
 {name:'health',description:'Check isolated desktop capacity.',inputSchema:schema({})},
 {name:'create_run',description:'Create a fictional company from an execution pack. Never submit an answer key or real personal data.',inputSchema:schema({pack:{type:'object'}})},
 {name:'run_employee',description:'Spawn a fresh Codex employee session, give it only its assigned instructions and computer, wait for its result, then stop its recording. One employee at a time. Returns evidence counts. This may take several minutes.',inputSchema:schema({runId:str,employeeId:str})},
 {name:'run_status',description:'Check your simulation run.',inputSchema:schema({runId:str})},
 {name:'finish_run',description:'Finalize preserved recording segments into review videos. Always call after employee work, including failed attempts.',inputSchema:schema({runId:str})}
];
for(const tool of tools)tool.annotations={readOnlyHint:['health','run_status','observe'].includes(tool.name),destructiveHint:false,openWorldHint:false};
let busy=false,observations=0,actions=0;
async function log(value){if(jobLog)await fs.appendFile(jobLog,JSON.stringify({at:new Date().toISOString(),role,...value})+'\n',{mode:0o600});}
async function call(name,args={}){
 const definition=tools.find(t=>t.name===name);if(!definition)throw Error('Tool unavailable for this role');
 if(!args||Array.isArray(args)||typeof args!=='object'||Object.keys(args).some(k=>!Object.hasOwn(definition.inputSchema.properties,k)))throw Error('Unexpected tool argument');
 if(employee){
  const runId=process.env.SIMULATION_RUN_ID,employeeId=process.env.SIMULATION_EMPLOYEE_ID;
  const result=await managerRequest({action:'computer',runId,employeeId,command:{action:name,...args}},process.env.SIMULATION_WORKER_TOKEN);
  if(name==='observe')observations++;else actions++;
  await log({kind:'computer_receipt',runId,employeeId,action:name,observations,actions});
  if(result.png)return {content:[{type:'image',data:result.png,mimeType:'image/png'},{type:'text',text:result.text||'Desktop screenshot; no accessibility text available.'}]};
  return result;
 }
 if(name==='health')return managerRequest({action:'health'});
 if(name==='create_run'){
  const run=await managerRequest({action:'create',pack:args.pack});await log({kind:'run_created',runId:run.id});return run;
 }
 if(name==='run_status')return managerRequest({action:'status',runId:args.runId});
 if(name==='finish_run'){
  const result=await managerRequest({action:'finish',runId:args.runId});await log({kind:'run_finished',runId:args.runId});return {...result,privacy:'Linux DOM/OCR capture protection; native Mac parity is not established. Synthetic data only.'};
 }
 if(busy)throw Error('An employee is already running');busy=true;
 let started=false;
 try{
  const workspace=await managerRequest({action:'start',runId:args.runId,employeeId:args.employeeId});started=true;
  await log({kind:'employee_started',runId:args.runId,employeeId:args.employeeId});
  const prompt=`You are a simulated employee. Complete only the following assignment using your computer tools. Observe first; click and type through the UI. Only click controls visible in the screenshot. Scroll to reach notes/inbox when offscreen. A successful click or typing call does not prove anything was saved. After Send/Save, observe again and verify the submitted message/note is actually displayed; if not, correct the missed interaction. Never modify application state through code. Do not guess what other employees know. Read received messages and your visible documents. Use only fictional data. Each fixture role must leave a saved note or handoff. If blocked, report it honestly. Return a concise factual summary of completed actions and unresolved items.\n\n${workspace.instructions}`;
  const result=await runCodex({role:'employee',prompt,timeoutMs:Math.max(1000,workspace.expiresAt-Date.now()),extra:{
   SIMULATION_WORKER_TOKEN:workspace.workerToken,SIMULATION_RUN_ID:args.runId,SIMULATION_EMPLOYEE_ID:args.employeeId,
   ...(jobLog?{SIMULATION_JOB_LOG:jobLog}:{})
  }});
  const receipts=jobLog?(await fs.readFile(jobLog,'utf8')).trim().split('\n').filter(Boolean).map(s=>JSON.parse(s)).filter(r=>r.kind==='computer_receipt'&&r.runId===args.runId&&r.employeeId===args.employeeId):[];
  const observed=receipts.filter(r=>r.action==='observe').length,acted=receipts.length-observed;
  const current=await managerRequest({action:'status',runId:args.runId});
  const evidence=current.employees.find(e=>e.id===args.employeeId)?.workEvidence;
  const completed=employeeCompleted({...result,observed,acted,before:workspace.workEvidence,after:evidence});
  await log({kind:'employee_finished',runId:args.runId,employeeId:args.employeeId,completed,exitCode:result.exitCode,threadId:result.threadId,usage:result.usage,observations:observed,actions:acted,evidence,summary:result.summary});
  return {status:completed?'completed':'incomplete',employeeId:args.employeeId,threadId:result.threadId,summary:result.summary||'Employee did not produce a result.',timedOut:result.timedOut,observations:observed,actions:acted,evidence,...(!completed?{reason:'No confirmed new saved work, or the employee process failed. Do not report this as completed.'}:{})};
 }finally{
  try{if(started)await managerRequest({action:'stop',runId:args.runId,employeeId:args.employeeId});}finally{busy=false;}
 }
}
const send=value=>process.stdout.write(JSON.stringify(value)+'\n');
const lines=readline.createInterface({input:process.stdin});
lines.on('line',async line=>{
 let request;try{request=JSON.parse(line);}catch{return;}
 if(request.id===undefined)return;
 try{
  let result;
  if(request.method==='initialize')result={protocolVersion:'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'aevn-standalone-simulation',version:'1.0.0'},instructions:employee?'Use only your assigned computer. Observe before acting; verify saved work. Synthetic data only.':'Coordinate fictional simulations with fresh Codex employees. One desktop at a time. Always finalize recordings. No Command Center, Hermes, or answer-key access.'};
  else if(request.method==='tools/list')result={tools};
  else if(request.method==='ping')result={};
  else if(request.method==='tools/call'){
   try{const value=await call(request.params.name,request.params.arguments);result=value?.content?value:{content:[{type:'text',text:JSON.stringify(value)}]};}
   catch(error){result={isError:true,content:[{type:'text',text:String(error.message).slice(0,400)}]};}
  }else{send({jsonrpc:'2.0',id:request.id,error:{code:-32601,message:'Method not found'}});return;}
  send({jsonrpc:'2.0',id:request.id,result});
 }catch{send({jsonrpc:'2.0',id:request.id,error:{code:-32603,message:'Simulation adapter error'}});}
});
