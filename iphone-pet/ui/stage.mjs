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
      svg.querySelector('parsererror,script,image,foreignObject')) {
    throw new Error('invalid-art')
  }
  svg.setAttribute('aria-hidden', 'true')
  const art = bindFallback(document.importNode(svg, true))
  byId('pet').replaceChildren(art.svg)
  byId('stage').dataset.art = 'svg'
  return art
}

export function measure(stage) {
  const { width, height } = stage.getBoundingClientRect()
  const layers = stage.dataset.art === 'layers'
  // Reclaim space above the tray on short screens, retaining both the
  // 48px toy hit area and at least 8px between it and the pet button.
  const compact = layers && height < 390
  const band = clamp(compact ? height * .21 - 32 : height * .135, 34, 132)
  const feet = Math.max(band + 32, Math.min(height * .21, 180))
  const avatarWidth = layers
    ? Math.min(width * .73, 295, Math.max(72, height - feet - (compact ? 51 : 62)))
    : Math.min(width * .64, 240, Math.max(72, (height - 58) / .75))
  return { width, height, avatarWidth, band, feet, compact }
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
  const notices = byId('notices')
  const stats = createGauges(byId('gauges'), copy)
  const details = createGauges(byId('details'), copy)
  let toyX, lift, key, result, deadline = 0, bubbleWidth = 0, lastDraw = -1
  let sinceHint = session.seconds, currentToy, eatingUntil = 0, heartUntil = 0
  let holdHint = 0, pointer, noticeKey, noticeEdge, bubbleCenter

  function resize(next) {
    size = next
    stage.classList.toggle('compact', size.compact)
    stage.style.setProperty('--toy-band', size.band + 'px')
    stage.style.setProperty('--feet', size.feet + 'px')
    stage.style.setProperty('--pet-size', size.avatarWidth + 'px')
    noticeKey = null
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

  function screenMarks() {
    if (!art.canvas) return null
    const marks = art.landmarks(size.avatarWidth)
    const top = size.height - size.feet - size.avatarWidth - (lift && !db.prefs.reduceMotion ? 4 : 0)
    const at = point => ({x:motion.x+point.x,y:top+point.y})
    return { eyes:at(marks.eyes), ear:at(marks.ear), nose:at(marks.nose),
      mouth:at(marks.mouth), facing:marks.facing }
  }

  // The install and update notices share vertical space with the hint on
  // smaller phones. Measure on a visibility change, never per jump frame.
  function ceiling() {
    if (!art.canvas) return
    const key = Array.from(notices.children,el=>+!el.hidden).join('')
    if (noticeKey !== key) {
      noticeKey = key
      const edge = notices.getBoundingClientRect().bottom-stage.getBoundingClientRect().top
      noticeEdge = (key.includes('1') ? edge : 0) - (size.height-size.feet-size.avatarWidth)
      stage.classList.toggle('notice-overlap',key.includes('1') && noticeEdge > -78)
    }
    const edge = Math.max(noticeEdge,bubble.hidden ? -Infinity : size.compact ? -10 : -18)
    const limit = edge + 4 + (lift ? 4 : 0)
    if (limit > -.2*size.avatarWidth) return limit*2048/size.avatarWidth
  }

  function attention() {
    let target = null
    const follow = pointer || session.play.busy
    if (follow) {
      const ball = session.play.position(size.height)
      const x = pointer?.x ?? ball.x
      const y = pointer?.y ?? size.height - size.band + ball.y
      const eyes = screenMarks()?.eyes
      const eyeX = eyes?.x ?? motion.center + motion.facing * .25 * size.avatarWidth
      const eyeY = eyes?.y ?? size.height - size.feet - .28 * size.avatarWidth
      target = {
        x: clamp((x - eyeX) / (size.avatarWidth * (eyes ? .22 : .38)), -1, 1) * (eyes ? 1 : motion.facing),
        y: clamp((y - eyeY) / (size.avatarWidth * (eyes ? .34 : .54)), -1, 1)
      }
    }
    return { target, facing: motion.facing, ceiling:ceiling(),
      stroking: pet.classList.contains('stroking'), reduced: db.prefs.reduceMotion }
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
      bubbleCenter = undefined
    }
    positionBubble()
  }

  function positionBubble() {
    const center = screenMarks()?.eyes.x ?? motion.center
    if (Math.abs(center-bubbleCenter)<.5) return
    bubbleCenter = center
    const left = clamp(center - bubbleWidth / 2, 0, size.width - bubbleWidth)
    bubble.style.left = left + 'px'
    bubble.style.setProperty('--tail', clamp(center-left,16,bubbleWidth-16) + 'px')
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
    } else heartUntil = holdHint = 0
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
    // The canvas reflects the walking skeleton only. Reflecting the DOM
    // button would mirror the face, screen-space gaze and touch areas too.
    const flip = art.svg && motion.facing < 0 ? ' scaleX(-1)' : ''
    pet.style.transform = 'translate3d(' + motion.x.toFixed(2) + 'px,' + (lift && !db.prefs.reduceMotion ? '-4' : '0') + 'px,0)' + flip
    const pos = session.play.position(size.height)
    const x = toyX ?? pos.x, y = toyX == null ? pos.y : 0
    toy.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)'
    toy.classList.toggle('flying', y < -1)
    landing.hidden = pos.landing == null || toyX != null
    if (!landing.hidden) landing.style.transform = 'translateX(' + pos.landing + 'px)'
    dish.hidden = session.seconds >= eatingUntil || rig.params.action !== 'eat' || motion.isMoving()
    spark.hidden = session.seconds >= heartUntil || db.prefs.reduceMotion
    if (!dish.hidden || !spark.hidden) {
      const marks = screenMarks()
      const head = marks?.nose.x ?? motion.center + motion.facing * size.avatarWidth * .3
      if (!dish.hidden) {
        const shift = marks ? clamp(marks.mouth.y-(size.height-size.feet)+48,-10,3) : 0
        dish.style.transform = 'translate(' + head + 'px,' + shift + 'px)'
      }
      if (!spark.hidden && key === 'petted') {
        spark.style.left = clamp(marks ? marks.ear.x+6 : head-12,0,size.width-22) + 'px'
        if (marks) spark.style.bottom = (size.height - marks.ear.y - 28) + 'px'
      }
    }
    if (lastDraw < 0 || session.seconds - lastDraw >= .25 || session.seconds < lastDraw) drawStatus()
    else if (!bubble.hidden) positionBubble()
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
