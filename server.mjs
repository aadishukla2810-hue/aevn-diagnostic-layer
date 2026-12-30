import { createServer } from 'node:http'
import { createReadStream, existsSync } from 'node:fs'
import { cp, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CompanyMapStore } from './lib/company-map-store.mjs'
import { companyMapApi } from './lib/company-map-api.mjs'
import { ActivityMapIngest } from './lib/activity-map-ingest.mjs'
import { organizationStore } from './lib/organization.mjs'
import { workspaceApi } from './lib/workspace-api.mjs'

const port = Number(process.env.PORT || 5173)
const production = process.env.NODE_ENV === 'production'
const root = dirname(fileURLToPath(import.meta.url))
const workspaceDirectory = resolve(process.env.AEVN_WORKSPACE_DATA || join(homedir(), 'Library', 'Application Support', 'AEVN Workspace'))
if (workspaceDirectory === root || workspaceDirectory.startsWith(root + sep)) throw Error('Keep workspace accounts outside the served project.')
const handleWorkspace = workspaceApi(organizationStore(workspaceDirectory))
const companyMapStore = new CompanyMapStore(process.env.AEVN_COMPANY_DATA || join(root, '.aevn-company-data'))
const activityMapper = new ActivityMapIngest({ store: companyMapStore,
  ledgerRoot: join(homedir(), 'Library', 'Application Support', 'AEVN Mapper', 'activity-inputs'),
  publicRoot: root, model: process.env.AEVN_MAP_MODEL || 'gpt-6.1-sol' })
const handleCompanyMap = companyMapApi(companyMapStore, { activityMapper })
const observerRoot = join(root, 'observer-macos')
const observerBinary = join(observerRoot, '.build', 'release', 'aevn-observer')
const packagedRecorder = join(root, 'releases', 'AEVN Recorder.app')
const recorderInstaller = join(root, 'releases', 'AEVN-Recorder-macOS.dmg')
const installedRecorder = '/Applications/AEVN Recorder.app'
const recorderBackupsRoot = join(homedir(), 'Library', 'Application Support', 'AEVN Installer Backups')
const nativeRecorderStateFile = join(homedir(), 'Library', 'Application Support', 'AEVN Recorder', 'recorder-state.json')
const installedRecorderBinary = join(installedRecorder, 'Contents', 'MacOS', 'AEVN Recorder')
const observerApp = process.env.AEVN_RECORDER_APP
  || (existsSync(installedRecorder) ? installedRecorder : packagedRecorder)
const observerSessionsRoot = join(homedir(), 'AEVN-Sessions')
const observerControlFile = join('/tmp', `aevn-observer-${process.pid}.stop`)
const observerStatusFile = join('/tmp', `aevn-observer-${process.pid}.session`)
const pendingReviewExports = new Map()

let observerProcess = null
let observerLaunchedAsApp = false
let observerState = {
  status: 'idle',
  captureMode: 'redacted_video',
  sessionPath: null,
  sessionName: null,
  startedAt: null,
  message: 'Ready to record a workflow.',
  error: null,
}

function runProcess(command, args, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => { stdout += chunk.toString() })
    child.stderr.on('data', (chunk) => { stderr += chunk.toString() })
    child.once('error', rejectPromise)
    child.once('close', (code) => {
      if (code === 0) resolvePromise({ stdout, stderr })
      else rejectPromise(new Error(stderr.trim() || stdout.trim() || `${command} exited with ${code}`))
    })
  })
}

