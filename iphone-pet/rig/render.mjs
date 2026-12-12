import { CANVAS, MANIFEST_SHA256, validateManifest, mapLayers } from './pet-parts.mjs'
import { createPartRig } from './partRig.mjs'
import { drawFFD } from './ffd.mjs'
import { FACE, TORSO, TAIL, projectJoint, surfacePoint, transform } from './surfaces.mjs'
import { SEATED } from './gait.mjs'

const base = new URL('../assets/cat-v2/', import.meta.url)
const overscan = 2560
const left = 256, top = 456
const request = async (path, signal) => {
  const res = await fetch(new URL(path, base), { redirect: 'error', signal })
  if (!res.ok) throw new Error('Missing cat asset')
  return res
}

// The first online boot precedes service worker verification. Pin the v2
// manifest here too, including hashes of same-size replacement textures.
async function verified(bytes, expected) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (Array.from(hash, b => b.toString(16).padStart(2,'0')).join('') !== expected) {
    throw new Error('Damaged cat asset')
  }
}

// Decode into a private set first. Do not show partial anatomy if a
// download fails, if one texture is corrupt, or if the set is out of date.
async function decode(part, signal) {
  const res = await request(part.file, signal)
  const blob = await res.blob()
  if (blob.type !== 'image/png') throw new Error('Invalid image type')
  const bytes = await blob.arrayBuffer()
  await verified(bytes, part.sha256)
  const hdr = new Uint8Array(bytes, 0, 26)
  if (hdr[0] !== 137 || hdr[1] !== 80 || hdr[2] !== 78 || hdr[3] !== 71 || hdr[25] !== 6) {
    throw new Error('Expected RGBA PNG')
  }
  const image = new Image()
  const url = URL.createObjectURL(blob)
  try {
    image.src = url
    await image.decode()
    return { id: part.id, image }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function loadCat() {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await request('manifest.json', controller.signal)
    const bytes = await res.arrayBuffer()
    await verified(bytes, MANIFEST_SHA256)
    const manifest = validateManifest(JSON.parse(new TextDecoder().decode(bytes)))
    const pending = manifest.parts.slice()
    const layers = []
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (pending.length) layers.push(await decode(pending.shift(), controller.signal))
    }))
    return createRenderer(mapLayers(manifest, layers))
  } finally {
    clearTimeout(timeout)
    controller.abort()
  }
}

// These are the existing tintable costume slots. Recolour the fabric
// only on equip, keeping the outline and pale stitches.
function tint(image, color) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const c = canvas.getContext('2d')
  c.drawImage(image, 0, 0)
  const pixels = c.getImageData(0, 0, canvas.width, canvas.height)
  const rgb = color.match(/[a-f\d]{2}/gi).map(h => parseInt(h, 16))
  const data = pixels.data
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 150 && data[i+1] < 175 && data[i+3]) data.set(rgb, i)
  }
  c.putImageData(pixels, 0, 0)
  return canvas
}

// Paint at the native texel scale. Aperture, lashes, marking edges and
// muzzle hairs all enter the same face texture before a single warp.
function texture(x,y,w,h) {
  const c = document.createElement('canvas')
  c.width = w/2
  c.height = h/2
  const ctx = c.getContext('2d')
  ctx.setTransform(.5, 0, 0, .5, -x/2, -y/2)
  return ctx
}

function rasterLayer(root, source) {
  return {root,source,raster:document.createElement('canvas').getContext('2d')}
}

function surface(root, rect, nodes) {
  const ctx = texture(rect.x,rect.y,rect.w,rect.h)
  const parts = nodes.filter(j => j.surface === root)
  const groups = []
  for (let i=0; i<parts.length;) {
    const j = parts[i]
    const count = j.aperture?.clip.length ?? 1
    const eye = j.aperture ? { ctx:texture(...j.bbox), parts:parts.slice(i,i+count) } : null
    groups.push({j,eye})
    i += count
  }
  const saved = parts.map(j => ({ j, m:new Float64Array(6), alpha:-1 }))
  return { ...rasterLayer(root,ctx.canvas), ctx, rect, groups, saved }
}

