import { activeDelta } from '../../core/session.mjs'

export function viewportForSheets() {
  const vv = window.visualViewport
  function resize() {
    const root = document.documentElement.style
    root.setProperty('--visible-height', (vv?.height ?? innerHeight) + 'px')
    root.setProperty('--visible-top', (vv?.offsetTop ?? 0) + 'px')
    root.setProperty('--visible-left', (vv?.offsetLeft ?? 0) + 'px')
    root.setProperty('--visible-width', (vv?.width ?? innerWidth) + 'px')
    const focused = document.activeElement
    if (focused?.matches('dialog input[type=text]')) focused.scrollIntoView({ block: 'nearest' })
  }
  resize()
  vv?.addEventListener('resize', resize)
  vv?.addEventListener('scroll', resize)
  window.addEventListener('resize', resize)
}

// The rAF clock is independent of the wall clock used for the meal cooldown.
// Keep the fractional remainder so a 60Hz display does not alternate skips.
export function runLifecycle({ frame, busy, pause, resume, release, stats, layout }) {
  let raf, last, next, lastActive, wasIdle = false, stopped = true, left = false

  function reset() {
    last = next = null
    wasIdle = false
    lastActive = performance.now()
  }
  function activity() {
    lastActive = performance.now()
    if (wasIdle) next = lastActive
  }
  function step(stamp) {
    if (stopped) return
    raf = requestAnimationFrame(step)
    layout()
    if (last == null || stamp - last > 2000) {
      last = next = lastActive = stamp
      return
    }
    if (busy()) lastActive = stamp
    const idle = stamp - lastActive >= 10000
    if (wasIdle !== idle) { wasIdle = idle; next = stamp }
    const period = 1000 / (idle ? 30 : 60)
    if (stamp < next - 0.75) return
    const dt = activeDelta(stamp - last)
    if (dt <= 0) return
    const gap = stamp - last
    last = stamp
    next = Math.max(next + period, stamp + period * 0.25)
    frame(dt, stamp)
    stats.frame(stamp, gap, idle)
  }
  function hide() {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(raf)
    document.documentElement.classList.add('paused')
    pause()
  }
  function show() {
    if (!stopped || document.hidden || left) return
    stopped = false
    document.documentElement.classList.remove('paused')
    reset()
    resume()
    raf = requestAnimationFrame(step)
  }
  document.addEventListener('visibilitychange', () => document.hidden ? hide() : show())
  window.addEventListener('pagehide', () => {
    hide()
    if (!left) { left = true; release() }
  })
  window.addEventListener('pageshow', e => {
    // The old writer was released on pagehide. A history restore must
    // acquire a new lock and read the latest state before accepting input.
    if (e.persisted && left) location.reload()
    else show()
  })
  show()
  return { activity, reset }
}
