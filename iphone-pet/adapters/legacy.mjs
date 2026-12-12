// The only bridge to the twelve classic scripts. Do not open a save until
// all the modules used by normalization (including photo poses) are here.
const registered = new WeakSet()

export function connectLegacy(root) {
  const {
    CompanionItems: items, CompanionStore: storeKit, FeatureCopy: copy,
    CompanionExperience: rules, ActionPacks: actions, SceneArt: art,
    Physics: physics, Mover, PetRig: Rig, PetBrain: brain,
    PetPhoto: photo, PhotoScene: scene
  } = root
  const required = [
    items?.ToyInstance, items?.pickInteraction, storeKit?.Store, copy?.t, copy?.label,
    rules?.registerApp, rules?.sanitize, rules?.previewInteraction, actions?.forApp,
    art?.svg, physics?.PendulumChain, Mover, Rig, brain?.PetState, brain?.derivePetStatus,
    brain?.PetPlayLoop, brain?.AmbientLoop, photo?.syncMouth, scene?.validate
  ]
  if (required.some(f => typeof f !== 'function') || !photo.POSES?.length || !photo.EMOTIONS?.length) {
    throw new Error('incomplete-shell')
  }
  const petStateFactory = data => new brain.PetState(data)
  if (!registered.has(rules)) {
    rules.registerApp('pet', { petStateFactory, relationshipFactory: null })
    registered.add(rules)
  }
  return { items, storeKit, copy, rules, art, Mover, Rig, brain, photo, scene, petStateFactory,
    Chain: physics.PendulumChain }
}