// Changes in source-space appearance are separate from deformation. In
// particular a blink must invalidate a texture even when the head is still.
// Bound tiny scale/rotation changes at the edges of each part, in 2K units.
function dirty(plane, dyed, mount) {
  if (dyed !== plane.dyed || !!mount !== !!plane.mount) return true
  if (mount && Math.hypot(plane.mount.x-mount.x,plane.mount.y-mount.y)>5) return true
  for (const {j,m,alpha} of plane.saved) {
    if (Math.abs(j.opacity-alpha)>.006 || (j.opacity>.002)!==(alpha>.002)) return true
    if (j.opacity<=.002) continue
    const a=j.paint
    const [x,y,w,h]=j.bbox
    const limit = j.aperture ? 0 : 1.25
    for (let i=0;i<2;i++) {
      const u=a[i]-m[i], v=a[i+2]-m[i+2]
      const center=u*(x+w/2)+v*(y+h/2)+(a[i+4]-m[i+4])
      if (Math.abs(center)+.5*(Math.abs(u)*w+Math.abs(v)*h)>limit) return true
    }
  }
  return false
}

function paintLayer(ctx, j, image = j.image) {
  ctx.save()
  ctx.transform(...j.paint)
  ctx.globalAlpha = j.opacity
  ctx.drawImage(image,...j.bbox)
  ctx.restore()
}

function paintEye(ctx, j, eye) {
  // Repeated source-over draws accumulate alpha on an antialiased clip.
  // Composite the moving iris, pupil and highlights on the white first,
  // then apply the moving aperture just once, at native resolution.
  eye.ctx.clearRect(...j.bbox)
  for (const layer of eye.parts) paintLayer(eye.ctx,layer)
  const [start,...curves] = j.aperture.path
  ctx.save()
  ctx.beginPath()
  ctx.transform(...j.paint)
  ctx.moveTo(...start)
  for (const c of curves) ctx.bezierCurveTo(...c)
  ctx.closePath()
  ctx.restore()
  ctx.save()
  ctx.clip()
  ctx.drawImage(eye.ctx.canvas,...j.bbox)
  ctx.restore()
}

function paint(plane, dyed, mount) {
  const { ctx, rect, groups }=plane
  if (!dirty(plane,dyed,mount)) return
  plane.mesh = null
  plane.dyed = dyed
  plane.mount = mount
  for (const state of plane.saved) {
    state.m.set(state.j.paint)
    state.alpha = state.j.opacity
  }
  ctx.clearRect(rect.x, rect.y, rect.w, rect.h)
  for (const { j,eye } of groups) {
    if (j.opacity <= .002) continue
    if (j.id === 'frontLegL' || j.id === 'frontLegR') {
      // The soft inside edge belongs to the fur behind the lifted leg,
      // and follows its pose before the shared chest warp.
      ctx.save()
      ctx.globalCompositeOperation = 'source-atop'
      ctx.transform(...j.paint)
      shade(ctx,j.id === 'frontLegL' ? 943 : 1103,1500,113,340,.18)
      ctx.restore()
    }
    if (eye) paintEye(ctx,j,eye)
    else paintLayer(ctx,j,j.id === 'costumeNeck' && dyed ? dyed : j.image)
  }
  // One application per fresh chest texture. Repeated draws into a cached
  // surface would continually darken the fur.
  if (mount) {
    ctx.globalCompositeOperation = 'source-atop'
    shade(ctx,mount.x,mount.y+16,295,115,.22)
    ctx.globalCompositeOperation = 'source-over'
  }
}

// One bounded raster per plane, in device pixels. Body and tail can blit
// at an integer offset. For eyelids even an integer shift can alter the
// last bit of the GPU's antialias coverage, so retain the exact origin.
function warp(ctx, plane) {
  const { raster:r,root:{mesh} } = plane
  const t = ctx.getTransform(), old = plane.transform
  if (plane.mesh !== mesh || old.a!==t.a || old.b!==t.b || old.c!==t.c || old.d!==t.d ||
      !Number.isInteger(t.e-old.e) || !Number.isInteger(t.f-old.f) ||
      (plane.rect===FACE && (t.e!==old.e || t.f!==old.f))) {
    let l=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity
    for (const p of mesh.vertices) {
      const x=t.a*p.x+t.c*p.y+t.e, y=t.b*p.x+t.d*p.y+t.f
      l=Math.min(l,x); top=Math.min(top,y)
      right=Math.max(right,x); bottom=Math.max(bottom,y)
    }
    // Keep the eye aperture on the same device grid as the final canvas.
    // A second origin changes the float rounding of subpixel lid edges.
    plane.left = plane.rect===FACE ? 0 : Math.floor(l)-2
    plane.top = plane.rect===FACE ? 0 : Math.floor(top)-2
    const w = Math.ceil((right-plane.left+2)/64)*64
    const h = Math.ceil((bottom-plane.top+2)/64)*64
    if (r.canvas.width < w) r.canvas.width=w
    if (r.canvas.height < h) r.canvas.height=h
    r.resetTransform()
    r.clearRect(0,0,r.canvas.width,r.canvas.height)
    r.setTransform(t.a,t.b,t.c,t.d,t.e-plane.left,t.f-plane.top)
    drawFFD(r,plane.source,mesh)
    plane.mesh = mesh
    plane.transform = t
  }
  ctx.resetTransform()
  ctx.drawImage(r.canvas,plane.left+(t.e-plane.transform.e),plane.top+(t.f-plane.transform.f))
}

