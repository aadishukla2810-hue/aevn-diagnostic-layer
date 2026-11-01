import { Component, createRef, useCallback, useEffect, useId, useRef, useState } from 'react'

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

// Keep the dialog mounted while it leaves, so focus and scrolling are restored
// only after the transition. Reopening cancels an in-flight close.
export function useAnimatedDialog() {
  const [phase, setPhase] = useState('closed')
  const timer = useRef(null)
  const closing = useRef(false)
  const reduced = useReducedMotion()
  useEffect(() => () => clearTimeout(timer.current), [])
  const show = useCallback(() => {
    clearTimeout(timer.current)
    closing.current = false
    setPhase('open')
  }, [])
  const close = useCallback((after) => {
    if (closing.current) return
    closing.current = true
    setPhase('closing')
    timer.current = setTimeout(() => {
      setPhase('closed')
      closing.current = false
      if (typeof after === 'function') after()
    }, reduced ? 0 : 220)
  }, [reduced])
  return { present: phase !== 'closed', closing: phase === 'closing', show, close }
}

// Snapshot the outgoing DOM before React replaces it. It is inert and hidden
// from accessibility, so only the new screen can receive input. Status polling
// and timer ticks keep the same scene key and never restart the transition.
export class SceneTransition extends Component {
  viewport = createRef()
  content = createRef()
  outgoing = createRef()
  animations = []

  getSnapshotBeforeUpdate(previous) {
    if (previous.sceneKey === this.props.sceneKey || !this.content.current) return null
    const content = this.content.current
    const style = getComputedStyle(content)
    return {
      element: content.cloneNode(true),
      height: this.viewport.current.getBoundingClientRect().height,
      opacity: style.opacity,
      transform: style.transform,
      restoreFocus: content.contains(document.activeElement),
    }
  }

  componentDidUpdate(_previous, _state, snapshot) {
    if (!snapshot) return
    this.animations.forEach(animation => animation.cancel())
    this.animations = []
    this.outgoing.current.replaceChildren()
    const next = this.content.current
    if (snapshot.restoreFocus) {
      const target = next.querySelector('h1,h2') || next
      target.tabIndex = -1
      target.focus({ preventScroll: true })
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ghost = snapshot.element
    ghost.removeAttribute('id')
    ghost.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'))
    ghost.querySelectorAll('video,audio').forEach(element => { element.removeAttribute('autoplay'); element.removeAttribute('src'); element.querySelectorAll('source').forEach(source => source.remove()); element.preload = 'none' })
    ghost.inert = true
    ghost.setAttribute('aria-hidden', 'true')
    this.outgoing.current.appendChild(ghost)
    const direction = this.props.direction || 1
    const options = { duration: 440, easing: 'cubic-bezier(.22,1,.36,1)' }
    const leave = ghost.animate([
      { opacity: snapshot.opacity, transform: snapshot.transform },
      { opacity: 0, transform: `translateX(${-28 * direction}px)` },
    ], { ...options, duration: 280, fill: 'forwards' })
    const enter = next.animate([
      { opacity: 0, transform: `translateX(${28 * direction}px)` },
      { opacity: 1, transform: 'translateX(0)' },
    ], options)
    const resize = this.viewport.current.animate([
      { height: `${snapshot.height}px` },
      { height: `${next.getBoundingClientRect().height}px` },
    ], options)
    this.animations = [leave, enter, resize]
    leave.finished.then(() => ghost.remove()).catch(() => {})
  }

  componentWillUnmount() { this.animations.forEach(animation => animation.cancel()) }

  render() {
    return <div className="scene-viewport" ref={this.viewport}>
      <div className="scene-current" key={this.props.sceneKey} ref={this.content}>{this.props.children}</div>
      <div className="scene-outgoing" ref={this.outgoing} inert aria-hidden="true" />
    </div>
  }
}

export function Disclosure({ title, description, icon, children, className = '' }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <section className={`disclosure ${className}`} data-open={open}>
    <button className="disclosure-toggle" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls={id}>
      {icon}<span>{title}</span>{description && <small>{description}</small>}
      <svg className="disclosure-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    <div className="disclosure-content" id={id} inert={!open} aria-hidden={!open}>
      <div className="disclosure-clip"><div className="disclosure-body">{children}</div></div>
    </div>
  </section>
}

export function usePageMotion() {
  const [scrolled, setScrolled] = useState(() => window.scrollY > 12)
  const reduced = useReducedMotion()
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    const elements = [...document.querySelectorAll('[data-reveal]')]
    if (reduced || !('IntersectionObserver' in window)) {
      elements.forEach(element => element.classList.remove('reveal-pending'))
      return
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return
        entry.target.classList.remove('reveal-pending')
        observer.unobserve(entry.target)
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -24px 0px' })
    elements.forEach(element => { element.classList.add('reveal-pending'); observer.observe(element) })
    return () => observer.disconnect()
  }, [reduced])
  return scrolled
}

const prompts = [
  'Map how an order moves from the first request to the final delivery…',
  'Understand how our team hands work from one person to the next…',
  'Bring our tools, conversations, and everyday work into one picture…',
  'Walk through the decisions that happen outside our software…',
]

export function AnimatedPrompt({ active }) {
  const [index, setIndex] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [visible, setVisible] = useState(() => !document.hidden)
  const reduced = useReducedMotion()
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  useEffect(() => {
    setLeaving(false)
    if (!active || reduced || !visible) return
    const out = setTimeout(() => setLeaving(true), 5200)
    const next = setTimeout(() => { setIndex(value => (value + 1) % prompts.length); setLeaving(false) }, 5580)
    return () => { clearTimeout(out); clearTimeout(next) }
  }, [active, reduced, visible, index])
  if (!active) return null
  let offset = 0
  return <div className={`animated-prompt ${leaving ? 'is-leaving' : ''}`} aria-hidden="true">
    <span key={index} className="prompt-phrase">{prompts[index].split(' ').map((word, wordIndex) => {
      const start = offset
      offset += word.length + 1
      return <span className="prompt-word" key={wordIndex}>{[...word].map((letter, letterIndex) => <span className="prompt-letter" key={letterIndex} style={{ '--letter-delay': `${(start + letterIndex) * 12}ms` }}>{letter}</span>)}{' '}</span>
    })}</span>
  </div>
}
