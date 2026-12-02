// @vitest-environment jsdom
//
// Tester report: "On mobile description only show for 1fps duration when
// clicked." A tap sends touchstart/touchend, then emulated mouse events; the
// emulated mousedown used to hide the card the emulated mouseenter had just
// shown. These pin that a tap keeps it open and a tap elsewhere closes it,
// while a real mouse click still drops it.

import { describe, it, expect, afterEach, vi } from 'vitest'
import React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { TipLayer, tipProps, hideTip } from '../components/common/HoverTip'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLElement | null = null

afterEach(async () => {
  await act(async () => { hideTip(); root?.unmount() })
  container?.remove()
  root = null
  container = null
  vi.restoreAllMocks()
})

async function mount() {
  container = document.createElement('div')
  document.body.appendChild(container)
  await act(async () => {
    root = createRoot(container!)
    root.render(
      <>
        <span id="target" {...tipProps({ title: 'Power Attack', description: 'Trade attack for damage.' })}>Power Attack</span>
        <span id="other">Somewhere else</span>
        <TipLayer />
      </>,
    )
  })
  return {
    target: document.getElementById('target')!,
    other: document.getElementById('other')!,
  }
}

const tooltip = () => document.querySelector('[role="tooltip"]')

async function fire(el: Element, ev: Event) {
  await act(async () => { el.dispatchEvent(ev) })
}

describe('HoverTip on touch screens', () => {
  it('a real mouse click still drops the card', async () => {
    vi.spyOn(performance, 'now').mockReturnValue(100_000)
    const { target } = await mount()
    await fire(target, new MouseEvent('mouseover', { bubbles: true }))
    expect(tooltip()).not.toBeNull()
    await fire(target, new MouseEvent('mousedown', { bubbles: true }))
    expect(tooltip()).toBeNull()
  })

  it('a tap keeps the card open until a tap elsewhere', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(200_000)
    const { target, other } = await mount()
    // Tap: touch events, then the emulated mouse sequence.
    await fire(target, new Event('touchstart', { bubbles: true }))
    await fire(target, new Event('touchend', { bubbles: true }))
    await fire(target, new MouseEvent('mouseover', { bubbles: true }))
    await fire(target, new MouseEvent('mousedown', { bubbles: true }))
    await fire(target, new MouseEvent('click', { bubbles: true }))
    expect(tooltip()).not.toBeNull()
    // Seconds later it is still there.
    now.mockReturnValue(205_000)
    expect(tooltip()).not.toBeNull()
    // Tapping somewhere without a description dismisses it.
    await fire(other, new Event('touchstart', { bubbles: true }))
    expect(tooltip()).toBeNull()
  })
})
