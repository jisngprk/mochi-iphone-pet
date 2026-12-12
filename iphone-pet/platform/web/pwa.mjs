export function standalone() {
  return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
}

function query(worker, message) {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel()
    let timer
    function watch() {
      clearTimeout(timer)
      if (!document.hidden) timer = setTimeout(() => finish({ error: 'offlineError' }), 10000)
    }
    function finish(value) {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', watch)
      port1.close()
      resolve(value)
    }
    document.addEventListener('visibilitychange', watch)
    watch()
    port1.onmessage = e => finish(e.data)
    try { worker.postMessage(message, [port2]) }
    catch { finish({ error: 'offlineError' }) }
  })
}

export function setupPwa({ release, onState, canUpdate }) {
  let sw
  try { sw = navigator.serviceWorker } catch { /* storage policy may hide this API */ }
  let registration, starting, generation = 0, reloading = false, accepted = false
  const state = { offline: 'checking', update: false, later: false, error: '' }
  function change(patch) {
    Object.assign(state, patch)
    onState({ ...state })
  }

  async function verify() {
    if (!sw || !isSecureContext) return change({ offline: 'onlineOnly' })
    if (document.hidden) return
    const active = registration?.active
    const token = ++generation
    if (!active || active.state !== 'activated') return change({ offline: 'checking' })
    const ack = await query(active, { type: 'status', release, claim: !sw.controller, booted: true })
    if (token !== generation) return
    const ready = ack.complete && ack.release === release &&
      active === registration.active && active.state === 'activated' && sw.controller === active
    change({ offline: ready ? 'ready' : 'onlineOnly', update: !!registration.waiting })
  }

  function track(worker) {
    if (!worker) return
    const update = () => {
      if (worker.state === 'activated') verify()
      else if (worker.state === 'installed' && registration.active) change({ update: true, later: false })
      else if (worker.state === 'redundant' && !registration.active) change({ offline: 'onlineOnly' })
    }
    worker.addEventListener('statechange', update)
    update()
  }

  async function start() {
    if (!isSecureContext || !sw) return change({ offline: 'onlineOnly' })
    try {
      registration = await sw.register('./sw.js', { scope: './', updateViaCache: 'none' })
      registration.addEventListener('updatefound', () => track(registration.installing))
      track(registration.installing)
      if (registration.active?.state === 'activating') track(registration.active)
      if (registration.waiting && registration.active) change({ update: true })
      await verify()
    } catch { change({ offline: 'onlineOnly' }) }
  }

  async function refresh() {
    if (document.hidden) return
    if (starting) return starting
    if (!registration) {
      starting = start().finally(() => { starting = null })
      return starting
    }
    await verify()
    if (navigator.onLine) {
      try { await registration.update() } catch { /* keep the verified shell */ }
    }
  }

  async function accept() {
    if (accepted || !registration?.waiting) return
    const reason = canUpdate()
    if (reason) return change({ error: reason, later: false })
    accepted = true
    change({ error: '', updating: true, later: false })
    const ack = await query(registration.waiting, { type: 'activate-update' })
    if (!ack.activating && !reloading) {
      accepted = false
      change({ error: ack.error || 'offlineError', updating: false })
    }
  }

  sw?.addEventListener('controllerchange', () => {
    if (accepted && !reloading) {
      reloading = true
      location.reload()
    } else if (!accepted) verify()
  })
  window.addEventListener('online', refresh)
  window.addEventListener('offline', verify)
  return { refresh, accept, later: () => change({ later: true, error: '' }) }
}
