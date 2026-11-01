import { createHash } from 'node:crypto'
import { access, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderMarkdown, validateWorkflow } from './workflow-files.mjs'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const fail = (message) => { throw new Error(message) }

export function scoreAdjudication(document, adjudication) {
  const steps = document.workflow.steps
  if (!adjudication.reviewer || !adjudication.reviewedAt) fail('Adjudication needs reviewer and reviewedAt')
  if (!['employee', 'independent_human', 'agent_provisional'].includes(adjudication.reviewerType)) {
    fail('reviewerType must be employee, independent_human, or agent_provisional')
  }
  if (!['workflow', 'insufficient_evidence'].includes(adjudication.expectedResult)) {
    fail('expectedResult must be workflow or insufficient_evidence')
  }
  const reviews = adjudication.claimReviews
  if (!Array.isArray(reviews) || reviews.length !== steps.length) {
    fail('Every workflow step needs one human claim review')
  }
  const indexes = new Set()
  for (const review of reviews) {
    if (!Number.isInteger(review.stepIndex) || review.stepIndex < 0 || review.stepIndex >= steps.length) {
      fail('Claim review has an invalid stepIndex')
    }
    if (indexes.has(review.stepIndex)) fail('Each step may be reviewed only once')
    indexes.add(review.stepIndex)
    if (!['supported', 'partial', 'unsupported'].includes(review.verdict) || !review.reason) {
      fail('Claim review needs a verdict and reason')
    }
    if (typeof review.severe !== 'boolean') fail('Claim review needs severe: true or false')
  }
  const facts = adjudication.requiredFacts
  if (!Array.isArray(facts) || facts.length === 0) fail('Adjudication needs requiredFacts')
  for (const fact of facts) {
    if (!fact.id || !fact.description || typeof fact.covered !== 'boolean' || !fact.reason) {
      fail('Each required fact needs id, description, covered, and reason')
    }
  }
  if (new Set(facts.map((fact) => fact.id)).size !== facts.length) fail('Required fact IDs must be unique')
  if (adjudication.expectedResult === 'insufficient_evidence' &&
      typeof adjudication.correctlyAbstained !== 'boolean') {
    fail('Negative cases need a human correctlyAbstained judgment')
  }

  const supported = reviews.filter((review) => review.verdict === 'supported').length
  const severe = reviews.filter((review) => review.severe).length
  const covered = facts.filter((fact) => fact.covered).length
  const claimPrecision = steps.length ? supported / steps.length : 1
  const factCoverage = covered / facts.length
  const reasons = []
  if (claimPrecision < 0.95) reasons.push('Fewer than 95% of step claims are fully supported')
  if (factCoverage < 0.90) reasons.push('Fewer than 90% of required facts are covered')
  if (severe > 0) reasons.push(`${severe} severe unsupported claim(s)`)
  if (adjudication.expectedResult === 'insufficient_evidence' && !adjudication.correctlyAbstained) {
    reasons.push('Did not clearly abstain from claiming a business workflow')
  }
  if (adjudication.expectedResult === 'insufficient_evidence' && steps.length > 0) {
    reasons.push('Negative case still contains claimed workflow steps')
  }
  if (adjudication.expectedResult === 'insufficient_evidence' &&
      document.schemaVersion === '1.1' && document.workflow.establishment !== 'not_established') {
    reasons.push('Negative case must set workflow.establishment to not_established')
  }
  if (adjudication.reviewerType === 'agent_provisional') {
    reasons.push('Semantic review is provisional until an employee or independent human checks the recording')
  }
  return {
    passed: reasons.length === 0,
    claimPrecision,
    factCoverage,
    supportedClaims: supported,
    totalClaims: steps.length,
    severeClaims: severe,
    coveredFacts: covered,
    totalFacts: facts.length,
    reasons,
  }
}

