import { canShare, download, jsonFile, readBackupFile, shareFile } from '../platform/web/files.mjs'
import { standalone } from '../platform/web/pwa.mjs'
import { createShop } from './shop.mjs'

const $ = id => document.getElementById(id)

export function createSheets({ legacy, copy, db, session, view, commerce, stats, onOpen, onClose, pwa }) {
  const { t } = copy
  const dialog = $('sheet')
  let current, opener, previous, draft, fileSeq = 0, composing = false
  let network = { offline: 'checking' }
  const message = text => {
    $('sheet-message').hidden = !text
    $('sheet-message').textContent = text
  }

  function changed(reset = false) {
    if (reset) view.reset()
    view.drawStatus()
  }

  const shop = createShop({ copy, db, commerce, art: legacy.art, changed, message })
  const onlineLabel = () => t(network.offline)

  function statusPage() {
    const exp = db.state.experience
    const name = db.prefs.name
    const toy = copy.label(legacy.items.byId(db.prefs.toyId, 'pet'))
    $('status-name').textContent = name + ' · ' + t(session.status.id)
    $('observation').textContent = t('obs-' + session.status.id, { toy })
    $('points').textContent = t('moments') + ' · ' + exp.score.points
    const history = $('history')
    history.replaceChildren()
    for (const event of exp.score.recent.slice(0, 8)) {
      const row = document.createElement('li')
      const when = new Date(event.at).toLocaleTimeString(copy.lang, { hour: '2-digit', minute: '2-digit' })
      const item = copy.label(legacy.rules.definition('pet', event.itemId))
      row.textContent = [when, t(event.type), item].filter(Boolean).join(' · ')
      const delta = copy.delta(event.deltas)
      if (delta) {
        const note = document.createElement('small')
        note.textContent = delta
        row.append(note)
      }
      history.append(row)
    }
    if (!history.children.length) history.textContent = t('noMoments')
    clock()
  }

  function clock() {
    if (current !== 'status') return
    const wait = Math.ceil(session.mealLeft / 60000)
    const text = wait ? t('wait', { m: wait }) : t('available')
    if ($('next-meal').textContent !== text) $('next-meal').textContent = text
  }

  function settings() {
    const select = $('personality')
    select.replaceChildren()
    for (const key of legacy.brain.PET_PROFILE_IDS) {
      if (!db.owns(key)) continue
      const p = legacy.brain.getPetProfile(key)
      select.add(new Option(copy.lang === 'ja' ? p.nameJa : p.nameEn, key))
    }
    select.value = db.prefs.profileId
    $('language').value = copy.lang
    $('reduce').checked = db.prefs.reduceMotion
    $('release').textContent = 'Mochi · ' + document.documentElement.dataset.release
    for (const c of document.querySelectorAll('[data-page=more] input, [data-page=more] select, #rename button')) {
      c.disabled = db.readOnly
    }
  }

  function availability() {
    $('availability').textContent = onlineLabel()
    $('offline-note').textContent = t(network.offline === 'ready' ? 'readyNote' : 'offlineError')
    $('retry-offline').hidden = network.offline === 'ready'
    $('home-help').hidden = standalone()
    $('install-update').hidden = !network.update
    $('install-update').disabled = !!network.updating
  }

  function resetFile() {
    fileSeq++
    draft = null
    $('file').value = ''
    $('preview').hidden = true
  }

  function display(page, from) {
    const section = document.querySelector('[data-page="' + page + '"]')
    if (!section) return
    resetFile()
    current = page
    previous = from
    $('back').hidden = !from
    message('')
    $('heading').textContent = t(page === 'install' ? 'offline' : page)
    for (const item of document.querySelectorAll('[data-page]')) item.hidden = item !== section
    if (page === 'status') statusPage()
    if (page === 'shop') shop.render()
    if (page === 'more') {
      $('pet-name').value = db.prefs.name
      settings()
      if (db.readOnly || db.sessionOnly) message(t(db.readOnly ? 'readOnly' : 'temporary'))
    }
    if (page === 'controls') for (const btn of document.querySelectorAll('[data-move]')) btn.disabled = db.readOnly
    if (page === 'backup') {
      if (!session.flush()) message(t('saveFailed'))
      $('import').disabled = db.readOnly
      $('share').hidden = !canShare(jsonFile('{}'))
    }
    if (page === 'install') availability()
    if (page === 'diagnostics') {
      $('report').textContent = stats.report()
      $('measure').textContent = t(stats.running ? 'measureStop' : 'measureStart')
    }
    $('scroll').scrollTop = 0
  }

  function open(page, trigger) {
    if (network.updating) return
    if (dialog.open) {
      const from = current
      display(page, from)
    } else {
      opener = trigger
      onOpen()
      display(page)
      dialog.showModal()
      document.documentElement.classList.add('in-sheet')
    }
    $('close').focus({ preventScroll: true })
  }

  function dismiss() {
    if (composing) return
    resetFile()
    dialog.close()
    current = null
    document.documentElement.classList.remove('in-sheet')
    opener?.focus({ preventScroll: true })
    onClose()
  }
  $('close').onclick = dismiss
  $('back').onclick = () => {
    display(previous)
    $('close').focus({ preventScroll: true })
  }
  dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss() })
  dialog.addEventListener('click', e => { if (e.target === dialog) dismiss() })
  dialog.addEventListener('compositionstart', () => { composing = true })
  dialog.addEventListener('compositionend', () => { composing = false })
  $('status').onclick = () => open('status', $('status'))
  $('more').onclick = () => open('more', $('more'))
  for (const el of document.querySelectorAll('[data-go]')) el.onclick = () => open(el.dataset.go, el)
  for (const el of document.querySelectorAll('[data-move]')) el.onclick = () => {
    dismiss()
    session.act('move', Number(el.dataset.move))
  }

  $('rename').onsubmit = e => {
    e.preventDefault()
    if (composing) return
    const r = session.preferences({ name: $('pet-name').value })
    if (r.ok) {
      $('pet-name').value = db.prefs.name
      $('pet-name').blur()
      changed()
    }
    message(t(r.ok ? 'saved' : 'saveFailed'))
  }
  $('pet-name').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.isComposing || composing)) e.preventDefault()
  })
  function preferenceResult(r) {
    message(r.ok ? copy.delta(r.deltas) : t('saveFailed'))
    applyLanguage()
    settings()
  }
  $('language').onchange = e => preferenceResult(session.preferences({}, { lang: e.target.value }))
  $('personality').onchange = e => preferenceResult(commerce.select(e.target.value))
  $('reduce').onchange = e => preferenceResult(session.preferences({ reduceMotion: e.target.checked }))

  function exportBackup(share) {
    let file
    try { file = jsonFile(db.export()) }
    catch {
      // A full disk must not trap the previous successful snapshot.
      try { file = jsonFile(db.export(true)); message(t('lastSaved')) }
      catch { message(t('saveFailed')); return }
    }
    if (!share) download(file)
    else shareFile(file).then(ok => { if (!ok && current === 'backup') message(t('shareFailed')) })
  }
  $('export').onclick = () => exportBackup(false)
  $('share').onclick = () => exportBackup(true)
  $('import').onclick = () => { resetFile(); message(''); $('file').click() }
  $('file').onchange = async () => {
    const file = $('file').files[0]
    if (!file) return
    const request = ++fileSeq
    const seq = db.seq
    try {
      const raw = await readBackupFile(file)
      if (fileSeq !== request) return
      const candidate = db.readBackup(raw)
      draft = { candidate, seq }
      const saved = new Date(candidate.savedAt).toLocaleString(copy.lang)
      const n = Object.values(candidate.store.snacks).reduce((a, b) => a + b, 0)
      $('preview-info').textContent = [candidate.prefs.name, saved, t('moments') + ' ' +
        candidate.store.experience.score.points, t('snacks') + ' ' + n].join(' · ')
      $('preview').hidden = false
      $('cancel-import').focus()
    } catch {
      if (fileSeq !== request) return
      resetFile()
      message(t('invalid'))
    }
  }
  $('cancel-import').onclick = () => { resetFile(); $('import').focus() }
  $('restore').onclick = () => {
    if (!draft) return
    const r = db.restore(draft.candidate, draft.seq)
    resetFile()
    if (r.ok) {
      session.configure(true)
      applyLanguage()
      changed(true)
      message(t('restored'))
    } else message(t(r.code === 'save-changed' ? 'changed' : 'saveFailed'))
    $('import').focus()
  }

  $('measure').onclick = () => {
    stats.toggle()
    if (stats.running) dismiss()
    else display('diagnostics', previous)
  }
  $('retry-offline').onclick = () => pwa.refresh()
  $('install-update').onclick = () => { dismiss(); pwa.accept() }
  $('later').onclick = () => pwa.later()
  $('apply-update').onclick = () => pwa.accept()
  $('dismiss-install').onclick = () => { $('install-tip').hidden = true }
  $('warning').onclick = () => {
    if (db.readOnly) location.reload()
    else open('backup', $('warning'))
  }

  function networkState(state) {
    network = state
    $('offline').dataset.state = state.offline
    $('offline').querySelector('span').textContent = onlineLabel()
    $('update').hidden = !state.update || state.later
    $('update-text').textContent = t(state.updating ? 'updating' : state.error === 'otherTab' ? 'closeOthers' : state.error || 'update')
    $('later').disabled = $('apply-update').disabled = !!state.updating
    if (state.error && current === 'install') message(t(state.error))
    if (current === 'install') availability()
  }

  function applyLanguage() {
    copy.apply(db.state.experience.presentation.lang)
    $('warning').hidden = !(db.readOnly || db.sessionOnly)
    $('warning').textContent = t(db.readOnly ? 'readOnly' : 'temporary')
    if (current) $('heading').textContent = t(current === 'install' ? 'offline' : current)
    networkState(network)
    changed()
  }

  return {
    open, applyLanguage, networkState, clock,
    firstPlay() { if (!standalone()) $('install-tip').hidden = false },
    get active() { return dialog.open },
    get updating() { return !!network.updating }
  }
}