async function installRecorder() {
  if (existsSync(join(root, 'releases', '.update-pending'))) throw new Error('The desktop update is still being signed. Please try again after it is ready.')
  const state = await nativeRecorderState()
  if (state && ['recording', 'paused', 'stopping', 'processing'].includes(state.status)) throw new Error('Finish your recording before installing an update.')
  if (!existsSync(packagedRecorder)) throw new Error('The AEVN Recorder package is missing')
  await runProcess('/usr/bin/codesign', ['--verify', '--deep', '--strict', packagedRecorder])
  if (existsSync(installedRecorder)) {
    await runProcess('/usr/bin/pkill', ['-x', 'AEVN Recorder']).catch(() => {})
    await mkdir(recorderBackupsRoot, { recursive: true })
    const backupName = `AEVN Recorder ${new Date().toISOString().replaceAll(':', '-')}.app`
    await rename(installedRecorder, join(recorderBackupsRoot, backupName))
  }
  await cp(packagedRecorder, installedRecorder, { recursive: true, preserveTimestamps: true })
  // LaunchServices can briefly return -600 while the replaced process exits.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await runProcess('/usr/bin/open', ['-a', installedRecorder])
      break
    } catch (error) {
      if (attempt === 3) throw error
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
  return { installed: true, path: installedRecorder }
}

async function ensureObserverBuilt() {
  if (existsSync(observerBinary)) return
  observerState = { ...observerState, status: 'preparing', message: 'Preparing the local recorder…', error: null }
  await runProcess('swift', ['build', '-c', 'release'], { cwd: observerRoot })
}

async function startObserver() {
  if (observerProcess) throw new Error('A recording is already running')
  await mkdir(observerSessionsRoot, { recursive: true })
  await ensureObserverBuilt()

  observerState = {
    status: 'starting',
    sessionPath: null,
    sessionName: null,
    startedAt: new Date().toISOString(),
    message: 'Waiting for macOS screen access…',
    error: null,
  }

  await Promise.all([
    unlink(observerControlFile).catch(() => {}),
    unlink(observerStatusFile).catch(() => {}),
  ])

  const recordArguments = [
    'record', '--bitrate', '500000', '--chunk-seconds', '300',
    '--output', observerSessionsRoot, '--control-file', observerControlFile, '--status-file', observerStatusFile,
  ]
  observerLaunchedAsApp = existsSync(observerApp)
  const command = observerLaunchedAsApp ? '/usr/bin/open' : observerBinary
  const commandArguments = observerLaunchedAsApp
    ? ['-n', '-W', observerApp, '--args', ...recordArguments]
    : recordArguments
  const child = spawn(command, commandArguments, { cwd: observerRoot, stdio: ['ignore', 'pipe', 'pipe'] })
  observerProcess = child
  let recorderError = ''

  const setSession = (sessionPath) => {
    if (!sessionPath || observerState.sessionPath) return
    observerState = {
      ...observerState,
      status: 'recording',
      sessionPath,
      sessionName: basename(sessionPath),
      message: 'Recording locally. Capture follows the employee across displays.',
    }
  }

  const consumeOutput = (text) => {
    for (const line of text.split('\n')) {
      if (line.startsWith('Session: ')) {
        setSession(line.slice('Session: '.length).trim())
      }
    }
  }

  const sessionWatcher = setInterval(async () => {
    try { setSession((await readFile(observerStatusFile, 'utf8')).trim()) } catch {}
  }, 250)

  child.stdout.on('data', (chunk) => consumeOutput(chunk.toString()))
  child.stderr.on('data', (chunk) => {
    const message = chunk.toString().trim()
    if (message) {
      recorderError = `${recorderError}\n${message}`.trim()
      observerState = { ...observerState, message }
    }
  })
  child.once('error', (error) => {
    observerProcess = null
    observerState = { ...observerState, status: 'error', error: error.message, message: 'The recorder could not start.' }
  })
  child.once('close', async (code) => {
    clearInterval(sessionWatcher)
    observerProcess = null
    try { setSession((await readFile(observerStatusFile, 'utf8')).trim()) } catch {}
    if (code !== 0 && observerState.status !== 'stopping') {
      observerState = {
        ...observerState,
        status: 'error',
        error: recorderError || `Recorder exited with ${code}`,
        message: 'The recording stopped unexpectedly.',
      }
      return
    }
    if (!observerState.sessionPath) {
      observerState = {
        ...observerState,
        status: 'error',
        error: recorderError || 'Screen Recording permission was not granted.',
        message: 'Allow Screen Recording in macOS Settings, then try again.',
      }
      return
    }
    observerState = { ...observerState, status: 'processing', message: 'Finding distinct screens and reading visible text locally…' }
    try {
      await runProcess(observerBinary, ['extract', observerState.sessionPath], { cwd: observerRoot })
      observerState = { ...observerState, status: 'complete', message: 'The workflow evidence is ready to inspect.' }
    } catch (error) {
      observerState = { ...observerState, status: 'error', error: error.message, message: 'The recording was saved, but local extraction failed.' }
    }
  })

  return observerState
}

