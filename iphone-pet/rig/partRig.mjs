// Pure pose synthesis. The app owns time, input and scheduling. Do not
// start a second clock here (including when the art is replaced).
const rad = Math.PI / 180
const sin = Math.sin
const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x))
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x) }
const follow = (x, goal, dt, speed) => x + (goal - x) * (1 - Math.exp(-speed * dt))
const sides = ['L', 'R']
const node = (stiffness, damping, length = 1) => ({ stiffness, damping, length, scale: 1 / rad })

// The two ears have different return times. Their tips are independent
// children. One finger gives the nearer ear a stronger impulse.
export class CatMotion {
  constructor(Chain) {
    this.left = new Chain([node(325, 20), node(198, 15)])
    this.right = new Chain([node(273, 18), node(176, 14)])
    this.tail = new Chain([node(158, 19), node(110, 13, 1.1), node(78, 10, 1.24)])
    this.t = this.phase = this.actionTime = this.stride = this.stroll = 0
    this.lookX = this.lookY = this.turn = this.roll = this.attention = 0
    this.rest = this.sit = this.purr = this.chomp = this.jaw = this.squint = 0
    this.nextFlick = 2.35
    this.flickRight = false
    this.wag = .3
  }

  step(dt, p, input = {}) {
    dt = clamp(dt, 0, .05)
    const { action, emotion } = p
    const asleep = action === 'sleep', feeding = action === 'eat'
    const happy = emotion === 'happy', playful = emotion === 'playful'
    const walking = action === 'walk' || action === 'run'
    const fond = input.stroking || (action === 'bounce' && happy)
    if (this.action !== action) {
      this.actionTime = 0
      this.action = action
    }
    this.actionTime += dt
    if (input.reduced) {
      if (!this.reduced) {
        this.left.reset()
        this.right.reset()
        this.tail.reset()
        this.lookX = this.lookY = this.roll = this.turn = this.stride = this.stroll = 0
        this.rest = this.sit = this.chomp = this.purr = this.squint = this.jaw = 0
      }
      this.reduced = true
      return { rest: +asleep, sit: +(action === 'sit'), blink: +(asleep || fond),
        jaw: feeding ? .55 : 0, blush: happy || playful ? .9 : .36, reduced: true }
    }
    this.reduced = false
    this.t += dt
    const t = this.t, age = this.actionTime
    const focus = input.target
    // Short fixations with rapid shifts, followed by the slower head turn.
    const glance = sin(t * .83) + .48 * sin(t * 1.91 + .7)
    const idleX = .4 * Math.tanh(3 * (glance - .28)) + .08 * sin(5.1 * t)
    const idleY = .17 * sin(t * 1.29) - .07
    const gazeX = focus?.x ?? (walking ? input.facing * .81 : (p.lookX || idleX))
    const gazeY = focus?.y ?? (feeding ? .94 : (p.lookY || idleY))
    this.lookX = follow(this.lookX, clamp(gazeX || 0, -1, 1), dt, focus ? 20 : 10)
    this.lookY = follow(this.lookY, clamp(gazeY, -1, 1), dt, 16)
    this.turn = follow(this.turn, this.lookX, dt, 4.7)
    this.attention = follow(this.attention, +(!!focus || walking), dt, 7)
    this.rest = follow(this.rest, asleep ? ease((age - .34) * 1.24) : 0, dt, asleep ? 6 : 9)
    this.sit = follow(this.sit, +(action === 'sit'), dt, 6)
    this.purr = follow(this.purr, +fond, dt, fond ? 12 : 7)
    this.chomp = follow(this.chomp, +feeding, dt, 8)
    this.stroll = follow(this.stroll, +walking, dt, 12)
    if (walking) this.stride += dt * (action === 'run' ? 15 : 9.6)
    const rest = this.rest, purr = this.purr
    const yawn = asleep ? sin(Math.PI * clamp((age - .04) / 1.18)) ** 1.6 : 0
    const chew = this.chomp * (.5 - .5 * Math.cos(age * 13))
    const smile = purr * (.78 + .15 * sin(t * 5))
    const mouth = Math.max(yawn, smile, feeding ? .02 + .85 * chew :
      playful ? .6 : emotion === 'hungry' ? .42 : Math.max(0, (p.mouthOpen || 0) - .30))
    this.jaw = follow(this.jaw, mouth, dt, feeding ? 23 : 15)
    const closing = asleep ? ease(age / .36) : input.stroking ? .25 * purr : purr
    this.squint = follow(this.squint, closing, dt, 15)
    const blink = Math.max(this.squint, asleep ? 0 : p.blink)
    const tilt = p.headTilt * .73 + this.turn * (2.3 + this.attention * 3.3) +
      (1 - rest) * (1.3 * sin(t * 1.43) + .6 * sin(t * 2.5)) + rest * 7.5 - purr * 5
    this.roll = follow(this.roll, clamp(tilt, -13, 13), dt, 10)
    const breath = (1 - rest) * (p.breath * 2 - 1) + rest * sin(t * 2.5)
    const bob = Math.min(0, p.bounce) * (action === 'jump' ? 5 : 5.8)
    const stroke = p.earTwitch || 0
    const impulse = stroke > 0 && !(this.previous > 0)
    this.previous = stroke
    let flickL = 0, flickR = 0
    if (impulse) {
      const left = (focus?.x ?? this.lookX) < .03
      flickL = left ? -6.7 : -2.1
      flickR = left ? 2.4 : 6.3
    }
    this.nextFlick -= dt
    if (this.nextFlick <= 0) {
      this.nextFlick = 2.7 + 1.45 * (1 + sin(t * 4.3))
      if (!asleep) {
        if (this.flickRight) flickR += 3.8
        else flickL -= 4.2
        this.flickRight = !this.flickRight
      }
    }
    const droop = 16 * rest + 7 * purr - p.earAngle * .35
    this.left.step(dt, (-droop + 2.6 * sin(t * 2.1) + 3.1 * this.turn) * rad, flickL)
    this.right.step(dt, (droop + 2.25 * sin(t * 1.7 + 1.9) + 3.4 * this.turn) * rad, flickR)
    this.wag = follow(this.wag, p.tailWag, dt, 5)
    this.phase += dt * (1.68 + 2.96 * this.wag + this.stroll * 1.4)
    const sway = (sin(this.phase) + .21 * sin(this.phase * .54 + .3)) * (4 + 8 * this.wag)
    const target = sway * (1 - .83 * rest) + 7 * rest
    this.tail.step(dt, target * rad, impulse ? 1.1 : 0)
    const [root, middle, tip] = this.tail.getOutputs()
    const step = sin(this.stride) * this.stroll
    const rear = sin(this.stride - .46) * this.stroll
    const leap = action === 'jump' ? clamp(-p.bounce / 40) : 0
    return {
      breath, bob, rest, yawn, purr, chew, sit: this.sit, feeding: this.chomp, jaw: this.jaw,
      happy, playful, blink, sad: emotion === 'sad', sleepy: emotion === 'sleepy',
      tilt: this.roll, yaw: p.headYaw + this.turn * 7,
      pitch: clamp(p.headPitch, -12, 14), lookX: this.lookX, lookY: this.lookY,
      earL: clamp(this.left.getOutput(0), -20, 16), earR: clamp(this.right.getOutput(0), -16, 20),
      fluffL: this.left.getOutput(1), fluffR: this.right.getOutput(1),
      tailBase: root * .7, tailMid: middle, tailTip: tip * 1.31,
      whiskersL: sin(t * 3.1) * 1.7 + purr * 5 + chew * 6,
      whiskersR: sin(t * 2.73 + 1.5) * 1.4 - purr * 5 - chew * 6,
      blush: happy || playful ? 1 : .5, glimmer: sin(2.4 * t) * .07,
      step, rear, leap, running: action === 'run', stride: this.stroll,
      wave: action === 'wave' ? clamp(-p.legFR / 85) : 0,
      direction: input.facing || 1
    }
  }
}

