import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bot, BrainCircuit, CalendarDays, Check,
  CheckCircle2, ChevronDown, ChevronRight, CircleDashed, Clock3, Database, Download,
  FileCheck2, FileText, Fingerprint, Gauge, GitBranch, Globe, Layers3, Link2,
  LockKeyhole, Mail, MonitorUp, Menu, MessageSquare, Mic, Pause, Play, PlugZap,
  Plus, Radar, Search, ScanText, ShieldCheck, Square, Sparkles, Target, Video, X, Zap,
} from 'lucide-react'
import { recordingElapsed } from './recorder-state.js'
import { AnimatedPrompt, Disclosure, SceneTransition, useAnimatedDialog, usePageMotion } from './Motion.jsx'
import { Walkthrough, useWalkthrough } from './Walkthrough.jsx'

const integrations = [
  { id: 'gmail', name: 'Gmail', symbol: 'M', color: '#aaa', description: 'Requests & handoffs' },
  { id: 'slack', name: 'Slack', symbol: '#', color: '#aaa', description: 'Coordination signals' },
  { id: 'hubspot', name: 'HubSpot', symbol: 'H', color: '#aaa', description: 'Deals & customers' },
  { id: 'calendar', name: 'Calendar', symbol: '31', color: '#aaa', description: 'Time & scheduling' },
  { id: 'clickup', name: 'ClickUp', symbol: 'C', color: '#aaa', description: 'Projects & delivery' },
  { id: 'stripe', name: 'Stripe', symbol: 'S', color: '#aaa', description: 'Revenue events' },
]
const onboardingSteps = ['Company', 'Work context', 'Sources', 'Question', 'Draft', 'Review', 'Ready']

function Brand() {
  return <div className="brand" aria-label="AEVN"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span className="brand-word">AEVN</span></div>
}

function App() {
  const onboarding = useAnimatedDialog()
  const recorder = useAnimatedDialog()
  const onboardingOpen = onboarding.present
  const recorderOpen = recorder.present
  const scrolled = usePageMotion()
  const tour = useWalkthrough({ blocked: onboardingOpen || recorderOpen })
  const [promptFocused, setPromptFocused] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [initialPrompt, setInitialPrompt] = useState('')
  const [heroPrompt, setHeroPrompt] = useState('')
  const [heroFile, setHeroFile] = useState(null)
  const [inputError, setInputError] = useState('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('recorder') === 'setup' && params.get('tour') !== '1') recorder.show()
  }, [])
  useEffect(() => {
    document.body.style.overflow = onboardingOpen || recorderOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [onboardingOpen, recorderOpen])
  const start = (prompt = '') => {
    setMobileNav(false)
    setInitialPrompt(typeof prompt === 'string' ? prompt : '')
    onboarding.show()
  }
  const record = () => { setMobileNav(false); recorder.show() }
  const handleFile = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 100_000) { setInputError('Choose a text file smaller than 100 KB.'); return }
    try {
      const text = await file.text()
      setHeroPrompt((value) => `${value}${value ? '\n\n' : ''}${text.slice(0, 12000)}`)
      setHeroFile(file.name)
      setInputError('')
    } catch { setInputError('That file could not be read. Try a text or Markdown file.') }
  }
  const examples = [
    ['Customer handoffs', 'Help me map how a customer moves from a signed deal to their first delivery.'],
    ['Daily operations', 'Help me understand our daily operations, including work outside our tools.'],
    ['Finance & approvals', 'Walk through how our team receives, checks, and approves an invoice.'],
  ]
  return <div className="site-shell">
    <header className={`topbar ${scrolled ? 'topbar--scrolled' : ''}`}>
      <a href="#top" className="logo-link" aria-label="AEVN home"><Brand /></a>
      <nav className={mobileNav ? 'nav-links nav-links--open' : 'nav-links'} aria-label="Main navigation">
        <div className="nav-links-inner">
        <a href="#how" onClick={() => setMobileNav(false)}>How it works</a>
        <a href="#security" onClick={() => setMobileNav(false)}>Privacy</a>
        <a href="/prototypes/workflow-map/">Workflow map</a>
        <button className="nav-login" onClick={() => start()}>Explore demo</button>
        <button className="button button--dark button--small" onClick={record}><MonitorUp size={14} /> Open recorder <ArrowUp size={13} className="diagonal-arrow" /></button>
        </div>
      </nav>
      <button className="menu-button" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation" aria-expanded={mobileNav}>{mobileNav ? <X /> : <Menu />}</button>
    </header>
    <main>
      <section className="hero" id="top">
        <div className="hero-ambient" aria-hidden="true" />
        <div className="hero-content">
          <div className="eyebrow"><span className="status-dot" /> A clearer view of how work happens</div>
          <h1 aria-label="Understand your work. See the whole picture.">{['Understand your work.', 'See the whole picture.'].map((line, index) => <span className={`hero-line ${index ? 'hero-line--muted' : ''}`} aria-hidden="true" key={line}>{line.split(' ').map((word, wordIndex) => <span className="hero-word" style={{ '--word-delay': `${100 + index * 190 + wordIndex * 80}ms` }} key={word}>{word}{' '}</span>)}</span>)}</h1>
          <p className="hero-copy">Capture the everyday. Connect the context.<br className="desktop-break" /> Build a clearer understanding of your company.</p>
          <form className="command-card" data-tour="context" onSubmit={(event) => { event.preventDefault(); if (heroPrompt.trim()) start(heroPrompt.trim()) }}>
            <div className="prompt-input">
              <textarea aria-label="Describe your work" placeholder={promptFocused || tour.present ? 'Start typing about how your team works…' : ''} value={heroPrompt} onChange={e => setHeroPrompt(e.target.value)} onFocus={() => setPromptFocused(true)} onBlur={() => setPromptFocused(false)} rows="3" />
              <AnimatedPrompt active={!heroPrompt && !promptFocused && !onboardingOpen && !recorderOpen && !tour.present} />
            </div>
            <div className="command-actions">
              <button type="button" className="icon-button" onClick={() => fileInputRef.current?.click()} aria-label="Attach a text document" title="Attach a text document"><Plus size={17} /></button>
              <input type="file" ref={fileInputRef} accept=".txt,.md,.csv,.json" hidden onChange={handleFile} />
              <span className="composer-mode"><BrainCircuit size={14} /> {heroFile || 'Company discovery'}</span>
              <span className="command-spacer" />
              <button type="submit" className="send-button" disabled={!heroPrompt.trim()} aria-label="Send work context"><ArrowUp size={18} /></button>
            </div>
          </form>
          {inputError && <p className="inline-error" role="alert">{inputError}</p>}
          <div className="prompt-suggestions">{examples.map(([name, value]) => <button key={name} onClick={() => setHeroPrompt(value)}>{name}<ArrowUp size={12} className="diagonal-arrow" /></button>)}</div>
          <div className="hero-record"><span>Prefer to show how it works?</span><button onClick={record} data-tour="recorder-entry"><Video size={15} /> Record a workflow <ArrowRight size={14} /></button></div>
        </div>
      </section>
      <section className="work-section" id="how">
        <div className="section-heading" data-reveal><div><div className="section-kicker">From everyday work to shared understanding</div><h2>A little context changes everything.</h2></div><span className="subtle-tag">The AEVN approach</span></div>
        <div className="journey-grid">
          <article className="journey-card" data-reveal><div className="journey-art capture-art"><div className="mini-window"><div className="window-dots"><i /><i /><i /></div><div className="skeleton-row long" /><div className="skeleton-row" /><div className="mini-strip"><ChevronRight size={15}/><b>00:04:32</b><Pause size={12}/><Square size={10}/></div><div className="skeleton-row short" /></div></div><div className="card-copy"><span>01 / OBSERVE</span><h3>Start with the real work.</h3><p>Record a task as you do it. Pause whenever you need, and review a protected video on your Mac.</p></div></article>
          <article className="journey-card" data-reveal><div className="journey-art context-art"><div className="sample-bubble">What happens before this reaches your team?</div><div className="sample-bubble reply">The warehouse checks it in person first.</div><div className="context-caption"><MessageSquare size={12}/> Context that a screen can’t show</div></div><div className="card-copy"><span>02 / UNDERSTAND</span><h3>Bring the missing context.</h3><p>Pair what happened on screen with the people, decisions, and offline work behind it.</p></div></article>
          <article className="journey-card" data-reveal><div className="journey-art map-art"><span className="map-chip"><Mail size={14}/> Request received</span><div className="map-connector"/><span className="map-chip"><FileCheck2 size={14}/> Team review</span><div className="map-connector"/><span className="map-chip"><Check size={14}/> Handoff confirmed</span><span className="example-label">Illustrative workflow</span></div><div className="card-copy"><span>03 / MAP</span><h3>Make the process visible.</h3><p>Build toward a shared map of how your business works, with evidence and questions attached.</p></div></article>
        </div>
      </section>
      <section className="capture-section" data-reveal>
        <div><div className="section-kicker">Small control. Clear boundaries.</div><h2>Your work stays in focus.</h2><p>A compact strip at the edge of your screen. Start, pause, and stop without leaving what you’re doing.</p><button className="button button--dark" onClick={record}>Set up the recorder <ArrowRight size={15}/></button><span className="platform-note">macOS · No audio captured</span></div>
        <StripDemo />
      </section>
      <section className="privacy-section" id="security"><div className="section-heading" data-reveal><div><div className="section-kicker">Privacy, in your hands</div><h2>Choose what becomes part of the story.</h2></div><ShieldCheck size={28}/></div><div className="privacy-grid" data-reveal>
        <article><Pause size={20}/><h3>Pause at any moment</h3><p>You decide when recording starts. Pausing keeps your place in the same session.</p></article>
        <article><ShieldCheck size={20}/><h3>Protection on your Mac</h3><p>Local checks cover editable fields and known sensitive content before video is saved.</p></article>
        <article><Globe size={20}/><h3>Keep personal sites out</h3><p>The browser helper protects sensitive fields while recording websites and lets you exclude sites.</p></article>
      </div><div className="privacy-footnote"><LockKeyhole size={14}/><span>Recordings stay local in this pilot. New completed sessions have a 30-day retention period.</span></div></section>
      <section className="final-cta" data-reveal><div className="section-kicker">Begin with what you already do</div><h2>Let the work tell its story.</h2><p>Set up once. Press Start when you’re ready.</p><button className="button button--dark" onClick={record}>Open recorder <ArrowRight size={15}/></button></section>
    </main>
    <footer><Brand/><p>Clarity for the way work happens.</p><div><a href="#how">Product</a><a href="#security">Privacy</a><button className="tour-replay" onClick={() => tour.start(tour.canResume)}><Play size={11}/>{tour.canResume ? 'Resume walkthrough' : 'Take a tour'}</button><span>© 2026 AEVN</span></div></footer>
    {onboardingOpen && <Onboarding closing={onboarding.closing} initialPrompt={initialPrompt} onClose={onboarding.close} onRecord={() => onboarding.close(record)} />}
    {recorderOpen && <RecorderModal closing={recorder.closing} onClose={recorder.close} />}
    {tour.present && <Walkthrough tour={tour} />}
  </div>
}

