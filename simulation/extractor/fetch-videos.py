#!/usr/bin/env python3
"""Download only the protected, neutral-named videos from an extraction stage."""
import concurrent.futures,hashlib,json,pathlib,re,shlex,subprocess,sys
root=pathlib.Path(__file__).resolve().parents[2]
job=sys.argv[1];dest=pathlib.Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
if not re.fullmatch(r'extract-[0-9]+-[a-f0-9]+',job):raise SystemExit('Invalid extraction job')
values={}
for line in (root/'.env.vps.local').read_text().splitlines():
 line=line.strip()
 if not line or line.startswith('#'):continue
 k,v=line.split('=',1);v=v.strip();values[k.strip()]=v[1:-1] if len(v)>1 and v[0]==v[-1] and v[0] in "\"'" else re.split(r'\s+#',v,maxsplit=1)[0].rstrip()
ssh=['ssh','-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=12','-p',values.get('VPS_PORT','22')]
if values.get('VPS_SSH_KEY_PATH'):ssh+=['-i',str(pathlib.Path(values['VPS_SSH_KEY_PATH']).expanduser())]
ssh+=[values['VPS_USER']+'@'+values['VPS_HOST']]
stage='/var/lib/aevn-codex/video-evidence/'+job
catalog=json.loads(subprocess.run(ssh+[shlex.join(['cat','--',stage+'/catalog.json'])],capture_output=True,text=True,check=True,timeout=30).stdout)
def fetch(entry):
 name=entry['file']
 if not re.fullmatch(r'recording-\d{3}\.mp4',name):raise ValueError('Unexpected staged filename')
 target=dest/name;part=dest/(name+'.part')
 with part.open('wb') as out:subprocess.run(ssh+[shlex.join(['cat','--',stage+'/'+name])],stdout=out,check=True,timeout=180)
 h=hashlib.sha256()
 with part.open('rb') as f:
  for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
 if h.hexdigest()!=entry['sha256']:raise ValueError('Video hash mismatch')
 part.rename(target);return {'file':name,'bytes':target.stat().st_size,'sha256Verified':True}
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(fetch,catalog))
(dest/'evidence-catalog.json').write_text(json.dumps(catalog,indent=2)+'\n')
print(json.dumps(results,indent=2))