// Build once. A joint owns an affine transform relative to its parent,
// and a composed transform in the reference plane. Draw order and bone
// order deliberately differ (the ears belong to the head behind its fur).
export function createPartRig(layers) {
  const joints = Object.create(null)
  const order = []
  const nodes = layers.map(part => {
    const joint = { ...part, local: new Float64Array(6), matrix: new Float64Array(6), opacity: 1 }
    joints[part.id] = joint
    return joint
  })
  function visit(j) {
    if (j.linked) return
    j.anchor = joints[j.parent]
    if (j.anchor) visit(j.anchor)
    j.linked = true
    order.push(j)
  }
  nodes.forEach(visit)

  function move(id, x = 0, y = 0, angle = 0, sx = 1, sy = 1, opacity = 1) {
    const j = joints[id], m = j.local, [px, py] = j.pivot
    const c = Math.cos(angle * rad), s = sin(angle * rad)
    m[0] = sx * c
    m[1] = sx * s
    m[2] = -sy * s
    m[3] = sy * c
    m[4] = x + px - (px * m[0] + py * m[2])
    m[5] = y + py - (px * m[1] + py * m[3])
    j.opacity = clamp(opacity)
  }

  function resolve() {
    for (const joint of order) {
      const dest = joint.matrix
      const a = joint.anchor?.matrix, b = joint.local
      if (!a) {
        dest.set(b)
        continue
      }
      dest[0] = a[0]*b[0] + a[2]*b[1]
      dest[1] = a[1]*b[0] + a[3]*b[1]
      dest[2] = a[0]*b[2] + a[2]*b[3]
      dest[3] = a[1]*b[2] + a[3]*b[3]
      dest[4] = a[0]*b[4] + a[2]*b[5] + a[4]
      dest[5] = a[1]*b[4] + a[3]*b[5] + a[5]
    }
  }

  function pose(p = {}, costume = null) {
    const { breath = 0, bob = 0, rest = 0, sit = 0, purr = 0, chew = 0, yawn = 0,
      feeding = 0, yaw = 0, tilt = 0, pitch = 0, lookX = 0, lookY = 0, jaw = 0,
      tailBase = 0, tailMid = 0, tailTip = 0, step = 0, rear = 0, leap = 0,
      wave = 0, direction = 1, stride = 0, glimmer = 0 } = p
    const roll = direction * stride * 2
    const headX = yaw * 4.4 + step * 15 - rest * 48
    const headY = bob + pitch * 3.4 - breath * 9 + rest * 438 + sit * 60 +
      feeding * 180 + chew * 65 - yawn * 90 - purr * 18
    const squeeze = rest * .39 + sit * .08 + feeding * .18
    move('shadow', 0, 0, 0, 1 + rest * .1 - leap * .19, 1 - leap * .25, 1 - leap * .65)
    // Spring outputs are absolute orientations. Subtract each parent's
    // angle at the hinge so a passive tip does not lead its own base.
    move('tailBase', -rest * 58, bob + rest * 34, tailBase, 1, 1 - rest * .18)
    move('tailMid', 0, 0, tailMid - tailBase)
    move('tailTip', 0, 0, tailTip - tailMid)
    move('tailCream', 0, 0, (tailMid - tailTip) * .045)
    move('body', step * 12, bob, roll, 1 + .017 * breath + rest * .07, 1 + .021 * breath - squeeze)
    move('belly', 0, 0, 0, 1 + breath * .055, 1 + breath * .028)
    move('neck', yaw * 2, pitch * .9, tilt * .33, 1, 1 + breath * .025)
    move('chest', yaw * 1.2, 6 - breath * 12 + chew * 13, tilt * .17,
      1 + .038 * breath, 1 + .052 * breath)
    move('head', headX, headY, tilt, 1 + purr * .013 - Math.abs(yaw) * .0013,
      1 - (feeding + rest) * .045 - purr * .02)
    move('tuft', 0, 0, tilt * -.35 + yaw * .23 - step * 3, 1, 1 - bob * .0007)
    for (const [id, weight] of [['stripeL', .7], ['stripeM', 1.1], ['stripeR', .7]]) {
      move(id, yaw * weight, 0, yaw * -.13, 1, 1 + pitch * .002)
    }
    move('muzzle', yaw * 2.7, pitch * 1.6 + jaw * 10, 0, 1 + purr * .05, 1 + jaw * .09)
    move('nose', 0, breath * 3 - chew * 6, 0, 1 + chew * .06, 1 - chew * .05)
    const open = ease((jaw - .14) / .19)
    move('mouthClosed', 0, 0, 0, p.sad ? .7 : 1 + purr * .1, p.sad ? -.83 : 1, 1 - open)
    move('mouthOpen', 0, 4, 0, .83 + jaw * .17 - yawn * .22, .22 + jaw * .89, open)
    move('tongue', 0, -7 + jaw * 9 + chew * 8, 0, .78 + jaw * .23, .66 + jaw * .36, open)
    for (const side of sides) {
      const sign = side === 'L' ? -1 : 1
      const fore = -sign * step, back = sign * rear
      const lift = Math.max(0, fore), liftBack = Math.max(0, back)
      const hello = side === 'R' ? wave : 0
      const angle = direction * (p.running ? 12 : 8) * fore - sign * (rest * 9 + leap * 6) - hello * 42
      move('haunch'+side, sign * (rest * 32 + sit * 10), bob + rest * 88 - liftBack * 28,
        -back * 6 * direction, 1 + sit * .12, 1 - rest * .26)
      move('hindPaw'+side, direction * back * 22 + sign * sit * 16, -liftBack * 34, back * 8)
      move('frontLeg'+side, sign * (rest * 38 + lift * 14), -lift * 34 - hello * 87, angle,
        1 + lift * .025, 1 - lift * .11 - hello * .24)
      move('frontPaw'+side, -fore * 3 * direction, -lift * 8 + rest * 10 - hello * 6,
        -angle * .32, 1 + lift * .045, 1 + rest * .17)
      const ear = p['ear'+side] || 0, fluff = p['fluff'+side] || 0
      move('earOuter'+side, 0, 0, ear, 1, 1 - Math.abs(ear) * .003)
      move('earInner'+side, 0, 0, -ear * .09, 1 - Math.abs(ear) * .002, 1)
      move('earTuft'+side, 0, 0, (fluff - ear) * .42)
      move('cheek'+side, sign * 3 * purr, -purr * 10, sign * (-2.2 * purr + pitch * .06), 1 + purr * .04)
      move('whiskers'+side, yaw * 1.35, pitch - purr * 11, p['whiskers'+side] || 0)
      move('blush'+side, yaw * 2, pitch - purr * 19, 0, 1 + purr * .19, 1 + purr * .11, p.blush ?? .5)
      const blink = clamp(p['blink'+side] ?? p.blink ?? 0)
      // Close the aperture before changing the ink to the smiling or
      // sleeping eyelid. Crossfading the whole eye leaves a ghost iris.
      const opening = 1 - ease((blink - .55) / .21)
      joints['sclera'+side].opening = opening
      const visible = +(opening > 0)
      const irisShift = lookX * 36, irisDrop = lookY * 25
      const dilation = 1 + (p.playful ? .07 : 0) + purr * .035
      move('brow'+side, yaw * 1.4, 12 * blink + (p.playful ? -29 : 0) + sign * tilt * .7,
        sign * (p.sad ? 18 : purr * -11 + lookY * 6))
      move('sclera'+side, 0, 0, 0, 1, 1, visible)
      move('iris'+side, irisShift, irisDrop, 0, 1, 1, visible)
      move('pupil'+side, lookX * 4, lookY * 3, 0, dilation, dilation, visible)
      move('glint'+side, -irisShift * .31, -irisDrop * .28, 0, 1 + glimmer, 1 + glimmer, visible)
      move('reflection'+side, -irisShift * .11, -irisDrop * .16, 0, 1 - glimmer, 1 - glimmer, visible)
      move('upperLid'+side, 0, blink * 33, 0, 1, 1 - blink * .73, visible)
      move('lowerLid'+side, 0, -blink * 9, 0, 1, 1 - blink * .70, opening ** 3)
      const dreaming = rest > .24 && yawn < .58
      // Start the closed stroke on the lash line, then relax it.
      const closing = dreaming ? 0 : 1 - ease((blink - .76) / .19)
      move('closed'+side, sign * 8 * closing, dreaming ? 26 : -36 * closing, 0,
        1 + .15 * closing, dreaming ? -.64 : .76 + purr * .26 - .2 * closing, 1 - visible)
    }
    const slots = costume?.parts || []
    move('costumeHead', 0, 0, 0, 1, 1, +slots.includes('head'))
    move('costumeBody', 0, 0, 0, 1, 1, +slots.includes('body'))
    move('costumeNeck', 0, 14, tilt * .15, 1, 1, +slots.includes('neck'))
    resolve()
    return nodes
  }
  pose()
  return { pose, joints, nodes }
}
