// Local 2K surfaces for the registered v2 stack. These live below the
// character transform so projection is identical at every device scale.
import { createFFD, projectFFD } from './ffd.mjs'

// Head row 2 sits at the ear roots (y=386). Columns 1 and 5 pass through
// the ear tips. Include clearance for the hat and moving whisker ends.
export const FACE = Object.freeze({ x:464, y:-54, w:1080, h:1100 })
export const TORSO = Object.freeze({ x:320, y:560, w:1408, h:1560 })
export const TAIL = Object.freeze({ x:1260, y:644, w:510, h:1120 })
// Reserve part of the eight-percent turn for the raised muzzle and nose.
const profile = { advance:.048, curve:.113, puffWidth:.0156, lift:.025 }

export function faceMesh(p) {
  const mesh = createFFD('head', FACE, {
    yaw:p.yaw, pitch:p.pitch, puff:p.purr
  }, profile)
  const turn = Math.max(-1,Math.min(1,(p.yaw || 0)/22))
  mesh.noseX = 18*turn
  const depth = p.earDepth ?? turn
  // Bend the ear wall, lining and tuft together. The distal spring
  // contributes more at the point than at the mid-ear knot.
  for (const side of ['L','R']) {
    const base = p['ear'+side] || 0
    // A series of rapid taps can still excite the distal spring after
    // the base has changed direction. Keep the top row unfolded.
    const tip = Math.max(-24,Math.min(24,p['fluff'+side] ?? base))
    if (!base && !tip && !depth && !turn) continue
    mesh.neutral = false
    const dir = side === 'L' ? -1 : 1
    for (let row = 0; row < 2; row++) {
      const flex = (row ? .85*base + .15*tip : .42*base + .58*tip)*Math.PI/180
      const reach = (2-row)*220
      for (let col = 1; col <= 3; col++) {
        const v = mesh.vertices[row*(mesh.cols+1) + 3 + dir*col]
        // The ear plane sits behind the brow. Cancel the facial advance
        // at the tips and slide them against the delayed turn, tapering
        // to the shared skull row at the roots. Keep flicks independent.
        const home = FACE.x+v.u*FACE.w
        const influence = (col===1 ? .37 : 1)*(row ? .92 : 1)
        v.x += (home-v.x-18*depth)*influence
        const weight = col === 1 ? .28 : 1
        const dx = weight * reach * Math.sin(flex)
        const dy = weight * reach * (1-Math.cos(flex) + dir*.32*Math.sin(flex))
        v.x += dx
        v.y += dy
      }
    }
  }
  // Roll around the posed nose. A simultaneous nod must not push
  // the horizontal excursion beyond the 8% budget.
  const roll = p.roll ?? p.tilt
  if (roll) {
    const pivot = projectFFD(mesh,1004+mesh.noseX,727)
    const angle = Math.max(-12,Math.min(12,roll))*Math.PI/180
    const cos = Math.cos(angle), sin = Math.sin(angle)
    mesh.neutral = false
    for (const v of mesh.vertices) {
      const x = v.x-pivot.x, y = v.y-pivot.y
      v.x = pivot.x + x*cos - y*sin
      v.y = pivot.y + x*sin + y*cos
    }
  }
  return mesh
}

export function torsoMesh(p) {
  const mesh = createFFD('body', TORSO, {
    breath:p.breath, yaw:22*(p.lean || 0), pitch:12*(p.dip || 0)
  }, { rows:3 })
  // The first internal row runs through the ribs, the second through
  // the hips. Pin that row and all lower points, including the paws.
  for (const v of mesh.vertices) {
    if (v.v < 2/3) {
      if (p.gait) {
        const load = (1-1.5*v.v)*p.gait.load
        v.x += p.gait.direction*load*188
        v.y += load*150
        mesh.neutral = false
      }
      continue
    }
    v.x = TORSO.x + TORSO.w*v.u
    v.y = TORSO.y + TORSO.h*v.v
  }
  return mesh
}

// Tail row heights are 644 / 924 / 1204 / 1484 / 1764. Blend the
// adjoining orientations at each hinge to keep the ink and stripes
// continuous. Eight triangles here plus 12 torso and 60 head = 80.
export function tailMesh(joints) {
  const mesh = createFFD('body',TAIL,{}, {cols:1,rows:4})
  const links = [joints.tailCream.local,joints.tailTip.local,joints.tailMid.local]
  for (const [i,m] of links.entries()) {
    if (m[1] === 0) continue
    mesh.neutral = false
    for (const v of mesh.vertices) {
      const row = v.v*4
      if (row > i+1) continue
      const weight = row === i+1 ? .5 : 1
      const next = transform(m,v.x,v.y)
      v.x += weight*(next.x-v.x)
      v.y += weight*(next.y-v.y)
    }
  }
  return mesh
}

export function transform(m, x, y) {
  return { x:m[0]*x+m[2]*y+m[4], y:m[1]*x+m[3]*y+m[5] }
}

// Local paint transform -> shared mesh triangle -> world transform.
// Directly painted parts such as the ground shadow use their world matrix.
export function projectJoint(joint, x, y) {
  const root = joint.surface
  if (!root?.mesh) return transform(joint.matrix,x,y)
  const local = transform(joint.paint,x,y)
  const point = projectFFD(root.mesh,local.x,local.y)
  return transform(root.matrix,point.x,point.y)
}

// Mount a projected landmark from a different surface, e.g. the chin's
// shadow on the moving chest. Undo both the parent and the local warp.
export function surfacePoint({matrix:m,mesh}, point) {
  const px = point.x-m[4], py = point.y-m[5], det = m[0]*m[3]-m[1]*m[2]
  const x = (m[3]*px-m[2]*py)/det, y = (m[0]*py-m[1]*px)/det
  const {rect,vertices} = mesh
  for (const [i,j,k] of mesh.triangles) {
    const a = vertices[i], b = vertices[j], c = vertices[k]
    const dx = b.x-a.x, dy = b.y-a.y, ex = c.x-a.x, ey = c.y-a.y
    const area = dx*ey-dy*ex
    const u = ((x-a.x)*ey-(y-a.y)*ex)/area, v = ((y-a.y)*dx-(x-a.x)*dy)/area
    if (u>=-1e-9 && v>=-1e-9 && u+v<=1+1e-9) {
      return {x:rect.x+rect.w*(a.u+u*(b.u-a.u)+v*(c.u-a.u)),
        y:rect.y+rect.h*(a.v+u*(b.v-a.v)+v*(c.v-a.v))}
    }
  }
}
