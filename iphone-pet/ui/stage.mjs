import { loadCat } from '../rig/render.mjs'
import { bindFallback } from '../rig/fallback.mjs'

const byId = id => document.getElementById(id)
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi))
const set = (el, value) => { if (el.textContent !== value) el.textContent = value }

export async function loadPet() {
  let art
  try {
    art = await loadCat()
  } catch {
    return loadFallback()
  }
  byId('pet').replaceChildren(art.canvas)
  byId('stage').dataset.art = 'layers'
  return art
}

async function loadFallback() {
  const res = await fetch('./assets/pet.svg', { mode: 'same-origin' })
  if (!res.ok) throw new Error('missing-art')
  const doc = new DOMParser().parseFromString(await res.text(), 'image/svg+xml')
  const svg = doc.documentElement
  if (svg.id !== 'pet-svg' || svg.localName !== 'svg' || svg.getAttribute('viewBox') !== '0 0 400 260' ||
      svg.querySelectorAll('[id]').length !== 32 || svg.querySelector('parsererror,script,image,foreignObject')) {
    throw new Error('invalid-art')
  }
  svg.setAttribute('aria-hidden', 'true')
  byId('pet').replaceChildren(document.importNode(svg, true))
  byId('stage').dataset.art = 'svg'
  return bindFallback(byId('pet-svg'))
}

export function measure(stage) {
  const { width, height } = stage.getBoundingClientRect()
  const band = clamp(height * .135, 34, 132)
  const feet = Math.max(band + 32, Math.min(height * .21, 180))
  const avatarWidth = stage.dataset.art === 'layers'
    ? Math.min(width * .64, 258, Math.max(72, height - feet - 62))
    : Math.min(width * .64, 240, Math.max(72, (height - 58) / .75))
  return { width, height, avatarWidth, band, feet }
}

function createGauges(root, copy) {
  const rows = ['health', 'hunger', 'energy', 'affection'].map(key => {
    const row = document.createElement('div')
    row.dataset.stat = key
    row.className = 'gauge'
    row.innerHTML = '<svg class="icon" aria-hidden="true"><use href="./assets/ui.svg#' + key +
      '"/></svg><span></span><strong></strong><span class="meter"><i></i></span>'
    row.setAttribute('role', 'meter')
    row.setAttribute('aria-valuemin', '0')
    row.setAttribute('aria-valuemax', '100')
    root.append(row)
    return { row, key, label: row.querySelector('span'), value: row.querySelector('strong'), fill: row.querySelector('i') }
  })
  return model => {
    for (const { row, key, label, value, fill } of rows) {
      const n = String(Math.round(model[key]))
      const text = copy.t(key)
      if (label.textContent !== text) {
        label.textContent = text
        row.setAttribute('aria-label', text)
      }
      if (value.textContent !== n) {
        value.textContent = n
        fill.style.width = n + '%'
        row.setAttribute('aria-valuenow', n)
      }
    }
  }
}

export function ambientEvent({ type, object }) {
  let node = byId(object.id)
  if (type === 'despawn') return node?.remove()
  if (!node) {
    node = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    node.id = object.id
    const use = document.createElementNS(node.namespaceURI, 'use')
    use.setAttribute('href', './assets/ambient.svg#' + object.kind)
    node.append(use)
    byId('ambient').append(node)
  }
  node.style.left = object.x + 'px'
  node.style.top = (7 + object.y * .23) + '%'
}

