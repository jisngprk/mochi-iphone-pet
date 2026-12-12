import { MAX_BACKUP_BYTES } from '../../core/save-format.mjs'

export async function readBackupFile(file) {
  if (!file || file.size < 1 || file.size > MAX_BACKUP_BYTES) throw new Error('invalid-size')
  return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
}

export function jsonFile(text, original = false) {
  const d = new Date()
  const z = n => String(n).padStart(2, '0')
  const stamp = d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes())
  return new File([text], 'mochi-' + (original ? 'original-' : '') + stamp + '.json', { type: 'application/json' })
}

export function download(file) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  // Safari consumes the object URL after dispatch, so keep it until the
  // browser has had a chance to begin a save.
  requestAnimationFrame(() => requestAnimationFrame(() => URL.revokeObjectURL(link.href)))
}

export function canShare(file) {
  try { return !!navigator.share && !!navigator.canShare?.({ files: [file] }) }
  catch { return false }
}

export async function shareFile(file) {
  if (!canShare(file)) return false
  try { await navigator.share({ files: [file] }); return true }
  catch (error) { return error.name === 'AbortError' }
}
