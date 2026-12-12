import { beginGesture, sampleGesture, finishGesture, HOLD_MS } from '../../core/gestures.mjs'

export function bindInput({ stage, pet, toy, motion, session, view, blocked, activity }) {
  const down = new Set()
  let active = null
  let suppress = false
  const local = (e, rect) => ({ x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp })

  function clear(cancelled) {
    const a = active
    active = null // The release below can itself produce lostpointercapture.
    if (!a) return
    if (a.dragging) {
      if (cancelled) motion.drag(a.petX)
      motion.drop()
    }
    view.release()
    if (stage.hasPointerCapture(a.pointerId)) stage.releasePointerCapture(a.pointerId)
  }

  function cancel() {
    clear(true)
    down.clear()
    suppress = true
  }

  function onDown(e) {
    if (e.button !== 0) return
    if (!down.size) suppress = false
    if (blocked()) return
    down.add(e.pointerId)
    if (down.size > 1 || e.isPrimary === false) {
      clear(true)
      suppress = true
      return
    }
    if (suppress || !stage.contains(e.target)) return
    const target = toy.contains(e.target) ? 'toy' : pet.contains(e.target) ? 'pet' : null
    if (!target) return
    const rect = stage.getBoundingClientRect()
    const start = local(e, rect)
    const g = beginGesture(target, start, view.contours(rect))
    active = { g, rect, pointerId: e.pointerId, petX: motion.x, dragging: false }
    // On platforms with an implicit touch capture the new capture is
    // applied at the next event. Window handlers still see outside releases.
    try { stage.setPointerCapture(e.pointerId) } catch { /* already ended */ }
    activity()
    if (target === 'pet') motion.twitch()
    view.press(target, start)
    e.preventDefault()
  }

  function present(a) {
    const { phase, last, start } = a.g
    if (phase === 'drag') {
      if (!a.dragging) { session.interrupt(); a.dragging = true }
      motion.drag(a.petX + last.x - start.x)
    }
    view.gesture(phase === 'pending' && a.holdShown ? 'hold' : phase, last.x, last.y)
  }

  function onMove(e) {
    const a = active
    if (!a || a.pointerId !== e.pointerId) return
    if (blocked()) return cancel()
    for (const sample of e.getCoalescedEvents?.() || []) a.g = sampleGesture(a.g, local(sample, a.rect))
    a.g = sampleGesture(a.g, local(e, a.rect))
    present(a)
  }

  function onEnd(e) {
    down.delete(e.pointerId)
    const a = active
    if (!a || a.pointerId !== e.pointerId) return
    if (suppress || e.type === 'pointercancel' || blocked()) return clear(true)
    const end = local(e, a.rect)
    const r = finishGesture(a.g, end)
    if (r.type === 'move') {
      if (!a.dragging) session.interrupt()
      motion.drag(a.petX + r.dx)
      a.dragging = true
    }
    clear(r.type === 'cancel')
    activity()
    if (r.type === 'toss') session.act('toss', r.x, r.vx == null ? undefined : motion.limit(end.x))
    if (r.type === 'place') session.act('place', r.x)
    if (r.type === 'stroke') session.act('stroke')
  }

  window.addEventListener('pointerdown', onDown, { capture: true, passive: false })
  window.addEventListener('pointermove', onMove, true)
  window.addEventListener('pointerup', onEnd, true)
  window.addEventListener('pointercancel', onEnd, true)
  stage.addEventListener('lostpointercapture', e => {
    if (e.target === stage && active?.pointerId === e.pointerId) cancel()
  })
  stage.addEventListener('contextmenu', e => e.preventDefault())
  window.addEventListener('touchcancel', cancel, true)
  window.addEventListener('blur', cancel)
  window.addEventListener('orientationchange', cancel)
  window.addEventListener('click', e => {
    if (suppress && e.detail > 0) { e.preventDefault(); e.stopImmediatePropagation() }
  }, true)
  // Keyboard / assistive activation. Pointer-generated clicks are ignored.
  for (const el of [pet, toy]) el.addEventListener('click', e => {
    if (e.detail === 0 && !active && !blocked()) {
      activity()
      session.act(el === pet ? 'stroke' : 'toss')
    }
  })
  return {
    cancel,
    get active() { return !!active },
    update(now) {
      const a = active
      if (a && !a.holdShown && a.g.target === 'pet' && a.g.phase === 'pending' && now - a.g.start.t >= HOLD_MS) {
        // Paint the lift without advancing the last real sample. A move
        // that occurred before 300ms may still be queued for delivery.
        a.holdShown = true
        present(a)
      }
    }
  }
}
