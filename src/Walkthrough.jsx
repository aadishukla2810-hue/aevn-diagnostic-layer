import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { SceneTransition, useAnimatedDialog, useReducedMotion } from './Motion.jsx'

export const WALKTHROUGH_KEY = 'aevn-walkthrough-v1'
const steps = [
  { id: 'context', title: 'Start with your work.', body: 'Tell us what your team does and how a typical task gets done.', target: '[data-tour="context"]' },
  { id: 'capture', title: 'Capture the everyday.', body: 'Record a task as you normally do it. Pause whenever you need.', target: '[data-tour="strip"]' },
  { id: 'understand', title: 'See the whole picture.', body: 'Review what happened and add what the screen missed. Together, this helps us understand how your business works.' },
]

function readProgress() {
  try {
    const value = JSON.parse(localStorage.getItem(WALKTHROUGH_KEY))
    if (value && ['started', 'dismissed', 'complete'].includes(value.status)) return { ...value, index: Math.max(0, Math.min(steps.length - 1, Math.floor(Number(value.index)) || 0)) }
  } catch {}
  return null
}
function saveProgress(status, index) {
  try { localStorage.setItem(WALKTHROUGH_KEY, JSON.stringify({ status, index, updatedAt: new Date().toISOString() })) } catch {}
}

