export const MAX_BACKUP_BYTES = 256 * 1024
export const FORMAT_VERSION = 1
const BACKUP_ID = 'mochi-pet-backup'
const BACKUP_VERSION = 1

export function cleanName(input) {
  return Array.from(input.trim()).slice(0, 16).join('').trim() || 'Mochi'
}

export function defaultPrefs(reduceMotion = false) {
  return { name: 'Mochi', profileId: 'calm', toyId: 'ball', introDone: false, reduceMotion }
}

function check(condition) {
  if (!condition) throw new Error('invalid-save')
}

function object(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function fields(v, names) {
  check(object(v) && Object.keys(v).length === names.length && names.every(k => Object.hasOwn(v, k)))
}

function integer(v, max = 1e15) {
  check(Number.isSafeInteger(v) && v >= 0 && v <= max)
}

function range(v, min, max) {
  check(Number.isFinite(v) && v >= min && v <= max)
}

// Compare to the projection built by the shared allowlist, including
// nested fields, without depending on object key order in a JSON file.
function same(a, b) {
  if (a === b) return true
  if (Array.isArray(b)) return Array.isArray(a) && a.length === b.length && b.every((v, i) => same(a[i], v))
  return object(a) && object(b) && Object.keys(a).length === Object.keys(b).length &&
    Object.keys(b).every(k => Object.hasOwn(a, k) && same(a[k], b[k]))
}

function decode(raw) {
  check(typeof raw === 'string' && raw.length <= MAX_BACKUP_BYTES &&
    new TextEncoder().encode(raw).length <= MAX_BACKUP_BYTES)
  return JSON.parse(raw)
}

function checkScore(score, limits) {
  check(score.recent.length <= 20 && score.processedIds.length <= 128)
  const ids = new Set()
  for (const entry of score.recent) {
    // Only visible effects enter recent. A burst of visual-only events
    // can evict an ID from processedIds while its history row is retained.
    check(entry.id && !ids.has(entry.id))
    ids.add(entry.id)
    integer(entry.at)
    for (const [key, delta] of Object.entries(entry.deltas)) {
      check(['points', 'health', 'hunger', 'energy', 'affection'].includes(key))
      if (key === 'points') integer(delta, 4)
      else range(delta, -100, 100)
    }
  }
  for (const id of score.processedIds) check(id && id.length <= 160)
  for (const value of Object.values(limits.lastAt)) integer(value)
  for (const h of limits.talkHashes) integer(h.at)
  integer(limits.lastWallAt)
  integer(limits.resetAt)
  check(limits.resetAt <= limits.lastWallAt)
  check(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(limits.dayKey))
}

export function createSaveFormat({ items, brain, rules, scene }) {
  function validateRecord(input) {
    fields(input, ['app', 'formatVersion', 'saveSeq', 'savedAt', 'store', 'prefs'])
    check(input.app === 'pet' && input.formatVersion === FORMAT_VERSION)
    integer(input.saveSeq)
    integer(input.savedAt)
    const { store, prefs } = input
    check(store?.schemaVersion === 2 && store.experience?.version === 1)
    const exp = store.experience
    check(exp.scene?.version === 1 && exp.presentation?.companionId === 'cat')
    integer(exp.pet?.lastFedAt)
    integer(exp.limits?.lastWallAt)
    // A sanitizer alone would silently "repair" a corrupt import. Insist
    // that its output matches every field, before clearing the preview flag.
    const projected = rules.sanitize('pet', rules.copy(store), exp.limits.lastWallAt)
    check(same(store, projected))
    const validScene = scene.validate('pet', exp.scene, id => rules.owns('pet', projected, id))
    check(same(exp.scene, validScene))
    checkScore(exp.score, exp.limits)
    projected.demoUnlock = false
    fields(prefs, ['name', 'profileId', 'toyId', 'introDone', 'reduceMotion'])
    check(typeof prefs.name === 'string' && prefs.name === cleanName(prefs.name))
    check(typeof prefs.introDone === 'boolean' && typeof prefs.reduceMotion === 'boolean')
    check(brain.PET_PROFILE_IDS.includes(prefs.profileId))
    check(items.byId(prefs.toyId, 'pet')?.kind === 'toy')
    const profileId = rules.owns('pet', projected, prefs.profileId) ? prefs.profileId : 'calm'
    const toyId = rules.owns('pet', projected, prefs.toyId) ? prefs.toyId : 'ball'
    return { app: 'pet', formatVersion: FORMAT_VERSION, saveSeq: input.saveSeq, savedAt: input.savedAt,
      store: projected, prefs: { ...prefs, profileId, toyId } }
  }

  function makeBackup(record, exportedAt) {
    integer(exportedAt)
    const raw = JSON.stringify({ id: BACKUP_ID, backupVersion: BACKUP_VERSION, exportedAt,
      record: validateRecord(record) })
    check(new TextEncoder().encode(raw).length <= MAX_BACKUP_BYTES)
    return raw
  }

  function readBackup(raw) {
    const b = decode(raw)
    fields(b, ['id', 'backupVersion', 'exportedAt', 'record'])
    check(b.id === BACKUP_ID && b.backupVersion === BACKUP_VERSION)
    integer(b.exportedAt)
    return validateRecord(b.record)
  }

  return { validateRecord, readRecord: raw => validateRecord(decode(raw)), readBackup, makeBackup }
}
