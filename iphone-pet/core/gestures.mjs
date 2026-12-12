// Coordinates have already been converted to stage CSS pixels.
export const HOLD_MS = 300
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))

export function clampToy(x, width, avatarWidth) {
  const margin = Math.min(width / 2, Math.max(24, avatarWidth / 2 - 26))
  return clamp(x, margin, width - margin)
}

// Exact fraction of a segment in the union of the padded head and body.
// Using endpoints alone miscounts fast moves with sparse pointer events.
export function insideFraction(a, b, ellipses) {
  const intervals = []
  for (const { x, y, rx, ry } of ellipses) {
    const dx = (b.x - a.x) / rx, dy = (b.y - a.y) / ry
    const u = (a.x - x) / rx, v = (a.y - y) / ry
    const A = dx * dx + dy * dy, B = u * dx + v * dy
    const C = u * u + v * v - 1
    if (!A) { if (C <= 0) return 1; continue }
    const det = B * B - A * C
    if (det < 0) continue
    const lo = Math.max(0, (-B - Math.sqrt(det)) / A)
    const hi = Math.min(1, (-B + Math.sqrt(det)) / A)
    if (lo < hi) intervals.push([lo, hi])
  }
  let end = 0, total = 0
  for (const [lo, hi] of intervals.sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, hi - Math.max(lo, end))
    end = Math.max(hi, end)
  }
  return total
}

export function beginGesture(target, start, ellipses = []) {
  return { target, start, ellipses, last: start, accepted: start, maxD: 0,
    length: 0, inside: 0, phase: 'pending', recent: [start] }
}

export function sampleGesture(g, p) {
  return advance(g, p, false)
}

function advance(g, p, release) {
  if (p.t < g.last.t) return g
  const next = { ...g, last: p, maxD: Math.max(g.maxD, distance(g.start, p)) }
  if (g.target === 'toy') {
    // Retain a bracketing sample for interpolation at exactly t - 80ms.
    const recent = g.recent.slice()
    if (p.t === g.last.t) recent.pop()
    recent.push(p)
    while (recent.length > 2 && recent[1].t <= p.t - 80) recent.shift()
    next.recent = recent
    if (next.maxD > 8) next.phase = 'slide'
    return next
  }

  if (next.phase === 'pending') {
    if (p.t - g.start.t >= HOLD_MS) next.phase = 'hold'
    else if (next.maxD > 8) next.phase = 'stroke'
  }
  if (next.phase === 'hold' && Math.abs(p.x - g.start.x) >= 12) next.phase = 'drag'
  const segment = distance(g.accepted, p)
  // Ignore jitter between accepted samples, but always finish the path
  // at the finger's actual release point.
  if (segment >= 2 || (release && segment > 0)) {
    next.length += segment
    next.inside += segment * insideFraction(g.accepted, p, g.ellipses)
    next.accepted = p
  }
  return next
}

function horizontalSpeed({ recent, last }) {
  if (recent.length < 2) return 0
  const [a, b] = recent
  const t = Math.max(last.t - 80, a.t)
  const x = a.x + (b.x - a.x) * (t - a.t) / (b.t - a.t)
  return (last.x - x) / (last.t - t)
}

export function finishGesture(g, end) {
  const f = advance(g, end, true)
  const ms = f.last.t - g.start.t
  const dx = f.last.x - g.start.x
  if (ms <= 220 && f.maxD <= 8) return { type: g.target === 'toy' ? 'toss' : 'stroke' }
  if (g.target === 'toy') {
    if (Math.abs(dx) >= 24) {
      const vx = horizontalSpeed(f)
      if (Math.abs(vx) + 1e-12 >= 0.35) return { type: 'toss', x: end.x + vx * 180, vx }
      return { type: 'place', x: end.x }
    }
  } else if (f.phase === 'drag') {
    return { type: 'move', dx }
  } else if (f.phase === 'stroke' && ms <= 1500 && f.length >= 28 && f.inside + 1e-9 >= f.length * 0.6) {
    return { type: 'stroke' }
  }
  return { type: 'cancel' }
}
