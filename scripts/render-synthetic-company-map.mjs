import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

function requireText(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} must be nonempty text`)
}

export function validateSyntheticMap(map) {
  if (map.schemaVersion !== 'synthetic-company-map/1.0') throw new Error('Unsupported synthetic map schema')
  if (map.provenance?.kind !== 'synthetic_composite' || map.provenance?.recordingExists !== false) {
    throw new Error('Synthetic fixtures must explicitly state that no recording exists')
  }
  requireText(map.company?.name, 'company.name')
  requireText(map.company?.description, 'company.description')
  const sourceIds = new Set()
  for (const source of map.sources || []) {
    requireText(source.id, 'source.id')
    requireText(source.url, 'source.url')
    requireText(source.title, 'source.title')
    if (!['official_documentation', 'practitioner_anecdote'].includes(source.type)) throw new Error(`Invalid source type: ${source.id}`)
    if (sourceIds.has(source.id)) throw new Error(`Duplicate source: ${source.id}`)
    sourceIds.add(source.id)
  }
  const workflows = new Set()
  const stepIds = new Set()
  for (const workflow of map.workflows || []) {
    for (const key of ['id', 'title', 'trigger', 'outcome']) requireText(workflow[key], `${workflow.id}.${key}`)
    if (workflows.has(workflow.id)) throw new Error(`Duplicate workflow: ${workflow.id}`)
    workflows.add(workflow.id)
    if (!Array.isArray(workflow.steps) || workflow.steps.length < 2) throw new Error(`Workflow ${workflow.id} needs steps`)
    for (const step of workflow.steps) {
      for (const key of ['id', 'owner', 'action', 'artifact']) requireText(step[key], `${workflow.id}.${key}`)
      if (stepIds.has(step.id)) throw new Error(`Duplicate step: ${step.id}`)
      stepIds.add(step.id)
      if (!['documented_capability', 'practitioner_pattern', 'scenario_assumption'].includes(step.basis)) {
        throw new Error(`Invalid basis for ${step.id}`)
      }
      if (!Array.isArray(step.sourceRefs) || (!step.sourceRefs.length && step.basis !== 'scenario_assumption')) {
        throw new Error(`Step ${step.id} needs source references unless it is an explicit scenario assumption`)
      }
      for (const id of step.sourceRefs) if (!sourceIds.has(id)) throw new Error(`Unknown source ${id} on ${step.id}`)
    }
  }
  if (!workflows.size) throw new Error('Map needs workflows')
  for (const workflow of map.workflows) {
    for (const id of workflow.next || []) if (!workflows.has(id)) throw new Error(`Unknown next workflow: ${id}`)
  }
  return map
}

export function renderSyntheticMap(map) {
  validateSyntheticMap(map)
  const cite = (refs) => refs.map((id) => `[${id}](#${id})`).join(', ') || 'scenario assumption'
  const lines = [
    `# ${map.company.name}: synthetic workflow map`, '',
    '**Simulation. No company was recorded or interviewed.** This is a research-grounded composite fixture for testing workflow extraction, review, and file handling. It is not evidence that a real business uses these exact policies or steps.', '',
    map.company.description, '',
    `Coverage: ${map.coverage}`, '',
    '## Operating setup', '',
    ...map.company.operatingSetup.map((item) => `- ${item}`), '',
    '## Roles and systems', '',
    ...map.company.roles.map((item) => `- **${item.name}:** ${item.responsibility}`), '',
    ...map.company.systems.map((item) => `- **${item.name}:** ${item.use}`), '',
    '## Workflow connections', '',
    ...map.workflows.map((flow) => `- **${flow.id}:** ${flow.title}${flow.next?.length ? ` → ${flow.next.join(', ')}` : ''}`), '',
  ]
  for (const flow of map.workflows) {
    lines.push(`## ${flow.title} (${flow.id})`, '', `Trigger: ${flow.trigger}`, '', `Outcome: ${flow.outcome}`, '')
    if (flow.inputs?.length) lines.push(`Inputs: ${flow.inputs.join('; ')}`, '')
    for (const [index, step] of flow.steps.entries()) {
      lines.push(`${index + 1}. **${step.owner}:** ${step.action}  `)
      lines.push(`   Record: ${step.artifact}. Basis: ${step.basis}. Sources: ${cite(step.sourceRefs)}.`)
      if (step.if) lines.push(`   Branch: ${step.if}`)
    }
    lines.push('')
    if (flow.exceptions?.length) lines.push('Exceptions:', '', ...flow.exceptions.map((item) => `- ${item}`), '')
  }
  lines.push('## Questions a real employee must answer', '', ...map.questions.map((q) => `- ${q}`), '')
  lines.push('## Sources', '')
  for (const source of map.sources) lines.push(`- <a id="${source.id}"></a>**${source.id}:** [${source.title}](${source.url}) (${source.type}). ${source.use}`)
  lines.push('', 'Vendor documentation establishes product behavior; Reddit posts are individual practitioner reports. The company configuration, staffing, thresholds, and any uncited step are explicit test assumptions.', '')
  return lines.join('\n')
}

async function main() {
  const [path, flag] = process.argv.slice(2)
  if (!path || (flag && flag !== '--check')) throw new Error('Usage: node scripts/render-synthetic-company-map.mjs <company-map.json> [--check]')
  const map = validateSyntheticMap(JSON.parse(await readFile(path, 'utf8')))
  const markdown = renderSyntheticMap(map)
  const target = resolve(path).replace(/\.json$/, '.md')
  if (target === resolve(path)) throw new Error('Input file must end in .json')
  if (flag === '--check') {
    const existing = await readFile(target, 'utf8')
    if (existing !== markdown) throw new Error(`${target} does not match JSON`)
  } else {
    await writeFile(target, markdown)
  }
  process.stdout.write(`${target}\n`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1 })
}
