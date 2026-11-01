import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const sessionsRoot = join(homedir(), 'AEVN-Sessions')
const workflowsRoot = join(homedir(), 'AEVN-Workflows')

function fail(message) { throw new Error(message) }
function asArray(value, name) {
  if (!Array.isArray(value)) fail(`${name} must be an array`)
  return value
}
function asText(value, name) {
  if (typeof value !== 'string') fail(`${name} must be text`)
  return value
}
function timestamp(seconds) {
  const whole = Math.max(0, Math.floor(Number(seconds) || 0))
  return `${String(Math.floor(whole / 3600)).padStart(2, '0')}:${String(Math.floor(whole % 3600 / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`
}
function markdownSafe(value) {
  return String(value || '').replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll('\n', ' ')
}

export async function loadSession(sessionName) {
  if (!sessionName || basename(sessionName) !== sessionName) fail('Use a session directory name, not a path')
  const directory = join(sessionsRoot, sessionName)
  const manifestBytes = await readFile(join(directory, 'manifest.json'))
  const manifest = JSON.parse(manifestBytes)
  const observations = (await readFile(join(directory, 'observations.jsonl'), 'utf8'))
    .split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const events = (await readFile(join(directory, manifest.eventFile), 'utf8'))
    .split('\n').filter(Boolean).map((line) => JSON.parse(line))
  return {
    directory, manifest, observations, events,
    manifestHash: createHash('sha256').update(manifestBytes).digest('hex'),
  }
}

export function makeDraft(sessionName, session) {
  const { manifest, observations, events, manifestHash } = session
  const pauses = events
    .filter((event) => event.type === 'recording_paused' || event.type === 'recording_resumed')
    .map((event) => ({ event: event.type, at: timestamp(event.monotonicSeconds), reason: event.pauseReason || null }))
  return {
    schemaVersion: '1.1',
    session: {
      name: sessionName,
      id: manifest.sessionID,
      startedAt: manifest.startedAt,
      endedAt: manifest.endedAt,
      captureStatus: manifest.status,
      manifestSha256: manifestHash,
      sourceFile: 'observations.jsonl',
      evidenceCount: observations.length,
      pauseEvents: pauses,
    },
    review: {
      status: 'draft',
      reviewer: null,
      reviewedAt: null,
      rawMediaDisposition: 'retained',
      note: 'The recording remains available for reinspection until a person verifies this workflow.',
    },
    workflow: {
      establishment: 'unassessed',
      title: '',
      purpose: '',
      trigger: '',
      outcome: '',
      steps: [],
      questions: [],
      note: '',
    },
    evidence: observations.map((observation) => ({
      id: observation.observationID,
      at: timestamp(observation.sessionOffsetSeconds),
      seconds: observation.sessionOffsetSeconds,
      application: observation.applicationName || null,
      window: observation.windowTitle || null,
      sourceChunk: observation.sourceChunk,
      sourceOffsetSeconds: observation.chunkOffsetSeconds,
      previewFile: observation.previewFile || null,
      reviewedExcerpt: '',
    })),
  }
}

export function validateWorkflow(document) {
  if (!['1.0', '1.1'].includes(document.schemaVersion)) fail('Unsupported workflow schema')
  const refs = new Set(asArray(document.evidence, 'evidence').map((item) => asText(item.id, 'evidence id')))
  if (refs.size !== document.evidence.length) fail('Evidence IDs must be unique')
  const workflow = document.workflow || fail('Missing workflow')
  if (document.schemaVersion === '1.1') {
    if (!['unassessed', 'candidate', 'not_established', 'confirmed'].includes(workflow.establishment)) {
      fail('workflow.establishment must state whether a workflow is established')
    }
    if ('opportunities' in workflow) fail('Gap and improvement analysis belongs outside workflow files')
    if (workflow.establishment === 'not_established' && asArray(workflow.steps, 'steps').length) {
      fail('A not-established workflow cannot claim workflow steps')
    }
    if (workflow.establishment === 'confirmed' && document.review?.status !== 'verified') {
      fail('Confirmed workflows need verified review')
    }
  }
  asText(workflow.title, 'workflow.title')
  asText(workflow.purpose, 'workflow.purpose')
  asText(workflow.trigger, 'workflow.trigger')
  asText(workflow.outcome, 'workflow.outcome')
  for (const [section, label] of [
    ['steps', 'step'], ...(document.schemaVersion === '1.0' ? [['opportunities', 'opportunity']] : []), ['questions', 'question'],
  ]) {
    for (const item of asArray(workflow[section], section)) {
      asText(item.text, `${label}.text`)
      const support = asArray(item.evidenceRefs, `${label}.evidenceRefs`)
      for (const ref of support) if (!refs.has(ref)) fail(`Unknown evidence reference: ${ref}`)
      if (section !== 'questions' && support.length === 0 && !item.basedOnHumanAnswer) {
        fail(`${label} needs evidence or an attributed human answer`)
      }
      if (item.basedOnHumanAnswer) {
        const answer = item.basedOnHumanAnswer
        if (!answer.speaker || !answer.answeredAt || !answer.answer) {
          fail(`${label} human answer needs speaker, timestamp, and answer`)
        }
      }
      if (section === 'steps' && !['observed', 'reported', 'inferred'].includes(item.basis)) {
        fail('Each step needs a basis: observed, reported, or inferred')
      }
    }
  }
  if (document.review?.status === 'verified' && !document.review.reviewer) {
    fail('Verified workflows need a reviewer')
  }
  return document
}

