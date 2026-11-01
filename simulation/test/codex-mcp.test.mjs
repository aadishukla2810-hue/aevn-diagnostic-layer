import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';
import {codexArgs} from '../runner/runtime.mjs';
async function request(role,requests){
 const child=spawn(process.execPath,[fileURLToPath(new URL('../runner/mcp.mjs',import.meta.url)),role],{stdio:['pipe','pipe','pipe']});
 const lines=readline.createInterface({input:child.stdout}),results=[];
 const timer=setTimeout(()=>child.kill(),4000);
 for(const [i,request]of requests.entries())child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:i,...request})+'\n');
 for await(const line of lines){results.push(JSON.parse(line));if(results.length===requests.length){child.kill();break;}}
 clearTimeout(timer);return results;
}
test('employee MCP exposes only computer tools, never lifecycle or filesystem',async()=>{
 const [result]=await request('employee',[{method:'tools/list'}]);
 assert.deepEqual(result.result.tools.map(t=>t.name),['observe','click','type','key','scroll','navigate']);
 const [denied]=await request('employee',[{method:'tools/call',params:{name:'finish_run',arguments:{runId:'other'}}}]);assert.equal(denied.result.isError,true);
});
test('coordinator delegates fresh sessions and cannot use computer actions directly',async()=>{
 const [result]=await request('coordinator',[{method:'tools/list'}]);
 assert.deepEqual(result.result.tools.map(t=>t.name),['health','create_run','run_employee','run_status','finish_run']);
});
test('employee cannot supply a different run, employee or credential through tool arguments',async()=>{
 const [denied]=await request('employee',[{method:'tools/call',params:{name:'observe',arguments:{runId:'other',token:'fake'}}}]);
 assert.equal(denied.result.isError,true);assert.match(denied.result.content[0].text,/Unexpected tool argument/);
});
test('Codex launch is fresh, read-only and excludes inherited tools',()=>{
 const args=codexArgs('employee');assert.ok(args.includes('--ephemeral'));assert.ok(args.includes('--ignore-user-config'));
 assert.ok(args.includes('read-only'));for(const feature of ['shell_tool','multi_agent','apps','plugins','view_image'])assert.equal(args[args.indexOf(feature)-1],'--disable');
 assert.ok(args.includes('mcp_servers.simulation.required=true'));
 assert.ok(!codexArgs('creator').some(s=>s.startsWith('mcp_servers.')));
});
