// The walk drawing faces right. The body owns the reflection. The shared
// face stays in screen coordinates, with its own gaze and signed yaw.
import { CANVAS } from './pet-parts.mjs'
import { createFFD, projectFFD } from './ffd.mjs'
import { transform } from './surfaces.mjs'

const rad = Math.PI/180
const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x))
const distance = ([x,y],[u,v]) => Math.hypot(x-u,y-v)
const box = ([x,y,w,h]) => ({ x,y,w,h })

export function inverse(m) {
  const det = m[0]*m[3]-m[1]*m[2]
  const a=m[3]/det, b=-m[1]/det, c=-m[2]/det, d=m[0]/det
  return [a,b,c,d,-a*m[4]-c*m[5],-b*m[4]-d*m[5]]
}

export function compose(dest, a, b) {
  dest[0] = a[0]*b[0] + a[2]*b[1]
  dest[1] = a[1]*b[0] + a[3]*b[1]
  dest[2] = a[0]*b[2] + a[2]*b[3]
  dest[3] = a[1]*b[2] + a[3]*b[3]
  dest[4] = a[0]*b[4] + a[2]*b[5] + a[4]
  dest[5] = a[1]*b[4] + a[3]*b[5] + a[5]
}

// Orient the bone along its two solved ends. Only scale along the axis,
// preserving its width. Build the child transform in its parent's frame.
function bone(from, to, start, end) {
  const len = distance(from,to)
  const u = (to[0]-from[0])/len, v = (to[1]-from[1])/len
  const dx = end.x-start.x, dy = end.y-start.y
  const l = Math.hypot(dx,dy)
  const a = dx*u/len+dy*v/l, b = dy*u/len-dx*v/l
  const c = dx*v/len-dy*u/l, d = dy*v/len+dx*u/l
  return [a,b,c,d, start.x-a*from[0]-c*from[1],start.y-b*from[0]-d*from[1]]
}

function solve(joints, foot, g, inv) {
  const body = joints.walkBody
  const upper = joints[foot.id+'Upper'], lower = joints[foot.id+'Lower'], paw = joints[foot.id+'Paw']
  const a = upper.pivot, b = lower.pivot, c = paw.pivot
  const { sole, kind } = paw.leg
  const hip = projectFFD(body.mesh,...a)
  const k = CANVAS/g.width
  const target = transform(inv,(foot.x-g.x)*k,(foot.y-g.y)*k)
  const hind = kind === 'hind'
  // Return the pads to horizontal before contact. The wrist offset is
  // part of IK, so straightening the toes cannot move the planted sole.
  const angle = rad*(hind ? 9 : 12)*foot.lift/(g.run ? 15 : 10)
  const co = Math.cos(angle), sn = Math.sin(angle)
  const ex = sole[0]-c[0], ey = sole[1]-c[1]
  // Ease the oblique wrist upright as the paw passes below the shoulder.
  // A shear around the pad preserves the complete contact edge.
  const reach = clamp((target.x-hip.x-15)/344,0,1)
  const shear = foot.id==='walkFrontNear' ? -.35*(1-reach)
    : foot.id==='walkHindFar' ? -.26*(1-reach) : 0
  const skew = co*shear-sn
  const ankle = { x:target.x-ex*co-ey*skew, y:target.y-ex*sn-ey*co }
  const dx = ankle.x-hip.x, dy = ankle.y-hip.y, dist = Math.hypot(dx,dy)
  const l1 = distance(a,b), l2 = distance(b,c)
  // Soft limits avoid a knee snap at full extension and prevent folding
  // the painted shapes into one another on a very short display.
  const scale = clamp(dist/(l1+l2),hind ? .87 : .94,.993)
  const stretch = dist/((l1+l2)*scale)
  const u = l1*stretch, v = l2*stretch
  const bend = Math.acos(clamp((u*u+dist*dist-v*v)/(2*u*dist),-1,1))
  const theta = Math.atan2(dy,dx)+(hind ? -bend : bend)
  const knee = { x:hip.x+u*Math.cos(theta), y:hip.y+u*Math.sin(theta) }
  upper.local.set(bone(a,b,hip,knee))
  const shin = bone(b,c,knee,ankle)
  compose(lower.local,inverse(upper.local),shin)
  compose(paw.local,inverse(shin),[co,sn,skew,co,
    target.x-co*sole[0]-skew*sole[1], target.y-sn*sole[0]-co*sole[1]])
  compose(upper.matrix,body.matrix,upper.local)
  compose(lower.matrix,upper.matrix,lower.local)
  compose(paw.matrix,lower.matrix,paw.local)
}

