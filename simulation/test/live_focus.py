"""Run on the VPS as operator, with no active employee desktop. Synthetic tools test."""
import json, pathlib, subprocess, urllib.request, urllib.error
root=pathlib.Path('/var/lib/aevn-simulation')
token=pathlib.Path('/var/lib/aevn-codex/runner.key').read_text().strip()
def request(body,auth=token):
    r=urllib.request.Request('http://127.0.0.1:8795/api',data=json.dumps(body).encode(),headers={'Authorization':'Bearer '+auth,'Content-Type':'application/json'})
    try: return json.load(urllib.request.urlopen(r,timeout=90))
    except urllib.error.HTTPError as e: return {'error':json.load(e).get('error')}
pack={'schema':'aevn.simulation.v1','id':'focus-check','company':'Synthetic input guard test','durationSeconds':60,'employees':[{'id':'tester','name':'Test','role':'Input validation','instructions':'Controlled tool test.'}],'documents':[]}
run=request({'action':'create','pack':pack});runId=run['id']
ws=request({'action':'start','runId':runId,'employeeId':'tester'})
def act(command): return request({'action':'computer','runId':runId,'employeeId':'tester','command':command},ws['workerToken'])
checks={}
try:
    bad=act({'action':'type','text':'must not disappear into the page'})
    checks['typing_without_focused_field_rejected']='No visible editable field' in bad.get('error','')
    act({'action':'key','key':'ctrl+End'})
    expression="""(()=>{const e=document.querySelectorAll('textarea')[1];const r=e.getBoundingClientRect();return {x:Math.round(screenX+(outerWidth-innerWidth)/2+r.x+r.width/2),y:Math.round(screenY+outerHeight-innerHeight+r.y+r.height/2)}})()"""
    code="""const expression=EXPR;const tabs=await(await fetch('http://127.0.0.1:9222/json')).json();const w=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);w.onopen=()=>w.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));w.onmessage=e=>{const d=JSON.parse(e.data);if(d.id===1){console.log(JSON.stringify(d));w.close()}};""".replace('EXPR',json.dumps(expression))
    evaluated=json.loads(subprocess.check_output(['docker','exec','aevn-sim-'+runId+'-tester','node','--input-type=module','-e',code],text=True,timeout=10))
    coords=evaluated['result']['result']['value']
    act({'action':'click',**coords});typed=act({'action':'type','text':'Synthetic saved work evidence.'})
    checks['typing_in_visible_focused_field_succeeds']=typed.get('ok') is True
    act({'action':'key','key':'Tab'});act({'action':'key','key':'Return'})
    status=request({'action':'status','runId':runId})
    checks['saved_work_receipt_detected']=status['employees'][0]['workEvidence']['committedChanges']==1
finally: request({'action':'finish','runId':runId})
print(json.dumps(checks));(root/'codex-focus-acceptance.json').write_text(json.dumps(checks))
assert all(checks.values()),checks
