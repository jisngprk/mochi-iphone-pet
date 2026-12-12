// Pure pose synthesis. The app owns time, input and scheduling. Do not
// start a second clock here (including when the art is replaced).
import { faceMesh, torsoMesh, tailMesh, transform } from './surfaces.mjs'
import { projectFFD } from './ffd.mjs'
import { Gait, SEATED } from './gait.mjs'
import { compose, headPosition, inverse, walkPose } from './walk.mjs'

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
    // The two corneal lights share the gaze of both eyes. The small
    // secondary reflection follows the bright spot one link later.
    this.ears = new Chain([node(480, 35)])
    this.lightX = new Chain([node(1150, 46), node(790, 38)])
    this.lightY = new Chain([node(980, 43), node(710, 36)])
    this.furL = new Chain([node(390, 21), node(260, 16)])
    this.furR = new Chain([node(350, 20), node(225, 15)])
    this.bib = new Chain([node(245, 16), node(180, 14, 1.12)])
    this.chains = [this.left,this.right,this.tail,this.ears,this.lightX,this.lightY,
      this.furL,this.furR,this.bib]
    this.gait = new Gait()
    this.t = this.phase = this.actionTime = 0
    this.lookX = this.lookY = this.turn = this.nod = this.roll = this.attention = 0
    this.lean = this.dip = this.strokeTime = 0
    this.rest = this.sit = this.purr = this.chomp = this.jaw = this.squint = 0
    this.nextFlick = 2.35
    this.flickRight = false
    this.wag = .3
  }

  step(dt, p, input = {}) {
    dt = clamp(dt, 0, .05)
    const gait = this.gait.step(dt,input.reduced ? null : input.travel)
    const action = gait ? 'idle' : p.action, emotion = p.emotion
    const asleep = action === 'sleep', feeding = action === 'eat'
    const happy = emotion === 'happy', playful = emotion === 'playful'
    const walking = !!gait && gait.state !== 'settle'
    const fond = input.stroking || (action === 'bounce' && happy)
    if (this.action !== action) {
      this.actionTime = 0
      this.action = action
    }
    this.actionTime += dt
    if (input.reduced) {
      if (!this.reduced) {
        for (const chain of this.chains) chain.reset()
        this.lookX = this.lookY = this.roll = this.turn = this.nod = 0
        this.lean = this.dip = this.strokeTime = this.attention = 0
        this.previous = 0
        this.rest = this.sit = this.chomp = this.purr = this.squint = this.jaw = 0
      }
      this.reduced = true
      return { rest: +asleep, sit: +(action === 'sit'), blink: +(asleep || fond),
        jaw: feeding ? .55 : fond ? .4 : 0, purr:+fond, feeding:+feeding,
        blush: happy || playful ? .9 : 0, reduced: true, ceiling:input.ceiling }
    }
    this.reduced = false
    this.t += dt
    const t = this.t, age = this.actionTime
    const focus = input.target
    // Short fixations with rapid shifts, followed by the slower head turn.
    const glance = sin(t * .83) + .48 * sin(t * 1.91 + .7)
    const idleX = .4 * Math.tanh(3 * (glance - .28)) + .08 * sin(5.1 * t)
    const idleY = .17 * sin(t * 1.29) - .07
    const gazeX = focus?.x ?? (walking ? gait.direction*.81 : gait ? 0 : (p.lookX || idleX))
    const gazeY = focus?.y ?? (feeding ? .94 : (p.lookY || idleY))
    // Drive both axes from the same clock. Measure response at 90% of a
    // step: eyes first, a smoothstep head turn, then chest and tail.
    const speed = focus || gait ? 38 : 10
    this.lookX = follow(this.lookX, clamp(gazeX, -1, 1), dt, speed)
    this.lookY = follow(this.lookY, clamp(gazeY, -1, 1), dt, speed)
    const aim = walking ? .82*gait.direction + .18*this.lookX : this.lookX
    this.turn = follow(this.turn, aim, dt, 12)
    this.nod = follow(this.nod, this.lookY, dt, 12)
    this.attention = follow(this.attention, +(!!focus || walking || action === 'tilt'), dt, 16)
    const turn = 2*ease(.5 + .5*this.turn) - 1
    const nod = 2*ease(.5 + .5*this.nod) - 1
    this.lean = follow(this.lean, turn * this.attention, dt, 4.5)
    this.dip = follow(this.dip, nod * this.attention, dt, 4.5)
    this.rest = follow(this.rest, asleep ? ease((age - .34) * 1.24) : 0, dt, asleep ? 6 : 9)
    this.sit = follow(this.sit, +(action === 'sit'), dt, 6)
    this.strokeTime = input.stroking ? this.strokeTime + dt : 0
    // Let the eyes catch the moving finger before relaxing into a purr.
    const relax = input.stroking ? ease((this.strokeTime - .12) / .18) : +fond
    this.purr = follow(this.purr, relax, dt, fond ? 14 : 9)
    this.chomp = follow(this.chomp, +feeding, dt, 8)
    const rest = this.rest, purr = this.purr
    const yawn = asleep ? sin(Math.PI * clamp((age - .04) / 1.18)) ** 1.6 : 0
    const chew = this.chomp * (.5 - .5 * Math.cos(age * 13))
    const curious = Math.max(this.attention, playful ? .8 : 0) * (1 - purr) * (1 - rest)
    const smile = purr * (.46 + .045 * sin(t * 5))
    const mouth = Math.max(yawn, smile, feeding ? .02 + .85 * chew :
      playful ? .6 : emotion === 'hungry' ? .42 : Math.max(0, (p.mouthOpen || 0) - .30))
    this.jaw = follow(this.jaw, mouth, dt, feeding ? 23 : 15)
    const closing = asleep ? ease(age / .36) : purr
    this.squint = follow(this.squint, closing, dt, 15)
    const blink = Math.max(this.squint, asleep ? 0 : p.blink)
    const tilt = p.headTilt * .73 + turn * (1.1 + this.attention * 2.7) +
      (1 - rest) * (1.3 * sin(t * 1.43) + .6 * sin(t * 2.5)) + rest * 7.5 - purr * 5
    this.roll = follow(this.roll, clamp(tilt, -12, 12), dt, 10)
    // Exhale -> inhale -> exhale in 3.8 seconds, also while asleep.
    const breath = .5 + .5 * sin(2 * Math.PI * t / 3.8)
    const bob = !gait && (action === 'jump' || action === 'bounce')
      ? Math.min(0, p.bounce) * (action === 'jump' ? 5 : 5.8) : 0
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
    const droop = 15 * rest + 8 * purr - p.earAngle * .28 - 8 * curious
    this.left.step(dt, (-droop + 2.6 * sin(t * 2.1) + 3.1 * this.turn) * rad, flickL)
    this.right.step(dt, (droop + 2.25 * sin(t * 1.7 + 1.9) + 3.4 * this.turn) * rad, flickR)
    this.wag = follow(this.wag, p.tailWag, dt, 5)
    this.phase += dt * (1.68 + 2.96 * this.wag)
    const sway = (sin(this.phase) + .21 * sin(this.phase * .54 + .3)) * (4 + 8 * this.wag)
    const tailBeat = gait ? sin(gait.phase*2*Math.PI)*gait.spread : 0
    const target = sway * (1 - .83 * rest) + 7 * rest + 5 * this.lean + 5 * tailBeat
    this.tail.step(dt, target * rad, impulse ? 1.1 : 0)
    const yaw = clamp(p.headYaw + turn * (6 + this.attention * 16), -22, 22)
    const pitch = clamp(p.headPitch + nod * (3 + this.attention * 9) - 12 * yawn, -12, 12)
    // In the head's moving frame only the *difference* from the driving
    // angle should remain. Holding a turn lets fur and vibrissae settle.
    const weight = (gait?.bob || 0) + 4*(gait?.load || 0) + bob*.038
    const sweep = this.roll + .44*yaw
    const rise = .47*pitch + .64*weight - 6*purr + 4*chew
    const driveL = sweep-rise, driveR = sweep+rise
    const breast = this.roll*.62 + this.lean*11 + weight*.8 + (gait?.tilt || 0)*1.6
    // Smaller steps keep the fast eye springs stable at 30 Hz and on
    // delayed frames. These substeps never advance the gait or app clock.
    const steps = Math.ceil(dt*120)
    for (let i=0;i<steps;i++) {
      const h=dt/steps
      this.ears.step(h,yaw*rad)
      this.lightX.step(h,this.lookX*20*rad)
      this.lightY.step(h,this.lookY*20*rad)
      this.furL.step(h,driveL*rad)
      this.furR.step(h,driveR*rad)
      this.bib.step(h,breast*rad)
    }
    const cheekL = clamp((this.furL.getOutput(0)-driveL)*.36,-3.8,3.8)
    const cheekR = clamp((this.furR.getOutput(0)-driveR)*.36,-3.8,3.8)
    const chest = clamp((this.bib.getOutput(1)-breast)*.32,-3,3)
    const leap = action === 'jump' ? clamp(-p.bounce / 40) : 0
    return {
      breath, bob, rest, yawn, purr, chew, sit: this.sit, feeding: this.chomp, jaw: this.jaw,
      happy, playful, blink, sad: emotion === 'sad', sleepy: emotion === 'sleepy',
      curious, tilt: this.roll, lean:this.lean, dip:this.dip,
      yaw, pitch, earDepth:clamp(this.ears.getOutput(0)/22,-1,1),
      lookX: this.lookX, lookY: this.lookY,
      glintX:this.lightX.getOutput(0)/20, glintY:this.lightY.getOutput(0)/20,
      reflectionX:this.lightX.getOutput(1)/20, reflectionY:this.lightY.getOutput(1)/20,
      earL: clamp(this.left.getOutput(0), -20, 16), earR: clamp(this.right.getOutput(0), -16, 20),
      fluffL: this.left.getOutput(1), fluffR: this.right.getOutput(1),
      tailBase:this.tail.getOutput(0)*.7, tailMid:this.tail.getOutput(1), tailTip:this.tail.getOutput(2)*1.31,
      cheekL, cheekR, chest,
      whiskersL: sin(t*3.1)*1.7 + purr*5 + chew*6 + clamp((this.furL.getOutput(1)-driveL)*.58,-7,7),
      whiskersR: sin(t*2.73+1.5)*1.4 - purr*5 - chew*6 + clamp((this.furR.getOutput(1)-driveR)*.58,-7,7),
      blush: Math.max(purr, happy || playful ? .55 : 0), glimmer: sin(2.4 * t) * .07,
      gait, leap, ceiling:input.ceiling,
      wave: action === 'wave' ? clamp(-p.legFR / 85) : 0,
      direction: input.facing || 1
    }
  }
}