export function useWalkthrough({ blocked }) {
  const dialog = useAnimatedDialog()
  const [index, setIndex] = useState(() => readProgress()?.index || 0)
  const [direction, setDirection] = useState(1)
  const launched = useRef(false)
  const [progress, setProgress] = useState(readProgress)
  const start = useCallback((resume = false) => {
    launched.current = true
    const next = resume ? readProgress()?.index || 0 : 0
    setIndex(next); setDirection(1)
    saveProgress('started', next)
    setProgress({ status: 'started', index: next })
    dialog.show()
  }, [dialog.show])

  useEffect(() => {
    if (blocked || launched.current) return
    const params = new URLSearchParams(location.search)
    const force = params.get('tour') === '1'
    if (!force && (readProgress() || params.has('recorder'))) return
    let cancelled = false
    const timer = setTimeout(async () => {
      // A fresh browser must not interrupt a live desktop recording.
      if (!force) {
        try {
          const response = await fetch('/api/observer/status', { cache: 'no-store' })
          const state = await response.json()
          if (['starting', 'recording', 'paused', 'stopping', 'processing'].includes(state.status)) return
        } catch {}
      }
      if (cancelled || launched.current) return
      start()
    }, force ? 300 : 1100)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [blocked, start])

  const move = useCallback((amount) => {
    setIndex(current => {
      const next = Math.max(0, Math.min(steps.length - 1, current + amount))
      saveProgress('started', next)
      return next
    })
    setDirection(amount)
  }, [])
  const close = useCallback((complete = false, after) => {
    const status = complete ? 'complete' : 'dismissed'
    saveProgress(status, index)
    setProgress({ status, index })
    const url = new URL(location.href)
    url.searchParams.delete('tour')
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`)
    dialog.close(after)
  }, [dialog.close, index])

  return { ...dialog, start, close, index, direction, step: steps[index], count: steps.length, next: () => move(1), back: () => move(-1), canResume: progress?.status !== 'complete' && progress?.index > 0 }
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max))

function useSpotlight(step, cardRef, rootRef) {
  const [geometry, setGeometry] = useState(null)
  const targetRef = useRef(null)
  const reduced = useReducedMotion()
  useLayoutEffect(() => {
    const target = step.target ? document.querySelector(step.target) : null
    targetRef.current = target
    if (target) {
      const rect = target.getBoundingClientRect()
      if (innerWidth <= 850) {
        window.scrollTo({ top: scrollY + rect.top - 80, behavior: reduced ? 'instant' : 'smooth' })
      } else if (rect.top < 105 || rect.bottom > innerHeight - 110) {
        target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduced ? 'instant' : 'smooth' })
      }
    }
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const width = Math.min(360, innerWidth - 24)
        const cardHeight = cardRef.current?.getBoundingClientRect().height || 350
        const viewportHeight = window.visualViewport?.height || innerHeight
        const raw = target?.getBoundingClientRect()
        const visible = raw && raw.bottom > 0 && raw.top < viewportHeight
        const hole = visible ? { x: Math.max(4, raw.x - 8), y: Math.max(4, raw.y - 8), w: Math.min(innerWidth - 8, raw.width + 16), h: raw.height + 16 } : null
        let left = (innerWidth - width) / 2
        let top = (viewportHeight - cardHeight) / 2
        let maxHeight = viewportHeight - 24
        let side = 'center'
        if (hole) {
          if (innerWidth <= 850) {
            top = hole.y + hole.h + 18; side = 'below'
            maxHeight = Math.max(160, viewportHeight - top - 12)
          } else if (hole.x + hole.w + width + 36 <= innerWidth) {
            left = hole.x + hole.w + 22; top = hole.y + hole.h / 2 - cardHeight / 2; side = 'right'
          } else if (innerWidth > 850 && hole.x >= width + 36) {
            left = hole.x - width - 22; top = hole.y + hole.h / 2 - cardHeight / 2; side = 'left'
          } else if (hole.y + hole.h + cardHeight + 32 <= viewportHeight) {
            top = hole.y + hole.h + 20; side = 'below'
          } else if (hole.y >= cardHeight + 32) {
            top = hole.y - cardHeight - 20; side = 'above'
          } else {
            top = viewportHeight - cardHeight - 12; side = 'below'
          }
        }
        const next = { hole, left: clamp(left, 12, innerWidth - width - 12), top: clamp(top, 12, viewportHeight - Math.min(cardHeight, maxHeight) - 12), width, maxHeight, side }
        setGeometry(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next)
      })
    }
    const observer = new ResizeObserver(measure)
    if (target) observer.observe(target)
    if (cardRef.current) observer.observe(cardRef.current)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    window.visualViewport?.addEventListener('resize', measure)
    measure()
    // Follow the existing section entrance and strip expansion as they animate.
    // ResizeObserver alone cannot observe an ancestor's translated position.
    const settling = setInterval(measure, 32)
    const settled = setTimeout(() => clearInterval(settling), reduced ? 0 : 1300)
    return () => { cancelAnimationFrame(frame); clearInterval(settling); clearTimeout(settled); observer.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); window.visualViewport?.removeEventListener('resize', measure) }
  }, [step, reduced, cardRef])

  useEffect(() => {
    const target = targetRef.current
    const overlay = rootRef.current
    const previous = new Map()
    const isolate = parent => {
      for (const element of parent.children) {
        if (element === overlay || element === target || ['SCRIPT', 'STYLE', 'LINK'].includes(element.tagName)) continue
        if (element.contains(overlay) || (target && element.contains(target))) isolate(element)
        else { previous.set(element, element.inert); element.inert = true }
      }
    }
    isolate(document.body)
    if (target) { previous.set(target, target.inert); target.inert = true }
    return () => previous.forEach((value, element) => { element.inert = value })
  }, [step, rootRef])
  return { geometry, targetRef }
}

export function Walkthrough({ tour }) {
  const rootRef = useRef(null)
  const cardRef = useRef(null)
  const closeRef = useRef(null)
  closeRef.current = () => tour.close()
  const { geometry } = useSpotlight(tour.step, cardRef, rootRef)
  const original = useRef({ focus: document.activeElement, scroll: scrollY })

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const previous = original.current
    return () => {
      document.body.style.overflow = previousOverflow
      window.scrollTo({ top: previous.scroll, behavior: 'instant' })
      if (previous.focus?.isConnected) previous.focus.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true })
    const focusable = () => {
      const selector = 'button:not(:disabled),a[href],input:not([hidden]),textarea,[tabindex="0"]'
      return [...cardRef.current.querySelectorAll(selector)].filter(element => element.getClientRects().length && !element.closest('[inert],[aria-hidden="true"]'))
    }
    const keydown = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const elements = focusable()
      const index = elements.indexOf(document.activeElement)
      event.preventDefault()
      const next = index < 0 ? (event.shiftKey ? elements.length - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + elements.length) % elements.length
      elements[next]?.focus()
    }
    document.addEventListener('keydown', keydown, true)
    return () => document.removeEventListener('keydown', keydown, true)
  }, [tour.step])

  const hole = geometry?.hole
  const last = tour.index === tour.count - 1
  return createPortal(<div className={`walkthrough-layer ${tour.closing ? 'is-closing' : ''}`} ref={rootRef} data-step={tour.step.id}>
    <div className={`walkthrough-dim ${hole ? 'has-spotlight' : ''}`} aria-hidden="true" />
    {hole && <div className={`walkthrough-spotlight ${tour.step.id === 'capture' ? 'walkthrough-spotlight--strip' : ''}`} aria-hidden="true" style={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }} />}
    <section className="walkthrough-card" role="dialog" aria-modal="true" aria-label="Welcome walkthrough" aria-describedby="walkthrough-description" tabIndex={-1} ref={cardRef} style={{ left: geometry?.left ?? Math.max(12, (innerWidth - 360) / 2), top: geometry?.top ?? 100, width: geometry?.width ?? 'min(360px, calc(100vw - 24px))', maxHeight: geometry?.maxHeight }}>
      <header className="walkthrough-header"><span className="walkthrough-brand"><span className="brand-word">AEVN</span><span>/ A quick tour</span></span><span className="walkthrough-count" aria-label={`Step ${tour.index + 1} of ${tour.count}`}>{tour.index + 1} / {tour.count}</span></header>
      <div className="walkthrough-progress" role="progressbar" aria-label="Walkthrough progress" aria-valuenow={tour.index + 1} aria-valuemin={1} aria-valuemax={tour.count}><span style={{ width: `${(tour.index + 1) / tour.count * 100}%` }}/></div>
      <SceneTransition sceneKey={tour.step.id} direction={tour.direction}>
        <div className="walkthrough-content"><h2>{tour.step.title}</h2><p id="walkthrough-description">{tour.step.body}</p></div>
      </SceneTransition>
      <footer className="walkthrough-footer">
        <button className="walkthrough-skip" onClick={() => tour.close()}>Skip the tour</button>
        <div className="walkthrough-actions">
          {tour.index > 0 && <button className="walkthrough-back" onClick={tour.back} aria-label="Previous step"><ArrowLeft size={14}/></button>}
          <button className="button button--dark" onClick={last ? () => tour.close(true) : tour.next}>{last ? 'Got it' : 'Next'}{!last && <ArrowRight size={14}/>}</button>
        </div>
      </footer>
    </section>
  </div>, document.body)
}
