// Instant, formatted hover tooltip for enhancement, destiny and reaper trees.
//
// The tree cells used the browser's native `title`, which waits a second,
// cancels if the pointer moves, won't reappear on an element until the
// pointer leaves it, and never shows on touch. Testers read that as hovers
// that "do nothing" or work hit and miss. This shows a styled card beside
// the pointer as soon as it enters: name, cost line, description, then one
// line per effect with its bonus type coloured, and any warnings.

import { useEffect, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useTipPosition } from './useTipPosition'
import { bonusTypeColor } from '../../lib/bonusTypeColors'
import type { EffectLine } from '../../lib/effectSummary'
import styles from './HoverTip.module.css'

export interface TipContent {
  title: string
  /** Small line under the title, e.g. "Rank 1/3 · 2 AP". */
  subtitle?: string
  description?: string
  effects?: EffectLine[]
  /** Status lines; `warn` shows red (unmet requirement, locked). */
  notes?: { text: string; tone?: 'warn' | 'info' }[]
}

interface TipState { content: TipContent; x: number; y: number }

function EffectRow({ e }: { e: EffectLine }) {
  return (
    <li className={styles.effect}>
      <span className={styles.effectLabel}>{e.label}</span>
      {e.amount && (
        <span className={e.negative ? styles.amountNeg : styles.amountPos}> {e.amount}</span>
      )}
      {e.scaling && <span className={styles.muted}> {e.scaling}</span>}
      {e.bonus && (
        <span className={styles.bonus} style={{ color: bonusTypeColor(e.bonus) }}> ({e.bonus})</span>
      )}
      {e.conditional && <span className={styles.muted}> (situational)</span>}
    </li>
  )
}

export function TipCard({ content }: { content: TipContent }) {
  const { title, subtitle, description, effects = [], notes = [] } = content
  return (
    <>
      <div className={styles.title}>
        {title}
        {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
      </div>
      {(description || effects.length > 0 || notes.length > 0) && (
        <div className={styles.body}>
          {description && <div className={styles.description}>{description.trim()}</div>}
          {effects.length > 0 && (
            <ul className={styles.effects}>
              {effects.map((e, i) => <EffectRow key={i} e={e} />)}
            </ul>
          )}
          {notes.map((n, i) => (
            <div key={i} className={n.tone === 'warn' ? styles.warn : styles.info}>{n.text}</div>
          ))}
        </div>
      )}
    </>
  )
}

function TipBox({ tip }: { tip: TipState }) {
  const { ref, pos } = useTipPosition(tip.x, tip.y, false, [tip.content])
  const box = (
    <div
      ref={ref}
      role="tooltip"
      className={styles.box}
      style={{ left: pos.left, top: pos.top, maxHeight: pos.maxHeight }}
    >
      <TipCard content={tip.content} />
    </div>
  )
  return typeof document === 'undefined' ? box : createPortal(box, document.body)
}

// One tooltip on screen at a time, so a single store and a single layer
// (mounted once by the app) serve every hover target: spread
// `tipProps(content)` where a `title` used to be.
let current: TipState | null = null
const listeners = new Set<() => void>()
function setTip(next: TipState | null) {
  current = next
  listeners.forEach(l => l())
}
function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } }

export function tipText(c: TipContent): string {
  return [
    c.title, c.subtitle, c.description,
    ...(c.effects ?? []).map(e => [e.label, e.amount, e.scaling, e.bonus && `(${e.bonus})`].filter(Boolean).join(' ')),
    ...(c.notes ?? []).map(n => n.text),
  ].filter(Boolean).join('\n')
}

export function hideTip() { setTip(null) }

/** Props that show `content` while the pointer is over the element. */
export function tipProps(content: TipContent) {
  return {
    'aria-label': content.title,
    // The whole card as plain text: searchable, and what tests read.
    'data-tip': tipText(content),
    onMouseEnter: (e: React.MouseEvent) => setTip({ content, x: e.clientX, y: e.clientY }),
    onMouseMove: (e: React.MouseEvent) => setTip({ content, x: e.clientX, y: e.clientY }),
    onMouseLeave: hideTip,
  }
}

/**
 * Touch screens send a tap as touchstart, touchend, then emulated mouse
 * events (mouseover, mousemove, mousedown, mouseup, click) on the same spot.
 * The emulated mouseenter shows the card and the emulated mousedown used to
 * drop it straight away, so on a phone a description flashed for one frame.
 * A mousedown that follows a touch inside this window is that emulation, not
 * a real click, and is ignored: on touch a tap elsewhere dismisses instead.
 */
const TOUCH_EMULATION_MS = 1000
let lastTouch = -Infinity

function insideTipOrTarget(t: EventTarget | null): boolean {
  return t instanceof Element && !!t.closest('[data-tip], [role="tooltip"]')
}

/** Renders whichever tooltip is showing. Mount once near the app root. */
export function TipLayer() {
  const tip = useSyncExternalStore(subscribe, () => current, () => null)
  // A click usually changes what the hovered thing is (a rank, a pick), and
  // a scroll moves it out from under the pointer: drop the stale card.
  useEffect(() => {
    const onScroll = (e: Event) => {
      // Scrolling a long card's own body must not close it.
      if (e.target instanceof Element && e.target.closest('[role="tooltip"]')) return
      hideTip()
    }
    const onMouseDown = () => {
      if (performance.now() - lastTouch < TOUCH_EMULATION_MS) return
      hideTip()
    }
    const onTouch = (e: TouchEvent) => {
      lastTouch = performance.now()
      // A tap on another described thing replaces the card through its own
      // emulated mouseenter; a tap on anything else dismisses it.
      if (e.type === 'touchstart' && current && !insideTipOrTarget(e.target)) hideTip()
    }
    const opts = { capture: true, passive: true } as const
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('mousedown', onMouseDown, true)
    window.addEventListener('touchstart', onTouch, opts)
    window.addEventListener('touchend', onTouch, opts)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('mousedown', onMouseDown, true)
      window.removeEventListener('touchstart', onTouch, opts)
      window.removeEventListener('touchend', onTouch, opts)
    }
  }, [])
  return tip ? <TipBox tip={tip} /> : null
}