// The opposing rotations taper through the middle of the ribcage. The
// four upper joints and the tail root use this same surface projection.
function spine(body, g, deviceScale) {
  const {direction:d, spread} = g
  const sx = d*(.75+.20*spread)
  const y = 1168 + g.bob*CANVAS/g.width + 55*(1-spread)
  body.local.set([sx,0,0,1,1024-1080*sx-18*d,y-1025])
  // Align before solving the legs so IK cancels the exact rendered
  // translation, even when the torso can reuse its previous raster.
  if (deviceScale) body.local[5]=Math.round(body.local[5]*deviceScale)/deviceScale
  body.matrix.set(body.local)
  // Less than 0.12 degrees at the ribs is under 0.17 CSS px even on
  // the widest stage. The joints sample the same retained vertices.
  if (body.mesh && Math.abs(g.tilt-body.tilt)<.12 && !g.tilt===!body.tilt) return
  body.tilt=g.tilt
  const mesh = createFFD('body',box(body.bbox),{}, {cols:3,rows:2})
  mesh.neutral = g.tilt===0
  for (const v of mesh.vertices) {
    const s = v.u < .5 ? -1 : 1
    const a = s*g.tilt*rad
    const x = v.x - (s<0 ? 825 : 1420), y = v.y-1000
    v.x += x*(Math.cos(a)-1) - y*Math.sin(a)
    v.y += x*Math.sin(a) + y*(Math.cos(a)-1)
  }
  body.mesh = mesh
}

// Heights sampled along the painted centreline from tip to rump. The
// almost vertical root occupies twice as many rows as the mid-tail. Keep
// its cross-section as it turns towards the horizontal.
const painted = [1102,1151,1178,1224,1242,1240,1220,1179,1114,1019,946,923,894]
const thickness = [.95,.95,.96,.98,1,.985,.94,.88,.805,.73,.67,.64,.64]
const tucked = [1044,1061,1081,1103,1119,1117,1100,1068,1025,979,946,923,894]
const waving = [847,891,947,996,1021,1012,973,930,906,909,935,925,913]
const streaming = [719,753,790,819,846,872,896,916,934,943,946,923,894]
function tailSurface(tail, body, g, p) {
  const {tailTip=0,tailMid=0,tailBase=0} = p
  const reach = (g.run ? 66 : 32)*g.spread
  const offsets = (g.run ? streaming : waving).map((sweep,i)=>{
    const u=Math.min(1,i/10), v=1-u
    const wave = v*(v*v*tailTip+2*u*v*tailMid+u*u*tailBase)
    return tucked[i]*(1-g.spread)+sweep*g.spread+wave*(g.run ? 1.8 : 4.2)
  })
  if (!tail.mesh || Math.abs(reach-tail.reach)>1 || offsets.some((y,i)=>Math.abs(y-tail.offsets[i])>1.4)) {
    const mesh = createFFD('body',box(tail.bbox),{}, {cols:12,rows:1})
    mesh.neutral = false
    for (const v of mesh.vertices) {
      const i = Math.round(mesh.cols*v.u)
      v.x -= reach*Math.max(0,1-i/10)
      v.y = offsets[i]+(v.y-painted[i])*thickness[i]
    }
    tail.mesh = mesh
    tail.reach = reach
    tail.offsets = offsets
  }
  const root = projectFFD(body.mesh,...tail.pivot)
  const mount = projectFFD(tail.mesh,...tail.pivot)
  // Shorten both axes when tucking behind the rump. Compressing just
  // the length turned the cream end into a spike at the body change.
  // Approaching the front view, the tail points away from the camera.
  // Keep it deepest on the right turn, when it changes screen sides.
  const tuck = (1-g.spread)*(g.direction>0 ? 1 : .72)
  const sx = 1-.68*tuck, sy = 1-.51*tuck
  tail.local.set([sx,0,0,sy,root.x-sx*mount.x,root.y-sy*mount.y])
  compose(tail.matrix,body.matrix,tail.local)
}

export function walkPose(joints, p, deviceScale) {
  const g = p.gait, body = joints.walkBody
  spine(body,g,deviceScale)
  tailSurface(joints.walkTail,body,g,p)
  const inv = inverse(body.matrix)
  for (const foot of g.feet) solve(joints,foot,g,inv)

  const scarf = joints.costumeNeck
  const mount = projectFFD(body.mesh,1438,881)
  const sx = .93
  scarf.anchor = body
  scarf.surface = null
  scarf.local.set([sx,.12,-.05,.87,mount.x-sx*1013+.05*901,mount.y-.12*1013-.87*901])
  compose(scarf.matrix,body.matrix,scarf.local)
}

// Approach the registered neck point (1556,770) from the seated head.
// The offset to the nose is applied by the face FFD in screen space.
export function headPosition(g,body) {
  if (!g) return { x:0, y:0, scale:1 }
  const { reach, direction:d, bob, load, spread } = g
  let x=19+d*562, y=144
  if (g.walking) {
    const anchor = projectFFD(body.mesh,1556,770)
    const neck = transform(body.matrix,anchor.x,anchor.y)
    x += (neck.x + d*128 - 1005 - x)*spread
    y += (neck.y+69-838-.33*bob*CANVAS/g.width-y)*spread
  }
  return { x:x*reach, y:reach*y + 104*load, scale:1-.035*reach }
}
