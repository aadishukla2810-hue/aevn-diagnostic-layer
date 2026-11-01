#!/usr/bin/env python3
"""Run on the VPS: isolated HTTP test of the simulation UI, no browser/model needed."""
import json,os,pathlib,shutil,subprocess,tempfile,uuid
base=pathlib.Path(tempfile.mkdtemp(prefix='aevn-world-test-'))
name='aevn-world-test-'+uuid.uuid4().hex[:8]
pack={'company':'UI test','employees':[{'id':'alice','name':'Alice','role':'Desk','instructions':'PRIVATE ASSIGNMENT SENTINEL','worldKey':'synthetic-alice-token'},{'id':'bob','name':'Bob','role':'Warehouse','instructions':'Private','worldKey':'synthetic-bob-token'}],'documents':[{'title':'Alice document','text':'VISIBLE-A','readers':['alice']},{'title':'Bob document','text':'PRIVATE-B','readers':['bob']}]}
pack.update(contacts=[{'id':'supplier','name':'Supplier'}],inbox=[{'from':'supplier','to':'alice','text':'Incoming fixture order'}],replies=[{'id':'stock-reply','afterMessages':[{'from':'alice','to':'supplier','includes':'REQ-1'},{'from':'alice','to':'bob','includes':'PAY-2'}],'message':{'from':'supplier','to':'alice','text':'Stock confirmation now available'}}])
(base/'pack.json').write_text(json.dumps(pack));os.chown(base,1000,1000);os.chmod(base,0o700);os.chown(base/'pack.json',1000,1000)
script=r"""
const a=(v,m)=>{if(!v)throw Error(m)};
let r;
for(let i=0;i<30;i++){try{r=await fetch('http://127.0.0.1:8080/');break;}catch{await new Promise(r=>setTimeout(r,100));}}
a(r.status===403,'unauthenticated access');
r=await fetch('http://127.0.0.1:8080/?key=synthetic-alice-token',{redirect:'manual'});
a(r.status===303&&r.headers.get('location')==='/','token remains in URL');
a(r.headers.get('set-cookie').includes('HttpOnly'),'cookie protection');
const headers={Cookie:'aevn_world=synthetic-alice-token'};
let html=await (await fetch('http://127.0.0.1:8080/',{headers})).text();
a(html.includes('VISIBLE-A')&&!html.includes('PRIVATE-B'),'role scope');
a(!html.includes('PRIVATE ASSIGNMENT SENTINEL'),'assignment exposed');
a(html.includes('No saved note yet.'),'initial save status');
r=await fetch('http://127.0.0.1:8080/',{method:'POST',redirect:'manual',headers,body:new URLSearchParams({kind:'note',text:'<script>synthetic</script> saved note'})});
a(r.status===303&&r.headers.get('location')==='/#work-notes','note redirect');
html=await (await fetch('http://127.0.0.1:8080/',{headers})).text();
a(html.includes('Saved at ')&&html.includes('Last saved version'),'saved status missing');
a(!html.includes('<script>')&&html.includes('&lt;script&gt;'),'unescaped input');
r=await fetch('http://127.0.0.1:8080/',{method:'POST',redirect:'manual',headers,body:new URLSearchParams({kind:'message',to:'bob',text:'Synthetic handoff'})});
a(r.headers.get('location')==='/#team-inbox','inbox redirect');
html=await (await fetch('http://127.0.0.1:8080/',{headers:{Cookie:'aevn_world=synthetic-bob-token'}})).text();
a(html.includes('Synthetic handoff')&&!html.includes('&lt;script&gt;synthetic'),'handoff/private notes isolation');

a(html.includes('Synthetic handoff'),'existing message lost');
const send=async(to,text)=>fetch('http://127.0.0.1:8080/',{method:'POST',redirect:'manual',headers,body:new URLSearchParams({kind:'message',to,text})});
await send('supplier','REQ-1 stock please');
html=await (await fetch('http://127.0.0.1:8080/',{headers})).text();
a(html.includes('Incoming fixture order')&&!html.includes('Stock confirmation now available'),'premature reply');
await send('bob','PAY-2 payment followup');
await send('supplier','REQ-1 repeated request');
html=await (await fetch('http://127.0.0.1:8080/',{headers})).text();
a(html.split('Stock confirmation now available').length===2,'reply missing or duplicate');
const state=JSON.parse(await (await import('node:fs/promises')).readFile('/world/state.json','utf8'));
a(state.noteHistory.length===1&&state.noteHistory[0].employeeId==='alice','note history absent');
a(state.messages.some(m=>m.source==='fixture_reply')&&state.firedReplies.length===1,'fixture provenance absent');
console.log(JSON.stringify({passed:['authentication','role_scope','assignment_not_in_video','persistent_saved_confirmation','post_redirect_anchors','html_escaping','handoff_and_private_note_isolation','initial_inbox','conditional_contact_reply','reply_exactly_once','note_history','fixture_provenance']}));
"""
try:
 subprocess.run(['docker','run','-d','--name',name,'--label','aevn.test=world-ui','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--mount',f'type=bind,src={base},dst=/world','aevn-simulation-workspace:v1','node','world.mjs'],check=True,capture_output=True,text=True)
 r=subprocess.run(['docker','exec',name,'node','--input-type=module','-e',script],capture_output=True,text=True,timeout=30)
 print(r.stdout);print(r.stderr if r.returncode else '',end='')
 if r.returncode: raise SystemExit(r.returncode)
finally:
 subprocess.run(['docker','rm','-f',name],capture_output=True)
 shutil.rmtree(base)
