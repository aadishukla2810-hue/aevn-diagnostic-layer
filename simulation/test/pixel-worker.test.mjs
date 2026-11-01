import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPixelWorker} from '../workspace/privacy/pixel-worker.mjs';
test('persistent worker isolates requests and restarts after timeout or invalid output',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'aevn-pixels-')),file=join(dir,'worker.py');
 await writeFile(file,`import sys,json,time,os\nfor line in sys.stdin:\n r=json.loads(line)\n if r.get('delay'):time.sleep(r['delay'])\n if r.get('bad'):print('not json',flush=True)\n else:print(json.dumps({'id':r['id'],'pid':os.getpid()}),flush=True)\n`);
 const worker=createPixelWorker({file,timeoutMs:150});
 try{
  const a=await worker.request({id:'first'}),b=await worker.request({id:'next'});
  assert.equal(a.pid,b.pid);assert.equal(b.id,'next');
  const delayed=worker.request({id:'old',delay:.6});
  await assert.rejects(worker.request({id:'overlap'}),/busy/);
  await assert.rejects(delayed,/unavailable/);
  const fresh=await worker.request({id:'fresh'});assert.notEqual(fresh.pid,a.pid);assert.equal(fresh.id,'fresh');
  await assert.rejects(worker.request({id:'bad',bad:true}));
  assert.equal((await worker.request({id:'recovered'})).id,'recovered');
 }finally{worker.close();await rm(dir,{recursive:true})}
});