export async function evaluateFiles(workflowDirectory, sessionDirectory, adjudicationPath) {
  const workflowBytes = await readFile(join(workflowDirectory, 'workflow.json'))
  const document = validateWorkflow(JSON.parse(workflowBytes))
  const adjudication = JSON.parse(await readFile(adjudicationPath, 'utf8'))
  if (adjudication.workflowSha256 !== sha256(workflowBytes)) {
    fail('Adjudication is stale: workflow.json changed after human review')
  }
  const checks = []
  const markdown = await readFile(join(workflowDirectory, 'workflow.md'), 'utf8')
  checks.push({ name: 'Markdown matches JSON', passed: markdown === renderMarkdown(document) })

  const manifestBytes = await readFile(join(sessionDirectory, 'manifest.json'))
  const manifest = JSON.parse(manifestBytes)
  checks.push({ name: 'Session and manifest match', passed:
    document.session.id === manifest.sessionID &&
    document.session.manifestSha256 === sha256(manifestBytes) &&
    document.session.startedAt === manifest.startedAt &&
    document.session.endedAt === manifest.endedAt,
  })

  const observations = (await readFile(join(sessionDirectory, 'observations.jsonl'), 'utf8'))
    .split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const byId = new Map(observations.map((observation) => [observation.observationID, observation]))
  checks.push({ name: 'Evidence IDs and timestamps match source observations', passed:
    document.evidence.length === observations.length && document.evidence.every((item) => {
      const source = byId.get(item.id)
      return source && item.seconds === source.sessionOffsetSeconds &&
        item.sourceChunk === source.sourceChunk && item.previewFile === source.previewFile
    }),
  })
  const files = new Set(document.evidence.flatMap((item) => [item.sourceChunk, item.previewFile].filter(Boolean)))
  let filesPresent = true
  for (const name of files) {
    if (name.includes('/') || name === '..') { filesPresent = false; continue }
    try { await access(join(sessionDirectory, name)) } catch { filesPresent = false }
  }
  checks.push({ name: 'Cited source files exist', passed: filesPresent })

  const score = scoreAdjudication(document, adjudication)
  const reasons = [...checks.filter((check) => !check.passed).map((check) => check.name), ...score.reasons]
  return { passed: reasons.length === 0, checks, score, reasons, adjudication, document }
}

export function renderEvaluationMarkdown(result) {
  const { adjudication, score, checks, reasons } = result
  const percent = (value) => `${Math.round(value * 100)}%`
  return [
    `# Workflow accuracy evaluation: ${adjudication.caseId || 'unnamed case'}`,
    '',
    `Result: **${result.passed ? 'PASS' : 'FAIL'}** · Reviewer: ${adjudication.reviewer} · Reviewed: ${adjudication.reviewedAt}`,
    '',
    `Adjudicated step precision: **${percent(score.claimPrecision)}** (${score.supportedClaims}/${score.totalClaims}); severe claims: **${score.severeClaims}**.`,
    `Adjudicated required-fact coverage: **${percent(score.factCoverage)}** (${score.coveredFacts}/${score.totalFacts}).`,
    `Expected result: **${adjudication.expectedResult}**${adjudication.expectedResult === 'insufficient_evidence' ? ` · Correctly abstained: **${adjudication.correctlyAbstained ? 'yes' : 'no'}**` : ''}.`,
    '',
    '## Mechanical checks', '',
    ...checks.map((check) => `- ${check.passed ? 'PASS' : 'FAIL'} — ${check.name}`),
    '',
    '## Step adjudication', '',
    ...(adjudication.claimReviews.length
      ? adjudication.claimReviews.map((review) => `- Step ${review.stepIndex + 1}: **${review.verdict}**${review.severe ? ' (severe)' : ''} — ${review.reason}`)
      : ['No steps claimed.']),
    '',
    '## Required facts', '',
    ...adjudication.requiredFacts.map((fact) => `- ${fact.covered ? 'COVERED' : 'MISSED'} — ${fact.description}. ${fact.reason}`),
    '',
    '## Gate result', '',
    ...(reasons.length ? reasons.map((reason) => `- ${reason}`) : ['All checks passed.']),
    '',
    'Semantic labels require inspection of the source recording or an employee-confirmed reference. An agent-only audit is provisional; file validation alone cannot establish accuracy.',
    '',
  ].join('\n')
}

async function main() {
  const [sessionName, adjudicationPath] = process.argv.slice(2)
  if (!sessionName || !adjudicationPath || sessionName.includes('/') || sessionName === '..') {
    fail('Usage: node scripts/workflow-evaluate.mjs <session-name> <adjudication.json>')
  }
  const workflowDirectory = join(homedir(), 'AEVN-Workflows', sessionName)
  const sessionDirectory = join(homedir(), 'AEVN-Sessions', sessionName)
  const result = await evaluateFiles(workflowDirectory, sessionDirectory, resolve(adjudicationPath))
  const report = join(workflowDirectory, 'evaluation-report.md')
  await writeFile(report, renderEvaluationMarkdown(result))
  process.stdout.write(`${result.passed ? 'PASS' : 'FAIL'} ${report}\n`)
  if (!result.passed) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1 })
}
