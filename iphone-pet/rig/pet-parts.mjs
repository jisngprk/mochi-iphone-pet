// v2 uses 2K, untrimmed, top-left coordinates. L/R are screen sides.
// The hash also protects the dense registration map and the exact ink paths.
export const CANVAS = 2048
export const MANIFEST_SHA256 = 'a5314b78e08f89bec7f5b42817d1bf55ba40fab480d77a9af8cd4d24c457fbb7'
const plates = ['master', 'walk', 'head-base', 'seated-body', 'walk-body', 'expression']
const sides = ['L', 'R']
const eye = ['sclera', 'iris', 'pupil', 'glint', 'reflection']
const order = []
function add(id, parent, group, source, pose = 'both') {
  order.push({ id, parent, group, sources:source.split(' '), pose,
    neutral: !/^(costume|brow|blush|closed|mouthOpen|tongue|shadow)/.test(id) })
}

// Painter order and bone order differ. In particular, both tails are behind
// their parents. Load both poses atomically, including all walking limbs.
add('shadow', null, 'body', 'local')
const seated = (id, parent, group = 'body', source = 'master') => add(id, parent, group, source, 'seated')
seated('tailBase', 'haunchR', 'limbs')
seated('tailMid', 'tailBase', 'limbs')
seated('tailTip', 'tailMid', 'limbs')
seated('tailCream', 'tailTip', 'limbs')
for (const s of sides) {
  seated('haunch'+s, 'body')
  seated('hindPaw'+s, 'haunch'+s)
}
seated('body', null, 'body', 'master seated-body')
seated('belly', 'body', 'body', 'master seated-body')
seated('neck', 'body')
for (const s of sides) {
  seated('frontLeg'+s, 'body', 'limbs')
  seated('frontPaw'+s, 'frontLeg'+s, 'limbs')
}
seated('chest', 'body')
seated('costumeBody', 'body', 'body', 'local')
add('walkTail', 'walkBody', 'limbs', 'walk', 'walk')
const legs = []
for (const depth of ['Far', 'Near']) {
  if (depth === 'Near') add('walkBody', null, 'body', 'walk walk-body', 'walk')
  for (const kind of ['Hind', 'Front']) {
    const leg = 'walk'+kind+depth
    legs.push(leg)
    add(leg+'Upper', 'walkBody', 'limbs', 'walk', 'walk')
    add(leg+'Lower', leg+'Upper', 'limbs', 'walk', 'walk')
    add(leg+'Paw', leg+'Lower', 'limbs', 'walk', 'walk')
  }
}
add('costumeNeck', 'body', 'body', 'local')
add('head', null, 'head', 'head-base master')
for (const id of ['cheekL','cheekR','tuft']) add(id, 'head', 'head', 'head-base master')
for (const id of ['stripeL','stripeM','stripeR']) add(id, 'head', 'head', 'master head-base')
add('muzzle', 'head', 'head', 'head-base')
for (const s of sides) {
  add('earOuter'+s, 'head', 'limbs', 'master')
  for (const id of ['earInner','earTuft']) add(id+s, 'earOuter'+s, 'limbs', 'master')
}
for (const s of sides) add('blush'+s, 'head', 'expression', 'master')
for (const s of sides) {
  for (const [i,id] of eye.entries()) add(id+s, i < 2 ? 'head' : 'iris'+s, 'expression', 'master')
  for (const id of ['lowerLid','upperLid']) add(id+s, 'head', 'expression', 'master')
  for (const id of ['closed','brow']) add(id+s, 'head', 'expression', 'expression')
}
for (const id of ['nose','mouthClosed','mouthOpen','tongue','whiskersL','whiskersR']) {
  add(id, id === 'tongue' ? 'mouthOpen' : 'muzzle', 'expression',
    id === 'mouthOpen' || id === 'tongue' ? 'expression' : 'master')
}
add('costumeHead', 'head', 'head', 'local')

export const PART_IDS = Object.freeze(order.map(p => p.id))
const tuple = (v, size) => Array.isArray(v) && v.length === size && v.every(Number.isFinite)
const same = (a,b) => Array.isArray(a) && a.length === b.length && b.every((v,i) => v === a[i])
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const point = v => tuple(v,2) && v.every(n => n >= 0 && n <= CANVAS)