async function stopObserver() {
  if (!observerProcess) throw new Error('No recording is currently running')
  observerState = { ...observerState, status: 'stopping', message: 'Closing the activity session safely…' }
  if (observerLaunchedAsApp) await writeFile(observerControlFile, 'stop\n')
  else observerProcess.kill('SIGINT')
  return observerState
}

async function sessionSummary(sessionName = observerState.sessionName) {
  if (!sessionName || basename(sessionName) !== sessionName) return null
  const sessionPath = join(observerSessionsRoot, sessionName)
  const manifest = JSON.parse(await readFile(join(sessionPath, 'manifest.json'), 'utf8'))
  const protectedReady = manifest.captureMode !== 'redacted_video' ||
    (manifest.status === 'complete' && Boolean(manifest.privacyReviewedAt) &&
     Array.isArray(manifest.videoChunks) &&
     manifest.videoChunks.length === 1 && manifest.videoChunks[0] === 'protected-recording.mov')
  let context = ''
  let observations = []
  if (protectedReady) {
    try { context = await readFile(join(sessionPath, 'agent-context.md'), 'utf8') } catch {}
    try {
      const observationFile = ['event_only', 'redacted_video'].includes(manifest.captureMode)
        ? 'safe-observations.jsonl'
        : 'observations.jsonl'
      const lines = (await readFile(join(sessionPath, observationFile), 'utf8')).trim().split('\n').filter(Boolean)
      observations = lines.map((line) => JSON.parse(line))
    } catch {}
    if (['event_only', 'redacted_video'].includes(manifest.captureMode) &&
        manifest.browserEventFile === 'browser-events.jsonl') {
      try {
        const lines = (await readFile(join(sessionPath, 'browser-events.jsonl'), 'utf8')).trim().split('\n').filter(Boolean)
        observations.push(...lines.map((line) => JSON.parse(line)))
        observations.sort((a, b) => (a.sessionOffsetSeconds ?? 0) - (b.sessionOffsetSeconds ?? 0))
      } catch {}
    }
  }
  return {
    name: sessionName,
    manifest,
    context,
    observationCount: observations.length,
    reviewUrl: !protectedReady ? null : manifest.videoChunks?.length > 1
      ? `/api/observer/review?session=${encodeURIComponent(sessionName)}`
      : manifest.videoChunks?.length === 1
        ? `/api/observer/media?session=${encodeURIComponent(sessionName)}&file=${encodeURIComponent(manifest.videoChunks[0])}`
        : null,
    observations: observations.slice(0, 24).map((observation) => ({
      ...observation,
      previewUrl: observation.previewFile
        ? `/api/observer/media?session=${encodeURIComponent(sessionName)}&file=${encodeURIComponent(observation.previewFile)}`
        : null,
    })),
    videos: (protectedReady ? manifest.videoChunks || [] : []).map((file) => ({
      file,
      url: `/api/observer/media?session=${encodeURIComponent(sessionName)}&file=${encodeURIComponent(file)}`,
    })),
  }
}

async function ensureContinuousReview(sessionName) {
  if (!sessionName || basename(sessionName) !== sessionName) throw new Error('Invalid session name')
  const sessionPath = join(observerSessionsRoot, sessionName)
  const manifest = JSON.parse(await readFile(join(sessionPath, 'manifest.json'), 'utf8'))
  if (manifest.status !== 'complete' || !Array.isArray(manifest.videoChunks) || manifest.videoChunks.length < 2) {
    throw new Error('This recording does not need a combined review file')
  }
  const output = join(sessionPath, 'continuous-recording.mov')
  try { if ((await stat(output)).size > 0) return output } catch {}
  if (!pendingReviewExports.has(sessionName)) {
    const work = runProcess(installedRecorderBinary, ['export', sessionPath])
      .finally(() => pendingReviewExports.delete(sessionName))
    pendingReviewExports.set(sessionName, work)
  }
  await pendingReviewExports.get(sessionName)
  if ((await stat(output)).size <= 0) throw new Error('The combined recording is empty')
  return output
}

