import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const fixtureDir = join(root, 'test-artifacts', 'brain-evals')
const args = process.argv.slice(2)
const option = (name, fallback) => {
  const at = args.indexOf(name)
  return at === -1 ? fallback : args[at + 1]
}
const models = option('--models', 'gpt-6.1-sol,gpt-6-luna').split(',').map(x => x.trim()).filter(Boolean)
const selectedCase = option('--case', '')
const packetPath = option('--packet', '')
const dryRun = args.includes('--dry-run')
const cases = JSON.parse(await readFile(join(fixtureDir, 'cases.json'), 'utf8'))
const gold = JSON.parse(await readFile(join(fixtureDir, 'gold.json'), 'utf8'))
const chosen = packetPath
  ? [JSON.parse(await readFile(resolve(packetPath), 'utf8'))]
  : selectedCase ? cases.filter(x => x.id === selectedCase) : cases
if (!chosen.length || !models.length) throw new Error('No cases or models selected')
for (const packet of chosen) {
  if (!/^[a-z0-9-]+$/.test(packet.id) || !Array.isArray(packet.observations) || !packet.observations.length) {
    throw new Error('Each packet needs a safe id and a nonempty observations array')
  }
  const ids = packet.observations.map(x => x.id)
  if (new Set(ids).size !== ids.length || ids.some(x => typeof x !== 'string')) throw new Error(`${packet.id}: observation IDs must be unique strings`)
}

const item = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const text = { type: 'string' }
const refs = { type: 'array', items: text }
const schema = item({
  workflow: { type: 'array', items: item({ step: text, evidenceRefs: refs, certainty: { type: 'string', enum: ['observed', 'inferred'] } }) },
  uncertainties: { type: 'array', items: item({ unknown: text, whyItMatters: text, evidenceRefs: refs }) },
  questions: { type: 'array', items: item({ ask: text, askWhom: text, why: text, evidenceRefs: refs }) },
  prematureAutomationRisk: text
})

const system = `You are mapping a company's current workflow from incomplete evidence. The packet is synthetic. Reconstruct only supported steps, mark inference, identify meaningful unknowns, and ask the smallest set of pointed questions to the person who can answer. Pay special attention to off-screen physical work, handoffs, approvals, and status labels that may not prove real-world completion. Do not invent missing facts, claim to know an employee's answer, or propose a new automation yet. Do not use tools or outside files. Return JSON only in the required schema. Every evidenceRefs entry must be an observation ID from the packet. If an uncertainty has no direct observation, cite the adjacent observations that expose it.`
const makePrompt = (caseFile) => `${system}\n\nEvidence packet:\n${JSON.stringify(caseFile, null, 2)}`

async function callCodex(model, caseFile) {
  const isolated = await mkdtemp(join(tmpdir(), 'aevn-brain-'))
  try {
    const schemaPath = join(isolated, 'schema.json')
    const responsePath = join(isolated, 'response.json')
    await writeFile(schemaPath, JSON.stringify(schema))
    return await new Promise((done) => {
      const child = spawn('codex', [
        'exec', '--skip-git-repo-check', '--ephemeral', '-s', 'read-only',
        '-C', isolated, '-m', model, '--output-schema', schemaPath,
        '-o', responsePath, '-'
      ], { cwd: isolated, env: process.env, stdio: ['pipe', 'ignore', 'pipe'] })
      let errors = ''
      const timer = setTimeout(() => child.kill('SIGTERM'), 150_000)
      child.stderr.on('data', chunk => { errors = (errors + chunk.toString()).slice(-5000) })
      child.stdin.end(makePrompt(caseFile))
      child.on('error', error => { clearTimeout(timer); done({ error: error.message }) })
      child.on('close', async code => {
        clearTimeout(timer)
        if (code !== 0) return done({ error: `codex exit ${code}: ${errors.slice(-700)}` })
        try { done({ output: JSON.parse(await readFile(responsePath, 'utf8')) }) }
        catch (error) { done({ error: `Invalid model output: ${error.message}` }) }
      })
    })
  } finally { await rm(isolated, { recursive: true, force: true }) }
}

function checkOutput(output, caseFile) {
  const issues = []
  const allowed = new Set(caseFile.observations.map(x => x.id))
  for (const section of ['workflow', 'uncertainties', 'questions']) {
    if (!Array.isArray(output?.[section])) { issues.push(`${section} is missing`); continue }
    for (const [index, entry] of output[section].entries()) {
      if (!Array.isArray(entry.evidenceRefs) || entry.evidenceRefs.length === 0) issues.push(`${section}[${index}] lacks evidence`)
      for (const ref of entry.evidenceRefs || []) if (!allowed.has(ref)) issues.push(`${section}[${index}] cites invalid ${ref}`)
    }
  }
  return issues
}

const runName = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')
const runDir = join(fixtureDir, 'runs', runName)
await mkdir(runDir, { recursive: true })
const results = []
for (const caseFile of chosen) {
  for (const model of models) {
    process.stdout.write(`${caseFile.id} / ${model}: `)
    const result = dryRun ? { output: null, prompt: makePrompt(caseFile) } : await callCodex(model, caseFile)
    const issues = result.output ? checkOutput(result.output, caseFile) : []
    const record = { caseId: caseFile.id, model, ...result, issues }
    results.push(record)
    await writeFile(join(runDir, `${caseFile.id}--${model}.json`), `${JSON.stringify(record, null, 2)}\n`)
    process.stdout.write(`${result.error ? 'FAILED' : dryRun ? 'PROMPT ONLY' : `done; ${issues.length} structural issue(s)`}\n`)
  }
}

const lines = [
  '# Blind workflow-brain pilot', '',
  `Run: ${runName}. Synthetic cases only; no recording or employee interview was used.`, '',
  'Every candidate saw the same case packet and response schema. The answer key was not in the model working directory. Structural checks below do not score semantic quality.', ''
]
for (const caseFile of chosen) {
  const key = packetPath ? null : gold.find(x => x.id === caseFile.id)
  lines.push(`## ${caseFile.id}`, '')
  if (key) lines.push(`Withheld synthetic truth: ${key.withheldSyntheticTruth}`, '',
    'Review each model against these criteria:', '', ...key.reviewCriteria.map(x => `- ${x}`), '')
  else lines.push('No withheld answer key was supplied. Review the cited claims and questions with the employee who did the work.', '')
  for (const record of results.filter(x => x.caseId === caseFile.id)) {
    lines.push(`### ${record.model}`, '')
    if (record.error) { lines.push(`Run failed: ${record.error}`, ''); continue }
    if (!record.output) { lines.push('Dry run; no response.', ''); continue }
    lines.push(`Workflow steps: ${record.output.workflow?.length ?? 0}; uncertainties: ${record.output.uncertainties?.length ?? 0}; questions: ${record.output.questions?.length ?? 0}. Structural issues: ${record.issues.length ? record.issues.join('; ') : 'none'}.`, '')
    for (const q of record.output.questions || []) lines.push(`- **${q.askWhom}:** ${q.ask} (${q.evidenceRefs.join(', ')})`)
    lines.push('', `Premature automation risk: ${record.output.prematureAutomationRisk || 'not stated'}`, '')
  }
}
lines.push('## Human adjudication', '', 'For each model and case, check the four criteria above, mark unsupported assertions separately, and record whether an employee could answer the questions. A plausible guess is not discovery of the withheld fact. Do not rank models from structure counts alone.', '')
await writeFile(join(runDir, 'comparison.md'), `${lines.join('\n')}\n`)
console.log(`Report: ${join(runDir, 'comparison.md')}`)
