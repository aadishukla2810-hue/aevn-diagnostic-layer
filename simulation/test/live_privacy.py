"""VPS integration: synthetic secrets only, with pixel assertions on protected output."""
import base64,json,pathlib,subprocess,time,urllib.request,urllib.error
ROOT=pathlib.Path('/var/lib/aevn-simulation')
TOKEN=pathlib.Path('/var/lib/aevn-codex/runner.key').read_text().strip()
def request(body,auth=TOKEN):
 req=urllib.request.Request('http://127.0.0.1:8795/api',data=json.dumps(body).encode(),headers={'Authorization':'Bearer '+auth,'Content-Type':'application/json'})
 try:return json.load(urllib.request.urlopen(req,timeout=100))
 except urllib.error.HTTPError as e:raise RuntimeError(json.load(e))
pack={'schema':'aevn.simulation.v1','id':'privacy-check','company':'Privacy synthetic test','durationSeconds':300,'employees':[{'id':'tester','name':'Test','role':'Privacy verification','instructions':'Controlled synthetic test.'}],'documents':[]}
run=request({'action':'create','pack':pack});rid=run['id'];ws=request({'action':'start','runId':rid,'employeeId':'tester'});container='aevn-sim-'+rid+'-tester'
output=ROOT/'privacy-acceptance'/rid;output.mkdir(parents=True,exist_ok=True)
checks={};stages=[]
def evaluate(expression,isolated=False):
 code='''const expression=EXPR;const tabs=await(await fetch('http://127.0.0.1:9222/json')).json();const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);let i=0;const q=new Map();ws.onmessage=e=>{const d=JSON.parse(e.data);if(q.has(d.id)){q.get(d.id)(d.result);q.delete(d.id)}};const call=(method,params={})=>new Promise(r=>{const id=++i;q.set(id,r);ws.send(JSON.stringify({id,method,params}))});ws.onopen=async()=>{let contextId;if(ISOLATED){const t=await call('Page.getFrameTree');contextId=(await call('Page.createIsolatedWorld',{frameId:t.frameTree.frame.id,worldName:'AEVN capture privacy'})).executionContextId;}const r=await call('Runtime.evaluate',{expression,contextId,returnByValue:true});console.log(JSON.stringify(r));ws.close();};'''.replace('EXPR',json.dumps(expression)).replace('ISOLATED',str(isolated).lower())
 result=json.loads(subprocess.check_output(['docker','exec',container,'node','--input-type=module','-e',code],text=True,timeout=12))
 if 'exceptionDetails' in result:raise RuntimeError('fixture evaluation failed')
 return result.get('result',{}).get('value')
def act(cmd):return request({'action':'computer','runId':rid,'employeeId':'tester','command':cmd},ws['workerToken'])
def observe(stage,secret_selectors=(),expected='protected',extra_boxes=()):
 # A tool call can overlap an older protected capture. Wait for its completion,
 # then request a fresh observation of the state under test.
 act({'action':'observe'});frame=act({'action':'observe'})
 (output/(stage+'.png')).write_bytes(base64.b64decode(frame['png']))
 (output/(stage+'.json')).write_text(json.dumps({'text':frame['text'],'privacy':frame['privacy']}))
 checks[stage+'_status']=frame['privacy']==expected
 if expected=='protected':
  boxes=evaluate('('+'''()=>{const ox=screenX+(outerWidth-innerWidth)/2,oy=screenY+outerHeight-innerHeight;return SELECTORS.map(s=>{const e=document.querySelector(s);const r=e.getBoundingClientRect();return [ox+r.x,oy+r.y,r.width,r.height]})}'''.replace('SELECTORS',json.dumps(list(secret_selectors)))+')()')
  code="""import json,sys,io,base64
from PIL import Image
r=json.load(sys.stdin);im=Image.open(io.BytesIO(base64.b64decode(r['png']))).convert('RGB');results=[]
for x,y,w,h in r['boxes']:
 coords=[(int(x+w*t),int(y+h*u)) for t in [0.2,0.5,0.8] for u in [0.3,0.5,0.7]]
 coords=[(a,b) for a,b in coords if 0<=a<1920 and 0<=b<1080]
 results.append(bool(coords) and all(max(im.getpixel(p))<12 for p in coords))
print(json.dumps(results))
"""
  result=subprocess.run(['docker','exec','-i',container,'python3','-c',code],input=json.dumps({'png':frame['png'],'boxes':boxes+list(extra_boxes)}),text=True,capture_output=True,check=True)
  checks[stage+'_target_pixels_masked']=all(json.loads(result.stdout))
  for value in ['SyntheticPassword!4821','syntheticKeyValue12345','1234 5678 9012','98765 43210','654321','4111 1111 1111 1111','privateExample9876']:
   if value in frame['text']:checks[stage+'_text_no_secrets']=False;break
  else:checks[stage+'_text_no_secrets']=True
 stages.append({'stage':stage,'at':time.time(),'status':frame['privacy']})
