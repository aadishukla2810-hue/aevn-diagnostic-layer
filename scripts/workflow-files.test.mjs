import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeDraft, renderMarkdown, validateWorkflow } from './workflow-files.mjs'

function sample() {
  const draft = makeDraft('case-1', {
    manifest: {
      sessionID: 'session-1', startedAt: '2026-10-01T00:00:00Z',
      endedAt: '2026-10-01T00:01:00Z', status: 'complete',
      eventFile: 'events.jsonl',
    },
    manifestHash: 'abc',
    observations: [
      {
        observationID: 'frame-1', sessionOffsetSeconds: 5,
        applicationName: 'CRM', windowTitle: 'Customer', sourceChunk: 'screen-0001.mov',
        chunkOffsetSeconds: 5, previewFile: 'preview-0001.jpg',
      },
    ],
    events: [],
  })
  draft.workflow.steps.push({
    text: 'Opened the customer record.',
    basis: 'observed',
    evidenceRefs: ['frame-1'],
  })
  return draft
}

test('a cited observation produces a portable JSON and Markdown draft', () => {
  const draft = sample()
  assert.equal(validateWorkflow(draft), draft)
  const markdown = renderMarkdown(draft)
  assert.match(markdown, /Opened the customer record/)
  assert.match(markdown, /00:00:05 CRM/)
  assert.match(markdown, /preview-0001.jpg/)
})

test('a workflow claim cannot cite a fabricated observation', () => {
  const draft = sample()
  draft.workflow.steps[0].evidenceRefs = ['not-in-recording']
  assert.throws(() => validateWorkflow(draft), /Unknown evidence reference/)
})

test('an uncited claim needs an attributed human answer', () => {
  const draft = sample()
  draft.workflow.steps[0].evidenceRefs = []
  assert.throws(() => validateWorkflow(draft), /needs evidence/)
  draft.workflow.steps[0].basis = 'reported'
  draft.workflow.steps[0].basedOnHumanAnswer = {
    speaker: 'QA inspector',
    answeredAt: '2026-10-01T00:02:00Z',
    answer: 'I stamp the paper form before shipment.',
  }
  assert.equal(validateWorkflow(draft), draft)
})

test('retired media leaves readable source references without broken links', () => {
  const draft = sample()
  draft.review.rawMediaDisposition = 'deleted_after_review'
  const markdown = renderMarkdown(draft)
  assert.match(markdown, /00:00:05 CRM \(frame-1\)/)
  assert.doesNotMatch(markdown, /preview-0001.jpg/)
})

test('new workflow files keep gap analysis separate and allow an explicit no-workflow result', () => {
  const draft = sample()
  assert.equal(draft.schemaVersion, '1.1')
  assert.equal(draft.workflow.establishment, 'unassessed')
  assert.doesNotMatch(renderMarkdown(draft), /Potential improvements/)
  draft.workflow.establishment = 'not_established'
  assert.throws(() => validateWorkflow(draft), /cannot claim workflow steps/)
  draft.workflow.steps = []
  assert.equal(validateWorkflow(draft), draft)
  draft.workflow.opportunities = []
  assert.throws(() => validateWorkflow(draft), /outside workflow files/)
})

test('older workflow files remain readable for audit', () => {
  const draft = sample()
  draft.schemaVersion = '1.0'
  delete draft.workflow.establishment
  draft.workflow.opportunities = []
  assert.match(renderMarkdown(draft), /Potential improvements/)
})
