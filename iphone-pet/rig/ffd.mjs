// Selective free-form deformation in the untrimmed rig's coordinate system.
// This side-effect import exposes the same pure math in browsers and in Node.
import '../../shared/bezier.js'
const { flatGrid, deformMesh } = globalThis.Bezier

const axis = (value = 0, limit = 1, min = -limit) => {
  if (!Number.isFinite(value)) throw new TypeError('Non-finite FFD input')
  return Math.max(min, Math.min(limit, value)) / limit
}

// Each set of four coefficients describes a cubic Bernstein polynomial.
// In particular these are the coefficients of (2u-1)^2, not samples of it.
const square = [1, -1/3, -1/3, 1]
const turn = [.30, .92, 1.24, .70]
const nod = [-.17, .80, 1.50, .21]
const cheeks = [0, 0, 2.25, 0] // peak at v = 2/3
const ribs = [0, 2.25, 0, 0]   // peak at v = 1/3
const shoulders = [1, 2/3, 0, 0]

/**
 * rect = {x,y,w,h} in rig units. Positive yaw looks right, pitch down and
 * roll clockwise (degrees, clamped at 22/12/12). puff is 0..1, breath -1..1.
 * The caller owns time. No camera, canvas, texture or device scale is needed.
 * Vertices carry normalized UVs so another rasterizer can use the same mesh.
 */
export function createFFD(region, rect, pose = {}, profile = {}) {
  const { x, y, w, h } = rect
  if (![x,y,w,h].every(Number.isFinite) || w <= 0 || h <= 0) throw new RangeError('Invalid FFD rect')
  const head = region === 'head'
  if (!head && region !== 'body') throw new RangeError('Unknown FFD region')
  const yaw = axis(pose.yaw, 22), pitch = axis(pose.pitch, 12)
  const roll = head ? axis(pose.roll, 12) * Math.PI / 15 : 0
  const puff = head ? axis(pose.puff, 1, 0) : 0
  const breath = head ? 0 : axis(pose.breath)
  const neutral = !(yaw || pitch || roll || puff || breath)
  const cos = Math.cos(roll), sin = Math.sin(roll)
  const { advance = .070, curve = .091, puffWidth = .015, lift = .010 } = profile
  const cx = x + w/2, cy = y + h*.62
  const controls = flatGrid(rect)
  for (const [i, point] of controls.entries()) {
    const row = i >> 2, col = i % 4, side = 2*col/3 - 1
    if (head) {
      // Advance the muzzle more than the outline and foreshorten the far eye.
      point.x += w * (yaw * (advance - curve*square[col]) * turn[row] -
        .034 * Math.abs(yaw) * side + puffWidth * puff * side * cheeks[row])
      point.y += h * (pitch * (.061 - .056*square[col]) * nod[row] -
        lift * puff * square[col] * cheeks[row])
      const dx = point.x - cx, dy = point.y - cy
      point.x = cx + dx*cos - dy*sin
      point.y = cy + dx*sin + dy*cos
    } else {
      // Chest expansion and shoulder follow taper to a stationary pelvis.
      point.x += w * (.013 * side * breath * ribs[row] + .035 * yaw * shoulders[row])
      point.y += h * (.014 * pitch - .019 * breath) * shoulders[row]
    }
  }
  const { cols = head ? 6 : 2, rows = 5 } = profile
  if (!Number.isInteger(cols) || cols < 1 || !Number.isInteger(rows) || rows < 1) {
    throw new RangeError('Invalid FFD dimensions')
  }
  const vertices = deformMesh(rect, cols + 1, rows + 1, controls)
  const triangles = []
  for (const [i, point] of vertices.entries()) {
    const col = i % (cols+1), row = Math.floor(i / (cols+1))
    point.u = col / cols
    point.v = row / rows
    if (col === cols || row === rows) continue
    const j = i + cols + 1
    // Alternate diagonals symmetrically. First index is the UV right angle.
    if ((col+row) % 2) triangles.push([i+1,j+1,i], [j,i,j+1])
    else triangles.push([i,i+1,j], [j+1,j,i+1])
  }
  return { rect:{ x,y,w,h }, neutral, controls, vertices, triangles, cols, rows }
}

