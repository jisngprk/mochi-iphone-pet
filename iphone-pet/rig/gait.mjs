// A single stride clock, in cycles of actual travel. Points stored in this
// module are stage CSS pixels, including the top and left of the pet box.
import { CANVAS } from './pet-parts.mjs'

const clamp = t => Math.max(0, Math.min(1,t))
const smooth = t => { t = clamp(t); return t*t*(3-2*t) }
const mix = (a,b,t) => a+(b-a)*t
const arch = t => Math.sin(Math.PI*clamp(t)) ** 2

// Order of touchdowns. The two rows of the rug are at the depths of the
// seated soles. On the handover frame the walk plate takes those four
// positions exactly. Use the centre of the lowest alpha >= 128 row in
// each seated texture. The names on the seated drawing are screen sides.
export const SEATED = {
  hindPawL:[721,1897], frontPawL:[862,1969], frontPawR:[1188,1969], hindPawR:[1335,1895]
}
const legs = [
  ['walkHindNear',  674, 'frontPawL','frontPawR'],
  ['walkFrontNear',1416, 'frontPawR','frontPawL'],
  ['walkHindFar',   970, 'hindPawL', 'hindPawR'],
  ['walkFrontFar', 1300, 'hindPawR', 'hindPawL']
]
const walkOrder = [0,.25,.5,.75], trotOrder = [0,.5,.5,0]

function start(frame) {
  const { x, y, width, direction:d } = frame
  const s = width/CANVAS
  return legs.map(([id, center, right, left]) => {
    const [sx,sy] = SEATED[d===1 ? right : left]
    const at = x - frame.dx + s*sx
    return { id, home:sx, depth:sy, center:d===1 ? center : CANVAS-center,
      floor:y+s*sy, plant:at, x:at, lift:0, swing:null }
  })
}

// A retarget, hold or release can interrupt a swing. Lower the free paws
// first. Transfer the remaining weight in two short steps before sitting.
// At no point does a supported foot follow the pelvis horizontally.
function finish(legs, f) {
  const {age, x, width} = f
  if (!legs[0].closing) {
    const order = [0,3,1,2].sort((i,j)=>legs[j].lift-legs[i].lift)
    for (const [i,leg] of legs.entries()) {
      const home = x + width*leg.home/CANVAS
      const delay = order.indexOf(i)<2 || leg.lift>0 ? 0 : .066
      leg.closing = { delay, x:leg.x, lift:leg.lift, home }
    }
  }
  for (const leg of legs) {
    const c = leg.closing
    const t = clamp((age-c.delay)/.066)
    leg.x = mix(c.x,c.home,smooth(t))
    leg.lift = Math.max(c.lift*(1-smooth(t)), Math.min(5,Math.abs(c.home-c.x)*.42)*arch(t))
    if (t >= 1) {
      leg.x = leg.plant = c.home
      leg.lift = 0
    }
  }
}

function stride(leg, frame, phase, before, length, duty, height) {
  const { x, width, direction:d, remaining } = frame
  // Finish an entire swing even if the current frame crosses touchdown.
  if (leg.swing && phase >= leg.swing.end - 1e-10) {
    leg.x = leg.plant = leg.swing.to
    leg.lift = 0
    leg.swing = null
  }
  const cycle = Math.floor(phase)
  if (!leg.swing && phase-cycle < duty) return
  if (!leg.swing) {
    // Never start a zero-duration last swing: it would step to a new
    // support point without lifting. Leave it for the timed landing.
    if (remaining < 1 || frame.state==='settle') return
    // A first partial swing launches at the actual seated paw. Sub-frame
    // overshoot is included on both takeoff and landing.
    const begin = Math.max(cycle+duty,before)
    const end = cycle+1
    const lead = (end-phase)*length
    const reach = Math.min(length*duty/2, Math.max(0,remaining-lead))
    const target = x + leg.center*width/CANVAS + d*(lead+reach)
    const home = x + leg.home*width/CANVAS + d*remaining
    // Do not extend a paw past the end of a short trip just to retract it.
    const to = remaining < lead+length*duty
      ? leg.plant + d*Math.max(0, Math.min(d*(target-leg.plant), d*(home-leg.plant)))
      : target
    const distance = Math.min(end-begin,(phase-begin)+remaining/length)
    const h = height*Math.min(1, Math.abs(to-leg.plant)/(length*.52))
    leg.swing = { begin, end, distance:Math.max(1e-8,distance), from:leg.plant, to, h }
  }
  const a = leg.swing
  const u = clamp((phase-a.begin)/a.distance)
  leg.x = mix(a.from,a.to,smooth(u))
  leg.lift = u>=1-1e-9 ? 0 : a.h*arch(u)
}