const identity = () => new Float64Array([1,0,0,1,0,0])

// Compare to the last *built* mesh. Subpixel changes accumulate and
// eventually cross the threshold. Both painter and landmarks then receive
// the same new mesh. Keep neutral and non-neutral states distinct.
function retained(build, limits) {
  let last, mesh
  return (args, values) => {
    if (!last || values.some((value,i) =>
      Math.abs(value-last[i])>limits[i] || !value !== !last[i])) {
      mesh = build(args)
      last = values
    }
    return mesh
  }
}

// paint is relative to the unwarped surface. matrix includes movement of
// its root. Use projectJoint for final anchors on screen.
export function createPartRig(layers) {
  const joints = Object.create(null)
  const face = retained(faceMesh,[.42,.21,.15,.015,.32,.32,.46,.46,.055])
  const torso = retained(torsoMesh,[.04,.025,.045,0])
  const tail = retained(tailMesh,[.22,.22,.26])
  const breathLift = retained(y=>y,[1.2])
  const order = []
  const nodes = layers.map(part => {
    const joint = { ...part, local:identity(), matrix:identity(), paint:identity(),
      opacity:part.pose === 'walk' ? 0 : 1 }
    joints[part.id] = joint
    return joint
  })
  function visit(j) {
    if (j.linked) return
    j.anchor = joints[j.parent]
    if (j.anchor) visit(j.anchor)
    j.linked = true
    if (j.pose === 'walk') {
      if (j === joints.walkBody || j === joints.walkTail) j.surface = j
      return
    }
    if (j === joints.head || j === joints.body || j === joints.tailBase) j.surface = j
    else j.surface = j.anchor?.surface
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

  function resolve(gait) {
    const walking = gait?.walking
    for (const j of order) {
      if (walking && (j.pose === 'seated' || j === joints.costumeNeck)) continue
      if (j.anchor) {
        if (gait && !walking && SEATED[j.id]) {
          // A meal or nap may still be releasing its squash as the cat
          // prepares. The lower FFD row is fixed. Cancel its affine parent
          // at the pad so that both poses agree on the handover frame.
          const [x,y] = SEATED[j.id], a = j.local
          const target = transform(inverse(j.anchor.matrix),x,y)
          a[4] = target.x-a[0]*x-a[2]*y
          a[5] = target.y-a[1]*x-a[3]*y
        }
        compose(j.matrix, j.anchor.matrix, j.local)
        if (j.surface !== joints.tailBase) compose(j.paint, j.anchor.paint, j.local)
      } else j.matrix.set(j.local)
    }
  }

  function pose(p = {}, costume = null, deviceScale = 0) {
    const { breath = 0, bob = 0, rest = 0, sit = 0, purr = 0, chew = 0, yawn = 0,
      feeding = 0, lookX = 0, lookY = 0, jaw = 0, curious = 0,
      tailBase = 0, tailMid = 0, tailTip = 0, leap = 0,
      wave = 0, glimmer = 0, gait } = p
    const walking = !!gait?.walking
    const roll = clamp(p.roll ?? p.tilt ?? 0,-12,12)
    joints.head.mesh = face(p,[p.yaw||0,p.pitch||0,roll,purr,p.earL||0,p.earR||0,
      p.fluffL??p.earL??0,p.fluffR??p.earR??0,p.earDepth??0])
    if (!walking) joints.body.mesh = torso(p,[breath,p.lean||0,p.dip||0,
      gait ? gait.direction*gait.load : 0])
    if (walking) walkPose(joints,p,deviceScale)
    const head = headPosition(gait,joints.walkBody)
    const headX = head.x - rest * 34
    let headY = head.y + bob - breathLift(breath*16,[breath*16]) + rest * 747 + sit * 80 +
      feeding * 620 + chew * 120 - yawn * 78 - purr * 28
    let squeeze = rest * .49 + sit * .07 + feeding * .385 + chew * .06
    const slots = costume?.parts || []
    const sy = head.scale - (feeding + rest) * .045
    if (p.ceiling != null && !walking) {
      // On a short stage, tuck the legs towards the chest on a jump.
      // Preserve the entire takeoff distance at the paws while protecting
      // both ear tips and the crown of an equipped hat from the notice.
      const edge = (x,y)=>838+(projectFFD(joints.head.mesh,x,y).y-838)*sy
      const crown = Math.min(edge(657,85),edge(1350,81),slots.includes('head') ? edge(1002,19) : Infinity)
      const tuck = Math.max(0,p.ceiling-headY-crown)
      headY += tuck
      squeeze += tuck/(1968-838)
    }
    move('shadow', 0, 0, 0, 1.08 + rest * .1 - leap * .23 + (gait?.spread || 0)*.22,
      1.12 - leap * .36, 1 - leap * .72)
    // The v2 tail is parented to the haunch. Body lift reaches it once.
    const fold = gait ? ease(gait.reach*2) : 0
    const tuckX = gait?.direction>0 ? 148 : 90
    move('tailBase', -rest*30 - tuckX*fold, rest*15, tailBase, 1-.45*fold,
      1 + rest*.32 + feeding*.12 - .60*fold)
    move('tailMid', 0, 0, tailMid - tailBase)
    move('tailTip', 0, 0, tailTip - tailMid)
    move('tailCream', 0, 0, (tailMid - tailTip) * .045)
    if (!walking) joints.tailBase.mesh = tail(joints,[tailBase,tailMid,tailTip])

    // Compress around the sole line instead of scaling the whole cat up
    // and down around its belly. The breath is entirely in the torso FFD.
    move('body', 0, bob + (1968-joints.body.pivot[1])*squeeze, 0, 1 + rest * .065, 1 - squeeze)
    move('head', headX, headY, 0, head.scale, sy)
    // While walking, retain subpixel shoulder motion within the same
    // device pixel. Apply to the rig so the aperture and UI points agree.
    if (walking && deviceScale) {
      const m = joints.head.local
      m[4] = Math.round(m[4]*deviceScale)/deviceScale
      m[5] = Math.round(m[5]*deviceScale)/deviceScale
    }
    const advance = joints.head.mesh.noseX
    move('muzzle', advance*.75, -purr * 2)
    move('nose', advance*.25, 0, 0, 1 + chew * .04, 1 - chew * .03)
    move('chest', 0, 0, p.chest || 0)
    const open = ease((jaw - .12) / .17)
    move('mouthClosed', 0, 0, 0, p.sad ? .78 : 1, 1, 1 - open)
    move('mouthOpen', 0, 0, 0, .78 + jaw * .14 - yawn * .22, .22 + jaw * .84, open)
    move('tongue', 0, -4 + chew * 4, 0, .84 + jaw * .16, .72 + jaw * .28, open)
    for (const side of sides) {
      const sign = side === 'L' ? -1 : 1
      const hello = side === 'R' ? wave : 0
      const angle = sign * (rest * .6 - leap * 6) - hello * 42
      const tuck = rest + .7 * feeding
      move('haunch'+side, sign * (rest * 9 + sit * 8), -40*tuck, 0, 1 + sit * .06, 1 + .08*tuck)
      move('hindPaw'+side, sign * (sit * 12 - 16*tuck), -68*tuck, 0, 1 - .08*tuck, 1 + .57*tuck)
      move('frontLeg'+side, sign * rest * 9, -hello * 87, angle, 1, 1 - hello * .24)
      const pawHeight = 1 + rest * .62 + feeding * .38
      move('frontPaw'+side, 0, -hello * 6 - (pawHeight-1)*152, -angle * .32, 1, pawHeight)
      const ear = p['ear'+side] || 0
      move('earTuft'+side, 0, 0, ((p['fluff'+side] ?? ear) - ear) * .16)
      move('cheek'+side, 0, 0, p['cheek'+side] || 0)
      move('whiskers'+side, 0, -purr * 4, p['whiskers'+side] || 0)
      move('blush'+side, 0, -purr * 12, 0, 1 + purr * .16, 1 + purr * .1, p.blush ?? purr)
      const blink = clamp(p['blink'+side] ?? p.blink ?? 0)
      // Every point of both lash textures and the manifest aperture moves
      // about the same line. The globe underneath keeps its own aspect.
      // Hand over before the opening becomes a subpixel, fading sliver.
      const visible = +(blink < .72)
      const opening = visible ? 1 - blink/.78 : 0
      const lidY = 595 - 8*purr
      for (const name of ['sclera','upperLid','lowerLid']) {
        const id = name+side
        move(id, 0, (lidY-joints[id].pivot[1])*(1-opening), 0, 1, opening, visible)
      }
      const irisShift = lookX * 25, irisDrop = lookY * 17
      const dilation = 1 + .56 * curious - (p.sleepy ? .12 : 0)
      move('iris'+side, irisShift, irisDrop, 0, 1, 1, visible)
      move('pupil'+side, lookX, lookY, 0, dilation, 1 + .11*curious, visible)
      // Bound the lag relative to the moving iris during abrupt reversals.
      // Both lights are still painted under the one aperture clip.
      const gx=clamp(((p.glintX ?? lookX)-lookX)*14,-10,10)
      const gy=clamp(((p.glintY ?? lookY)-lookY)*10,-7,7)
      const rx=clamp(((p.reflectionX ?? lookX)-lookX)*11,-9,9)
      const ry=clamp(((p.reflectionY ?? lookY)-lookY)*8,-6,6)
      move('glint'+side, gx-irisShift*.28, gy-irisDrop*.25, 0, 1+glimmer, 1+glimmer, visible)
      move('reflection'+side, rx-irisShift*.11, ry-irisDrop*.16, 0, 1-glimmer, 1-glimmer, visible)
      // Close the aperture fully before the single ink arc takes over.
      // Relax the arc about its midline (18 units below the pivot) during
      // the yawn. Keep a fine stroke when passing through a flat eyelid.
      const asleep = ease((rest-.27)/.55) * ease((.93-yawn)/.82)
      const closed = ease((blink-.72)/.24)
      const arc = (.78+.22*purr)*(1-asleep)-.72*asleep
      const bend = arc < 0 ? Math.min(-.17,arc*closed) : Math.max(.17,arc*closed)
      const middle = (lidY-582)*(1-closed) + closed*(22*asleep-6*purr*(1-asleep)+18*arc)
      move('closed'+side, 0, middle-18*bend, 0, 1, bend, 1-visible)
      move('brow'+side, 0, 6 * blink - 22 * curious, sign * (p.sad ? 18 : purr * -9 + lookY * 5),
        .93, .88, p.sad ? .9 : .42 * purr + .18 * curious)
    }
    move('costumeHead', 0, 0, 0, 1, 1, +slots.includes('head'))
    move('costumeBody', 0, 0, 0, 1, 1, slots.includes('body') ? (gait?.coat ?? 1) : 0)
    move('costumeNeck', 0, 0, roll * .1, 1, 1, +slots.includes('neck'))
    if (!walking) joints.costumeNeck.anchor = joints.costumeNeck.surface = joints.body
    for (const j of nodes) {
      if (j.pose === 'walk') j.opacity = +walking
      if (j.pose === 'seated' && j !== joints.costumeBody) j.opacity = +!walking
    }
    resolve(gait)
    return nodes
  }
  pose()
  return { pose, joints, nodes }
}
