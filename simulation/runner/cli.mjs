#!/usr/bin/env node
// Operator entrypoint, not a second agent harness: only Codex executes agents.
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pack as validatePack,id} from '../contracts.mjs';
import {runCodex,managerRequest,here,model} from './runtime.mjs';
const exec=promisify(execFile),root='/var/lib/aevn-simulation/codex-jobs';
let command=process.argv[2];const arg=process.argv[3];
const save=async(p,value)=>{await fs.writeFile(p+'.tmp',JSON.stringify(value,null,2),{mode:0o600});await fs.rename(p+'.tmp',p);};
async function stdin(){let s='';for await(const c of process.stdin){s+=c;if(s.length>2*1024*1024)throw Error('Input too large');}return s;}
async function main(){
 let prepared;
 if(command==='run-created'){
  const creator=path.join(root,id(arg));
  const previous=JSON.parse(await fs.readFile(path.join(creator,'status.json'),'utf8'));
  if(previous.kind!=='create'||previous.status!=='completed')throw Error('Creator job is not complete');
  prepared={kind:'run',pack:JSON.parse(await fs.readFile(path.join(creator,'execution.json'),'utf8'))};command='submit';
 }
 if(command==='submit'){
  const input=prepared||JSON.parse(await stdin());if(!['run','create'].includes(input.kind))throw Error('Use run or create');
  if(input.kind==='run')input.pack=validatePack(input.pack);
  else if(typeof input.brief!=='string'||!input.brief.trim()||input.brief.length>30000)throw Error('Missing creator brief');
  const jobId='job-'+Date.now()+'-'+randomBytes(3).toString('hex'),dir=path.join(root,jobId);
  await fs.mkdir(dir,{recursive:true,mode:0o700});await save(path.join(dir,'input.json'),input);
  await save(path.join(dir,'status.json'),{jobId,kind:input.kind,status:'queued',model});
  await exec('systemd-run',['--unit=aevn-sim-'+jobId,'--property=TimeoutStopSec=25','--property=KillMode=mixed',
   '--property=WorkingDirectory=/opt/aevn-simulation','node',path.join(here,'cli.mjs'),'execute',jobId]);
  console.log(JSON.stringify({jobId,status:'queued',kind:input.kind}));return;
 }
 if(command==='status'){
  const state=JSON.parse(await fs.readFile(path.join(root,id(arg),'status.json'),'utf8'));
  if(state.status==='running'){
   try{
    const receipts=(await fs.readFile('/var/lib/aevn-codex/work/'+id(arg)+'.jsonl','utf8')).trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));
    state.runs=[...new Set(receipts.filter(r=>r.kind==='run_created').map(r=>r.runId))];
    state.latestActivity=receipts.slice(-4);
   }catch{}
  }
  console.log(JSON.stringify(state,null,2));return;
 }
 if(command==='result'){
  console.log(await fs.readFile(path.join(root,id(arg),'result.json'),'utf8'));return;
 }
 if(command!=='execute')throw Error('Use submit (JSON stdin), status JOB, or result JOB');
 const jobId=id(arg),dir=path.join(root,jobId),input=JSON.parse(await fs.readFile(path.join(dir,'input.json'),'utf8'));
 const status={jobId,kind:input.kind,status:'running',model,startedAt:new Date().toISOString()};
 await save(path.join(dir,'status.json'),status);
 // The process sees an empty cwd; only the supplied brief or execution pack is
 // passed to the model. Creator answer keys stay in this root-only directory.
 const log='/var/lib/aevn-codex/work/'+jobId+'.jsonl';await fs.writeFile(log,'',{mode:0o600});
 const {stdout:uid}=await exec('id',['-u','aevn-codex']),{stdout:gid}=await exec('id',['-g','aevn-codex']);await fs.chown(log,Number(uid.trim()),Number(gid.trim()));
 let result,finalized=[];
 try{
  const isCreator=input.kind==='create';
  const prompt=isCreator?`Create a realistic FICTIONAL business simulation execution pack and a SEPARATE private evaluation answer key. Use public web research for operational grounding and cite pages you actually consulted; do not invent citations or copy real personal data. Only supported apps: role-scoped documents, shared inbox, private notes. Employees must do real UI work; no direct database manipulation. No shell, Gmail, external app adapters or spreadsheet UI exists yet. IDs use lowercase letters/digits/hyphens, begin with a letter, company pack id <=31 chars, employee count 1-12, durationSeconds per employee 10-10800. Documents have explicit employee readers or '*'. Execution instructions must not disclose evaluation criteria, hidden gaps, or expected computed answers. The private evaluation should distinguish what the screens show from unobservable business facts and include reasonable questions, without forcing every scenario to contain a bottleneck. User brief:\n${input.brief}`:
  `You are the standalone AEVN simulation coordinator running on Codex. You have no Command Center or Hermes integration. Create one run from the supplied fictional execution pack. Spawn employees with run_employee in the order required by their handoffs; this tool launches each employee in a fresh Codex session with only its own computer tools and assigned instructions. Only one desktop can run at once. Do not perform employee tasks yourself or pass other employees' private documents. Check the actual tool receipts and don't equate a plausible summary with completion. Always finish_run to preserve and finalize videos, even if an employee fails. Do not start another run to hide failures. Report run ID, outcomes, evidence, recording paths and limitations. These Linux recordings apply a tested DOM/OCR capture adapter with shared rules, not native Mac build 48 itself. Use synthetic data only; never claim privacy parity or perfect detection. Pack:\n${JSON.stringify(input.pack)}`;
  result=await runCodex({role:isCreator?'creator':'coordinator',prompt,schema:isCreator?path.join(here,'creator.schema.json'):undefined,
   extra:{SIMULATION_JOB_LOG:log},timeoutMs:isCreator?900000:Math.min(12*3600000,(input.pack.durationSeconds+180)*input.pack.employees.length*1000),
   onEvent:event=>{if(event.type==='thread.started')console.log(JSON.stringify({type:event.type,threadId:event.thread_id}));}
  });
  if(result.exitCode!==0||result.timedOut||!result.summary)throw Error('Codex did not complete; inspect retained job result');
  if(isCreator){
   const generated=JSON.parse(result.summary),execution=validatePack(generated.executionPack);
   if(!generated.privateEvaluation?.trim()||!Array.isArray(generated.sources))throw Error('Creator result missing evaluation or sources');
   await save(path.join(dir,'execution.json'),execution);
   await fs.writeFile(path.join(dir,'private-evaluation.md'),generated.privateEvaluation,{mode:0o600});
   await save(path.join(dir,'sources.json'),generated.sources);
   status.executionPack=path.join(dir,'execution.json');status.privateEvaluation=path.join(dir,'private-evaluation.md');
   status.sources=generated.sources.length;
  }
  status.status='completed';
 }catch(error){status.status='failed';status.error=String(error.message).slice(0,300);}
 finally{
  const receipts=(await fs.readFile(log,'utf8')).trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));
  if(input.kind==='run'){
   const created=[...new Set(receipts.filter(r=>r.kind==='run_created').map(r=>r.runId))];
   for(const runId of created){try{finalized.push(await managerRequest({action:'finish',runId}));}catch{status.status='failed';status.error='Recording finalization needs recovery; segments preserved';}}
   const employees=receipts.filter(r=>r.kind==='employee_finished');
   if(!created.length||input.pack.employees.some(e=>!employees.some(r=>r.employeeId===e.id&&r.completed))){status.status='failed';status.error||='Not all employees produced observed computer work';}
   status.runs=created;status.employees=employees.map(({employeeId,completed,observations,actions,threadId,evidence})=>({employeeId,completed,observations,actions,threadId,evidence}));
   status.recordings=finalized.flatMap(r=>r.recordings||[]);status.privacy='synthetic-only; Linux DOM/OCR capture protection enabled, native Mac parity not established';
  }
  await save(path.join(dir,'result.json'),{...result,finalized});
  await fs.copyFile(log,path.join(dir,'receipts.jsonl'));await fs.chmod(path.join(dir,'receipts.jsonl'),0o600);
  await fs.unlink(log);status.finishedAt=new Date().toISOString();await save(path.join(dir,'status.json'),status);
 }
 console.log(JSON.stringify(status));if(status.status!=='completed')process.exitCode=1;
}
main().catch(error=>{console.error(String(error.message).slice(0,400));process.exitCode=1;});