async function recordedDurationSeconds(sessionName, manifest) {
  const start = Date.parse(manifest.startedAt)
  const end = Date.parse(manifest.endedAt)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0
  let pausedAt = null
  let pausedMilliseconds = 0
  try {
    const events = await readFile(join(observerSessionsRoot, sessionName, manifest.eventFile), 'utf8')
    for (const line of events.split('\n')) {
      if (!line.includes('recording_paused') && !line.includes('recording_resumed')) continue
      const event = JSON.parse(line)
      const time = Date.parse(event.timestamp)
      if (!Number.isFinite(time)) continue
      if (event.type === 'recording_paused') pausedAt = time
      if (event.type === 'recording_resumed' && pausedAt !== null) {
        pausedMilliseconds += Math.max(0, time - pausedAt)
        pausedAt = null
      }
    }
  } catch {}
  if (pausedAt !== null) pausedMilliseconds += Math.max(0, end - pausedAt)
  return Math.max(0, Math.round((end - start - pausedMilliseconds) / 1000))
}

async function nativeRecorderState() {
  if (!existsSync(installedRecorder) || !existsSync(nativeRecorderStateFile)) return null
  try {
    const value = JSON.parse(await readFile(nativeRecorderStateFile, 'utf8'))
    const status = value.status === 'opened'
      ? (value.permissionGranted ? 'idle' : 'permission_required')
      : value.status
    return {
      status,
      message: value.message || 'AEVN Recorder is ready.',
      error: status === 'error' ? value.message : null,
      startedAt: value.startedAt || null,
      updatedAt: value.updatedAt || null,
      elapsedSeconds: value.elapsedSeconds ?? null,
      accessibilityGranted: value.accessibilityGranted ?? null,
      sessionPath: value.sessionPath || null,
      sessionName: value.sessionName || null,
      permissionGranted: Boolean(value.permissionGranted),
      permissionRequested: Boolean(value.permissionRequested),
      captureMode: value.captureMode || 'video',
      native: true,
    }
  } catch {
    return null
  }
}

async function listObserverSessions() {
  await mkdir(observerSessionsRoot, { recursive: true })
  const entries = await readdir(observerSessionsRoot, { withFileTypes: true })
  const names = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort().reverse().slice(0, 100)
  const sessions = []
  for (const name of names) {
    try {
      const summary = await sessionSummary(name)
      sessions.push({
        name,
        startedAt: summary.manifest.startedAt,
        endedAt: summary.manifest.endedAt,
        durationSeconds: await recordedDurationSeconds(name, summary.manifest),
        status: summary.manifest.status,
        observationCount: summary.observationCount,
        videoCount: summary.videos.length ? 1 : 0,
        captureMode: summary.manifest.captureMode || 'video',
      })
    } catch {}
  }
  return sessions
}