// Project anchors and clip points through the rendered triangles, avoiding
// the drift that would result from using the continuous surface between knots.
export function projectFFD(mesh, x, y) {
  const { rect, vertices, cols, rows } = mesh
  const right = rect.x + rect.w, bottom = rect.y + rect.h
  if (!(x >= rect.x && x <= right && y >= rect.y && y <= bottom)) throw new RangeError('Point outside FFD')
  if (mesh.neutral) return { x, y }
  // Test the bounds before normalizing. Fractional rects can round a point
  // on the last column/row slightly past 1 when divided by w or h.
  const u = x === right ? cols : (x-rect.x)/rect.w * cols
  const v = y === bottom ? rows : (y-rect.y)/rect.h * rows
  const c = Math.min(cols-1, Math.floor(u)), r = Math.min(rows-1, Math.floor(v))
  const i = r*(cols+1)+c
  const a = vertices[i], b = vertices[i+1], d = vertices[i+cols+1], e = vertices[i+cols+2]
  const s = u-c, t = v-r
  function mix(origin, horizontal, vertical, dx, dy) {
    return { x:origin.x*(1-dx-dy) + horizontal.x*dx + vertical.x*dy,
      y:origin.y*(1-dx-dy) + horizontal.y*dx + vertical.y*dy }
  }
  if ((c+r) % 2) return s >= t ? mix(b,a,e,1-s,t) : mix(d,e,a,s,1-t)
  return s+t <= 1 ? mix(a,b,d,s,t) : mix(e,d,b,1-s,1-t)
}

// Canvas2D backend. Adjacent antialiased polygon clips underfill opaque art.
// Expanding both triangles also double-blends translucent fur. Instead give
// each device pixel centre to exactly one triangle, using half-open spans.
// Edges always run top to bottom, even when shared in opposite winding.
const edgeX = (a, b, y) => Math.ceil(a.x + (y-a.y)*(b.x-a.x)/(b.y-a.y) - .5)
function coverage(a, b, c, height) {
  if (a.y > b.y) [a,b] = [b,a]
  if (b.y > c.y) [b,c] = [c,b]
  if (a.y > b.y) [a,b] = [b,a]
  const path = new Path2D()
  const start = Math.max(0, Math.ceil(a.y-.5))
  const end = Math.min(height, Math.ceil(c.y-.5))
  if (end <= start) return path
  // Trace one stair-stepped outline instead of adding a rectangle per
  // scanline. Walk a-c down, then b-c and a-b back up, rounding shared
  // edges in the same order for both triangles.
  let x = edgeX(a,c,start+.5)
  path.moveTo(x,start)
  function step(next,y) {
    if (next === x) return
    path.lineTo(x,y)
    path.lineTo(next,y)
    x = next
  }
  for (let y = start+1; y < end; y++) step(edgeX(a,c,y+.5),y)
  for (let y = end-1; y >= start; y--) {
    const mid = y+.5
    step(mid < b.y ? edgeX(a,b,mid) : edgeX(b,c,mid),y+1)
  }
  path.lineTo(x,start)
  path.closePath()
  return path
}

/** Draw a full texture over mesh.rect under the caller's current transform.
 * Returns the triangle count. Neutral uses the original single drawImage. */
export function drawFFD(ctx, image, mesh) {
  const { x,y,w,h } = mesh.rect
  if (mesh.neutral) {
    ctx.drawImage(image, x,y,w,h)
    return 0
  }
  const m = ctx.getTransform()
  const device = mesh.vertices.map(p => ({
    x:m.a*p.x+m.c*p.y+m.e, y:m.b*p.x+m.d*p.y+m.f, u:p.u, v:p.v
  }))
  for (const indices of mesh.triangles) {
    const a = device[indices[0]]
    let b = device[indices[1]], c = device[indices[2]]
    if (a.v !== b.v) [b,c] = [c,b]
    const du = (b.u-a.u)*w, dv = (c.v-a.v)*h
    const xx = (b.x-a.x)/du, yx = (b.y-a.y)/du, xy = (c.x-a.x)/dv, yy = (c.y-a.y)/dv
    const sx = x+a.u*w, sy = y+a.v*h
    ctx.save()
    try {
      ctx.resetTransform()
      ctx.clip(coverage(a,b,c,ctx.canvas.height))
      ctx.setTransform(xx,yx,xy,yy, a.x-xx*sx-xy*sy, a.y-yx*sx-yy*sy)
      ctx.drawImage(image, x,y,w,h)
    } finally {
      ctx.restore()
    }
  }
  return mesh.triangles.length
}
