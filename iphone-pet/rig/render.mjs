import { CANVAS, validateManifest, mapLayers } from './pet-parts.mjs'
import { createPartRig } from './partRig.mjs'

const base = new URL('../assets/cat/', import.meta.url)
const overscan = 2560
const left = 256, top = 456
const request = async (path, signal) => {
  const res = await fetch(new URL(path, base), { mode: 'same-origin', redirect: 'error', signal })
  if (!res.ok) throw new Error('Missing cat asset')
  return res
}

// Decode into a private set first. Do not show partial anatomy if a
// download fails, if one texture is corrupt, or if the set is out of date.
async function decode(part, signal) {
  const res = await request(part.file, signal)
  const blob = await res.blob()
  if (blob.type !== 'image/png') throw new Error('Invalid image type')
  const hdr = new Uint8Array(await blob.slice(0, 26).arrayBuffer())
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
    const manifest = validateManifest(await res.json())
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

// The two lid edges follow different paths. The cornea and glints
// underneath translate unscaled, even halfway through a long blink.
function aperture(ctx, side, b, opening) {
  const upper = 1 - b * .73, lower = 1 - b * .70
  const u = y => 771 + (y - 771) * upper + b * 33
  const l = y => 791 + (y - 791) * lower - b * 9
  // In the final part of a blink the lower edge meets the upper curve
  // in reverse order. The iris stays solid right up to the last sliver.
  const edge = (top, bottom) => top + (bottom - top) * opening
  if (side === 'R') ctx.transform(-1, 0, 0, 1, 2004, 0)
  ctx.beginPath()
  ctx.moveTo(564, u(769))
  ctx.bezierCurveTo(600, u(593), 858, u(574), 882, u(798))
  ctx.lineTo(882, edge(u(798), l(864)))
  ctx.bezierCurveTo(edge(858, 832), edge(u(574), l(960)), edge(600, 567),
    edge(u(593), l(981)), 564, edge(u(769), l(769)))
  ctx.closePath()
  ctx.clip()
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

export function createRenderer(layers) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No 2D canvas')
  const { joints, pose, nodes } = createPartRig(layers)
  let scale = 1, dyed, lastTint, still
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'cat-layers'
  canvas.dataset.parts = String(nodes.length)

  function resize(width) {
    // The extra space accommodates an entire jump and the ear swing at
    // maximum tilt. The button's visible size still follows the stage.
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
  function draw(p, costume) {
    // Identical reduced-motion poses cost no paint work.
    const key = p.reduced ? [p.rest, p.sit, p.blink, p.jaw, p.blush, costume?.id].join('/') : null
    if (key && key === still) return
    still = key
    pose(p, costume)
    if (costume?.tint !== lastTint) {
      lastTint = costume?.tint
      dyed = lastTint && /^#[\da-f]{6}$/i.test(lastTint) ? tint(joints.costumeNeck.image, lastTint) : null
    }
    const label = costume?.id || ''
    if (canvas.dataset.costume !== label) canvas.dataset.costume = label
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    for (const j of nodes) {
      const id = j.id
      if (id === 'scleraL' || id === 'scleraR') {
        const side = id.at(-1)
        ctx.save()
        apply(joints.head.matrix)
        aperture(ctx, side, p['blink'+side] ?? p.blink ?? 0, j.opening)
      }
      if (j.opacity > .002) {
        apply(j.matrix)
        ctx.globalAlpha = j.opacity
        const [x, y, w, h] = j.bbox
        ctx.drawImage(id === 'costumeNeck' && dyed ? dyed : j.image, x, y, w, h)
      }
      if (id === 'reflectionL' || id === 'reflectionR') ctx.restore()
    }
    ctx.globalAlpha = 1
  }

  function contours(rect, width) {
    const s = width / CANVAS
    const pet = canvas.parentElement.getBoundingClientRect()
    const ellipse = (joint, x, y, rx, ry) => {
      const [a, b, c, d, tx, ty] = joint.matrix
      return { x: pet.left - rect.left + (x*a + y*c + tx)*s,
        y: pet.top - rect.top + (x*b + y*d + ty)*s,
        rx: rx*s + 12, ry: ry*s + 12 }
    }
    return [ellipse(joints.head, 1012, 680, 680, 558), ellipse(joints.body, 1012, 1540, 470, 450)]
  }
  return { canvas, resize, draw, contours }
}
