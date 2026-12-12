// The legacy SVG has its own DOM contract. Its animation handles and
// anatomical data attributes are independent of the raster asset inventory.
export const SVG_IDS = Object.freeze([
  'shadow','tail','tailCat','tailDog','tailRabbit','body','belly','mark1','mark2','mark3',
  'legFL','legFR','legBL','legBR','head','earCat','earDog','earRabbit','eyeL','eyeR',
  'pupilL','pupilR','nose','mouth','whiskers','blush','costumeHead','costumeNeck',
  'costumeBody','costumeHeadFill','costumeNeckFill','costumeBodyFill'
])
export const SVG_PARTS = Object.freeze([
  'shadow','tailBase','tailMid','tailTip','tailCream','body','belly','neck','chest',
  'stripeL','stripeM','stripeR','head','tuft','muzzle','nose','mouthClosed','mouthOpen',
  'tongue','costumeHead','costumeBody','costumeNeck',
  ...['L','R'].flatMap(s => ['haunch','hindPaw','frontLeg','frontPaw','earOuter',
    'earInner','earTuft','cheek','brow','sclera','iris','pupil','glint','reflection',
    'upperLid','lowerLid','closed','blush','whiskers'].map(id => id+s))
])

// Side view. Keep the 32 compatibility IDs for the older rig and use its
// colours, clothes and gait. Override combined ears, rigid tail and face.
export function bindFallback(svg) {
  const all = Array.from(svg.querySelectorAll('[data-part]'))
  const parts = new Map(all.map(el => [el.dataset.part, el]))
  if (all.length !== SVG_PARTS.length || SVG_PARTS.some(id => !parts.has(id))) throw new Error('invalid-art')
  const handles = Array.from(svg.querySelectorAll('[id]'))
  const ids = Object.fromEntries(handles.map(el => [el.id, el]))
  if (handles.length !== SVG_IDS.length || SVG_IDS.some(id => !ids[id])) throw new Error('invalid-art')
  const closed = svg.querySelector('[data-closed]')
  const transform = (id, value) => parts.get(id).setAttribute('transform', value)
  const turn = (id, angle) => transform(id, 'rotate(' + angle + ' ' + parts.get(id).dataset.pivot + ')')
  const shift = (id, x, y) => transform(id, 'translate(' + x + ' ' + y + ')')
  const fade = (el, value) => el.setAttribute('opacity', value)
  function draw(p) {
    const { earL = 0, earR = 0, rest = 0, blink = 0, lookX = 0, lookY = 0,
      tailBase = 0, tailMid = 0, tailTip = 0, jaw = 0, breath = 0, tilt = 0,
      pitch = 0, yaw = 0, chew = 0, bob = 0, step = 0, rear = 0 } = p
    ids.earCat.removeAttribute('transform')
    ids.mouth.removeAttribute('transform')
    turn('tailBase', -tailBase)
    turn('tailMid', tailBase - tailMid)
    turn('tailTip', tailMid - tailTip)
    turn('tailCream', (tailTip - tailMid) * .11)
    turn('earOuterL', earL)
    turn('earOuterR', earR)
    const scale = Math.max(.07, 1 - blink)
    const chest = 1 + breath * .023
    transform('body', 'translate(200 ' + (190+rest*17+bob*.15) + ') scale(1 ' + chest + ') translate(-200 -190)')
    transform('head', 'translate(' + yaw*.7 + ' ' + (pitch*.72+rest*20+chew*5+bob*.16-breath*2) +
      ') rotate(' + tilt + ' 300 150)')
    fade(ids.shadow, .28 + Math.min(0, bob) * .0007)
    fade(ids.blush, p.blush)
    fade(closed, +(blink >= .77))
    for (const side of ['L','R']) {
      const ear = side === 'L' ? earL : earR
      const sign = side === 'L' ? 1 : -1
      turn('earInner'+side, -.08*ear)
      turn('earTuft'+side, ((p['fluff'+side] || 0) - ear) * .5)
      turn('whiskers'+side, p['whiskers'+side] || 0)
      turn('brow'+side, sign * tilt)
      turn('frontPaw'+side, sign * step * 10)
      turn('hindPaw'+side, -sign * rear * 9)
      if (p.reduced) {
        turn('frontLeg'+side, rest * 41)
        turn('haunch'+side, rest * 41)
      }
      const eye = ids['eye'+side]
      fade(eye, +(blink < .77))
      eye.setAttribute('transform', 'translate(0 ' + (146*(1-scale)) + ') scale(1 ' + scale + ')')
      shift('iris'+side, lookX * 2.5, lookY * 1.3)
      shift('pupil'+side, lookX * .65, lookY * .4)
      shift('glint'+side, -lookX, -lookY*.4)
    }
    shift('chest', 0, -breath * 2)
    shift('belly', 0, breath * 2)
    turn('tuft', -tilt * .45)
    shift('muzzle', lookX * 1.8, pitch * .15)
    fade(parts.get('mouthClosed'), +(jaw < .24))
    fade(parts.get('mouthOpen'), +(jaw >= .24))
    transform('mouthOpen', 'translate(0 168) scale(1 ' + (.33+jaw*.78) + ') translate(0 -168)')
    shift('tongue', 0, chew)
  }
  return { svg, draw }
}
