// Deliberately small demo catalogue. A receipt or store-wide preview flag
// is never used as an entitlement.
export function demoCommerce({ items, brain, rules }, db, session, id) {
  const catalog = [
    ...items.costumesFor('pet'),
    ...items.objectsFor('pet'),
    ...brain.PET_PROFILE_IDS.map(key => {
      const p = brain.getPetProfile(key)
      return db.price(key) || { id: key, kind: 'personality', free: true, label: p.nameEn, labelJa: p.nameJa }
    })
  ]
  const find = key => catalog.find(d => d.id === key)
  const denied = { ok: false, code: 'not-owned' }

  function select(key) {
    const def = find(key)
    if (!def || !db.owns(key)) return denied
    if (def.kind === 'toy') return session.preferences({ toyId: key })
    if (def.kind === 'personality') {
      const patch = { profileId: key }
      if (def.free || db.state.experience.score.firstUse.includes(rules.qualified('pet', def))) {
        return session.preferences(patch)
      }
      const r = session.commit({ id: id(), source: 'user', type: 'personality-used', itemId: key }, patch)
      if (r.ok) session.configure()
      return r
    }
    if (db.state.experience.presentation.costumeId === key) return session.preferences({}, { costumeId: null })
    const r = session.commit({ id: id(), source: 'user', type: 'costume-equipped', itemId: key })
    if (r.ok) session.configure()
    return r
  }

  return {
    mode: 'demo',
    list: () => catalog.map(d => ({
      def: d, price: d.free ? null : db.price(d.id), owned: db.owns(d.id),
      selected: [db.prefs.profileId, db.prefs.toyId, db.state.experience.presentation.costumeId].includes(d.id)
    })),
    grant(key) { return find(key) && !db.owns(key) ? db.grant(key) : denied },
    select,
    reset() {
      const r = db.reset()
      if (r.ok) session.configure(true)
      return r
    }
  }
}