async function serveObserverMedia(req, res, url) {
  const sessionName = url.searchParams.get('session') || ''
  const file = url.searchParams.get('file') || ''
  if (basename(sessionName) !== sessionName || basename(file) !== file) throw new Error('Invalid media path')
  const sessionPath = resolve(observerSessionsRoot, sessionName)
  const filePath = resolve(sessionPath, file)
  if (!filePath.startsWith(`${sessionPath}${sep}`)) throw new Error('Invalid media path')
  const manifest = JSON.parse(await readFile(join(sessionPath, 'manifest.json'), 'utf8'))
  if (manifest.captureMode === 'redacted_video' &&
      !(manifest.status === 'complete' && manifest.privacyReviewedAt &&
        Array.isArray(manifest.videoChunks) && manifest.videoChunks.length === 1 &&
        manifest.videoChunks[0] === 'protected-recording.mov' && file === 'protected-recording.mov')) {
    throw new Error('Protected video is unavailable until privacy review completes')
  }
  const details = await stat(filePath)
  const contentType = mime[extname(filePath)] || 'application/octet-stream'
  const range = req.headers.range
  if (range) {
    const [startText, endText] = range.replace(/bytes=/, '').split('-')
    const start = Number(startText)
    const end = endText ? Number(endText) : Math.min(start + 4_000_000, details.size - 1)
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${details.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    })
    createReadStream(filePath, { start, end }).pipe(res)
  } else {
    res.writeHead(200, { 'Content-Length': details.size, 'Content-Type': contentType, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' })
    createReadStream(filePath).pipe(res)
  }
}

const ideaSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    reply: { type: 'string' },
    summary: { type: 'string' },
    follow_up_question: { type: 'string' },
    ideas: {
      type: 'array',
      minItems: 2,
      maxItems: 4,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string' },
          trigger: { type: 'string' },
          desired_outcome: { type: 'string' },
          why_it_matters: { type: 'string' },
          evidence_needed: { type: 'array', minItems: 1, maxItems: 4, items: { type: 'string' } },
          confidence: { type: 'string', enum: ['early signal', 'plausible', 'strong signal'] },
        },
        required: ['title', 'trigger', 'desired_outcome', 'why_it_matters', 'evidence_needed', 'confidence'],
      },
    },
  },
  required: ['reply', 'summary', 'follow_up_question', 'ideas'],
}

const systemPrompt = `You are AEVN's workflow discovery investigator. Your job is to understand one real business workflow from a founder's account and suggest workflow investigation ideas.

Important rules:
- Generate workflow ideas, not deployed automations or claims that work has already been verified.
- Treat the user's account as an initial story. Clearly distinguish stated facts from inferences.
- Prefer small, bounded workflows with a visible trigger and outcome.
- Identify likely delays, handoffs, duplicate entry, chasing, missing information, approval friction, or exception loops.
- Suggest which systems or evidence would verify each idea.
- Ask one targeted follow-up question based on the most important missing rule or evidence gap.
- Never claim guaranteed savings. Avoid generic AI advice.
- Reply in clear business language. Keep the reply concise and useful.`

