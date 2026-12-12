/* actions.js — Action-pack registry shared by pet/ and character/.
 * Dependency-free, no build step. Works in browser and Node.
 *
 * An "action" is one thing the companion can DO on screen (eat, fetch,
 * dance...). An "action pack" is a bundle of 3-5 actions sold as one
 * item (see shared/store.js CATALOG for prices). Packs are per-app:
 * a pet pack never unlocks character actions and vice versa.
 *
 * How a pack becomes LLM behaviour (Park's model):
 *   1. The user owns a pack (store.js) -> its actions are "equipped".
 *   2. The app builds the LLM's function list from equipped actions
 *      (buildFunctionList) and puts it in the system prompt.
 *   3. The LLM answers with the normal JSON protocol (PROTOCOL.md)
 *      and may pick any equipped action; the rig plays it.
 *   4. The user can also trigger any equipped action from buttons.
 * Locked actions (not owned) are shown greyed-out with their price;
 * the LLM is never told about them, so it cannot call what the user
 * has not bought.
 *
 * An action definition:
 *   { id, app, kind, rig: { action, duration, params? }, label, labelKo,
 *     prompt: 'one line the LLM sees, describing when to use it' }
 * `rig.action` must be an action the app's rig understands. Packs may
 * also introduce NEW rig actions — in that case the app's rig must
 * implement them and the pack lists `requiresRig: true`.
 */