function shade(ctx, x, y, rx, ry, alpha) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(rx,ry)
  ctx.globalAlpha = alpha
  const fade = ctx.createRadialGradient(0,0,0,0,0,1)
  fade.addColorStop(0,'#482334')
  fade.addColorStop(.5,'#512c287f')
  fade.addColorStop(1,'#63372600')
  ctx.fillStyle = fade
  ctx.fillRect(-1,-1,2,2)
  ctx.restore()
}

const paws = Object.entries(SEATED)

export function createRenderer(layers) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No 2D canvas')
  const { joints, pose, nodes } = createPartRig(layers)
  const face = surface(joints.head,FACE,nodes)
  const torso = surface(joints.body,TORSO,nodes)
  const tail = surface(joints.tailBase,TAIL,nodes)
  const stride = nodes.filter(j=>j.pose==='walk')
  const back = texture(...joints.walkBody.bbox)
  const spine = rasterLayer(joints.walkBody,back.canvas)
  const plume = rasterLayer(joints.walkTail,joints.walkTail.image)
  const shadows = [
    [joints.walkHindNearUpper,joints.walkHindNearUpper.pivot[0]+151],
    [joints.walkFrontNearUpper,joints.walkFrontNearUpper.pivot[0]-142]
  ]
  let scale = 1, dyed, lastTint, still, walking
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'cat-layers'
  canvas.dataset.parts = String(nodes.length)

  function resize(width) {
    const pixels = Math.ceil(Math.max(2, Math.min(3, devicePixelRatio)) * width * overscan / CANVAS)
    if (canvas.width === pixels && canvas.height === pixels) return
    canvas.width = canvas.height = pixels
    scale = pixels / overscan
    still = null
  }

  function apply(m) {
    ctx.setTransform(m[0]*scale, m[1]*scale, m[2]*scale, m[3]*scale,
      (m[4] + left)*scale, (m[5] + top)*scale)
  }

  function ground(gait) {
    const shadow = joints.shadow
    apply(shadow.matrix)
    ctx.globalAlpha = shadow.opacity
    ctx.drawImage(shadow.image, ...shadow.bbox)
    ctx.globalAlpha = 1
    ctx.setTransform(scale,0,0,scale,left*scale,top*scale)
    // The broad footprint stays on the rug. Each short contact follows
    // the projected sole and softens independently as a paw comes up.
    if (walking) {
      const k = CANVAS/gait.width
      for (const foot of gait.feet) {
        const lift = Math.min(1,foot.lift/(gait.run ? 15 : 10))
        shade(ctx, (foot.x-gait.x)*k, (foot.floor-gait.y)*k+1,
          145+lift*60, 34+lift*31, .63*(1-.94*lift))
      }
      return
    }
    for (const [id,[x,y]] of paws) {
      const foot = projectJoint(joints[id],x,y)
      const lift = Math.min(1,Math.max(0,(y-foot.y)/125))
      shade(ctx, foot.x, Math.max(y,foot.y)+2, 158+lift*35, 35+lift*22, .57*(1-lift))
    }
  }

  function paintBack(chin) {
    const body = joints.walkBody
    const mount = surfacePoint(body,chin)
    // Soft occlusion moves with the near legs. Compare against the last
    // painted shadow centres and endpoints (at most ~1 CSS px of lag).
    const marks = [mount?.x ?? -1,mount?.y ?? -1]
    for (const [leg,x] of shadows) for (const y of [848,1372]) {
      const pos=transform(leg.local,x,y)
      marks.push(pos.x,pos.y)
    }
    if (spine.marks && marks.every((v,i)=>Math.abs(v-spine.marks[i])<=7)) return
    spine.marks=marks
    spine.mesh=null
    back.clearRect(...body.bbox)
    back.drawImage(body.image,...body.bbox)
    back.globalCompositeOperation = 'source-atop'
    if (mount) shade(back,mount.x,mount.y+18,310,128,.30)
    // As the foreleg swings back, the underside of the chest becomes
    // visible. Soften the change in value from the bib to the elbow.
    const elbow = transform(joints.walkFrontNearUpper.local,...joints.walkFrontNearLower.pivot)
    shade(back,(1510+elbow.x)/2,1228,212,142,.26)
    for (const [leg,x] of shadows) {
      back.save()
      back.transform(...leg.local)
      shade(back,x,1110,156,262,.23)
      back.restore()
    }
    back.globalCompositeOperation = 'source-over'
  }

  function drawWalk(chin) {
    // Painter order from the v2 plate: tail, both far limbs, torso,
    // both near limbs, scarf. No seated paw or torso in this pass.
    paintBack(chin)
    for (const j of stride) {
      apply(j.matrix)
      if (j === spine.root) warp(ctx,spine)
      else if (j === plume.root) warp(ctx,plume)
      else ctx.drawImage(j.image,...j.bbox)
    }
    const scarf = joints.costumeNeck
    if (scarf.opacity) {
      apply(scarf.matrix)
      ctx.drawImage(dyed || scarf.image,...scarf.bbox)
    }
  }

  function drawSeated(chin) {
    paint(tail)
    // Restrict the occlusion shadow to the chest or equipped garment.
    paint(torso,dyed,surfacePoint(joints.body,chin))
    for (const plane of [tail,torso]) {
      apply(plane.root.matrix)
      warp(ctx,plane)
    }
  }

  function draw(p, costume) {
    const key = p.reduced ? [p.rest,p.sit,p.blink,p.jaw,p.blush,p.purr,p.ceiling,costume?.id,costume?.tint].join('/') : null
    if (key && key === still) return
    still = key
    pose(p, costume, scale)
    walking = !!p.gait?.walking
    if (costume?.tint !== lastTint) {
      lastTint = costume?.tint
      dyed = lastTint && /^#[\da-f]{6}$/i.test(lastTint) ? tint(joints.costumeNeck.image, lastTint) : null
    }
    const label = costume?.id || ''
    if (canvas.dataset.costume !== label) canvas.dataset.costume = label
    ctx.resetTransform()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ground(p.gait)
    const chin = projectJoint(joints.head,1005,878)
    if (walking) drawWalk(chin)
    else drawSeated(chin)
    paint(face)
    apply(joints.head.matrix)
    warp(ctx,face)
  }

  function landmarks(width) {
    const s = width / CANVAS
    function at(j,x,y) {
      const point = projectJoint(j,x,y)
      return { x:point.x*s, y:point.y*s }
    }
    return { eyes:at(joints.head,1002,581), nose:at(joints.nose,1004,727),
      ear:at(joints.earOuterR,1348,130), mouth:at(joints.muzzle,1005,806),
      facing:walking ? Math.sign(joints.walkBody.matrix[0]) : 0 }
  }
  function contours(rect, width) {
    const s = width / CANVAS
    const pet = canvas.parentElement.getBoundingClientRect()
    const ellipse = (joint, x, y, rx, ry) => {
      const center = projectJoint(joint,x,y)
      const right = projectJoint(joint,x+rx,y), bottom = projectJoint(joint,x,y+ry)
      return { x:pet.left-rect.left+center.x*s, y:pet.top-rect.top+center.y*s,
        rx:Math.hypot(right.x-center.x,right.y-center.y)*s+14,
        ry:Math.hypot(bottom.x-center.x,bottom.y-center.y)*s+14 }
    }
    const head = ellipse(joints.head,1004,525,448,407)
    if (!walking) return [head,ellipse(joints.body,1020,1370,450,600)]
    const body = ellipse(joints.walkBody,1110,988,570,333)
    const feet = stride.filter(j=>j.leg).map(j=>ellipse(j,j.pivot[0],j.pivot[1],124,210))
    return [head,body,...feet]
  }
  return { canvas, resize, draw, contours, landmarks }
}