function workflowFallback(text = '') {
  const value = text.toLowerCase()
  let ideas
  let question

  if (/candidate|recruit|interview|ats|hiring/.test(value)) {
    ideas = [
      idea('Interview coordination', 'Candidate reaches interview stage', 'An interview is booked and every system is current', 'Scheduling, reminders, and status copying appear to repeat for every candidate.', ['ATS stage history', 'Calendar events', 'Recruiter email threads'], 'plausible'),
      idea('Hiring-manager feedback loop', 'Interview finishes', 'Structured feedback arrives before the agreed deadline', 'Feedback chasing may be creating an avoidable delay after interviews.', ['Feedback timestamps', 'Reminder messages', 'Hiring-manager response times'], 'early signal'),
      idea('New-role intake handoff', 'A client sends a new role', 'A complete role is created and assigned in the ATS', 'Information may be copied between email, chat, and the ATS before recruiting begins.', ['Client intake emails', 'Slack handoffs', 'ATS creation history'], 'plausible'),
    ]
    question = 'When an interview is ready to schedule, who is allowed to choose a time without asking the hiring manager first?'
  } else if (/refund|support|ticket|customer complaint|return/.test(value)) {
    ideas = [
      idea('Refund decision path', 'A refund is requested', 'The request is approved, declined, or escalated with a recorded reason', 'Approval thresholds and exception rules may be living in people’s heads.', ['Support tickets', 'Payment events', 'Approval messages'], 'plausible'),
      idea('Missing-information collection', 'A customer reports a problem', 'The team has every detail needed to decide the next action', 'Repeated follow-up for photos, order details, or evidence can slow resolution.', ['First-response templates', 'Ticket replies', 'Order metadata'], 'early signal'),
      idea('Customer status updates', 'A case changes owner or state', 'The customer receives an accurate update', 'Internal handoffs may leave customers waiting without context.', ['Ticket status history', 'Outbound email', 'Internal chat'], 'early signal'),
    ]
    question = 'What is the smallest refund someone can approve without involving another person?'
  } else if (/demo|sales|proposal|deal|lead|crm|discount/.test(value)) {
    ideas = [
      idea('Post-demo follow-up', 'A sales demo ends', 'CRM, next steps, and follow-up are completed promptly', 'Notes and next actions may be copied across several tools after every call.', ['Calendar events', 'Call transcripts', 'CRM activity', 'Follow-up email'], 'plausible'),
      idea('Pricing approval', 'A non-standard price is requested', 'The proposal receives a decision with a visible owner and deadline', 'Discount approvals often create a hidden wait between the demo and proposal.', ['Proposal versions', 'Slack approvals', 'CRM amount changes'], 'early signal'),
      idea('Closed-won handoff', 'A deal becomes closed won', 'Delivery receives complete customer context and begins onboarding', 'Sales-to-delivery handoffs commonly depend on manual copying and private messages.', ['CRM stage history', 'Project creation time', 'Handoff messages'], 'early signal'),
    ]
    question = 'What changes when a deal needs custom pricing or technical input before the proposal can be sent?'
  } else if (/invoice|finance|payment|accounting|expense/.test(value)) {
    ideas = [
      idea('Invoice approval', 'An invoice arrives', 'The invoice is approved or escalated with the correct coding', 'Unknown thresholds and missing context can create long approval queues.', ['Invoice timestamps', 'Approval messages', 'Accounting status changes'], 'plausible'),
      idea('Missing-document chase', 'A close or review begins', 'Every required document is collected', 'Repeated reminders may consume time while leaving status unclear.', ['Email reminders', 'Drive uploads', 'Task status history'], 'early signal'),
      idea('Payment exception handling', 'A payment fails or becomes overdue', 'The correct follow-up happens and disputes reach a person', 'Routine follow-up and genuine disputes may currently share the same manual path.', ['Payment events', 'Customer replies', 'Collection notes'], 'early signal'),
    ]
    question = 'Which amount or exception causes an invoice to require a different approver?'
  } else {
    ideas = [
      idea('Request-to-owner handoff', 'A new request arrives', 'The request has a clear owner and complete context', 'The first handoff is often where information is copied, lost, or delayed.', ['Request timestamps', 'Assignment history', 'Internal messages'], 'early signal'),
      idea('Approval wait', 'Work needs a decision', 'The correct person decides within an agreed window', 'Unwritten approval rules can create invisible queues and repeated chasing.', ['Approval messages', 'Decision timestamps', 'Exception reasons'], 'early signal'),
      idea('Completion and status update', 'The work is finished', 'Every system and stakeholder reflects the final state', 'Teams often repeat status updates across customers, chat, and tracking tools.', ['Completion events', 'Outbound updates', 'System status changes'], 'early signal'),
    ]
    question = 'Where does this workflow wait the longest, and who usually has to unblock it?'
  }

  return {
    reply: `I found ${ideas.length} workflow ideas worth investigating. These are hypotheses from your story, so I have not treated them as verified problems yet.`,
    summary: text.slice(0, 240),
    follow_up_question: question,
    ideas,
    mode: 'local',
  }
}

function idea(title, trigger, desired_outcome, why_it_matters, evidence_needed, confidence) {
  return { title, trigger, desired_outcome, why_it_matters, evidence_needed, confidence }
}

function extractOutputText(response) {
  if (typeof response.output_text === 'string') return response.output_text
  return (response.output || [])
    .flatMap((item) => item.content || [])
    .filter((part) => part.type === 'output_text')
    .map((part) => part.text)
    .join('')
}

