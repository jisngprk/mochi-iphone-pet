const icons = {
  'bandana-red': '<path d="M6 10 21 17 36 10 21 35Z"/><path d="M12 16 21 21 29 16" fill="none" stroke="#fff5da"/>',
  'beanie-mint': '<path d="M6 27Q6 7 21 7T36 27"/><rect x="4" y="24" width="34" height="9" rx="4"/><circle cx="21" cy="7" r="5" fill="#fff9df"/>',
  'sweater-knit': '<path d="M14 6q7 8 14 0l11 12-6 5-3-3v15H12V20l-3 3-6-5Z"/><path d="M13 25h16m-16 5h16" fill="none" stroke="#fff5da"/>',
  'bowtie-navy': '<path d="M5 10 21 17 37 10V32L21 25 5 32Z"/><circle cx="21" cy="21" r="5" fill="#7185ad"/>',
  'scarf-sakura': '<path d="M19 17 30 16 35 35H24Z"/><rect x="4" y="10" width="34" height="14" rx="7"/><path d="M8 16h21" stroke="#fff5da"/>'
}

export function createShop({ copy, commerce, db, art, message, changed }) {
  const list = document.getElementById('products')
  const categories = document.querySelectorAll('[data-kind]')
  const reset = document.getElementById('reset'), confirm = document.getElementById('confirm-reset')
  let selected = 'costume'

  function picture(d) {
    if (d.kind === 'toy') return art.svg(d.artId)
    if (d.kind === 'personality') {
      const face = document.createElement('img')
      face.src = './icons/icon-192.png'
      face.width = face.height = 34
      face.alt = ''
      face.style.borderRadius = '50%'
      return face
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 42 42')
    svg.setAttribute('stroke', '#825437')
    svg.setAttribute('stroke-width', '2')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('fill', d.tint)
    svg.innerHTML = icons[d.id]
    return svg
  }

  function render(focusKey) {
    const { t } = copy
    for (const btn of categories) btn.setAttribute('aria-pressed', String(selected === btn.dataset.kind))
    reset.hidden = db.readOnly
    confirm.hidden = true
    list.replaceChildren()
    for (const { def, owned, price, selected: active } of commerce.list()) {
      if (def.kind !== selected) continue
      const row = document.createElement('li')
      row.dataset.sku = def.id
      const img = picture(def)
      img.setAttribute('aria-hidden', 'true')
      const title = document.createElement('span')
      const note = document.createElement('small')
      const name = copy.label(def)
      title.textContent = name
      note.textContent = !price ? t('free') : owned ? t('owned') :
        copy.lang === 'ja' ? '¥' + price.priceJpy : '$' + price.priceUsd.toFixed(2)
      title.append(note)
      const button = document.createElement('button')
      const outfit = selected === 'costume'
      button.textContent = t(!owned ? 'unlock' : active ? outfit ? 'remove' : 'using' : outfit ? 'equip' : 'use')
      button.classList.toggle('primary', owned && !active)
      button.setAttribute('aria-label', button.textContent + ' · ' + name)
      button.disabled = db.readOnly || (active && !outfit)
      button.addEventListener('click', () => {
        const r = owned ? commerce.select(def.id) : commerce.grant(def.id)
        if (!r.ok) return message(t('saveFailed'))
        changed()
        message(owned ? copy.delta(r.deltas) : t('unlocked'))
        render(def.id)
      })
      row.append(img, title, button)
      list.append(row)
      if (focusKey === def.id) {
        if (button.disabled) { row.tabIndex = -1; row.focus({ preventScroll: true }) }
        else button.focus({ preventScroll: true })
      }
    }
  }
  for (const btn of categories) btn.addEventListener('click', () => {
    selected = btn.dataset.kind
    message('')
    render()
  })
  reset.onclick = () => {
    reset.hidden = true
    confirm.hidden = false
    document.getElementById('keep').focus()
  }
  document.getElementById('keep').onclick = () => { render(); reset.focus() }
  document.getElementById('erase').onclick = () => {
    const r = commerce.reset()
    if (r.ok) { changed(true); render(); reset.focus() }
    message(copy.t(r.ok ? 'resetDone' : 'saveFailed'))
  }
  return { render }
}