export function renderMarkdown(document) {
  validateWorkflow(document)
  const { workflow, session, review } = document
  const evidence = new Map(document.evidence.map((item) => [item.id, item]))
  const cite = (item) => (item.evidenceRefs || [])
    .map((id) => {
      const source = evidence.get(id)
      const label = `${source.at} ${source.application || 'Screen'}`
      return review.rawMediaDisposition === 'retained'
        ? `[${label}](../../AEVN-Sessions/${encodeURIComponent(session.name)}/${encodeURIComponent(source.previewFile || source.sourceChunk)})`
        : `${label} (${source.id})`
    }).join(', ')
  const sourceLine = (item) => {
    const refs = cite(item)
    const answer = item.basedOnHumanAnswer
      ? `Employee/founder answer from ${item.basedOnHumanAnswer.speaker} at ${item.basedOnHumanAnswer.answeredAt}.`
      : ''
    return [refs, answer].filter(Boolean).join(' · ') || 'Needs a source'
  }
  const section = (heading, items, showBasis = false) => [
    `## ${heading}`, '',
    ...(items.length
      ? items.flatMap((item, index) => [
          `${index + 1}. ${item.text}${showBasis ? ` **[${item.basis}]**` : ''}`,
          `   - Source: ${sourceLine(item)}`,
        ])
      : ['None confirmed yet.']),
    '',
  ]
  return [
    `# ${workflow.title || 'Workflow awaiting review'}`, '',
    `Session: ${session.name} · Review: ${review.status} · Capture: ${session.captureStatus}`, '',
    ...(document.schemaVersion === '1.1' ? [`Workflow establishment: ${workflow.establishment}`, ''] : []),
    `Purpose: ${workflow.purpose || 'Not established'}`, '',
    `Trigger: ${workflow.trigger || 'Not established'}`, '',
    `Outcome: ${workflow.outcome || 'Not established'}`, '',
    ...section(document.schemaVersion === '1.1' ? 'Current workflow steps' : 'Observed workflow', workflow.steps, true),
    ...(document.schemaVersion === '1.0' ? section('Potential improvements to investigate', workflow.opportunities) : []),
    ...section('Questions for employees or founders', workflow.questions),
    '## Evidence index', '',
    '| Time | Application | Window | Reviewed excerpt | ID |', '| --- | --- | --- | --- | --- |',
    ...document.evidence.map((item) =>
      `| ${item.at} | ${markdownSafe(item.application)} | ${markdownSafe(item.window)} | ${markdownSafe(item.reviewedExcerpt)} | ${item.id} |`),
    '', `Review note: ${review.note || 'None'}`, '',
    `Analyst note: ${workflow.note || 'None'}`, '',
  ].join('\n')
}

export async function writeWorkflowFiles(document, outputDirectory) {
  validateWorkflow(document)
  await mkdir(outputDirectory, { recursive: true })
  await writeFile(join(outputDirectory, 'workflow.json'), JSON.stringify(document, null, 2) + '\n')
  await writeFile(join(outputDirectory, 'workflow.md'), renderMarkdown(document))
}

async function main() {
  const [command, sessionName] = process.argv.slice(2)
  if (!['create', 'render', 'validate'].includes(command) || !sessionName) {
    fail('Usage: node scripts/workflow-files.mjs <create|render|validate> <session-name>')
  }
  const outputDirectory = resolve(workflowsRoot, sessionName)
  if (command === 'create') {
    try {
      await readFile(join(outputDirectory, 'workflow.json'))
      fail('A workflow draft already exists; use render after editing it')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    const session = await loadSession(sessionName)
    const draft = makeDraft(sessionName, session)
    await writeWorkflowFiles(draft, outputDirectory)
  } else {
    const document = JSON.parse(await readFile(join(outputDirectory, 'workflow.json'), 'utf8'))
    validateWorkflow(document)
    if (command === 'render') await writeFile(join(outputDirectory, 'workflow.md'), renderMarkdown(document))
  }
  process.stdout.write(`${outputDirectory}\n`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1 })
}