function StripDemo() {
  const [expanded, setExpanded] = useState(true)
  const [state, setState] = useState('idle')
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (state !== 'recording') return
    const timer = setInterval(() => setElapsed(value => value + 1), 1000)
    return () => clearInterval(timer)
  }, [state])
  const actionsRef = useRef(null)
  const changeState = (next) => {
    const restoreFocus = actionsRef.current?.contains(document.activeElement)
    if (restoreFocus) document.activeElement.blur()
    if (next === 'idle') setElapsed(0)
    setState(next)
    if (restoreFocus) requestAnimationFrame(() => actionsRef.current?.querySelector(next === 'idle' ? '.demo-start' : '.demo-split button')?.focus({ preventScroll: true }))
  }
  return <div className="strip-demo">
    <div className="demo-toolbar"><span className="window-dots"><i/><i/><i/></span><span>Interactive preview</span></div>
    <div className="demo-document"><span/><span/><span/><span/><span/></div>
    <div className={`demo-strip ${expanded ? 'expanded' : ''}`} data-tour="strip" id="walkthrough-practice-strip">
      <button className="demo-toggle" onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Collapse strip preview' : 'Expand strip preview'} aria-expanded={expanded}><ChevronRight size={18}/></button>
      <div className="demo-strip-content" inert={!expanded} aria-hidden={!expanded}>
        <b>{formatDuration(elapsed)}</b>
        <div className="demo-actions" data-state={state} ref={actionsRef}>
          <button className="strip-action demo-start" onClick={() => changeState('recording')} disabled={state !== 'idle'} aria-hidden={state !== 'idle'}>Start</button>
          <div className="demo-split" inert={state === 'idle'} aria-hidden={state === 'idle'}>
            <button className="strip-action icon" onClick={() => changeState(state === 'paused' ? 'recording' : 'paused')} aria-label={state === 'paused' ? 'Resume preview' : 'Pause preview'} title={state === 'paused' ? 'Resume' : 'Pause'}>{state === 'paused' ? <Play size={12}/> : <Pause size={12}/>}</button>
            <button className="strip-action icon" onClick={() => changeState('idle')} aria-label="Stop preview" title="Stop"><Square size={11}/></button>
          </div>
        </div>
      </div>
    </div>
    <span className="demo-caption">Try the controls. This preview doesn’t record.</span>
  </div>
}

