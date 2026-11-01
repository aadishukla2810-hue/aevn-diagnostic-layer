import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { evaluateFiles, scoreAdjudication } from './workflow-evaluate.mjs'
import { makeDraft, writeWorkflowFiles } from './workflow-files.mjs'

const document = { workflow: { steps: [{ text: 'Verified the order against the paper form.' }] } }
const reviewed = () => ({
  reviewer: 'Employee who performed the task',
  reviewerType: 'employee',
  reviewedAt: '2026-10-02',
  expectedResult: 'workflow',
  claimReviews: [{ stepIndex: 0, verdict: 'supported', severe: false, reason: 'Seen in the recording and confirmed by the employee.' }],
  requiredFacts: [{ id: 'paper-check', description: 'Paper verification happens before approval', covered: true, reason: 'The step describes it.' }],
})

test('a fully supported and covered workflow passes human review', () => {
  const result = scoreAdjudication(document, reviewed())
  assert.equal(result.passed, true)
  assert.equal(result.claimPrecision, 1)
  assert.equal(result.factCoverage, 1)
})

test('an unsupported step and omitted fact fail even when JSON is structurally valid', () => {
  const review = reviewed()
  review.claimReviews[0] = { stepIndex: 0, verdict: 'unsupported', severe: true, reason: 'The screen never shows this action.' }
  review.requiredFacts[0].covered = false
  const result = scoreAdjudication(document, review)
  assert.equal(result.passed, false)
  assert.equal(result.severeClaims, 1)
  assert.equal(result.factCoverage, 0)
})

test('a negative case passes only when it explicitly avoids claiming a workflow', () => {
  const review = reviewed()
  review.expectedResult = 'insufficient_evidence'
  review.correctlyAbstained = false
  review.claimReviews = []
  const negativeDocument = { schemaVersion: '1.1', workflow: { establishment: 'not_established', steps: [] } }
  assert.equal(scoreAdjudication(negativeDocument, review).passed, false)
  review.correctlyAbstained = true
  assert.equal(scoreAdjudication(negativeDocument, review).passed, true)
  assert.equal(scoreAdjudication(document, reviewedWithNegativeResult()).passed, false)
})

function reviewedWithNegativeResult() {
  const review = reviewed()
  review.expectedResult = 'insufficient_evidence'
  review.correctlyAbstained = true
  return review
}

test('an agent-only audit cannot certify semantic accuracy', () => {
  const review = reviewed()
  review.reviewerType = 'agent_provisional'
  assert.equal(scoreAdjudication(document, review).passed, false)
})

test('every claimed step must receive an independent review', () => {
  const review = reviewed()
  review.claimReviews = []
  assert.throws(() => scoreAdjudication(document, review), /Every workflow step/)
})

test('generated JSON, Markdown, and cited media pass an end-to-end reviewed case', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aevn-workflow-eval-'))
  try {
    const sessionDirectory = join(root, 'session')
    const workflowDirectory = join(root, 'workflow')
    const { mkdir } = await import('node:fs/promises')
    await mkdir(sessionDirectory)
    const manifest = {
      sessionID: 'fixture-session', startedAt: '2026-10-02T00:00:00Z',
      endedAt: '2026-10-02T00:01:00Z', status: 'complete', eventFile: 'events.jsonl',
    }
    const manifestBytes = Buffer.from(JSON.stringify(manifest))
    await writeFile(join(sessionDirectory, 'manifest.json'), manifestBytes)
    const observation = {
      observationID: 'frame-1', sessionOffsetSeconds: 5, applicationName: 'CRM',
      windowTitle: 'Customer', sourceChunk: 'screen-0001.mov', chunkOffsetSeconds: 5,
      previewFile: 'preview-0001.jpg',
    }
    await writeFile(join(sessionDirectory, 'observations.jsonl'), JSON.stringify(observation) + '\n')
    await writeFile(join(sessionDirectory, 'events.jsonl'), '')
    await writeFile(join(sessionDirectory, 'screen-0001.mov'), 'fixture media')
    await writeFile(join(sessionDirectory, 'preview-0001.jpg'), 'fixture preview')
    const draft = makeDraft('fixture-session', {
      manifest, manifestHash: createHash('sha256').update(manifestBytes).digest('hex'),
      observations: [observation], events: [],
    })
    draft.workflow.establishment = 'confirmed'
    draft.workflow.steps.push({ text: 'Verified the order against the paper form.', basis: 'observed', evidenceRefs: ['frame-1'] })
    draft.review.status = 'verified'
    draft.review.reviewer = 'Employee who performed the task'
    await writeWorkflowFiles(draft, workflowDirectory)
    const bytes = await readFile(join(workflowDirectory, 'workflow.json'))
    const adjudication = reviewed()
    adjudication.workflowSha256 = createHash('sha256').update(bytes).digest('hex')
    const assessmentPath = join(root, 'assessment.json')
    await writeFile(assessmentPath, JSON.stringify(adjudication))
    assert.equal((await evaluateFiles(workflowDirectory, sessionDirectory, assessmentPath)).passed, true)
    await writeFile(join(workflowDirectory, 'workflow.md'), 'stale Markdown')
    const stale = await evaluateFiles(workflowDirectory, sessionDirectory, assessmentPath)
    assert.equal(stale.passed, false)
    assert.ok(stale.reasons.includes('Markdown matches JSON'))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
