import {spawn} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
export const here=path.dirname(fileURLToPath(import.meta.url));
export const account=process.env.AEVN_CODEX_HOME||'/var/lib/aevn-codex/.codex';
export const binary=process.env.AEVN_CODEX_BINARY||'/opt/aevn-codex-cli/node_modules/.bin/codex';
export const model=process.env.AEVN_CODEX_MODEL||'gpt-6.1-sol';
export function codexArgs(role){
 const args=['exec','--ignore-user-config','--ignore-rules','--ephemeral','--skip-git-repo-check',
  '--sandbox','read-only','--json','--color','never','-m',model,'-c','approval_policy="never"',
  '-c','model_reasoning_effort="medium"','-c','project_doc_max_bytes=0',
  '-c',`web_search="${role==='creator'?'live':'disabled'}"`];
 // These runs have only the explicit role MCP tools. Inherited plugins,
 // filesystem tools, native browser controllers and nested delegation are off.
 for(const feature of ['shell_tool','unified_exec','multi_agent','apps','plugins','skill_search',
  'memories','browser_use','browser_use_external','computer_use','image_generation','view_image'])
  args.push('--disable',feature);
 if(role!=='creator')args.push('-c','mcp_servers.simulation.command="node"',
  '-c',`mcp_servers.simulation.args=${JSON.stringify([path.join(here,['extractor','evaluator'].includes(role)?'../extractor/mcp.mjs':'mcp.mjs'),role])}`,
  '-c','mcp_servers.simulation.required=true','-c','mcp_servers.simulation.tool_timeout_sec=11000',
  '-c','mcp_servers.simulation.default_tools_approval_mode="approve"',
  '-c','mcp_servers.simulation.env_vars=["SIMULATION_WORKER_TOKEN","SIMULATION_RUN_ID","SIMULATION_EMPLOYEE_ID","SIMULATION_JOB_LOG","AEVN_CODEX_HOME","AEVN_CODEX_MODEL","SIMULATION_VIDEO_MANIFEST","SIMULATION_VIDEO_LOG"]');
 return args;
}
export function codexEnvironment(extra={}){
 return {PATH:process.env.PATH||'/usr/local/bin:/usr/bin:/bin',HOME:'/var/lib/aevn-codex',
  CODEX_HOME:account,AEVN_CODEX_HOME:account,AEVN_CODEX_MODEL:model,LANG:'C.UTF-8',...extra};
}
export async function runCodex({role,prompt,extra={},timeoutMs=600000,onEvent=()=>{},schema}){
 const args=codexArgs(role);if(schema)args.push('--output-schema',schema);args.push('-');
 const env=codexEnvironment(extra), cwd='/var/lib/aevn-codex/work';
 // The operator launcher can run as root, but model processes never do.
 const isRoot=process.getuid?.()===0;
 const child=spawn(isRoot?'runuser':binary,isRoot?['-u','aevn-codex','--',binary,...args]:args,
  {cwd,env,stdio:['pipe','pipe','pipe'],detached:true});
 let pending='',errors='',summary='',threadId=null,usage=null,toolCalls=0;
 const kill=()=>{try{process.kill(-child.pid,'SIGTERM');}catch{}};
 let timedOut=false;
 const timer=setTimeout(()=>{timedOut=true;kill();setTimeout(()=>{try{process.kill(-child.pid,'SIGKILL');}catch{}},5000).unref();},timeoutMs);
 const interrupted=()=>kill();process.once('SIGTERM',interrupted);process.once('SIGINT',interrupted);
 const accept=line=>{try{const event=JSON.parse(line);onEvent(event);
  if(event.type==='thread.started')threadId=event.thread_id;
  if(event.type==='turn.completed')usage=event.usage;
  if(event.type==='error'||event.type==='turn.failed')errors=(errors+'\n'+String(event.message||event.error?.message||'Codex turn failed')).slice(-6000);
  if(event.type==='item.completed'&&event.item?.type==='agent_message')summary=event.item.text;
  if(event.type==='item.completed'&&event.item?.type==='mcp_tool_call')toolCalls++;
 }catch{}};
 child.stdout.on('data',c=>{pending+=c;let at;while((at=pending.indexOf('\n'))>=0){accept(pending.slice(0,at));pending=pending.slice(at+1);}});
 child.stderr.on('data',c=>{errors=(errors+c).slice(-6000);});
 child.stdin.on('error',()=>{});child.stdin.end(prompt);
 const exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);}).finally(()=>{
  clearTimeout(timer);process.removeListener('SIGTERM',interrupted);process.removeListener('SIGINT',interrupted);
 });
 if(pending)accept(pending);
 return {exitCode,timedOut,threadId,summary,usage,toolCalls,errors};
}
export async function managerRequest(body,token){
 const secret=token||String(await fs.readFile('/var/lib/aevn-codex/runner.key','utf8')).trim();
 const response=await fetch('http://127.0.0.1:8795/api',{method:'POST',
  headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(180000)});
 const value=await response.json();if(!response.ok)throw Error(value.error||'Workspace request failed');return value;
}
