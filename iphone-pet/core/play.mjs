// A fresh loop per throw separates overlapping requests and their rewards.
// The caller supplies an active clock for boredom and a wall clock for
// the user's 30-second claim, neither of which runs a background timer.
export function createPlay({ Loop, Toy, pick, motion, now, id, commit, onPlay }) {
  let loop, toy, request, token, flight
  let idleDelay = 18
  let activeMs = 0

  class PlacedToy extends Toy {
    noticeable(...args) {
      if (request?.first) {
        request.first = false
        if (now() <= request.expires) return true
      }
      return super.noticeable(...args)
    }
  }

  function build(def, x, previous) {
    const next = new Loop({
      ToyInstance: PlacedToy, pickInteraction: pick,
      onEvent: event => { if (next === loop) handle(event) }
    })
    loop = next
    toy = loop.addToy(def, motion.limit(x))
    if (previous) {
      toy.interest = previous.interest
      toy.playsInRow = previous.playsInRow
      toy.boredUntil = previous.boredUntil
    }
  }

  function cancel(keepTravel = false) {
    request = token = flight = null
    idleDelay = 12
    if (toy && loop.state !== 'idle') build(toy.def, toy.x, toy)
    if (!keepTravel || !motion.isMoving()) motion.stop()
  }

  function select(def, x) {
    cancel()
    build(def, x)
    idleDelay = 18
  }

  function launch(x, startX = toy.x, reduced = false) {
    cancel()
    const to = motion.limit(x ?? motion.opposite(startX))
    build(toy.def, startX)
    request = { id: id(), expires: now() + 30_000, first: true }
    const duration = reduced ? 0.12 : Math.min(0.6, 0.36 + Math.abs(to - startX) / 950)
    flight = { from: startX, to, duration, t: 0, reduced }
    loop.tossToy(toy.def.id, to)
    idleDelay = 0
    motion.attend(to)
  }

  function handle(event) {
    if (event.type === 'notice') motion.attend(toy.x)
    if (event.type === 'play') {
      const manual = !!request && now() <= request.expires
      const key = manual ? request.id : id()
      const source = manual ? 'user' : 'autonomous'
      request = null
      const result = commit({
        id: key + ':start', type: 'toy-play-started', source,
        itemId: event.toy, interactionId: event.interaction
      })
      if (!result.ok) {
        cancel()
        return
      }
      token = { key, source, toy: event.toy, started: activeMs }
      onPlay('start', result, token)
    } else if (event.type === 'done' && token?.toy === event.toy) {
      const finished = token
      token = null
      idleDelay = 12
      motion.stop()
      const result = commit({
        id: finished.key + ':done', type: 'toy-play-completed', source: finished.source,
        itemId: finished.toy, completed: true, activeDuration: (activeMs - finished.started) / 1000
      })
      onPlay('done', result, finished)
    }
  }

  function tick(dt, energy01) {
    activeMs += dt * 1000
    if (flight) {
      flight.t += dt
      if (flight.t < flight.duration) return
      flight = null
    }
    idleDelay = Math.max(0, idleDelay - dt)
    if (idleDelay > 0 || (!energy01 && loop.state === 'idle' && !request)) return
    // The desktop loop permits play within 30px of the toy. Finish the
    // approach and sit down first, including when retargeted mid-stride.
    if (loop.state === 'approach' && motion.isMoving()) return
    loop.tick(dt, { nowMs: activeMs, energy01, petX: motion.center, mover: motion,
      rig: { setAction(action, duration) {
        const play = action === 'run' ? 'bounce' : action === 'walk' ? 'wave' : action
        motion.pose(play, duration, 'playful')
      } } })
  }

  function position(height) {
    if (!flight) return { x: toy.x, y: 0 }
    const p = Math.min(1, flight.t / flight.duration)
    return {
      x: flight.reduced ? toy.x : flight.from + (flight.to - flight.from) * p,
      y: flight.reduced ? 0 : -4 * p * (1 - p) * Math.min(96, height / 4),
      landing: toy.x
    }
  }

  return {
    select, launch, cancel, tick, position,
    place(x) { cancel(); toy.x = motion.limit(x) },
    resize(ratio) {
      toy.x = motion.limit(toy.x * ratio)
      if (flight) { flight.from *= ratio; flight.to = toy.x }
      if (loop.state === 'approach') motion.goTo(toy.x, 'run')
    },
    get phase() { return flight ? 'flight' : loop.state },
    get busy() { return !!flight || loop.state !== 'idle' },
    get x() { return toy.x }
  }
}
