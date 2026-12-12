export const SAVE_KEY = 'mochi.iphone.pet.save'

// The Store probe never touches a desktop key, even transiently. The first
// real write is the initialization of a new save or a committed transaction.
export async function openStorage() {
  let locks, storage
  try {
    locks = navigator.locks
    storage = window.localStorage
  } catch { return memoryChannel() }
  if (!locks?.request || !storage) return memoryChannel()

  let release
  const acquired = await new Promise((resolve, reject) => {
    locks.request(SAVE_KEY, { mode: 'exclusive', ifAvailable: true }, lock => {
      if (!lock) return resolve(false)
      return new Promise(done => { release = done; resolve(true) })
    }).catch(reject)
  }).catch(() => null) // Both synchronous denial and a rejected request.
  if (acquired === null) return memoryChannel()
  let raw
  try { raw = storage.getItem(SAVE_KEY) }
  catch { release?.(); return memoryChannel() }

  return {
    readOnly: !acquired, sessionOnly: false,
    read: () => raw,
    write(value) {
      // Also guard against external site data changes while a sheet is open.
      if (!release || storage.getItem(SAVE_KEY) !== raw) throw new Error('save-changed')
      storage.setItem(SAVE_KEY, value)
      raw = value
    },
    release() { release?.(); release = null }
  }
}

function memoryChannel() {
  let raw = null
  return {
    readOnly: false, sessionOnly: true, read: () => raw,
    write(value) { raw = value },
    release() {}
  }
}