try:
 checks['world_key_removed_from_url']='key=' not in evaluate('location.href')
 fixture='''<style>body{background:#eee;color:#111;font:22px Arial;margin:30px}input,textarea{font:22px monospace;width:420px;height:35px;margin:6px}p{margin:10px 0}.panel{height:150px;overflow:auto;border:2px solid #777;width:600px}#private{background:white;width:400px;height:40px}canvas{background:orange;width:300px;height:70px}</style><h1>Invoice 4821 — approved</h1><label>Password <input id="password" type="password" value="SyntheticPassword!4821"></label><p>API key: <span id="api">syntheticKeyValue12345</span></p><p>Aadhaar no. - <span id="aadhaar">1234 5678 9012</span></p><p>Mobile number - <span id="phone">+91 98765 43210</span></p><p>Verification code - <span id="otp">654321</span></p><p>Card number: <span id="card">4111 1111 1111 1111</span></p><div data-private id="private">privateExample9876</div><div class="panel" id="panel"><div style="height:80px">Normal stock count 42</div><label>API token <input id="nested" aria-label="API token" value="syntheticKeyValue12345"></label><div style="height:300px">Normal workflow content</div></div><canvas id="canvas"></canvas><div style="height:900px">Shipment ready</div><h2 id="bottom">Normal work resumes</h2>'''
 evaluate('document.body.innerHTML='+json.dumps(fixture))
 observe('initial',['#password','#api','#aadhaar','#phone','#otp','#card','#private','#nested','#canvas'])
 evaluate("document.querySelector('#password').type='text'")
 observe('revealed',['#password'])
 evaluate("document.querySelector('#password').removeAttribute('type');document.querySelector('#panel').scrollTop=60;scrollTo(0,140)")
 observe('scrolled',['#private','#nested'])
 # Move a revealed, otherwise unlabelled password: sticky field history must hold.
 evaluate("scrollTo(0,0);document.querySelector('#password').parentElement.firstChild.textContent='Reference ';document.querySelector('#password').style.transform='translateX(350px)';document.querySelector('#password').id='field-x'")
 observe('moved',['#field-x'])
 evaluate("document.body.innerHTML='<h1>Normal work resumes</h1><p>Invoice 4821 approved; warehouse has 42 units.</p>'")
 observe('cleared')
 evaluate("document.title='OTP: 654321'")
 observe('chrome_secret',extra_boxes=[[70,4,160,30]])
 evaluate("document.title='Normal workflow';history.pushState({},'', '/?api_key=syntheticKeyValue12345')")
 observe('address_secret',extra_boxes=[[130,49,300,30]])
 evaluate("history.replaceState({},'', '/')")
 # Stable-state dwell checks sustained capture without creating more tool traffic.
 time.sleep(12)
 checks['ordinary_content_restored']='Invoice 4821 approved' in json.loads((output/'cleared.json').read_text())['text']
 evaluate("globalThis.__aevnProbe=()=>{throw Error('synthetic detector outage')}",True)
 observe('detector_failure',expected='unavailable')
 evaluate('delete globalThis.__aevnProbe',True)
 observe('recovered')
finally:
 finished=request({'action':'finish','runId':rid})
 (output/'finish.json').write_text(json.dumps(finished))
report={'runId':rid,'checks':checks,'stages':stages,'allPassed':all(checks.values()),'evidence':str(output)}
(output/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
assert all(checks.values()),checks