export function createStage({ stage, pet, toy, rig, art, motion, session, db, copy, legacy, size }) {
  const { t } = copy
  const bubble = byId('bubble'), landing = byId('landing'), dish = byId('meal-art'), spark = byId('spark')
  const stats = createGauges(byId('gauges'), copy)
  const details = createGauges(byId('details'), copy)
  let toyX, lift, key, result, deadline = 0, bubbleWidth = 0, lastDraw = -1
  let sinceHint = session.seconds, currentToy, eatingUntil = 0, heartUntil = 0
  let holdHint = 0, pointer

  function resize(next) {
    size = next
    stage.style.setProperty('--pet-size', size.avatarWidth + 'px')
    art.resize?.(size.avatarWidth)
    bubbleWidth = 0
    updateBubble()
  }

  function contours(rect) {
    if (art.canvas) return art.contours(rect, size.avatarWidth)
    const box = rig.svg.getBoundingClientRect()
    const scale = box.width / 400
    const p = rig.params
    const ellipse = (x, y, rx, ry) => ({
      x: box.left - rect.left + (motion.facing === 1 ? x : 400 - x) * scale,
      y: box.top - rect.top + y * scale,
      rx: rx * scale + 12, ry: ry * scale + 12
    })
    const chest = 1 + p.breath * .015
    return [
      ellipse(200 * chest, 192 * chest + p.bounce, 96 * chest, 46 * chest),
      ellipse(300 + p.headYaw, 150 + p.bounce + p.headPitch * .6, 42, 38)
    ]
  }

  function attention() {
    let target = null
    const follow = pointer || session.play.busy
    if (follow) {
      const ball = session.play.position(size.height)
      const x = pointer?.x ?? ball.x
      const y = pointer?.y ?? size.height - size.band + ball.y
      const eyeX = motion.center + (art.canvas ? 0 : motion.facing * .25 * size.avatarWidth)
      const eyeY = size.height - size.feet - (art.canvas ? .62 : .28) * size.avatarWidth
      target = {
        x: clamp((x - eyeX) / (size.avatarWidth * .38), -1, 1) * (art.canvas ? 1 : motion.facing),
        y: clamp((y - eyeY) / (size.avatarWidth * .54), -1, 1)
      }
    }
    return { target, facing: motion.facing, stroking: pet.classList.contains('stroking'), reduced: db.prefs.reduceMotion }
  }

  function message() {
    if (lift) return t('hold')
    if (session.sleeping && key !== 'saveFailed') return t('sleeping', { n: session.napLeft })
    if (session.seconds < deadline) {
      if (key === 'wait') return t('wait', { m: Math.ceil(session.mealLeft / 60000) })
      return copy.delta(result?.deltas, false) || t(key)
    }
    if (!db.prefs.introDone && session.seconds - sinceHint < 12 && !session.play.busy) return t('hint')
    if (holdHint && !session.play.busy) {
      if (session.seconds < holdHint) return t('hold')
      if (session.seconds < holdHint + 2.6 && !db.state.experience.score.counts.plays) {
        return t(db.prefs.toyId === 'ball' ? 'flick' : 'flickToy')
      }
    }
    return ''
  }

  function updateBubble() {
    const line = message()
    bubble.hidden = !line
    if (!line) return
    if (bubble.textContent !== line || !bubbleWidth) {
      bubble.textContent = line
      bubbleWidth = bubble.offsetWidth
    }
    const left = clamp(motion.center - bubbleWidth / 2, 0, size.width - bubbleWidth)
    bubble.style.left = left + 'px'
    bubble.style.setProperty('--tail', (motion.center - left) + 'px')
  }

  function notify(next, r) {
    key = next
    result = r
    deadline = session.seconds + (next === 'saveFailed' ? 5 : 2.6)
    if (key === 'fed') eatingUntil = deadline
    else eatingUntil = 0
    if (key === 'petted') {
      if (db.state.experience.score.counts.pets === 1 && r?.ok) holdHint = deadline + 2.4
      heartUntil = session.seconds + 1
    } else holdHint = 0
    const feedback = copy.delta(r?.deltas) || message()
    if (feedback) byId('announcement').textContent = feedback
    drawStatus()
  }

  function drawStatus() {
    const mood = byId('mood')
    const status = session.status.id
    set(byId('name'), db.prefs.name)
    set(mood, t(status))
    mood.toggleAttribute('data-need', ['hungry', 'rest', 'sleepy', 'company'].includes(status))
    stats(session.model)
    details(session.model)
    const wait = Math.ceil(session.mealLeft / 1000)
    const time = Math.floor(wait / 60) + ':' + String(wait % 60).padStart(2, '0')
    byId('wait').hidden = !wait
    set(byId('wait'), time)
    const feed = byId('feed')
    feed.classList.toggle('cooldown', !!wait)
    feed.setAttribute('aria-label', t('feed') + (wait ? ' · ' + t('wait', { m: Math.ceil(wait / 60) }) : ''))
    set(byId('nap').querySelector('span'), t(session.sleeping ? 'wake' : 'nap'))
    byId('nap').setAttribute('aria-pressed', String(session.sleeping))
    if (currentToy !== db.prefs.toyId) {
      currentToy = db.prefs.toyId
      const art = legacy.art.svg(currentToy)
      art.setAttribute('aria-hidden', 'true')
      toy.replaceChildren(art)
    }
    toy.setAttribute('aria-label', t('toss', { toy: copy.label(legacy.items.byId(currentToy, 'pet')) }))
    document.documentElement.classList.toggle('reduced', db.prefs.reduceMotion)
    updateBubble()
    lastDraw = session.seconds
  }

  function draw() {
    const facing = art.canvas ? 1 : motion.facing
    pet.style.transform = 'translate3d(' + motion.x.toFixed(2) + 'px,' + (lift && !db.prefs.reduceMotion ? '-4' : '0') + 'px,0) scaleX(' + facing + ')'
    const pos = session.play.position(size.height)
    const x = toyX ?? pos.x, y = toyX == null ? pos.y : 0
    toy.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)'
    toy.classList.toggle('flying', y < -1)
    landing.hidden = pos.landing == null || toyX != null
    if (!landing.hidden) landing.style.transform = 'translateX(' + pos.landing + 'px)'
    const head = motion.center + (art.canvas ? 0 : motion.facing * size.avatarWidth * .3)
    dish.hidden = session.seconds >= eatingUntil || rig.params.action !== 'eat'
    if (!dish.hidden) dish.style.transform = 'translateX(' + head + 'px)'
    spark.hidden = session.seconds >= heartUntil || db.prefs.reduceMotion
    if (!spark.hidden) spark.style.left = (head + (art.canvas ? size.avatarWidth * .3 : 0) - 12) + 'px'
    if (lastDraw < 0 || session.seconds - lastDraw >= .25 || session.seconds < lastDraw) drawStatus()
    else if (!bubble.hidden && motion.isMoving()) updateBubble()
  }

  function gesture(phase, x, y) {
    pointer = { x, y }
    if (phase === 'slide') toyX = motion.limit(x)
    lift = phase === 'hold' || phase === 'drag'
    pet.classList.toggle('lift', lift)
    pet.classList.toggle('stroking', phase === 'stroke')
    if (phase === 'stroke') rig.setEmotion('happy')
    if (lift) updateBubble()
  }

  function release() {
    toyX = null
    pointer = null
    lift = false
    pet.classList.remove('lift', 'stroking')
    stage.removeAttribute('data-touch')
    updateBubble()
  }

  function reset() {
    deadline = eatingUntil = heartUntil = holdHint = 0
    sinceHint = session.seconds
    release()
    drawStatus()
  }
  resize(size)
  return {
    draw, drawStatus, reset, resize, contours, gesture, release, notify, attention,
    press(target, start) { stage.dataset.touch = target; pointer = start }
  }
}
