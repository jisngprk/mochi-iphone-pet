import { createPlay } from './play.mjs'
import { cleanName } from './save-format.mjs'

export function activeDelta(gapMs) {
  return gapMs > 0 && gapMs <= 2000 ? Math.min(0.05, gapMs / 1000) : 0
}

export function createSession({ db, brain, items, petStateFactory, motion, now, id, notify }) {
  let model, activeSec, revision, nap, lastPlay, status, candidate, candidateSince
  let lastFlush = 0, busyUntil = 0, lastInput = 0
  const refresh = () => {
    const exp = db.state.experience
    model = petStateFactory(exp.pet)
    activeSec = exp.activeSec
    revision = db.state.revision
    lastFlush = activeSec
  }
  refresh()
  db.subscribe(refresh)

  function commit(event, prefs) {
    const r = db.interact(event, prefs)
    if (!r.ok && r.code === 'storage-failed') notify('saveFailed')
    return r
  }

  const play = createPlay({
    Loop: brain.PetPlayLoop, Toy: items.ToyInstance, pick: items.pickInteraction,
    motion, now, id, commit,
    onPlay(phase, r, token) {
      if (!r.ok || token.source !== 'user') return
      if (phase === 'done') lastPlay = { lastPlayAt: now(), toyId: token.toy }
      notify(phase === 'start' ? 'playing' : 'played', r)
    }
  })

  function configure(reset = false) {
    const { profileId, toyId } = db.prefs
    if (reset) {
      nap = lastPlay = status = candidate = null
      busyUntil = 0
      lastInput = activeSec
    }
    motion.outfit(items.byId(db.state.experience.presentation.costumeId, 'pet'))
    motion.personality(brain.getPetProfile(profileId))
    if (reset || motion.toyId !== toyId) {
      if (!reset) interrupt()
      const toy = items.byId(toyId, 'pet')
      motion.toyId = toyId
      play.select(toy, motion.width * 0.78)
    }
  }
  configure(true)

  function interrupt(keepTravel = false) {
    nap = null
    busyUntil = 0
    play.cancel(keepTravel)
    lastInput = activeSec
  }

  function act(type, x, from) {
    if (db.readOnly) return
    lastInput = activeSec
    if (type === 'feed' || type === 'stroke') {
      const isFeed = type === 'feed'
      const event = { id: id(), type: isFeed ? 'meal-fed' : 'pet-stroked', source: 'user' }
      const r = commit(event, isFeed ? null : { introDone: true })
      if (!r.ok && (isFeed || !['cooldown', 'daily-limit'].includes(r.code))) {
        if (r.code === 'cooldown') notify('wait')
        return r
      }
      interrupt()
      busyUntil = activeSec + (isFeed ? 2.6 : 1.1)
      motion.pose(isFeed ? 'eat' : 'bounce', busyUntil - activeSec, 'happy')
      motion.twitch()
      notify(isFeed ? 'fed' : 'petted', r)
      return r
    }
    if (type === 'nap' && nap) {
      interrupt()
      notify('awake')
      return
    }
    interrupt(type === 'move')
    if (type === 'nap') {
      nap = { id: id(), due: activeSec + 8 }
      motion.pose('sleep', 0, 'sleepy')
      notify('napping')
    } else if (type === 'toss') {
      play.launch(x, from, db.prefs.reduceMotion)
      notify('tossed')
    } else if (type === 'place') play.place(x)
    else if (type === 'move') motion.move(x)
  }

  function getStatus() {
    const next = brain.derivePetStatus(model, { ...lastPlay, now: now(), napActive: !!nap })
    if (!status || next.id === 'napping' || status.id === 'napping') status = next
    if (status.id === next.id) candidate = null
    else if (candidate !== next.id) { candidate = next.id; candidateSince = activeSec }
    else if (activeSec - candidateSince >= 2) { status = next; candidate = null }
    return status
  }

  function flush() {
    const result = db.flush()
    lastFlush = activeSec
    if (!result.ok) notify('saveFailed')
    return result.ok
  }

  function tick(dt, touching) {
    if (db.readOnly || dt <= 0) return
    // While held, a release or cancellation decides whether to interrupt
    // the previous action. Never finish an old reward underneath a finger.
    if (touching) { lastInput = activeSec; return }
    model.tick(dt, { sleeping: !!nap })
    activeSec += dt
    db.stage(model.toJSON(), activeSec, revision)
    if (nap && activeSec + 1e-9 >= nap.due) {
      const completed = nap
      nap = null
      motion.stop()
      const r = commit({ id: completed.id, type: 'nap-completed', source: 'user', completed: true, activeDuration: 8 })
      if (r.ok) notify('rested', r)
    }
    if (!nap && activeSec >= busyUntil &&
        (!db.prefs.reduceMotion || play.busy || motion.isMoving())) {
      play.tick(dt, model.energy / 100)
      motion.update(dt, play.phase, model.energy / 100, activeSec, activeSec - lastInput, db.prefs.reduceMotion)
    }
    if (activeSec - lastFlush >= 15) flush()
  }

  function preferences(patch, presentation) {
    if (patch.name != null) patch = { ...patch, name: cleanName(patch.name) }
    const r = db.update(patch, presentation)
    if (r.ok) configure()
    return r
  }

  return {
    act, play, tick, flush, interrupt, preferences, configure, commit,
    get model() { return model },
    get status() { return getStatus() },
    get idleEmotion() {
      const current = getStatus()
      // The happy rig keeps eyes open. Let the usual blink and calmer
      // tail resume after the greeting without changing the status chip.
      return current.id === 'content' && activeSec - lastInput >= 3 ? 'neutral' : current.emotion
    },
    get sleeping() { return !!nap },
    get napLeft() { return nap ? Math.ceil(Math.max(0, nap.due - activeSec)) : 0 },
    get seconds() { return activeSec },
    get mealLeft() {
      return model.feedCooldownLeftMs(Math.max(now(), db.state.experience.limits.lastWallAt))
    }
  }
}
