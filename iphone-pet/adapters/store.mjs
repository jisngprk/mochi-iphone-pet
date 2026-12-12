import { createSaveFormat, defaultPrefs, FORMAT_VERSION } from '../core/save-format.mjs'

const failure = code => ({ ok: false, code, deltas: {} })

export function openPetStore(legacy, channel, { now, lang, reduceMotion }) {
  const { storeKit, rules } = legacy
  const format = createSaveFormat(legacy)
  const raw = channel.read()
  // The shared loader intentionally treats broken JSON as a new install.
  // Check the entire outer record before letting the loader see any of it.
  let current = raw === null ? null : format.readRecord(raw)
  let prefs = current?.prefs ?? defaultPrefs(reduceMotion)
  let pending = null
  let store
  const listeners = new Set()

  function write(next, nextPrefs, seq = current?.saveSeq ?? 0) {
    const record = format.validateRecord({
      app: 'pet', formatVersion: FORMAT_VERSION, savedAt: now(),
      saveSeq: seq + 1, store: next, prefs: nextPrefs
    })
    channel.write(JSON.stringify(record))
    current = record
    prefs = record.prefs
  }

  const writer = {
    getItem: () => current ? JSON.stringify(current.store) : null,
    setItem(key, body) {
      if (!key.endsWith('-probe')) write(JSON.parse(body), pending || prefs)
    },
    removeItem() {} // No persistent probe to remove.
  }

  function initialize() {
    // Session-only stores skip _load, so read an imported memory snapshot
    // through the same virtual writer before switching off persistence.
    store = new storeKit.Store('pet', {
      writer, now, readOnly: channel.readOnly, sessionOnly: channel.sessionOnly && !current
    })
    store.sessionOnly = channel.sessionOnly
    if (current && !store.state.experience) throw new Error('load-failed')
    store.subscribe(result => {
      if (channel.sessionOnly) write(store.state, pending || prefs)
      for (const fn of listeners) fn(result)
    })
    const init = store.initializeExperience({ lang })
    if (!init.ok) throw new Error('initialization-failed')
  }
  initialize()

  function transact(change, patch) {
    if (store.readOnly || pending) return failure('busy')
    pending = { ...prefs, ...patch }
    try { return change() }
    finally { pending = null }
  }

  function preview(event) {
    // The public preview API accepts a snapshot. Include revision-bound
    // drift just as commitInteraction does, without writing it separately.
    const state = store.state
    const d = store.pendingDrift
    const experience = d?.baseRevision === state.revision
      ? { ...state.experience, pet: d.model, activeSec: d.activeSec }
      : state.experience
    return rules.previewInteraction('pet', { ...state, experience }, event, now())
  }

  function restore(candidate, expectedSeq) {
    if (store.readOnly || pending || (current?.saveSeq ?? 0) !== expectedSeq) return failure('save-changed')
    let record
    try { record = format.validateRecord(candidate) }
    catch { return failure('invalid-save') }
    try { write(record.store, record.prefs, Math.max(expectedSeq, record.saveSeq)) }
    catch { return failure('storage-failed') }
    initialize()
    const result = { ok: true, code: 'restored', deltas: {} }
    for (const fn of listeners) fn(result)
    return result
  }

  return {
    get prefs() { return prefs },
    get state() { return store.state },
    get seq() { return current?.saveSeq ?? 0 },
    get readOnly() { return store.readOnly },
    get sessionOnly() { return store.sessionOnly },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    owns: id => store.ownsItem(id),
    price: id => store.priceOf(id),
    stage: (pet, seconds, revision) => store.stageDrift(pet, seconds, revision),
    flush: () => store.flushDrift(),
    update: (patch, presentation = {}) => transact(() => store.updatePresentation(presentation), patch),
    interact(event, patch) {
      return transact(() => {
        const r = preview(event)
        return r.ok ? store.commitInteraction(event) : r
      }, patch)
    },
    grant: id => transact(() => store.demoGrant(id) ? store.lastResult : failure(store.lastResult?.code || 'storage-failed')),
    reset: () => transact(() => store.demoReset(), { toyId: 'ball', profileId: 'calm' }),
    export(lastSaved = false) {
      if (!current || (!lastSaved && !store.flushDrift().ok)) throw new Error('storage-failed')
      return format.makeBackup(current, now())
    },
    readBackup: format.readBackup,
    restore,
    release() { store.readOnly = true; channel.release() }
  }
}