export function validateManifest(manifest) {
  function check(ok, detail) {
    if (!ok) throw new Error('Invalid cat manifest · ' + detail)
  }
  check(manifest?.version === 2 && manifest.kind === 'cat', 'format')
  check(same(manifest.canvas, [CANVAS,CANVAS]) && manifest.textureScale === .5, 'canvas')
  check(plates.every(name => digest(manifest.plates?.[name])) &&
    Object.keys(manifest.plates).length === plates.length, 'plates')
  const parts = manifest.parts
  check(Array.isArray(parts) && parts.length === order.length, 'count')
  const index = new Map()
  for (const [z, part] of parts.entries()) {
    const spec = order[z]
    check(part && part.id === spec.id && !index.has(part.id), 'ID at ' + z)
    const { id, bbox, pivot, file } = part
    check(part.z === z && file === 'parts/' + id + '.png' && digest(part.sha256), 'order or file ' + id)
    check(part.group === spec.group && part.source === spec.sources[0] &&
      same(part.sources, spec.sources), 'provenance ' + id)
    check(part.parent === spec.parent && part.pose === spec.pose && part.neutral === spec.neutral,
      'attachment ' + id)
    check(tuple(bbox,4) && bbox.every(n => Number.isInteger(n) && n >= 0 && n % 2 === 0), 'bbox ' + id)
    const [x,y,w,h] = bbox
    check(w > 0 && h > 0 && x+w <= CANVAS && y+h <= CANVAS, 'extent ' + id)
    check(point(pivot) && pivot[0] >= x && pivot[0] <= x+w && pivot[1] >= y && pivot[1] <= y+h, 'pivot ' + id)
    index.set(id, part)
  }
  for (const s of sides) {
    const { path, clip } = manifest.eyes?.[s] || {}
    const [x,y,w,h] = index.get('sclera'+s).bbox
    check(same(clip, eye.map(id => id+s)) && Array.isArray(path) && path.length === 4 &&
      path.every((row,i) => tuple(row, i ? 6 : 2) &&
        row.every((n,k) => k%2 ? n >= y && n <= y+h : n >= x && n <= x+w)) &&
      same(path[3].slice(-2),path[0]), 'aperture ' + s)
  }
  const { seated, walk } = manifest.poses || {}
  check(seated?.root === 'body' && seated.head === 'head' && same(seated.anchor,index.get('head').pivot), 'seated')
  check(walk?.root === 'walkBody' && walk.head === 'head' && walk.facing === 'right' &&
    same(walk.anchor,[1556,770]) && walk.parentOverride?.costumeNeck === 'walkBody' &&
    walk.headRegistration?.model === 'thin-plate-spline' &&
    same(walk.headRegistration.anchorFront,[794,717]), 'walk')
  for (const key of legs) {
    const leg = walk.legs?.[key]
    const ids = ['Upper','Lower','Paw'].map(name => key+name)
    check(same(leg?.parts,ids) && ids.every((id,i) => same(leg.pivots?.[i],index.get(id).pivot)) &&
      point(leg.toeBase) && point(leg.sole), key)
  }
  return manifest
}

// Return a complete, painter-ordered set only after the last decode passes.
// Attach the aperture to the first of the five clipped eye textures.
export function mapLayers(manifest, layers) {
  const { parts, textureScale, eyes } = validateManifest(manifest)
  if (!Array.isArray(layers) || layers.length !== parts.length) throw new Error('Incomplete cat')
  const byId = new Map(layers.map(layer => [layer.id, layer]))
  return parts.map(part => {
    const layer = byId.get(part.id)
    const [, , w, h] = part.bbox
    if (!layer?.image || (layer.image.naturalWidth ?? layer.image.width) !== w * textureScale ||
        (layer.image.naturalHeight ?? layer.image.height) !== h * textureScale) {
      throw new Error('Missing or misaligned ' + part.id)
    }
    const aperture = part.id.startsWith('sclera') ? eyes[part.id.at(-1)] : null
    const leg = part.pose === 'walk' && part.id.endsWith('Paw')
      ? manifest.poses.walk.legs[part.id.slice(0,-3)] : null
    return { ...part, image: layer.image, aperture, leg }
  })
}
