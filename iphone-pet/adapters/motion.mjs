import { clampToy } from '../core/gestures.mjs'

export function createMotion({ Mover, brain }, rig, size, onAmbient) {
  const mover = new Mover(size)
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
    get facing() { return mover.facing },
    get width() { return mover.stageWidth },
    get size() { return mover.avatarWidth },
    get center() { return mover.x + mover.avatarWidth / 2 },
    isMoving: () => mover.isMoving(),
    resize({ width, avatarWidth }) {
      const span = mover.stageWidth - mover.avatarWidth
      const fraction = span > 0 ? mover.x / span : 0.5
      const ratio = width / mover.stageWidth
      mover.setBounds(width, avatarWidth)
      mover.x = fraction * Math.max(0, width - avatarWidth)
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
    goTo(x, speed) { mover.goTo(x - mover.avatarWidth / 2, speed, 'direct') },
    move(fraction) { mover.goTo(fraction * (api.width - api.size), 'walk', 'direct') },
    drag(x) { mover.dragTo(x) },
    drop() { mover.endDrag() },
    stop() {
      mover.stop()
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
    update(dt, phase, energy01, seconds, sinceInput) {
      // Do not overwrite an interaction that uses the walk or run pose.
      const free = phase === 'idle'
      if (phase === 'approach' || free || mover.isMoving()) mover.update(dt)
      if (free || phase === 'approach') {
        const gait = mover.gait()
        const action = rig.params.action
        if (gait && gait !== action) rig.setAction(gait === 'sneak' ? 'walk' : gait)
        else if (!gait && ['run', 'walk'].includes(action)) rig.setAction('idle')
      }
      const waiting = free && !mover.isMoving() && sinceInput >= 3
      ambient.tick(dt, { nowMs: seconds * 1000, petX: api.center, energy01, idle: waiting, stageWidth: api.width })
      if (!waiting || mover.isMoving() || rig.params.action !== 'idle') return
      const gesture = idle.tick(dt)
      if (gesture?.look) rig.setParam('headYaw', gesture.look)
      else if (gesture) api.pose(gesture.action, gesture.duration, gesture.emotion)
    }
  }
  return api
}
