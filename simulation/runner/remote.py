#!/usr/bin/env python3
"""Local SSH entrypoint. Reads the existing ignored .env.vps.local, never prints it."""
import json, os, re, shlex, subprocess, sys
from pathlib import Path
root = Path(__file__).resolve().parents[2]
values = {}
for line in (root / '.env.vps.local').read_text().splitlines():
    line = line.strip()
    if not line or line.startswith('#'): continue
    k, v = line.split('=', 1)
    v = v.strip()
    values[k.strip()] = v[1:-1] if len(v)>1 and v[0]==v[-1] and v[0] in "\"'" else re.split(r'\s+#',v,maxsplit=1)[0].rstrip()
ssh=['ssh','-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=12','-p',values.get('VPS_PORT','22')]
if values.get('VPS_SSH_KEY_PATH'): ssh += ['-i',str(Path(values['VPS_SSH_KEY_PATH']).expanduser())]
ssh += [values['VPS_USER']+'@'+values['VPS_HOST']]
command=sys.argv[1] if len(sys.argv)>1 else ''
cli=['node','/opt/aevn-simulation/runner/cli.mjs']
body=None
if command in ('run','create'):
    if len(sys.argv)!=3: raise SystemExit('Usage: remote.py run EXECUTION.json | create BRIEF.txt')
    content=Path(sys.argv[2]).read_text()
    body=json.dumps({'kind':command,**({'pack':json.loads(content)} if command=='run' else {'brief':content})})
    cli += ['submit']
elif command in ('continue-pilot','pilot-status') and len(sys.argv)==4:
    cli=['node','/opt/aevn-simulation/extractor/pipeline.mjs','submit' if command=='continue-pilot' else 'status',sys.argv[2],sys.argv[3]]
elif command in ('extract','extract-status') and len(sys.argv)==3:
    cli=['node','/opt/aevn-simulation/extractor/cli.mjs','submit' if command=='extract' else 'status',sys.argv[2]]
elif command=='review' and len(sys.argv)==4:
    cli=['node','/opt/aevn-simulation/extractor/review.mjs','submit',sys.argv[2],sys.argv[3]]
elif command=='review-status' and len(sys.argv)==3:
    cli=['node','/opt/aevn-simulation/extractor/review.mjs','status',sys.argv[2]]
elif command=='fetch-extraction' and len(sys.argv)==4:
    job=sys.argv[2]
    if not re.fullmatch(r'extract-[0-9]+-[a-f0-9]+',job): raise SystemExit('Invalid extraction ID')
    dest=Path(sys.argv[3]);dest.mkdir(parents=True,exist_ok=True)
    script="import pathlib,json; p=pathlib.Path('/var/lib/aevn-simulation/extractions')/"+repr(job)+"; names=['evidence-catalog.json','workflow.json','workflow.md','validation.json','status.json','frame-reads.jsonl','review.json','review.md','review-metrics.json','review-status.json','review-adjudication.json','review-frame-reads.jsonl']; print(json.dumps({n:(p/n).read_text() for n in names if (p/n).exists()}))"
    result=subprocess.run(ssh+[shlex.join(['python3','-c',script])],capture_output=True,text=True,check=True)
    for name,content in json.loads(result.stdout).items(): (dest/name).write_text(content)
    print('Saved extraction artifacts to '+str(dest));raise SystemExit(0)
elif command in ('status','result','run-created') and len(sys.argv)==3:
    cli += [command,sys.argv[2]]
else: raise SystemExit('Usage: remote.py run EXECUTION.json | create BRIEF.txt | run-created CREATOR_JOB | status JOB | result JOB | extract RUN | extract-status JOB | review EXTRACT_JOB CREATOR_JOB | review-status EXTRACT_JOB | fetch-extraction JOB DIRECTORY')
completed=subprocess.run(ssh+[shlex.join(cli)],input=body,text=True)
raise SystemExit(completed.returncode)
