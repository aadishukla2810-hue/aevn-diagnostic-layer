import test from 'node:test'
import assert from 'node:assert/strict'
import { recordingElapsed } from '../src/recorder-state.js'

test('pause keeps native active time fixed, including after reloading the page', () => {
  assert.equal(recordingElapsed({ status: 'paused', elapsedSeconds: 91, updatedAt: '2026-10-07T09:00:00Z' }, Date.parse('2026-10-07T09:15:00Z')), 91)
})
test('resume continues from native time; stale status cannot create a runaway timer', () => {
  const snapshot = { status: 'recording', elapsedSeconds: 91, updatedAt: '2026-10-07T09:15:00Z' }
  assert.equal(recordingElapsed(snapshot, Date.parse('2026-10-07T09:15:01Z')), 92)
  assert.equal(recordingElapsed(snapshot, Date.parse('2026-10-07T09:30:00Z')), 93)
})
test('stop and the next idle session start at zero', () => {
  assert.equal(recordingElapsed({ status: 'complete', elapsedSeconds: 0 }), 0)
  assert.equal(recordingElapsed({ status: 'idle', elapsedSeconds: 0 }), 0)
  assert.equal(recordingElapsed({ status: 'paused', startedAt: '2026-10-07T09:00:00Z' }), 0)
})