function RecorderModal({ onClose, closing }) {
  const [recorderInstalled, setRecorderInstalled] = useState(() => window.localStorage.getItem('aevn-recorder-installed') === '1')
  const [downloadStarted, setDownloadStarted] = useState(false)
  const [releaseReady, setReleaseReady] = useState(true)
  const [installProgress, setInstallProgress] = useState(0)
  const [installStage, setInstallStage] = useState('')
  const [snapshot, setSnapshot] = useState({ status: 'idle', message: 'Ready to record a workflow.' })
  const [sessions, setSessions] = useState([])
  const [libraryOpen, setLibraryOpen] = useState(() => new URLSearchParams(window.location.search).get('view') === 'recordings')
  const selectedSessionRef = useRef(null)
  const dialogRef = useRef(null)
  useDialogFocus(dialogRef, onClose)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('video')
  const [now, setNow] = useState(Date.now())

  const refresh = async () => {
    try {
      const response = await fetch('/api/observer/status', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to reach the local observer')
      const liveStatus = ['starting', 'recording', 'paused', 'stopping', 'processing', 'preparing'].includes(data.status)
      if (!selectedSessionRef.current || liveStatus) {
        setSnapshot(data)
        if (data.error) setError(data.error)
      }
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const refreshSessions = async () => {
    try {
      const response = await fetch('/api/observer/sessions', { cache: 'no-store' })
      const data = await response.json()
      setSessions(data.sessions || [])
    } catch {}
  }

  useEffect(() => {
    refresh()
    refreshSessions()
    fetch('/api/observer/installation', { cache: 'no-store' })
      .then((response) => response.json())
      .then((data) => {
        setReleaseReady(data.releaseReady !== false)
        if (data.installed) {
          window.localStorage.setItem('aevn-recorder-installed', '1')
          setRecorderInstalled(true)
        } else {
          window.localStorage.removeItem('aevn-recorder-installed')
          setRecorderInstalled(false)
        }
      })
      .catch(() => {})
    const poll = window.setInterval(refresh, 900)
    const clock = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { window.clearInterval(poll); window.clearInterval(clock) }
  }, [])

  useEffect(() => {
    if (snapshot.status === 'complete') refreshSessions()
  }, [snapshot.status])

  const startRecording = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/observer/start', { method: 'POST' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to start recording')
      setSnapshot(data)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const stopRecording = async () => {
    setBusy(true)
    try {
      if (snapshot.native) {
        await sendNativeCommand('stop')
        return
      }
      const response = await fetch('/api/observer/stop', { method: 'POST' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to stop recording')
      setSnapshot(data)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const sendNativeCommand = async (action) => {
    const response = await fetch(`/api/observer/native-command?action=${encodeURIComponent(action)}`, { method: 'POST' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Unable to reach AEVN Recorder')
    return data
  }

  const toggleNativePause = async () => {
    setBusy(true)
    try {
      await sendNativeCommand(snapshot.status === 'paused' ? 'resume' : 'pause')
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally { setBusy(false) }
  }

  const openSession = async (name) => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/observer/session?name=${encodeURIComponent(name)}`, { cache: 'no-store' })
      const session = await response.json()
      if (!response.ok) throw new Error(session.error || 'Unable to open this session')
      selectedSessionRef.current = name
      const needsRepair = session.manifest?.status === 'privacy_review_failed'
      setSnapshot({ status: needsRepair ? 'error' : 'complete',
        message: needsRepair ? 'This recording is saved locally and needs another privacy repair before review.' : 'Saved local workflow session.',
        session, sessionName: name, captureMode: session.manifest?.captureMode || 'video' })
      setLibraryOpen(false)
      setTab('video')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const resetRecorder = async () => {
    if (snapshot.native) {
      await openInstalledRecorder()
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/observer/reset', { method: 'POST' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to reset the observer')
      setSnapshot(data)
      setTab('video')
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const retryPrivacyRepair = async () => {
    const name = snapshot.sessionName || snapshot.session?.name
    if (!name) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/observer/repair-session?name=${encodeURIComponent(name)}`, { method: 'POST' })
      const repaired = await response.json()
      if (!response.ok) throw new Error(repaired.error || 'Local privacy repair did not finish')
      selectedSessionRef.current = name
      setSnapshot({ status: 'complete', message: 'Recording recovered and checked locally.',
        session: repaired, sessionName: name, captureMode: repaired.manifest?.captureMode || 'redacted_video' })
      await refreshSessions()
    } catch (repairError) {
      setError(repairError.message)
    } finally {
      setBusy(false)
    }
  }

  const openScreenRecordingSettings = async () => {
    try {
      await fetch('/api/observer/open-settings', { method: 'POST' })
    } catch {
      setError('Open System Settings → Privacy & Security → Screen & System Audio Recording.')
    }
  }

  const isRecording = ['starting', 'recording', 'paused'].includes(snapshot.status)
  const isPaused = snapshot.status === 'paused'
  const isProcessing = ['stopping', 'processing', 'preparing'].includes(snapshot.status)
  const elapsed = recordingElapsed(snapshot, now)
  const session = snapshot.session
  const eventOnly = snapshot.captureMode === 'event_only'
  const protectedVideo = session?.manifest?.captureMode === 'redacted_video'
  const isReady = snapshot.status === 'idle' || (snapshot.status === 'complete' && !session)
  const setupStep = !recorderInstalled ? 0 : !snapshot.permissionGranted || snapshot.status === 'privacy_setup_required' ? 1 : 2
  const permissionError = /screen recording|screencapturekit|tcc|declined/i.test(`${error} ${snapshot.message || ''}`)

  const openInstalledRecorder = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/observer/installation', { cache: 'no-store' })
      const data = await response.json()
      if (!data.installed) {
        window.localStorage.removeItem('aevn-recorder-installed')
        setRecorderInstalled(false)
        setError('AEVN Recorder is not installed yet. Use Download for macOS above.')
        return
      }
      window.localStorage.setItem('aevn-recorder-installed', '1')
      setRecorderInstalled(true)
      selectedSessionRef.current = null
      setLibraryOpen(false)
      await sendNativeCommand('prepare')
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const startNativeRecording = async () => {
    if (!snapshot.native || !snapshot.permissionGranted) {
      setError('Allow Screen Recording before starting a session.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await sendNativeCommand('start')
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const requestNativePermission = async () => {
    setBusy(true)
    setError('')
    try {
      await sendNativeCommand('allow')
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const checkNativePermission = async () => {
    setBusy(true)
    setError('')
    try {
      await sendNativeCommand('check-permission')
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const installRecorder = async () => {
    setBusy(true)
    setError('')
    setDownloadStarted(true)
    setInstallProgress(0)
    setInstallStage('Downloading recorder')
    try {
      const download = await fetch('/downloads/AEVN-Recorder-macOS.dmg', { cache: 'no-store' })
      if (!download.ok || !download.body) throw new Error('Unable to download AEVN Recorder')
      const total = Number(download.headers.get('content-length')) || 0
      const reader = download.body.getReader()
      let received = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        received += value.byteLength
        setInstallProgress(total ? Math.min(88, Math.round((received / total) * 88)) : 60)
      }
      setInstallProgress(90)
      setInstallStage('Installing securely')
      const install = await fetch('/api/observer/install', { method: 'POST' })
      const data = await install.json()
      if (!install.ok) throw new Error(data.error || 'Unable to install AEVN Recorder')
      setInstallProgress(100)
      setInstallStage('Recorder ready')
      window.localStorage.setItem('aevn-recorder-installed', '1')
      await new Promise((resolve) => window.setTimeout(resolve, 550))
      setRecorderInstalled(true)
      await refresh()
    } catch (installError) {
      setInstallStage('Installation needs attention')
      setError(installError.message)
      setDownloadStarted(false)
    } finally {
      setBusy(false)
    }
  }

  const showRecorderSetup = () => {
    window.localStorage.removeItem('aevn-recorder-installed')
    setDownloadStarted(false)
    setInstallProgress(0)
    setInstallStage('')
    setRecorderInstalled(false)
    setError('')
  }

  const sceneKey = libraryOpen ? 'library' : !recorderInstalled ? 'install' : isRecording ? 'live' : snapshot.status
  return (
    <div className={`recorder-overlay ${closing ? 'is-closing' : ''}`} role="dialog" aria-modal="true" aria-label="Record a workflow" ref={dialogRef} tabIndex={-1}>
      <div className="recorder-modal">
        <header className="recorder-header">
          <div><span className="recorder-icon"><MonitorUp size={19} /></span><span><small>AEVN RECORDER</small><strong>Record a workflow</strong></span></div>
          <div className="recorder-header-actions">
            {recorderInstalled && <button className={libraryOpen ? 'recordings-button active' : 'recordings-button'} onClick={() => { refreshSessions(); setLibraryOpen((value) => !value) }}><Video size={15} /> All recordings <span>{sessions.length}</span></button>}
            <button className="recorder-close" onClick={onClose} aria-label="Close recorder" title="Close this window; recording continues in the strip"><X size={19} /></button>
          </div>
        </header>

        <SceneTransition sceneKey={sceneKey}>
        <div className="recorder-scene">
        {!libraryOpen && !isRecording && !isProcessing && snapshot.status !== 'complete' && <ol className="setup-progress" aria-label="Recorder setup">{['Install recorder', 'Mac permissions', 'Ready to record'].map((label, index) => <li key={label} className={index < setupStep ? 'done' : index === setupStep ? 'current' : ''} aria-current={index === setupStep ? 'step' : undefined}><span>{index < setupStep ? <Check size={11}/> : index + 1}</span>{label}</li>)}</ol>}

        {recorderInstalled && libraryOpen && (
          <section className="recordings-library">
            <div className="recordings-library-head">
              <div><small>LOCAL SESSION LIBRARY</small><h2>All sessions</h2><p>Review recordings saved on this Mac. New protected sessions are kept for 30 days.</p></div>
              <button onClick={openInstalledRecorder}><Plus size={15} /> Start a new session</button>
            </div>
            <div className="recordings-list">
              {sessions.map((item, index) => (
                <button className={snapshot.sessionName === item.name ? 'recording-row active' : 'recording-row'} key={item.name} onClick={() => openSession(item.name)} disabled={busy}>
                  <span className="recording-row-icon"><Video size={18} /></span>
                  <span className="recording-row-copy"><b>{index === 0 ? 'Latest session' : new Date(item.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</b><small>{new Date(item.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {formatDuration(item.durationSeconds || 0)}</small></span>
                  <span className="recording-row-detail"><b>{item.status === 'privacy_review_failed' ? 'Saved locally' : item.captureMode === 'event_only' ? 'Event-only' : `${item.videoCount} video`}</b><small>{item.status === 'privacy_review_failed' ? 'Private until repair passes' : `${item.observationCount} ${['event_only', 'redacted_video'].includes(item.captureMode) ? 'activity events' : 'screens'}`}</small></span>
                  <span className={`recording-row-status recording-row-status--${item.status}`}>{item.status === 'privacy_review_failed' ? 'Repair needed' : item.status}</span>
                  <ChevronRight size={16} />
                </button>
              ))}
              {!sessions.length && <div className="recordings-empty"><Video size={28} /><b>No sessions yet</b><span>Your privacy-filtered sessions will appear here.</span></div>}
            </div>
          </section>
        )}

        {!libraryOpen && !recorderInstalled && (
          <div className="recorder-install">
            <div className="recorder-kicker"><Sparkles size={14} /> One-time setup · macOS</div>
            <h2>Your recorder, ready when you are.</h2>
            <p>Install AEVN on your Mac, enable two permissions, and add browser protection. Nothing records until you press Start.</p>
            <div className="install-steps">
              <div><span>01</span><b>Install automatically</b><small>AEVN downloads and places the recorder in Applications for you.</small></div>
              <div><span>02</span><b>Enable once</b><small>Allow Screen Recording and Accessibility so private fields can be hidden. AEVN records no audio.</small></div>
              <div><span>03</span><b>Add browser protection</b><small>Install the helper once in each browser you record. Browser frames wait until it is connected.</small></div>
            </div>
            <button className="button button--dark button--large recorder-download" onClick={installRecorder} disabled={busy || !releaseReady}><Download size={17} /> {!releaseReady ? 'Desktop update being prepared' : downloadStarted ? `${installProgress}%` : 'Download for macOS'}</button>
            {downloadStarted && (
              <div className="recorder-install-progress" role="status" aria-live="polite">
                <div><span>{installStage}</span><b>{installProgress}%</b></div>
                <progress max="100" value={installProgress} />
                <small>{installProgress < 90 ? 'Downloading the signed recorder…' : installProgress < 100 ? 'Adding AEVN Recorder to Applications…' : 'Installed. Opening the recorder…'}</small>
              </div>
            )}
            <button className="recorder-already" onClick={openInstalledRecorder}>I already installed it</button>
            {error && <div className="recorder-inline-error" role="alert">{error}</div>}
            <small className="recorder-consent"><ShieldCheck size={12} /> One app identity · two one-time macOS permissions · visible recording indicator</small>
          </div>
        )}

        {!libraryOpen && recorderInstalled && isReady && snapshot.native && snapshot.permissionGranted && (
          <div className="recorder-intro">
            <div className="recorder-hero-visual"><span className="capture-window"><i /><i /><i /><b><ScanText size={30} /></b></span><span className="capture-flow"><i /><i /><i /></span></div>
            <div className="recorder-kicker"><ShieldCheck size={14} /> All set · Ready to record</div>
            <h2>Ready when you are.</h2>
            <p>{eventOnly ? 'AEVN checks the active display locally and saves only restricted activity events.' : 'AEVN follows the display you are using, hides sensitive fields locally, and saves a protected video for review.'}</p>
            <div className="recorder-facts">
              <span><Video size={15} /><b>{eventOnly ? 'Private apps' : 'Active display'}</b><small>{eventOnly ? 'Browsers + secret apps skipped' : 'Follows your pointer'}</small></span>
              <span><ScanText size={15} /><b>Local checks</b><small>{eventOnly ? 'Safe event categories' : 'Field masks + OCR'}</small></span>
              <span><ShieldCheck size={15} /><b>No upload</b><small>Nothing leaves this Mac</small></span>
            </div>
            <button className="button button--dark button--large recorder-primary" onClick={startNativeRecording} disabled={busy}><Play size={17} fill="currentColor" /> Start recording</button>
            <button className="recorder-already" onClick={showRecorderSetup}><Download size={12} /> Install or update AEVN Recorder</button>
            <small className="recorder-consent">After the two one-time Mac permissions, later sessions start with one click.</small>
          </div>
        )}

        {!libraryOpen && recorderInstalled && snapshot.status === 'privacy_setup_required' && (
          <div className="recorder-intro">
            <div className="recorder-hero-visual"><span className="capture-window"><i /><i /><i /><b><ShieldCheck size={30} /></b></span></div>
            <div className="recorder-kicker"><ShieldCheck size={14} /> One-time field protection</div>
            <h2>Enable private field masking.</h2>
            <p>Mac Accessibility lets AEVN locate sensitive fields and cover them before video is saved. AEVN does not read their values. This access is required for protected video.</p>
            <button className="button button--dark button--large recorder-primary" onClick={startNativeRecording} disabled={busy}><ShieldCheck size={17} /> Open Accessibility settings</button>
            <button className="recorder-already" onClick={checkNativePermission} disabled={busy}>I enabled it · check again</button>
            <small className="recorder-consent">Recording remains off until you return and press Start.</small>
          </div>
        )}

        {!libraryOpen && recorderInstalled && (snapshot.status === 'permission_required' || (snapshot.status === 'idle' && !snapshot.permissionGranted)) && (
          <div className="recorder-intro">
            <div className="recorder-hero-visual"><span className="capture-window"><i /><i /><i /><b><ShieldCheck size={30} /></b></span></div>
            <div className="recorder-kicker"><ShieldCheck size={14} /> One-time Apple approval</div>
            <h2>Allow AEVN Recorder once.</h2>
            <p>{snapshot.permissionRequested
              ? 'Open Mac Settings and turn on AEVN Recorder in Screen & System Audio Recording. Return here and click “I allowed it.” Recording starts only when you press Start.'
              : 'Click Allow to ask macOS for Screen Recording access. In Apple’s prompt, choose Open System Settings and turn on AEVN Recorder. Recording starts only when you press Start.'}</p>
            <div className="recorder-permission-guide">
              <strong>AEVN Recorder not in the list?</strong>
              <span>Click <b>+</b> below the list, choose <b>Applications → AEVN Recorder.app</b>, then turn its switch on.</span>
            </div>
            <button className="button button--dark button--large recorder-primary" onClick={requestNativePermission} disabled={busy}><ShieldCheck size={17} /> {snapshot.permissionRequested ? 'Open Mac Settings' : 'Allow Screen Recording'}</button>
            {snapshot.permissionRequested && <button className="recorder-already" onClick={checkNativePermission} disabled={busy}>I allowed it · check again</button>}
            <small className="recorder-consent">Apple groups screen and system audio in one settings page; AEVN’s V1 capture contains no audio.</small>
          </div>
        )}

        {!libraryOpen && recorderInstalled && isRecording && (
          <div className="recording-live" data-recording-state={snapshot.status}>
            <div className="recording-preview">
              <span className="recording-live-pill"><i /> {isPaused ? 'PAUSED' : 'RECORDING'}</span>
              <div className="recording-screen"><MonitorUp size={42} /><span>{isPaused ? 'Take your time.' : 'Keep doing your work.'}</span><small>{isPaused ? 'Resume whenever you’re ready. This stays one session.' : 'Your recording follows the display you’re using.'}</small></div>
              <div className="recording-scanline" />
            </div>
            <div className="recording-meta">
              <div><small>ELAPSED</small><strong>{snapshot.elapsedSeconds == null ? 'See recorder strip' : formatDuration(elapsed)}</strong></div>
              <div><small>CAPTURE</small><strong>{eventOnly ? 'Events' : 'Protected video'}</strong></div>
              <div><small>CONTEXT</small><strong>{eventOnly ? 'Safe categories' : 'Local only'}</strong></div>
            </div>
            <p className="recorder-status" role="status">{snapshot.message}</p>
            <div className="live-actions">{snapshot.native && <button className="button button--ghost" onClick={toggleNativePause} disabled={busy}>{isPaused ? <Play size={15}/> : <Pause size={15}/>} {isPaused ? 'Resume recording' : 'Pause recording'}</button>}
            <button className="stop-recording" onClick={stopRecording} disabled={busy}><Square size={13} fill="currentColor" /> Stop and save</button></div>
            <p className="recording-note">You can close this window and use the strip at the edge of your screen.</p>
          </div>
        )}

        {!libraryOpen && recorderInstalled && isProcessing && (
          <div className="recorder-processing">
            <span className="processing-orbit"><i /><i /><i /></span>
            <div className="recorder-kicker">LOCAL PROCESSING</div>
            <h2>{eventOnly ? 'Saving your activity.' : 'Finishing your recording.'}</h2>
            <p>{snapshot.message}</p>
            <div className="processing-steps">
              <span className="processing-step processing-step--done"><Check size={14} /> {eventOnly ? 'Activity captured' : 'Capture finished'}</span>
              <span className={snapshot.status === 'processing' ? 'processing-step processing-step--active' : 'processing-step'}><ScanText size={14} /> Local privacy check</span>
              <span className={snapshot.status === 'processing' ? 'processing-step processing-step--active' : 'processing-step'}><FileText size={14} /> Prepare for review</span>
            </div>
          </div>
        )}

        {!libraryOpen && recorderInstalled && snapshot.status === 'complete' && session && (
          <div className="recorder-results">
            {session.manifest?.captureMode === 'event_only' ? <>
              <div className="results-summary">
                <span className="results-check"><ShieldCheck size={19} /></span>
                <div><small>PRIVACY-FILTERED SESSION READY</small><h2>Activity events saved.</h2><p>{session.observationCount} safe events · no screen video, screenshots, or recognized text saved</p></div>
              </div>
              <div className="result-panel"><div className="video-list">
                {session.observations.length ? session.observations.map((item) =>
                  <div key={item.observationID}><b>{formatDuration(item.sessionOffsetSeconds)} · {item.type === 'privacy_suppressed' ? 'Private moment skipped' : item.type === 'browser_action' ? `${item.siteHost}: ${item.verb} ${item.objectCategory} (${item.action.replaceAll('_', ' ')})` : item.category?.replaceAll('_', ' ') || 'Activity checked'}</b></div>
                ) : <div className="empty-result">No safe screen events were produced. Private or unsupported apps may have been skipped.</div>}
              </div></div>
              <div className="result-actions"><button onClick={resetRecorder} disabled={busy}><Plus size={15} /> New session</button><span><ShieldCheck size={14} /> Safe events stored locally</span></div>
            </> : <>
            <div className="results-summary">
              <span className="results-check"><Check size={19} /></span>
              <div><small>{protectedVideo ? 'PROTECTED RECORDING' : 'EARLIER RECORDING'}</small><h2>Your recording is ready.</h2><p>{session.observationCount} {protectedVideo ? 'activity events' : 'visual states'} · one continuous local recording</p></div>
            </div>
            <div className="result-tabs">
              <button className={tab === 'video' ? 'active' : ''} onClick={() => setTab('video')}><Video size={14} /> Recording</button>
              <button className={tab === 'frames' ? 'active' : ''} onClick={() => setTab('frames')}><MonitorUp size={14} /> {protectedVideo ? 'Activity' : 'Screens'}</button>
              <button className={tab === 'context' ? 'active' : ''} onClick={() => setTab('context')}><FileText size={14} /> {protectedVideo ? 'Privacy details' : 'Context'}</button>
            </div>
            <div className="result-panel" key={tab}>
              {tab === 'video' && <div className="video-list">{session.reviewUrl
                ? <div><video controls preload="metadata" src={session.reviewUrl} /><span>Complete recording · pauses omitted</span></div>
                : <div className="empty-result">No video was saved for this session.</div>}</div>}
              {tab === 'frames' && protectedVideo && <ActivityEvents observations={session.observations}/> }
              {tab === 'frames' && !protectedVideo && <div className="frame-grid">{session.observations.filter((item) => item.previewUrl).map((item) => {
                const application = item.applicationName || 'Screen';
                const detail = item.windowTitle || item.visibleText?.slice(0, 2).join(' · ') || 'No text recognized';
                return <figure key={item.observationID}><img src={item.previewUrl} alt={`${application} at ${formatDuration(item.sessionOffsetSeconds)}`} /><figcaption><b>{formatDuration(item.sessionOffsetSeconds)} · {application}</b><span title={detail}>{detail}</span></figcaption></figure>;
              })}{!session.observations.some((item) => item.previewUrl) && <div className="empty-result">This session has no saved frame previews.</div>}</div>}
              {tab === 'context' && (protectedVideo ? <div className="review-note"><h3>Saved on this Mac</h3><p>This video passed the recorder’s local checks. Sensitive fields and detected secret values were covered before saving.</p><p>Black areas indicate content the recorder could not safely include. Pauses are omitted from the video.</p>{session.manifest?.reviewedVideoFrames > 3 && ((session.manifest.blackVideoFrames || 0) + (session.manifest.heldVideoFrames || 0)) / session.manifest.reviewedVideoFrames > .5 && <p role="status">Much of this recording was hidden or held on an earlier frame. Check browser protection and app support before recording again.</p>}<p>New completed sessions are retained for 30 days. Nothing from this recording has been sent to AI by this build. Local checks cannot identify every possible secret; review before sharing.</p></div> : <pre className="context-view">{session.context || 'No local context was generated for this session.'}</pre>)}
            </div>
            <div className="result-actions"><button onClick={resetRecorder} disabled={busy}><Plus size={15} /> New recording</button><span><ShieldCheck size={14} /> Saved locally on this Mac</span></div>
            </>}
          </div>
        )}

        {!libraryOpen && recorderInstalled && snapshot.status === 'error' && (
          <div className="recorder-error">
            <X size={22} />
            <h2>{snapshot.session?.manifest?.status === 'privacy_review_failed' ? 'Your recording is saved.' : permissionError ? 'Allow AEVN to see your screen.' : 'The observer needs attention.'}</h2>
            <p>{snapshot.session?.manifest?.status === 'privacy_review_failed'
              ? 'The local privacy check needs another pass. The video is kept on this Mac and cannot be viewed or sent to AI until that check passes.'
              : permissionError ? 'macOS blocked this recording. Open Screen & System Audio Recording, enable AEVN Recorder, then return here and try again.' : (error || snapshot.message)}</p>
            {error && <p role="alert">{error}</p>}
            <div className="recorder-error-actions">
              {snapshot.session?.manifest?.status === 'privacy_review_failed' && <button className="button button--dark" onClick={retryPrivacyRepair} disabled={busy}><ShieldCheck size={15} /> Retry local repair</button>}
              {permissionError && <button className="button button--dark" onClick={openScreenRecordingSettings}><ShieldCheck size={15} /> Open Mac Settings</button>}
              <button className={permissionError ? 'button button--ghost' : 'button button--dark'} onClick={resetRecorder}>{permissionError ? 'I allowed it · try again' : 'Try again'}</button>
            </div>
          </div>
        )}

        {!libraryOpen && recorderInstalled && !isRecording && !isProcessing && !isReady && snapshot.status !== 'complete' && <BrowserSetup/>}

        {!libraryOpen && recorderInstalled && isReady && <BrowserSetup/>}

        {!libraryOpen && recorderInstalled && error && snapshot.status !== 'error' && <div className="recorder-inline-error" role="alert">{error}</div>}

        {!libraryOpen && recorderInstalled && isReady && sessions.length > 0 && (
          <div className="recent-sessions"><div><small>RECENT LOCAL SESSIONS</small><span>{sessions.length}</span></div>{sessions.slice(0, 3).map((item) => <button key={item.name} onClick={() => openSession(item.name)} disabled={busy}><span><Video size={14} /><b>{new Date(item.startedAt).toLocaleString()}</b></span><small>1 recording · {item.observationCount} events</small><ChevronRight size={14} /></button>)}</div>
        )}
        </div>
        </SceneTransition>
      </div>
    </div>
  )
}

function formatDuration(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0))
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':')
}

function Onboarding({ onClose, onRecord, closing, initialPrompt = '' }) {
  const dialogRef = useRef(null)
  useDialogFocus(dialogRef, onClose)
  const [step, setStep] = useState(initialPrompt ? 1 : 0)
  const [direction, setDirection] = useState(1)
  const [company, setCompany] = useState({ name: '', offering: '', size: '11–25', goal: 'Reduce coordination work' })
  const [narrative, setNarrative] = useState(initialPrompt || '')
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Tell me about one recent case from beginning to end. Include who touched it, which tools they used, and where it slowed down.' },
  ])
  const [ideas, setIdeas] = useState([])
  const [selectedIdea, setSelectedIdea] = useState(0)
  const [followUpQuestion, setFollowUpQuestion] = useState('')
  const [reasoning, setReasoning] = useState(false)
  const [reasoningMode, setReasoningMode] = useState('')
  const [chatError, setChatError] = useState('')
  const [clarification, setClarification] = useState('')
  const [recording, setRecording] = useState(false)
  const [connected, setConnected] = useState(['gmail', 'slack', 'calendar'])
  const [analyzing, setAnalyzing] = useState(false)
  const autoSent = useRef(false)
  const chatEndRef = useRef(null)

  const next = () => { setDirection(1); setStep((s) => Math.min(s + 1, onboardingSteps.length - 1)) }
  const back = () => { setDirection(-1); setStep((s) => Math.max(s - 1, 0)) }
  const toggleConnection = (id) => setConnected((items) => items.includes(id) ? items.filter((x) => x !== id) : [...items, id])

  const beginAnalysis = () => {
    setAnalyzing(true)
    setTimeout(() => { setAnalyzing(false); next() }, 3300)
  }

  const sendDiscoveryMessage = async (messageOverride) => {
    const content = String(messageOverride || draft).trim()
    if (!content || reasoning) return
    const userMessage = { role: 'user', content }
    const nextMessages = [...messages, userMessage]
    setMessages(nextMessages)
    setNarrative((value) => value && value !== content ? `${value}\n${content}` : content)
    setDraft('')
    setReasoning(true)
    setChatError('')

    try {
      const response = await fetch('/api/workflow-ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, messages: nextMessages, company }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to analyze this workflow')
      setMessages((current) => [...current, { role: 'assistant', content: data.reply }])
      setIdeas(data.ideas || [])
      setSelectedIdea(0)
      setFollowUpQuestion(data.follow_up_question || '')
      setReasoningMode(data.mode || 'local')
    } catch (error) {
      setChatError(error.message)
    } finally {
      setReasoning(false)
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 30)
    }
  }

  const captureVoice = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setChatError('Voice input is not available in this browser. You can type the workflow instead.')
      return
    }
    const recognition = new Recognition()
    recognition.lang = 'en-US'
    recognition.interimResults = false
    recognition.onstart = () => setRecording(true)
    recognition.onend = () => setRecording(false)
    recognition.onresult = (event) => setDraft((value) => `${value}${value ? ' ' : ''}${event.results[0][0].transcript}`)
    recognition.start()
  }

  useEffect(() => {
    if (initialPrompt && !autoSent.current) {
      autoSent.current = true
      sendDiscoveryMessage(initialPrompt)
    }
  }, [])

  const activeIdea = ideas[selectedIdea] || {
    title: 'Interview coordination',
    trigger: 'Candidate reaches interview stage',
    desired_outcome: 'Interview is scheduled and systems are current',
    why_it_matters: 'Scheduling, reminders, and status copying repeat for every candidate.',
    evidence_needed: ['ATS stage history', 'Calendar events', 'Recruiter email threads'],
    confidence: 'early signal',
  }

  const progress = (step / (onboardingSteps.length - 1)) * 100

  return (
    <div className={`onboarding-overlay ${closing ? 'is-closing' : ''}`} ref={dialogRef} role="dialog" aria-modal="true" aria-label="Company discovery" tabIndex={-1}>
      <header className="onboarding-header">
        <Brand />
        <div className="onboarding-progress" aria-label={`Step ${step + 1} of ${onboardingSteps.length}`}>
          <span style={{ width: `${progress}%` }} />
        </div>
        <span className="step-count">{String(step + 1).padStart(2, '0')} / {String(onboardingSteps.length).padStart(2, '0')}</span>
        <button onClick={onClose} aria-label="Close onboarding"><X size={20} /></button>
      </header>

      <div className="onboarding-shell">
        <aside className="onboarding-rail">
          <p>COMPANY DISCOVERY</p>
          {onboardingSteps.map((label, index) => (
            <div key={label} className={`rail-step ${index === step ? 'rail-step--active' : ''} ${index < step ? 'rail-step--done' : ''}`}>
              <span>{index < step ? <Check size={13} /> : index + 1}</span>{label}
            </div>
          ))}
          <div className="rail-assurance"><ShieldCheck size={18} /><span><strong>You stay in control</strong>No action is taken without the permission shown.</span></div>
        </aside>

        <SceneTransition sceneKey={step} direction={direction}>
        <section className={`onboarding-stage onboarding-stage--${direction > 0 ? 'forward' : 'back'}`}>
          {step === 0 && (
            <StepFrame eyebrow="Let’s start with the basics" title="Give AEVN a little context." description="This helps us understand the language, objects, and outcomes that matter in your company.">
              <div className="form-grid">
                <label className="field field--full"><span>Company name</span><input placeholder="Company name" value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} /></label>
                <label className="field field--full"><span>What do you sell?</span><input placeholder="For example, accounting services for small businesses" value={company.offering} onChange={(e) => setCompany({ ...company, offering: e.target.value })} /></label>
                <label className="field"><span>Team size</span><select value={company.size} onChange={(e) => setCompany({ ...company, size: e.target.value })}><option>1–10</option><option>11–25</option><option>26–50</option><option>51–100</option><option>100+</option></select><ChevronDown size={16} /></label>
                <label className="field"><span>What matters most right now?</span><select value={company.goal} onChange={(e) => setCompany({ ...company, goal: e.target.value })}><option>Reduce coordination work</option><option>Respond to customers faster</option><option>Increase delivery capacity</option><option>Reduce errors and rework</option></select><ChevronDown size={16} /></label>
              </div>
              <FooterAction next={next} label="Describe your work" disabled={!company.name || !company.offering} />
            </StepFrame>
          )}

          {step === 1 && (
            <StepFrame eyebrow="Workflow discovery" title="Tell me what actually happened." description="AEVN reasons over one recent case and suggests small workflows worth investigating. The ideas are hypotheses until your systems verify them.">
              <div className="discovery-layout">
                <div className="discovery-chat">
                  <div className="chat-toolbar">
                    <span><BrainCircuit size={15} /> AEVN Investigator</span>
                    <span className={`model-badge ${reasoningMode === 'openai' ? 'model-badge--live' : ''}`}><i /> {reasoningMode === 'openai' ? 'Live reasoning model' : 'Discovery mode'}</span>
                  </div>
                  <div className="chat-log" aria-live="polite">
                    {messages.map((message, index) => (
                      <div key={`${message.role}-${index}`} className={`chat-message chat-message--${message.role}`}>
                        {message.role === 'assistant' && <span className="chat-avatar"><Brand /></span>}
                        <p>{message.content}</p>
                      </div>
                    ))}
                    {reasoning && <div className="reasoning-state"><span className="reasoning-orbit"><i /><i /><i /></span><div><strong>Finding workflow shapes</strong><small>Separating stated facts from useful hypotheses…</small></div></div>}
                    {chatError && <div className="chat-error">{chatError}</div>}
                    <div ref={chatEndRef} />
                  </div>
                  <form className={`chat-composer ${recording ? 'chat-composer--recording' : ''}`} onSubmit={(event) => { event.preventDefault(); sendDiscoveryMessage() }}>
                    <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Describe what happened, or answer AEVN’s question…" rows="2" onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendDiscoveryMessage() } }} />
                    <div>
                      <button type="button" className={recording ? 'composer-control composer-control--active' : 'composer-control'} onClick={captureVoice}><Mic size={16} /> {recording ? 'Listening…' : 'Voice'}</button>
                      <span>Enter to send · Shift + Enter for a new line</span>
                      <button type="submit" className="composer-send" disabled={!draft.trim() || reasoning}>{reasoning ? <span className="button-spinner" /> : <ArrowRight size={17} />}</button>
                    </div>
                  </form>
                </div>

                <aside className="idea-panel">
                  <div className="idea-panel-head"><span>WORKFLOW IDEAS</span><b>{ideas.length}</b></div>
                  {ideas.length === 0 ? (
                    <div className="idea-empty"><Sparkles size={20} /><strong>No ideas yet</strong><p>Send one real example. AEVN will look for bounded workflows and the evidence needed to verify them.</p></div>
                  ) : (
                    <div className="idea-list">
                      {ideas.map((idea, index) => (
                        <button key={`${idea.title}-${index}`} className={selectedIdea === index ? 'idea-card idea-card--selected' : 'idea-card'} onClick={() => setSelectedIdea(index)}>
                          <span className="idea-index">0{index + 1}</span>
                          <div><small>{idea.confidence}</small><strong>{idea.title}</strong><p>{idea.why_it_matters}</p></div>
                          <span className="idea-check">{selectedIdea === index && <Check size={13} />}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {followUpQuestion && <div className="follow-up-preview"><MessageSquare size={15} /><span><small>NEXT QUESTION</small>{followUpQuestion}</span></div>}
                </aside>
              </div>
              <FooterAction back={back} next={next} label={ideas.length ? `Investigate “${activeIdea.title}”` : 'Generate an idea first'} disabled={!ideas.length || reasoning} />
            </StepFrame>
          )}

          {step === 2 && (
            <StepFrame eyebrow="Verify the idea" title="Where does this work happen?" description={`To investigate “${activeIdea.title},” select the tools your team uses. These are planned evidence sources; no accounts are connected in this demo.`}>
              <div className="integration-grid">
                {integrations.map((app) => {
                  const active = connected.includes(app.id)
                  return <button key={app.id} className={`integration-card ${active ? 'integration-card--active' : ''}`} onClick={() => toggleConnection(app.id)}>
                    <span className="integration-symbol" style={{ '--app-color': app.color }}>{app.symbol}</span>
                    <span><strong>{app.name}</strong><small>{app.description}</small></span>
                    <i>{active ? <Check size={14} /> : <Plus size={14} />}</i>
                  </button>
                })}
              </div>
              <div className="evidence-needed"><span>MODEL REQUESTED</span>{activeIdea.evidence_needed.map((item) => <b key={item}><Search size={12} /> {item}</b>)}</div>
              <div className="permission-note"><LockKeyhole size={17} /><span>This V1 selection simulates read-only evidence access. It does not send messages, update records, or deploy an automation.</span></div>
              <FooterAction back={back} next={beginAnalysis} label={analyzing ? 'Preparing your question…' : 'Continue with these sources'} disabled={connected.length < 1 || analyzing} loading={analyzing} />
            </StepFrame>
          )}

          {step === 3 && (
            <StepFrame eyebrow="One detail needs your help" title={followUpQuestion || 'Where does this workflow wait the longest?'} description="This question comes from a gap in the story. Your answer becomes context to verify, rather than being accepted as a fact without evidence.">
              <div className="evidence-context">
                <div className="evidence-source"><MessageSquare size={16} /><span><strong>Your account</strong>{narrative.slice(0, 94)}{narrative.length > 94 ? '…' : ''}</span><b>STORY</b></div>
                <div className="evidence-source"><Search size={16} /><span><strong>Evidence to check</strong>{activeIdea.evidence_needed[0]}</span><b>{connected.length}</b></div>
              </div>
              <div className="clarification-box">
                <label htmlFor="clarification">Your answer</label>
                <textarea id="clarification" value={clarification} onChange={(event) => setClarification(event.target.value)} rows="5" placeholder="Explain the rule, exception, person, or missing step…" />
                <div><Sparkles size={14} /> AEVN will look for evidence that supports or contradicts this answer.</div>
              </div>
              <p className="recording-note">Your answer adds context. It still needs to be checked against evidence.</p>
              <FooterAction back={back} next={next} label="Review the workflow idea" disabled={clarification.length < 20} />
            </StepFrame>
          )}

          {step === 4 && (
            <StepFrame eyebrow="A workflow idea, not a verdict" title={`${activeIdea.title} is worth investigating.`} description="This is a structured hypothesis based on your story and clarification. AEVN still needs connected evidence before calling it a diagnosed opportunity.">
              <div className="diagnosis-card">
                <div className="diagnosis-head"><div><span>{activeIdea.confidence.toUpperCase()}</span><h3>{activeIdea.title}</h3></div><div className="impact-pill"><Sparkles size={15} /> IDEA · UNVERIFIED</div></div>
                <div className="diagnosis-flow"><span>{activeIdea.trigger}</span><ArrowRight /><span>Observe the real path</span><ArrowRight /><span>Find the gap or delay</span><ArrowRight /><span>{activeIdea.desired_outcome}</span></div>
                <div className="diagnosis-columns">
                  <div><small>WHY THIS MAY MATTER</small><p><CircleDashed /> {activeIdea.why_it_matters}</p><p><CircleDashed /> Your clarification: {clarification}</p></div>
                  <div><small>EVIDENCE NEEDED NEXT</small>{activeIdea.evidence_needed.map((item) => <p key={item}><Search /> {item}</p>)}</div>
                </div>
                <div className="assumption-row"><CircleDashed size={16} /><span><strong>No savings claim yet.</strong> AEVN will estimate impact only after it can measure repeated cases, current effort, and the real exception rate.</span></div>
              </div>
              <FooterAction back={back} next={next} label="Create investigation brief" />
            </StepFrame>
          )}

          {step === 5 && (
            <StepFrame eyebrow="Review before investigation" title="Your discovery brief is ready." description="AEVN has organized the idea, the uncertainty, and the minimum evidence needed. Nothing has been automated or changed in your systems.">
              <div className="review-brief">
                <div className="review-brief-head"><span className="review-mark"><FileCheck2 size={21} /></span><div><small>WORKFLOW IDEA</small><h3>{activeIdea.title}</h3><p>{activeIdea.trigger} → {activeIdea.desired_outcome}</p></div><span className="review-status">READY TO INVESTIGATE</span></div>
                <div className="review-brief-grid">
                  <div><small>WHAT WE HEARD</small><p>{narrative}</p></div>
                  <div><small>RULE TO VERIFY</small><p>{clarification}</p></div>
                  <div><small>PLANNED SOURCES</small><p>{connected.map((id) => integrations.find((item) => item.id === id)?.name).filter(Boolean).join(' · ')}</p></div>
                  <div><small>SUCCESS LOOKS LIKE</small><p>{activeIdea.desired_outcome}</p></div>
                </div>
                <div className="review-boundary"><ShieldCheck size={17} /><span><strong>Current boundary</strong>Read-only investigation. AEVN can organize evidence and ask questions; it cannot execute work or change company policy.</span></div>
              </div>
              <FooterAction back={back} next={next} label="Review discovery draft" />
            </StepFrame>
          )}

          {step === 6 && (
            <div className="dashboard-stage">
              <div className="dashboard-welcome"><div><div className="eyebrow"><Sparkles size={14} /> Discovery workspace ready</div><h1>AEVN has a place to start.</h1><p>Your work context is organized. A recording can add evidence to this draft.</p></div><div className="dashboard-actions"><button className="button button--light" onClick={onRecord}><MonitorUp size={16} /> Record real workflow</button><button className="button button--dark" onClick={onClose}>Finish onboarding <Check size={16} /></button></div></div>
              <div className="dashboard-grid">
                <div className="dash-card dash-card--impact"><div className="dash-label"><Sparkles size={16} /> WORKFLOW IDEAS</div><strong>{ideas.length}</strong><span>generated from one real story</span><div className="mini-bars">{[36,50,42,68,61,83,74,94].map((h,i) => <i key={i} style={{height:`${h}%`}} />)}</div></div>
                <div className="dash-card dash-card--live"><div className="dash-label"><Radar size={16} /> SELECTED INVESTIGATION</div><div className="live-workflow"><span><i /> {activeIdea.title}</span><b>{activeIdea.confidence}</b></div><p>{activeIdea.why_it_matters}</p><small>{activeIdea.evidence_needed.length} evidence sources requested</small></div>
                <div className="dash-card dash-card--approval"><div className="dash-label"><Database size={16} /> EVIDENCE SOURCES</div><strong>{connected.length}</strong><span>selected for future connection</span><p>{connected.map((id) => integrations.find((item) => item.id === id)?.name).filter(Boolean).join(' · ')}</p></div>
                <div className="dash-card dash-card--next"><span className="new-pill">NEXT</span><div className="dash-label"><MessageSquare size={16} /> OPEN QUESTION</div><h3>{followUpQuestion || 'Which rule changes the path of this workflow?'}</h3><p>Answering this and checking the selected systems will turn the idea into a stronger diagnosis.</p><button onClick={() => { setDirection(-1); setStep(3) }}>Answer question <ArrowRight size={14} /></button></div>
              </div>
              <div className="onboarding-complete-note"><CheckCircle2 size={18} /><span><strong>Your discovery draft is ready.</strong> These are investigation ideas, not deployed workflows or verified savings.</span></div>
            </div>
          )}
        </section>
        </SceneTransition>
      </div>
    </div>
  )
}

function StepFrame({ eyebrow, title, description, children }) {
  return <div className="step-frame"><div className="step-heading"><div className="section-kicker">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{children}</div>
}

function FooterAction({ back, next, label, disabled, loading }) {
  return <div className="step-actions">{back ? <button className="back-button" onClick={back}><ArrowLeft size={16} /> Back</button> : <span />}<button className="button button--dark button--large" onClick={next} disabled={disabled}>{loading && <span className="button-spinner" />}{label}{!loading && <ArrowRight size={17} />}</button></div>
}

export default App

function useDialogFocus(ref, onClose) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const previous = document.activeElement
    const container = ref.current
    const focusable = () => [...container.querySelectorAll('button:not(:disabled),a[href],input:not([hidden]),textarea,select,summary,[tabindex="0"]')].filter(e => e.getClientRects().length && !e.closest('[inert],[aria-hidden="true"]') && (e.tagName === 'SUMMARY' || !e.closest('details:not([open])')))
    focusable()[0]?.focus()
    const keydown = event => {
      if (event.key === 'Escape') { event.stopPropagation(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const elements = focusable()
      const first = elements[0], last = elements.at(-1)
      if (!first) { event.preventDefault(); container.focus(); return }
      if (event.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) { event.preventDefault(); first.focus() }
    }
    // A completed recording can replace the focused control. Keep Escape and
    // the focus trap working even if the browser temporarily focuses the body.
    document.addEventListener('keydown', keydown)
    return () => { document.removeEventListener('keydown', keydown); if (previous?.isConnected) previous.focus() }
  }, [ref])
}

function BrowserSetup() {
  const [message, setMessage] = useState('')
  const reveal = async () => {
    try {
      const response = await fetch('/api/observer/browser-helper', { method: 'POST' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to open the helper folder.')
      setMessage('Helper folder opened in Finder. Select it when you choose Load unpacked.')
    } catch (error) { setMessage(error.message) }
  }
  return <Disclosure className="browser-setup" title="Browser protection" description="One-time helper setup" icon={<Globe size={17}/>}><p>Add AEVN Workflow Signals once in each browser you record. AEVN holds browser frames until the helper supplies fresh mask positions; it also lets you exclude websites.</p><ol><li>Open <code>chrome://extensions</code> in Chrome, or <code>arc://extensions</code> in Arc.</li><li>Turn on <b>Developer mode</b>, choose <b>Load unpacked</b>, and select the <b>AEVN Workflow Signals</b> folder.</li><li>Open the helper on a website to check its connection. Use <b>Don’t record this site</b> whenever you want to exclude a site.</li></ol><button className="button button--ghost" onClick={reveal}><Download size={14}/> Open helper folder</button>{message && <p role="status">{message}</p>}<p>This pilot uses a local extension. Chrome and Arc are the current test browsers.</p></Disclosure>
}

function ActivityEvents({ observations }) {
  if (!observations?.length) return <div className="empty-result">No activity events were saved. Protected video is available in the Recording tab.</div>
  return <ol className="event-list">{observations.map((item, index) => <li key={item.observationID || index}><time>{formatDuration(item.sessionOffsetSeconds)}</time><span>{item.type === 'privacy_suppressed' ? 'Private content hidden' : item.type === 'browser_action' ? `${item.verb || 'View'} · ${(item.objectCategory || 'browser activity').replaceAll('_', ' ')}` : (item.category || item.type || 'Activity').replaceAll('_', ' ')}</span></li>)}</ol>
}
