import test from 'node:test';
import assert from 'node:assert/strict';
import {recordingFPS,probedFPS,captureTiming} from '../workspace/recording-format.mjs';

test('new recordings default to 5 FPS, while legacy 1 FPS remains readable',()=>{
  assert.equal(recordingFPS(),5);
  assert.equal(probedFPS({avg_frame_rate:'5/1'}),5);
  assert.equal(probedFPS({avg_frame_rate:'1/1'}),1);
  assert.equal(probedFPS({avg_frame_rate:'10/2'}),5);
  for(const rate of ['0/0','1/0','30/1','-5/1','garbage'])assert.throws(()=>probedFPS({avg_frame_rate:rate}));
  for(const rate of [0,55,NaN,'',1.5])assert.throws(()=>recordingFPS(rate));
});

test('slow privacy processing is reported separately from a 5 FPS output target',()=>{
  const now=Date.parse('2026-10-19T00:00:02.000Z');
  const result=captureTiming('2026-10-19T00:00:00.000Z',{
    capturedAt:'2026-10-19T00:00:01.000Z',elapsedMs:1200,
  },now,5);
  assert.deepEqual(result,{targetFps:5,acquisitionIntervalMs:1000,protectedFrameAgeMs:1000,processingOverTargetMs:1000});
  const unavailable=captureTiming(null,{elapsedMs:300},now,5);
  assert.equal(unavailable.acquisitionIntervalMs,null);
  assert.equal(unavailable.protectedFrameAgeMs,null);
  assert.equal(unavailable.processingOverTargetMs,100);
});
