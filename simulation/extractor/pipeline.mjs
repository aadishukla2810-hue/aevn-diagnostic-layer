#!/usr/bin/env node
// Durable lifecycle wrapper, not a model harness. Codex still runs all agents.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {id} from '../contracts.mjs';
const exec=promisify(execFile),runnerJob=id(process.argv[3]),creatorJob=id(process.argv[4]);
const root='/var/lib/aevn-simulation/pilots',dir=path.join(root,runnerJob),file=path.join(dir,'status.json');
const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const state={runnerJob,creatorJob,status:'queued',phase:'simulation'};
const write=()=>fs.writeFile(file,JSON.stringify({...state,updatedAt:new Date().toISOString()},null,2)+'\n',{mode:0o600});
const run=async(...args)=>JSON.parse((await exec('node',args,{timeout:120000})).stdout);
async function poll(p,timeout){const end=Date.now()+timeout;while(Date.now()<end){const s=await read(p);if(s.status==='completed')return s;if(s.status==='failed')throw Error(s.error||'Child stage failed');await new Promise(r=>setTimeout(r,10000));}throw Error('Stage deadline reached; child data preserved');}
async function main(){
 if(process.argv[2]==='status'){console.log(JSON.stringify(await read(file),null,2));return;}
 if(process.argv[2]==='submit'){
  const r=await read('/var/lib/aevn-simulation/codex-jobs/'+runnerJob+'/status.json'),c=await read('/var/lib/aevn-simulation/codex-jobs/'+creatorJob+'/status.json');
  if(r.kind!=='run'||c.kind!=='create'||c.status!=='completed')throw Error('Expected a runner job and completed creator');
  await fs.mkdir(root,{recursive:true,mode:0o700});await fs.mkdir(dir,{mode:0o700});await write();
  await exec('systemd-run',['--unit=aevn-pilot-'+runnerJob,'--property=TimeoutStopSec=25','node','/opt/aevn-simulation/extractor/pipeline.mjs','execute',runnerJob,creatorJob]);console.log(JSON.stringify(state));return;
 }
 if(process.argv[2]!=='execute')throw Error('Use submit RUNNER_JOB CREATOR_JOB or status RUNNER_JOB CREATOR_JOB');
 state.status='running';await write();
 try{
  const r=await poll('/var/lib/aevn-simulation/codex-jobs/'+runnerJob+'/status.json',75*60000);
  if(r.runs?.length!==1)throw Error('Expected one preserved run');state.runId=r.runs[0];state.phase='extraction';await write();
  const extraction=await run('/opt/aevn-simulation/extractor/cli.mjs','submit',state.runId);state.extractionJob=extraction.jobId;await write();
  await poll('/var/lib/aevn-simulation/extractions/'+state.extractionJob+'/status.json',32*60000);state.phase='independent_review';await write();
  await run('/opt/aevn-simulation/extractor/review.mjs','submit',state.extractionJob,creatorJob);
  const review=await poll('/var/lib/aevn-simulation/extractions/'+state.extractionJob+'/review-status.json',32*60000);state.metrics=review.metrics;state.status='completed';state.phase='human_review_pending';
 }catch(e){state.status='failed';state.error=String(e.message).slice(0,300);}
 await write();console.log(JSON.stringify(state));
}
main().catch(e=>{console.error(String(e.message).slice(0,300));process.exitCode=1;});
