// Order is the painter's order. Pivots and bounds are always in the
// uncropped 2K reference, never relative to a trimmed PNG. L = screen left.
export const CANVAS = 2048
export const PART_IDS = Object.freeze([
  'shadow', 'tailBase', 'tailMid', 'tailTip', 'tailCream',
  'haunchL', 'hindPawL', 'haunchR', 'hindPawR', 'body', 'belly', 'neck',
  'frontLegL', 'frontPawL', 'frontLegR', 'frontPawR', 'chest', 'costumeBody', 'costumeNeck',
  ...['L', 'R'].flatMap(s => ['earOuter', 'earInner', 'earTuft'].map(id => id + s)),
  'head', 'cheekL', 'cheekR', 'stripeL', 'stripeM', 'stripeR', 'tuft', 'muzzle', 'blushL', 'blushR',
  ...['L', 'R'].flatMap(s => ['sclera', 'iris', 'pupil', 'glint', 'reflection',
    'lowerLid', 'upperLid', 'closed', 'brow'].map(id => id + s)),
  'nose', 'mouthClosed', 'mouthOpen', 'tongue', 'whiskersL', 'whiskersR', 'costumeHead'
])
const groups = new Set(['head', 'body', 'limbs', 'expression'])
const tuple = (v, size) => Array.isArray(v) && v.length === size && v.every(Number.isFinite)

export function validateManifest(manifest) {
  function check(ok, detail) {
    if (!ok) throw new Error('Invalid cat manifest · ' + detail)
  }
  check(manifest?.version === 1 && manifest.kind === 'cat', 'format')
  check(tuple(manifest.canvas, 2) && manifest.canvas.every(n => n === CANVAS) &&
        manifest.textureScale === .5, 'canvas')
  const parts = manifest.parts
  check(Array.isArray(parts) && parts.length === PART_IDS.length, 'count')
  const index = new Map()
  for (const [z, part] of parts.entries()) {
    check(part && part.id === PART_IDS[z] && !index.has(part.id), 'ID at ' + z)
    const { id, bbox, pivot, file, group, source } = part
    check(part.z === z && file === 'parts/' + id + '.png', 'order or file ' + id)
    check(groups.has(group) && [group, 'master', 'local'].includes(source), 'group ' + id)
    check(tuple(bbox, 4) && bbox.every(n => Number.isInteger(n) && n >= 0 && n % 2 === 0), 'bbox ' + id)
    const [x, y, w, h] = bbox
    check(w > 0 && h > 0 && x + w <= CANVAS && y + h <= CANVAS, 'extent ' + id)
    check(tuple(pivot, 2) && pivot[0] >= x && pivot[0] <= x + w &&
      pivot[1] >= y && pivot[1] <= y + h, 'pivot ' + id)
    index.set(id, part)
  }
  for (const part of parts) {
    // Some parents (notably the head over the ears) draw AFTER children.
    const seen = new Set([part.id])
    let parent = part.parent
    while (parent !== null) {
      check(index.has(parent) && !seen.has(parent), 'parent ' + part.id)
      seen.add(parent)
      parent = index.get(parent).parent
    }
  }
  return manifest
}

// Validate *all* replacements before exposing any to the renderer. A bad
// last asset must leave the previous complete drawing untouched.
export function mapLayers(manifest, layers) {
  const { parts, textureScale } = validateManifest(manifest)
  if (!Array.isArray(layers) || layers.length !== parts.length) throw new Error('Incomplete cat')
  const byId = new Map(layers.map(layer => [layer.id, layer]))
  return parts.map(part => {
    const layer = byId.get(part.id)
    const [, , w, h] = part.bbox
    if (!layer?.image || (layer.image.naturalWidth ?? layer.image.width) !== w * textureScale ||
        (layer.image.naturalHeight ?? layer.image.height) !== h * textureScale) {
      throw new Error('Missing or misaligned ' + part.id)
    }
    return { ...part, image: layer.image }
  })
}