function rebase(legs, old, f) {
  const scale = f.width/old.width
  const map = x => f.x-f.dx+(x-old.x)*scale
  for (const leg of legs) {
    leg.x = map(leg.x)
    leg.plant = map(leg.plant)
    leg.floor = f.y + leg.depth*f.width/CANVAS
    if (leg.swing) {
      leg.swing.from = map(leg.swing.from)
      leg.swing.to = map(leg.swing.to)
    }
    if (leg.closing) {
      leg.closing.x = map(leg.closing.x)
      leg.closing.home = map(leg.closing.home)
    }
  }
}

export class Gait {
  step(dt, frame) {
    if (!frame?.gait || frame.state === 'seated') {
      this.last = null
      return null
    }
    const { state, direction, width, dx, gait, unwind } = frame
    const progress = unwind ? 1-frame.progress : frame.progress
    const run = gait === 'run'
    const length = width*(run ? .34 : .24)
    const duty = run ? .5 : .62
    const offsets = run ? trotOrder : walkOrder
    if (!this.last || this.last.direction !== direction ||
        (this.last.state==='settle' && state==='prepare')) {
      this.feet = start(frame)
      this.cycles = this.pause = 0
    } else if (frame.rebase || width !== this.last.width || frame.y !== this.last.y) {
      rebase(this.feet,this.last,frame)
    }
    // A manual move can take over a spontaneous sprint in the same
    // direction. Keep planted points and finish each swing in its original
    // phase before that leg joins the new cadence.
    if (this.last && this.last.gait !== gait) {
      const previous = this.last.gait === 'run' ? trotOrder : walkOrder
      for (const [i,leg] of this.feet.entries()) if (leg.swing) {
        leg.swing.begin += previous[i]-offsets[i]
        leg.swing.end += previous[i]-offsets[i]
      }
    }
    const before = this.cycles
    this.cycles += Math.abs(dx)/length
    const phase = this.cycles%1
    if (dx) {
      for (const [i,leg] of this.feet.entries()) {
        stride(leg,frame,this.cycles-offsets[i],before-offsets[i],length,duty,run ? 15 : 10)
      }
    }
    if (state==='settle') {
      // The last frame of a hold may already have lowered the swinging
      // feet. Use that visible height to start the two settling steps.
      if (this.pause) {
        for (const leg of this.feet) leg.lift *= 1-smooth(this.pause/.08)
        this.pause = 0
      }
      finish(this.feet,frame)
    }
    this.pause = frame.paused ? Math.min(.08,this.pause+dt) : Math.max(0,this.pause-dt)
    this.last = frame

    const preparing = state==='prepare' || unwind, settling = state==='settle' && !unwind
    const walking = preparing ? progress >= .56 : !settling || progress < .68
    const reach = preparing ? smooth((progress-.12)/.88) : settling ? 1-smooth((progress-.29)/.71) : 1
    const spread = preparing ? smooth((progress-.49)/.51) : settling ? 1-smooth(progress/.70) : 1
    const load = preparing ? arch(progress) : settling ? arch(progress) : 0
    const coat = preparing ? 1-smooth(progress/.56) : settling ? smooth((progress-.68)/.32) : 0
    const power = spread * (1-smooth(this.pause/.08))
    const beat = phase * 2*Math.PI
    const bob = (run ? 5 : 2.5) * Math.cos(beat*2 - .65) * power
    const tilt = (run ? 3.8 : 3) * Math.sin(beat) * power
    return { state, direction, run, walking, phase, length, duty, reach, spread,
      load, coat, bob, tilt, x:frame.x, y:frame.y, width,
      feet:this.feet.map((leg,i) => {
        const lift = leg.lift*(1-smooth(this.pause/.08))
        return { id:leg.id, phase:(1+phase-offsets[i])%1, x:leg.x, y:leg.floor-lift,
          floor:leg.floor, lift, support:lift<=1e-8 }
      }) }
  }
}
