#!/usr/bin/env python3
"""Operator audit of finalized synthetic videos. No frame pixels or OCR text printed."""
import collections,json,pathlib,re,statistics,subprocess,sys
run=sys.argv[1]
if not re.fullmatch(r'[a-z][a-z0-9-]{0,39}',run): raise SystemExit('Invalid run ID')
root=pathlib.Path('/var/lib/aevn-simulation/runs')/run
entries=json.loads((root/'recordings.json').read_text())
report={'runId':run,'recordings':[],'limitations':['Source videos are synthetic protected UI recordings.','Encoded 1 FPS may repeat frames when capture takes longer than one second.','Unavailable intervals preserve timing but contain no workflow evidence.','No real-secret privacy accuracy or real-employee workflow accuracy is established.']}
for e in entries:
 directory=root/'employees'/e['employeeId']/'recordings'
 video=directory/'review.mp4'
 if not e['review'] or str(video)!=e['review']['path']:raise SystemExit('Missing or unexpected review path')
 probe=json.loads(subprocess.run(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(video)],capture_output=True,text=True,check=True).stdout)
 stream=next(s for s in probe['streams'] if s['codec_type']=='video')
 decoded=subprocess.run(['ffmpeg','-nostdin','-v','error','-threads','1','-i',str(video),'-f','null','-'],capture_output=True,text=True,timeout=180)
 rows=[json.loads(line) for line in (directory/'privacy.jsonl').read_text().splitlines() if line]
 times=sorted(r['elapsedMs'] for r in rows if isinstance(r.get('elapsedMs'),(int,float)))
 report['recordings'].append({'employeeId':e['employeeId'],'durationSeconds':float(probe['format']['duration']), 'width':stream['width'],'height':stream['height'],'fps':stream['avg_frame_rate'],'encodedFrames':int(stream.get('nb_frames',0)),'bytes':video.stat().st_size,'segments':len(e['segments']),'fullDecodePassed':decoded.returncode==0 and not decoded.stderr.strip(),'captureAttempts':len(rows),'captureStatuses':dict(collections.Counter(r['status'] for r in rows)),'unavailableReasons':dict(collections.Counter(r.get('reason','unspecified') for r in rows if r['status']!='protected')),'framesWithMasks':sum(r.get('maskCount',0)>0 for r in rows),'medianCaptureMs':statistics.median(times) if times else None,'p95CaptureMs':times[min(len(times)-1,int(len(times)*.95))] if times else None})
report['totalDurationSeconds']=sum(e['durationSeconds'] for e in report['recordings'])
report['allDecodePassed']=all(e['fullDecodePassed'] for e in report['recordings'])
(root/'pilot-video-audit.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