async function generateWithOpenAI(payload) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return workflowFallback(payload.message)

  const history = Array.isArray(payload.messages) ? payload.messages.slice(-8) : []
  const input = [
    { role: 'developer', content: systemPrompt },
    {
      role: 'developer',
      content: `Company context: ${JSON.stringify(payload.company || {})}`,
    },
    ...history.map((message) => ({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: String(message.content || '').slice(0, 5000),
    })),
  ]

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-6-astra',
      reasoning: { effort: 'medium' },
      instructions: systemPrompt,
      input,
      store: false,
      max_output_tokens: 1800,
      text: {
        format: {
          type: 'json_schema',
          name: 'workflow_discovery',
          strict: true,
          schema: ideaSchema,
        },
      },
    }),
  })

  if (!response.ok) throw new Error(`OpenAI request failed with ${response.status}`)
  const data = await response.json()
  const parsed = JSON.parse(extractOutputText(data))
  return { ...parsed, mode: 'openai', model: data.model }
}

async function readJson(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const raw = Buffer.concat(chunks).toString('utf8')
  if (raw.length > 100_000) throw new Error('Request too large')
  return JSON.parse(raw || '{}')
}

async function handleApi(req, res) {
  if (await handleWorkspace(req, res)) return true
  if (await handleCompanyMap(req, res)) return true
  const url = new URL(req.url, 'http://127.0.0.1')

  if (req.method === 'GET' && url.pathname === '/downloads/AEVN-Recorder-macOS.dmg') {
    if (existsSync(join(root, 'releases', '.update-pending'))) {
      res.writeHead(503, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'The desktop update is still being signed.' }))
      return true
    }
    try {
      const details = await stat(recorderInstaller)
      res.writeHead(200, {
        'Content-Type': 'application/x-apple-diskimage',
        'Content-Disposition': 'attachment; filename="AEVN-Recorder-macOS.dmg"',
        'Content-Length': details.size,
        'Cache-Control': 'no-store',
      })
      createReadStream(recorderInstaller).pipe(res)
    } catch {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'The macOS recorder installer is not available yet.' }))
    }
    return true
  }

  if (req.method === 'GET' && req.url === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ ok: true, modelConnected: Boolean(process.env.OPENAI_API_KEY) }))
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/observer/installation') {
    const installed = existsSync(installedRecorder)
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ installed, path: installed ? installedRecorder : null, releaseReady: !existsSync(join(root, 'releases', '.update-pending')) }))
    return true
  }

  if (req.method === 'POST' && url.pathname === '/api/observer/browser-helper') {
    try {
      const folder = join(root, 'releases', 'AEVN Workflow Signals')
      if (!existsSync(folder)) throw new Error('The browser helper has not been packaged yet.')
      await runProcess('/usr/bin/open', [folder])
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: true }))
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'POST' && url.pathname === '/api/observer/install') {
    try {
      const result = await installRecorder()
      res.writeHead(201, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(result))
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/observer/status') {
    const nativeState = await nativeRecorderState()
    const state = nativeState || (existsSync(installedRecorder)
      ? { status: 'permission_required', message: 'Open AEVN Recorder to check Screen Recording access.', permissionGranted: false, native: true }
      : observerState)
    let session = null
    if (state.sessionName && ['complete', 'error'].includes(state.status)) {
      try { session = await sessionSummary(state.sessionName) } catch {}
    }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ ...state, session }))
    return true
  }

  if (req.method === 'POST' && url.pathname === '/api/observer/native-command') {
    const action = url.searchParams.get('action')
    if (!['show', 'prepare', 'allow', 'check-permission', 'start', 'pause', 'resume', 'stop'].includes(action)) {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Unknown recorder command' }))
      return true
    }
    if (!existsSync(installedRecorder)) {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'AEVN Recorder is not installed in Applications' }))
      return true
    }
    try {
      // Send the command to the installed app itself. LaunchServices may
      // otherwise pick an older copy retained by an earlier installation.
      await runProcess('/usr/bin/open', ['-a', installedRecorder, `aevn-recorder://control?action=${action}`])
      res.writeHead(202, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ ok: true, action }))
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'POST' && url.pathname === '/api/observer/start') {
    try {
      const state = await startObserver()
      res.writeHead(202, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(state))
    } catch (error) {
      res.writeHead(409, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'POST' && url.pathname === '/api/observer/stop') {
    try {
      const state = await stopObserver()
      res.writeHead(202, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(state))
    } catch (error) {
      res.writeHead(409, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'POST' && url.pathname === '/api/observer/repair-session') {
    try {
      const name = url.searchParams.get('name') || ''
      if (!name || basename(name) !== name || name === '.' || name === '..') throw new Error('Invalid session')
      if (observerProcess) throw new Error('Finish the active recording before repairing a session')
      const sessionPath = join(observerSessionsRoot, name)
      const manifest = JSON.parse(await readFile(join(sessionPath, 'manifest.json'), 'utf8'))
      if (manifest.captureMode !== 'redacted_video' || manifest.status !== 'privacy_review_failed') {
        throw new Error('This session does not need privacy repair')
      }
      await runProcess(installedRecorderBinary, ['repair-session', sessionPath], { cwd: observerRoot })
      const session = await sessionSummary(name)
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(session))
    } catch (error) {
      res.writeHead(409, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'POST' && url.pathname === '/api/observer/open-settings') {
    const settings = spawn('/usr/bin/open', ['x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'], {
      detached: true,
      stdio: 'ignore',
    })
    settings.unref()
    res.writeHead(204)
    res.end()
    return true
  }

  if (req.method === 'POST' && url.pathname === '/api/observer/reset') {
    if (observerProcess) {
      res.writeHead(409, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Stop the active recording before starting another one' }))
    } else {
      observerState = { status: 'idle', sessionPath: null, sessionName: null, startedAt: null, message: 'Ready to record a workflow.', error: null }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(observerState))
    }
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/observer/sessions') {
    const sessions = await listObserverSessions()
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ sessions }))
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/observer/session') {
    try {
      const session = await sessionSummary(url.searchParams.get('name'))
      if (!session) throw new Error('Session not found')
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(session))
    } catch (error) {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/observer/review') {
    try {
      const sessionName = url.searchParams.get('session') || ''
      await ensureContinuousReview(sessionName)
      url.searchParams.set('file', 'continuous-recording.mov')
      await serveObserverMedia(req, res, url)
    } catch (error) {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'GET' && url.pathname === '/api/observer/media') {
    try {
      await serveObserverMedia(req, res, url)
    } catch (error) {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }

  if (req.method === 'POST' && req.url === '/api/workflow-ideas') {
    try {
      const payload = await readJson(req)
      if (!String(payload.message || '').trim()) throw new Error('A workflow story is required')
      let result
      try {
        result = await generateWithOpenAI(payload)
      } catch (modelError) {
        console.error(modelError.message)
        result = { ...workflowFallback(payload.message), fallbackReason: 'The live model was unavailable, so local reasoning was used.' }
      }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(result))
    } catch (error) {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return true
  }
  return false
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.mov': 'video/quicktime',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.dmg': 'application/x-apple-diskimage',
}

async function serveProduction(req, res) {
  const requestPath = req.url === '/' ? '/index.html' : req.url.split('?')[0]
  const safePath = normalize(requestPath).replace(/^(\.\.(\/|\\|$))+/, '')
  let filePath = join(root, 'dist', safePath)
  try {
    const details = await stat(filePath)
    if (details.isDirectory()) filePath = join(filePath, 'index.html')
  } catch {
    filePath = join(root, 'dist', 'index.html')
  }
  const data = await readFile(filePath)
  res.writeHead(200, { 'Content-Type': mime[extname(filePath)] || 'application/octet-stream' })
  res.end(data)
}

const vite = production
  ? null
  : await (async () => {
      const { createServer: createViteServer } = await import('vite')
      return createViteServer({ root, server: { middlewareMode: true }, appType: 'spa' })
    })()

const server = createServer(async (req, res) => {
  if (await handleApi(req, res)) return
  if (vite) return vite.middlewares(req, res)
  try {
    await serveProduction(req, res)
  } catch {
    res.writeHead(500)
    res.end('Unable to load the application')
  }
})

server.listen(port, '127.0.0.1', () => {
  console.log(`AEVN is running at http://127.0.0.1:${server.address().port}`)
  console.log(process.env.OPENAI_API_KEY ? 'OpenAI reasoning is connected.' : 'Using local workflow reasoning. Add OPENAI_API_KEY to .env.local for the live model.')
})