(function (global) {
  'use strict';

  // --- Pet action packs -------------------------------------------------
  var PET_ACTIONS = [
    // Play Pack (pet-play)
    { id: 'fetch', pack: 'pet-play', app: 'pet', label: 'Fetch', labelKo: '물어오기',
      rig: { action: 'run', duration: 4 }, prompt: 'the user throws something: run after it and bring it back' },
    { id: 'hide', pack: 'pet-play', app: 'pet', label: 'Hide & Seek', labelKo: '숨바꼭질',
      rig: { action: 'sit', duration: 5 }, prompt: 'hide somewhere on screen, then pop out playfully' },
    { id: 'spin', pack: 'pet-play', app: 'pet', label: 'Spin', labelKo: '빙글 돌기',
      rig: { action: 'bounce', duration: 2 }, prompt: 'spin around happily in a circle' },
    { id: 'pounce', pack: 'pet-play', app: 'pet', label: 'Pounce', labelKo: '덮치기',
      rig: { action: 'jump', duration: 1 }, prompt: 'crouch, then pounce forward at a toy' },
    // Treats Pack (pet-food)
    { id: 'eat-treat', pack: 'pet-food', app: 'pet', label: 'Eat Treat', labelKo: '간식 먹기',
      rig: { action: 'sit', duration: 5 }, prompt: 'eat a treat happily, then look up for more' },
    { id: 'drink', pack: 'pet-food', app: 'pet', label: 'Drink', labelKo: '물 마시기',
      rig: { action: 'sit', duration: 4 }, prompt: 'drink water from a bowl' },
    { id: 'beg', pack: 'pet-food', app: 'pet', label: 'Beg', labelKo: '애원하기',
      rig: { action: 'sit', duration: 3 }, prompt: 'sit up and beg for a treat with big eyes' },
    { id: 'sniff', pack: 'pet-food', app: 'pet', label: 'Sniff', labelKo: '킁킁 냄새 맡기',
      rig: { action: 'walk', duration: 3 }, prompt: 'sniff around the screen curiously' },
    // Rest Pack (pet-rest)
    { id: 'stretch', pack: 'pet-rest', app: 'pet', label: 'Stretch', labelKo: '기력 스트레칭',
      rig: { action: 'idle', duration: 2 }, prompt: 'stretch out long after waking up' },
    { id: 'yawn', pack: 'pet-rest', app: 'pet', label: 'Yawn', labelKo: '하품',
      rig: { action: 'idle', duration: 2 }, prompt: 'yawn widely, sleepy' },
    { id: 'curl-sleep', pack: 'pet-rest', app: 'pet', label: 'Curl Up & Sleep', labelKo: '동그랗게 자기',
      rig: { action: 'sleep', duration: 8 }, prompt: 'curl up in a ball and fall asleep' },
    { id: 'groom', pack: 'pet-rest', app: 'pet', label: 'Groom', labelKo: '그루밍',
      rig: { action: 'sit', duration: 4 }, prompt: 'groom and clean itself calmly' }
  ];

  // --- Character action packs ------------------------------------------
  var CHAR_ACTIONS = [
    // Dance Pack (char-dance)
    { id: 'dance', pack: 'char-dance', app: 'character', label: 'Dance', labelKo: '춤추기',
      rig: { action: 'bounce', duration: 4 }, prompt: 'dance joyfully to the music' },
    { id: 'spin', pack: 'char-dance', app: 'character', label: 'Spin', labelKo: '빙글 돌기',
      rig: { action: 'bounce', duration: 2 }, prompt: 'spin around gracefully' },
    { id: 'jump-twirl', pack: 'char-dance', app: 'character', label: 'Jump Twirl', labelKo: '점프 턴',
      rig: { action: 'jump', duration: 1 }, prompt: 'jump and twirl in the air' },
    { id: 'bow', pack: 'char-dance', app: 'character', label: 'Bow', labelKo: '인사',
      rig: { action: 'droop', duration: 2 }, prompt: 'bow politely to the audience' },
    // Mood Pack (char-mood)
    { id: 'cheer', pack: 'char-mood', app: 'character', label: 'Cheer', labelKo: '응원하기',
      rig: { action: 'wave', duration: 2 }, prompt: 'cheer the user on energetically' },
    { id: 'pout', pack: 'char-mood', app: 'character', label: 'Pout', labelKo: '토라지기',
      rig: { action: 'shake', duration: 1 }, prompt: 'pout and turn away, pretending to be upset' },
    { id: 'shy-hide', pack: 'char-mood', app: 'character', label: 'Shy Hide', labelKo: '수줍게 숨기',
      rig: { action: 'droop', duration: 2 }, prompt: 'hide the face shyly with both hands' },
    { id: 'excited', pack: 'char-mood', app: 'character', label: 'Excited', labelKo: '신나하기',
      rig: { action: 'bounce', duration: 2 }, prompt: 'bounce up and down with excitement' },
    // Stage Pack (char-stage)
    { id: 'spotlight', pack: 'char-stage', app: 'character', label: 'Spotlight', labelKo: '스포트라이트',
      rig: { action: 'wave', duration: 3 }, prompt: 'step into the spotlight and wave' },
    { id: 'wave-crowd', pack: 'char-stage', app: 'character', label: 'Wave to Crowd', labelKo: '관객 인사',
      rig: { action: 'wave', duration: 3 }, prompt: 'wave to the crowd on both sides' },
    { id: 'curtain', pack: 'char-stage', app: 'character', label: 'Curtain Call', labelKo: '커튼콜',
      rig: { action: 'droop', duration: 2 }, prompt: 'take a bow as the curtain falls' },
    { id: 'encore', pack: 'char-stage', app: 'character', label: 'Encore', labelKo: '앙코르',
      rig: { action: 'jump', duration: 1 }, prompt: 'jump back on stage for an encore' }
  ];

  var ALL = PET_ACTIONS.concat(CHAR_ACTIONS);
  var labelsJa=['持ってくる','かくれんぼ','くるり','飛びつく','食べるしぐさ','飲むしぐさ','おねだり','くんくん','のび','あくび','丸まって寝る','毛づくろい','ダンス','くるり','ジャンプターン','おじぎ','応援','ふくれっ面','照れてかくれる','わくわく','スポットライト','観客に手を振る','カーテンコール','アンコール'];
  ALL.forEach(function(d,i){d.labelJa=labelsJa[i];});

  function byId(id, app) {
    for (var i = 0; i < ALL.length; i++) if (ALL[i].id === id && (!app || ALL[i].app === app)) return ALL[i];
    return null;
  }
  function forApp(app) {
    return ALL.filter(function (a) { return a.app === app; });
  }
  function forPack(packId) {
    return ALL.filter(function (a) { return a.pack === packId; });
  }
  // Actions the user currently owns: free base actions are handled by
  // the app (store.js FREE_TIER), this returns only pack actions.
  function ownedActions(app, ownedPackIds) {
    return ALL.filter(function (a) {
      return a.app === app && ownedPackIds.indexOf(a.pack) !== -1;
    });
  }

  // Build the LLM-facing function list: one line per equipped action.
  // This text is appended to the system prompt so the LLM knows what
  // the companion CAN do — and only what it can do.
  function buildFunctionList(app, ownedPackIds) {
    var owned = ownedActions(app, ownedPackIds);
    if (!owned.length) return '';
    var lines = owned.map(function (a) {
      return '- ' + a.id + ': ' + a.prompt + ' (rig: ' + a.rig.action + ', ' + a.rig.duration + 's)';
    });
    return 'You can also use these unlocked actions (only these — never invent others):\n' + lines.join('\n');
  }

  // Resolve an LLM-chosen action id to rig instructions. Returns null
  // when the action is not owned (the app must then fall back to idle
  // and tell the user the pack is locked — never play a locked action).
  function resolveAction(app, actionId, ownedPackIds) {
    var def = byId(actionId, app);
    if (!def || def.app !== app) return null;
    if (ownedPackIds.indexOf(def.pack) === -1) return null;
    return { id: def.id, rig: def.rig, labelKo: def.labelKo };
  }

  function buildCareContext(app, state, lang) {
    var keys = app === 'pet' ? ['health','hunger','energy','affection'] : ['affinity','calm','interest'];
    return 'Read-only care: ' + keys.map(function(k){return k + '=' + (Number.isFinite(state[k]) ? state[k] : 0);}).join(', ') +
      '. Mood: ' + (state.mood || state.needs || 'quiet') + '. Only the user can give food using Give. Animation requests cannot change inventory or stats. Reply only in ' + (lang === 'ja' ? 'Japanese.' : 'English.');
  }
  var api = { buildCareContext: buildCareContext,
    PET_ACTIONS: PET_ACTIONS, CHAR_ACTIONS: CHAR_ACTIONS, ALL: ALL,
    byId: byId, forApp: forApp, forPack: forPack,
    ownedActions: ownedActions, buildFunctionList: buildFunctionList,
    resolveAction: resolveAction
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.ActionPacks = api;
})(typeof window !== 'undefined' ? window : globalThis);
