import { connectLegacy } from './adapters/legacy.mjs'
import { openPetStore } from './adapters/store.mjs'
import { createMotion } from './adapters/motion.mjs'
import { createSession } from './core/session.mjs'
import { openStorage } from './platform/web/storage.mjs'
import { bindInput } from './platform/web/input.mjs'
import { runLifecycle, viewportForSheets } from './platform/web/lifecycle.mjs'
import { download, jsonFile } from './platform/web/files.mjs'
import { setupPwa } from './platform/web/pwa.mjs'
import { demoCommerce } from './platform/demo-commerce.mjs'
import { createCopy } from './ui/copy.mjs'
import { ambientEvent, createStage, loadPet, measure } from './ui/stage.mjs'
import { createSheets } from './ui/sheets.mjs'
import { diagnostics } from './ui/diagnostics.mjs'
import { CatMotion } from './rig/partRig.mjs'
import { SVG_IDS } from './rig/fallback.mjs'

const $ = id => document.getElementById(id)
const lang = /^ja(-|$)/i.test(navigator.language) ? 'ja' : 'en'
const release = document.documentElement.dataset.release
const now = () => Date.now()
let channel

async function boot() {
  const legacy = connectLegacy(globalThis)
  const copy = createCopy(legacy.copy, lang)
  const id = legacy.rules.eventId
  const stage = $('stage'), pet = $('pet'), toy = $('toy')
  const art = await loadPet()
  const rig = new legacy.Rig(art.svg)
  if (art.svg && SVG_IDS.some(id => !rig.parts[id])) throw new Error('invalid-art')
  const animation = new CatMotion(legacy.Chain)
  const size = measure(stage)
  const motion = createMotion(legacy, rig, size, ambientEvent)
  channel = await openStorage()
  const db = openPetStore(legacy, channel, { now, lang, reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches })
  const stats = diagnostics(copy, release)
  let view, sheets, lifecycle, input
  const session = createSession({
    ...legacy, db, motion, now, id,
    notify(type, result) {
      if (type === 'played' && result.deltas.points && db.state.experience.score.counts.plays === 1) sheets.firstPlay()
      view.notify(type, result)
    }
  })
  const commerce = demoCommerce(legacy, db, session, id)
  const blocked = () => db.readOnly || document.hidden || sheets.active || sheets.updating
  const activity = () => { lifecycle?.activity(); stats.input() }
  const pwa = setupPwa({
    release,
    onState(state) { sheets.networkState(state) },
    canUpdate() {
      if (db.readOnly) return 'otherTab'
      if (input.active || sheets.active || db.sessionOnly || !session.flush()) return 'saveFailed'
      return null
    }
  })

  view = createStage({ stage, pet, toy, rig, art, motion, session, db, copy, legacy, size })
  sheets = createSheets({
    legacy, copy, db, session, view, commerce, stats, pwa,
    onOpen() { input.cancel() },
    onClose() {
      lifecycle.reset()
      view.drawStatus()
    }
  })
  viewportForSheets()
  sheets.applyLanguage()
  input = bindInput({ stage, pet, toy, motion, session, view, blocked, activity })
  for (const [button, command] of Object.entries({ feed: 'feed', stroke: 'stroke', play: 'toss', nap: 'nap' })) {
    $(button).disabled = db.readOnly
    $(button).addEventListener('click', () => {
      if (blocked() || input.active) return
      activity()
      session.act(command)
    })
  }
  pet.disabled = toy.disabled = db.readOnly

  let resized = false, sheetClock = 0
  const observer = new ResizeObserver(() => { resized = true })
  observer.observe(stage)
  function layout() {
    if (!resized) return
    resized = false
    const next = measure(stage)
    if (next.width === size.width && next.height === size.height) return
    input.cancel()
    const ratio = motion.resize(next)
    session.play.resize(ratio)
    view.resize(next)
    Object.assign(size, next)
    view.draw()
  }
  function render(dt) {
    const params = rig.update(dt)
    const input = view.attention()
    input.travel = motion.takeFrame(dt)
    art.draw(animation.step(dt, params, input), rig.costume)
    view.draw()
  }
  render(1 / 60)
  $('boot').hidden = true
  $('app').inert = false
  lifecycle = runLifecycle({
    stats, layout,
    busy: () => input.active || motion.isMoving() || session.play.busy,
    frame(dt, stamp) {
      if (sheets.active) {
        if (stamp - sheetClock >= 500) { sheets.clock(); sheetClock = stamp }
        return
      }
      if (db.readOnly || sheets.updating) return
      input.update(stamp)
      session.tick(dt, input.active)
      if (!session.sleeping && !session.play.busy && !input.active && rig.params.action === 'idle') {
        const mood = session.idleEmotion
        if (rig.params.emotion !== mood) rig.setEmotion(mood)
      }
      render(dt)
    },
    pause() { input.cancel(); session.flush() },
    resume() { view.drawStatus(); pwa.refresh() },
    release() { db.release() }
  })
}

boot().catch(error => {
  const copy = createCopy(null, lang)
  const raw = channel?.read()
  channel?.release()
  $('app').inert = true
  $('boot').hidden = false
  $('boot').classList.add('failed')
  document.documentElement.lang = lang
  $('boot-message').textContent = copy.t(raw != null ? 'damaged' : error.message === 'initialization-failed' ? 'initialFailure' : 'startup')
  $('retry').textContent = copy.t('retry')
  if (raw != null) {
    $('original').hidden = false
    $('original').textContent = copy.t('original')
    $('original').onclick = () => download(jsonFile(raw, true))
  }
})
