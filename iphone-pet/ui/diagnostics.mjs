// In-memory measurements only. Keep a fixed sample window even if the
// user forgets to stop recording.
const sampleLimit = 7200
function p95(data) {
  if (!data.length) return '–'
  const sorted = data.slice().sort((a, b) => a - b)
  return sorted[Math.ceil(.95 * sorted.length) - 1].toFixed(1)
}

export function diagnostics(copy, release) {
  let running = false, loadTime, pending, samples
  const clear = () => { samples = { active: [], idle: [], delay: [] }; pending = null }
  clear()
  function add(key, value) {
    const values = samples[key]
    if (values.length < sampleLimit) values.push(value)
  }
  return {
    get running() { return running },
    toggle() {
      running = !running
      if (running) clear()
    },
    input() { if (running && pending == null) pending = performance.now() },
    frame(stamp, gap, idle) {
      loadTime ??= stamp
      if (!running) return
      add(idle ? 'idle' : 'active', gap)
      if (pending != null) {
        add('delay', Math.max(0, performance.now() - pending))
        pending = null
      }
    },
    report() {
      const { t } = copy
      const lines = [release + ' · ' + innerWidth + ' × ' + innerHeight, t('loadTime') + ' ' + Math.round(loadTime || 0) + ' ms']
      for (const key of ['active', 'idle']) {
        const a = samples[key]
        const fps = a.length ? (a.length * 1000 / a.reduce((x, y) => x + y)).toFixed(1) : '–'
        lines.push(t(key) + ' · ' + fps + ' fps · p95 ' + p95(a) + ' ms · >50 ms ×' + a.filter(x => x > 50).length)
      }
      lines.push(t('delay') + ' · p95 ' + p95(samples.delay) + ' ms')
      return lines.join('\n')
    }
  }
}
