import { clampToy } from '../core/gestures.mjs'

const PREPARE = .16, SETTLE = .20

export function createMotion({ Mover, brain }, rig, size, onAmbient) {
  const mover = new Mover(size)
  // The mover can face its next target while it is still braking. Keep the
  // planted side until the last step, then pass through a frontal pose.
  let state = 'seated', age = 0, direction = 1, gait, pending
  let dx = 0, brakingDistance = 0, advanced = false, rebase = false, unwind = false
  let bounds = size
  const span = () => mover.stageWidth - mover.avatarWidth
  const remaining = () => Math.abs((mover.targetX ?? mover.x) - mover.x)
  const seated = () => { state = 'seated'; age = 0; gait = null; unwind = false }
  function settle() {
    // A second input during anticipation unwinds the same pose, including
    // the handover frame. Never snap a half-raised body to full extension.
    unwind = state === 'prepare'
    age = unwind ? SETTLE*(1-age/PREPARE) : 0
    state = 'settle'
  }
  function prepare() {
    if (remaining() < 1e-6) {
      mover.stop()
      seated()
      return
    }
    direction = Math.sign(mover.targetX - mover.x)
    gait = mover.gait() === 'run' ? 'run' : 'walk'
    state = 'prepare'
    age = 0
    rig.earTwitch()
  }
  function request(target, speed) {
    const x = Math.max(0, Math.min(span(), target))
    const next = Math.sign(x - mover.x)
    if (state === 'settle') {
      pending = { x, speed }
      return
    }
    if (state === 'prepare' && next !== direction) {
      pending = { x, speed }
      mover.stop()
      settle()
      return
    }
    mover.goTo(x, speed, 'direct')
    if (state === 'travel' && next !== direction) {
      // Use the existing mover's deceleration. Do not accept its first
      // backwards step until the outgoing feet have settled.
      pending = { x, speed }
    } else {
      pending = null
      if (state === 'seated') prepare()
      else gait = speed === 'run' ? 'run' : 'walk'
    }
  }
  function finish(dt) {
    // At a clamped endpoint the mover can have residual speed. Let it
    // coast down in place and schedule its normal personality-based rest.
    if (mover.isMoving()) mover.update(dt)
    age += dt
    if (age + 1e-9 < SETTLE) return
    if (mover.isMoving()) mover.stop()
    seated()
    if (pending) request(pending.x, pending.speed)
  }
  function advance(dt, free, reduced) {
    advanced = true
    dx = 0
    if (reduced) {
      if (pending || mover.isMoving()) mover.x = pending?.x ?? mover.targetX
      mover.stop()
      pending = null
      seated()
      rebase = true
      return
    }
    if (state === 'settle') return finish(dt)
    if (state === 'seated') {
      // The idle mover may choose a destination but hasn't moved yet.
      if (free) mover.update(dt)
      if (mover.isMoving()) prepare()
      return
    }
    if (state === 'prepare') {
      age += dt
      if (age + 1e-9 < PREPARE) return
      state = 'travel'
      age = 0
    }
    const before = mover.x
    const initialSpeed = pending ? direction*mover.snapshot().vel : 0
    mover.update(dt)
    if (pending && direction * (mover.x - before) <= 0) {
      mover.x = before
      mover.stop()
      settle()
    } else {
      dx = mover.x - before
      if (pending) {
        // Estimate the remaining forward steps from the observed braking
        // impulse. The target is already behind us, but the floor ahead
        // is still moving past the hips. Phase always uses the actual dx.
        const speed = direction*mover.snapshot().vel
        const loss = initialSpeed-speed
        const n = loss>0 ? Math.floor(speed/loss) : 0
        const ahead = direction>0 ? span()-mover.x : mover.x
        brakingDistance = Math.min(ahead,Math.max(0,dt*n*(speed-loss*(n+1)/2)))
      }
      if (!mover.isMoving() || remaining() < 1e-6) {
        // The last few braking frames can be clamped at the target.
        // There is no distance left to animate on those frames.
        settle()
      }
    }
  }
  const idle = new brain.MockPetBrain()
  const ambient = new brain.AmbientLoop({
    onEvent(event) {
      if (event.type !== 'react') return onAmbient(event)
      if (event.reaction === 'sniff') api.goTo(event.object.x, 'walk')
      if (event.reaction === 'bat') api.pose('bounce', 1, 'happy')
      if (event.reaction === 'play') api.pose('jump', 0.6, 'playful')
    }
  })

  const api = {
    get x() { return mover.x },
    get facing() { return gait ? direction : mover.facing },
    get width() { return mover.stageWidth },
    get size() { return mover.avatarWidth },
    get center() { return mover.x + mover.avatarWidth / 2 },
    isMoving: () => state !== 'seated',
    // Consume exactly once per render. A held pointer suspends session
    // ticks. Never replay the last displacement, or count a layout shift.
    takeFrame(dt) {
      if (!advanced && state === 'settle') finish(dt)
      const frame = { state, gait, age, direction, x:mover.x, width:mover.avatarWidth,
        y:(bounds.height ?? mover.avatarWidth) - (bounds.feet ?? 0) - mover.avatarWidth,
        dx, rebase, unwind, paused:!advanced && state==='travel',
        remaining:pending ? (state==='travel' ? brakingDistance : 0) : remaining(),
        progress:state === 'prepare' ? age/PREPARE : state === 'settle' ? age/SETTLE : 1 }
      dx = 0
      advanced = rebase = false
      return frame
    },
    resize(next) {
      const { width, avatarWidth } = next
      const fraction = span() > 0 ? mover.x / span() : 0.5
      const ratio = width / mover.stageWidth
      const scale = span() > 0 ? (width-avatarWidth)/span() : 1
      const target = mover.targetX
      mover.setBounds(width, avatarWidth)
      mover.x = fraction * Math.max(0, width - avatarWidth)
      if (target != null) mover.targetX = target * scale
      if (pending) pending.x *= scale
      bounds = next
      rebase = true
      dx = 0
      for (const o of ambient.objects) {
        o.x *= ratio
        onAmbient({ type: 'resize', object: o })
      }
      return ratio
    },
    limit: x => clampToy(x, mover.stageWidth, mover.avatarWidth),
    opposite(origin) {
      if (Math.abs(api.center - api.width / 2) < 1) return api.limit(origin > api.center ? 0 : api.width)
      return api.center > api.width / 2 ? api.limit(0) : api.limit(api.width)
    },
    goTo(x, speed) { request(x - mover.avatarWidth / 2, speed) },
    move(fraction) { request(fraction * span(), 'walk') },
    drag(x) {
      mover.dragTo(x)
      pending = null
      seated()
      dx = 0
      rebase = true
    },
    drop() { mover.endDrag() },
    stop() {
      pending = null
      mover.stop()
      if (state === 'travel' || state === 'prepare') settle()
      else if (state !== 'settle') seated()
      rig.setAction('idle')
      rig.setEmotion('neutral')
    },
    pose(action, duration, emotion) {
      rig.setEmotion(emotion)
      rig.setAction(action, duration)
    },
    attend(x) {
      mover.facing = x >= api.center ? 1 : -1
      rig.setEmotion('playful')
      rig.earTwitch()
    },
    twitch: () => rig.earTwitch(),
    outfit: costume => rig.setCostume(costume),
    personality: profile => mover.setPersonality(profile),
    update(dt, phase, energy01, seconds, sinceInput, reduced = false) {
      // Do not overwrite an interaction that uses the walk or run pose.
      const free = phase === 'idle'
      advance(dt, free, reduced)
      if (free || phase === 'approach') {
        const action = rig.params.action
        const moving = state === 'travel'
        if (moving && gait !== action) rig.setAction(gait)
        else if (!moving && ['run', 'walk'].includes(action)) rig.setAction('idle')
      }
      const waiting = free && !api.isMoving() && sinceInput >= 3 && !reduced
      ambient.tick(dt, { nowMs: seconds * 1000, petX: api.center, energy01, idle: waiting, stageWidth: api.width })
      if (!waiting || api.isMoving() || rig.params.action !== 'idle') return
      const gesture = idle.tick(dt)
      if (gesture?.look) rig.setParam('headYaw', gesture.look)
      else if (gesture) api.pose(gesture.action, gesture.duration, gesture.emotion)
    }
  }
  return api
}
