import test from 'node:test';
import assert from 'node:assert/strict';
import {publicError,checkViewerAction} from '../errors.mjs';

test('viewer credentials allow observation but never input or lifecycle changes',()=>{
  assert.doesNotThrow(()=>checkViewerAction({action:'computer',command:{action:'observe'}}));
  for(const action of ['click','type','key','scroll','navigate']) {
    assert.throws(()=>checkViewerAction({action:'computer',command:{action}}),/read only/);
  }
  assert.throws(()=>checkViewerAction({action:'finish'}),/read only/);
});

test('command errors do not expose command arguments or service credentials',()=>{
  const e=Object.assign(new Error('Command failed docker run -e WORKSPACE_TOKEN=secret'),{cmd:'docker run secret',stderr:'secret'});
  assert.equal(publicError(e).includes('secret'),false);
  assert.equal(publicError(new Error('Run owner mismatch')),'Run owner mismatch');
});
