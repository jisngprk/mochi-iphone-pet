/* items.js — Costumes & objects (toys / stage props) for both apps.
 * Shared by pet/ and character/. Dependency-free, no build step.
 * Works in browser (window.CompanionItems) and in Node for tests.
 *
 * WHAT THESE ARE
 *   Costumes: visual layers worn by the companion (hat, bandana,
 *     sweater...). They change appearance only — no new rig actions.
 *     A costume is a set of SVG overlay parts + a tint, applied on
 *     top of the rig. Costumes are per-app (a pet bandana does not
 *     fit a character).
 *   Objects: things that live on the stage (toys for the pet app,
 *     props for the character app). Objects have a position, a state,
 *     and interactions. The user places/tosses them; the companion
 *     notices them on its own and plays with them.
 *
 * AUTONOMOUS PLAY LOOP (pet app — the core of the toy system)
 *   The pet is not a puppet: when a toy is on the stage, the pet
 *   decides by itself whether and how to play. States:
 *     idle -> notice -> approach -> interact -> play -> done -> idle
 *   - notice: every idle tick (~2s) the pet scans objects within
 *     NOTICE_RADIUS (default 260px). A toy inside the radius, with
 *     interest > 0, is noticed with probability p = energy * 0.7.
 *   - approach: the pet walks/runs to the toy (mover.goTo).
 *   - interact: on arrival it picks one interaction by toy type:
 *       ball -> bat / chase / carry ; yarn -> bat / tangle ;
 *       fish -> sniff / pounce ; laser -> chase (never catches it) ;
 *       feather -> bat / jump.
 *   - play: the interaction runs as a rig action for its duration.
 *     Each play reduces the toy's interest by 1 and the pet's energy
 *     by a little. When interest hits 0 the pet gets bored and
 *     wanders off (the toy stays, the user can "refresh" it by
 *     tossing it again — a new toss resets interest to full).
 *   - The user can also toss a toy at any time (drag & drop on the
 *     stage, or the "throw" button): the toy arcs to a random spot,
 *     interest resets, and the pet is very likely to go after it.
 *   Boredom guard: after 3 consecutive plays with the same toy the
 *   pet ignores it for 60s (prevents an infinite play loop and
 *   makes the pet feel alive rather than scripted).
 *
 * AMBIENT OBJECT DETECTION LOOP (both apps)
 *   Besides user-placed toys, the stage spawns ambient objects on
 *   its own (butterfly, leaf, dust mote, sunbeam spot for the pet;
 *   falling petal, paper plane, firefly for the character). Every
 *   ~6-10s while idle, the companion scans for the nearest ambient
 *   object within range and, weighted by mood/energy, chooses:
 *     sniff (approach + sniff), push (bat it away), play (the toy
 *     interaction), ignore (keep wandering). Ambient objects drift
 *   and despawn after ~30s, so the desktop never gets cluttered.
 *   This loop is what makes the desktop feel alive when the user
 *   does nothing — the single most important "alive" signal.
 *
 * PRICES (see PRICING.md): costume $1.99 each (3 for $4.99);
 *   toy/object $0.99 each (5 for $3.99). The 3-/5-packs are quantity
 *   discounts on the same item — every item is still sold separately.
 *   Store in store.js CATALOG when wiring real purchases; this file
 *   only defines the items.
 */
(function (global) {
  'use strict';

  // --- Costumes ---------------------------------------------------------
  var PET_COSTUMES = [
    { id: 'bandana-red', app: 'pet', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Red Bandana', labelKo: '빨간 반다나', parts: ['neck'], tint: '#e5484d' },
    { id: 'beanie-mint', app: 'pet', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Mint Beanie', labelKo: '민트 비니', parts: ['head'], tint: '#63c9b8' },
    { id: 'sweater-knit', app: 'pet', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Knit Sweater', labelKo: '니트 스웨터', parts: ['body'], tint: '#f2b705' },
    { id: 'bowtie-navy', app: 'pet', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Navy Bowtie', labelKo: '네이비 보타이', parts: ['neck'], tint: '#2e3752' },
    { id: 'scarf-sakura', app: 'pet', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Sakura Scarf', labelKo: '벚꽃 스카프', parts: ['neck'], tint: '#ffb3c7' }
  ];
  var CHAR_COSTUMES = [
    { id: 'hoodie-star', app: 'character', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Star Hoodie', labelKo: '별 후드', parts: ['outfit'], tint: '#6c5ce7' },
    { id: 'kimono-sakura', app: 'character', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Sakura Kimono', labelKo: '벚꽃 기모노', parts: ['outfit'], tint: '#ff8fb8' },
    { id: 'uniform-navy', app: 'character', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Navy Uniform', labelKo: '네이비 교복', parts: ['outfit'], tint: '#2e3752' },
    { id: 'beret-mint', app: 'character', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Mint Beret', labelKo: '민트 베레모', parts: ['head'], tint: '#63c9b8' },
    { id: 'cape-moon', app: 'character', kind: 'costume', priceUsd: 1.99, priceJpy: 300,
      label: 'Moon Cape', labelKo: '달 케이프', parts: ['outfit'], tint: '#8b7cf6' }
  ];

  // --- Objects (toys for pet, props for character) ---------------------
  // interactions: { id, rig action, duration, energyCost, labelKo }
  var PET_TOYS = [
    { id: 'ball', app: 'pet', kind: 'toy', priceUsd: 0.99, priceJpy: 150,
      label: 'Ball', labelKo: '공',
      interactions: [
        { id: 'bat', rig: 'bounce', duration: 1, energy: 1, labelKo: '툭 치기' },
        { id: 'chase', rig: 'run', duration: 3, energy: 2, labelKo: '쫓아가기' },
        { id: 'carry', rig: 'walk', duration: 3, energy: 1, labelKo: '물고 오기' } ] },
    { id: 'yarn', app: 'pet', kind: 'toy', priceUsd: 0.99, priceJpy: 150,
      label: 'Yarn Ball', labelKo: '실뭉치',
      interactions: [
        { id: 'bat', rig: 'bounce', duration: 1, energy: 1, labelKo: '툭 치기' },
        { id: 'tangle', rig: 'jump', duration: 1, energy: 2, labelKo: '실타래에 휘감기기' } ] },
    { id: 'fish-toy', app: 'pet', kind: 'toy', priceUsd: 0.99, priceJpy: 150,
      label: 'Fish Toy', labelKo: '물고기 인형',
      interactions: [
        { id: 'sniff', rig: 'idle', duration: 2, energy: 0, labelKo: '킁킁 냄새 맡기' },
        { id: 'pounce', rig: 'jump', duration: 1, energy: 2, labelKo: '덮치기' } ] },
    { id: 'laser', app: 'pet', kind: 'toy', priceUsd: 0.99, priceJpy: 150,
      label: 'Laser Dot', labelKo: '레이저 점',
      interactions: [
        { id: 'chase', rig: 'run', duration: 4, energy: 2, labelKo: '쫓아가기 (잡히지 않음)' } ] },
    { id: 'feather', app: 'pet', kind: 'toy', priceUsd: 0.99, priceJpy: 150,
      label: 'Feather Wand', labelKo: '깃털 장난감',
      interactions: [
        { id: 'bat', rig: 'bounce', duration: 1, energy: 1, labelKo: '툭 치기' },
        { id: 'jump-catch', rig: 'jump', duration: 1, energy: 2, labelKo: '점프해서 잡기' } ] }
  ];
  var CHAR_PROPS = [
    { id: 'mic', app: 'character', kind: 'prop', priceUsd: 0.99, priceJpy: 150,
      label: 'Microphone', labelKo: '마이크',
      interactions: [
        { id: 'sing', rig: 'wave', duration: 3, energy: 1, labelKo: '노래하기' } ] },
    { id: 'tea', app: 'character', kind: 'prop', priceUsd: 0.99, priceJpy: 150,
      label: 'Tea Cup', labelKo: '찻잔',
      interactions: [
        { id: 'sip', rig: 'idle', duration: 2, energy: 0, labelKo: '차 마시기' } ] },
    { id: 'book', app: 'character', kind: 'prop', priceUsd: 0.99, priceJpy: 150,
      label: 'Book', labelKo: '책',
      interactions: [
        { id: 'read', rig: 'sit', duration: 5, energy: 0, labelKo: '앉아서 읽기' } ] },
    { id: 'gift', app: 'character', kind: 'prop', priceUsd: 0.99, priceJpy: 150,
      label: 'Gift Box', labelKo: '선물 상자',
      interactions: [
        { id: 'open', rig: 'bounce', duration: 2, energy: 1, labelKo: '열어보기' } ] },
    { id: 'umbrella', app: 'character', kind: 'prop', priceUsd: 0.99, priceJpy: 150,
      label: 'Umbrella', labelKo: '우산',
      interactions: [
        { id: 'twirl', rig: 'bounce', duration: 2, energy: 1, labelKo: '돌리기' } ] }
  ];

  // Ambient objects that spawn on their own (free, not sold).
  var AMBIENT = {
    pet: [
      { id: 'butterfly', labelKo: '나비', drift: 'slow', lifeSec: 30 },
      { id: 'leaf', labelKo: '나뭇잎', drift: 'fall', lifeSec: 25 },
      { id: 'dust', labelKo: '먼지', drift: 'float', lifeSec: 20 },
      { id: 'sunbeam', labelKo: '햇살', drift: 'still', lifeSec: 40 }
    ],
    character: [
      { id: 'petal', labelKo: '꽃잎', drift: 'fall', lifeSec: 30 },
      { id: 'paper-plane', labelKo: '종이비행기', drift: 'glide', lifeSec: 25 },
      { id: 'firefly', labelKo: '반딧불', drift: 'float', lifeSec: 35 }
    ]
  };

  var ALL_COSTUMES = PET_COSTUMES.concat(CHAR_COSTUMES);
  var ALL_OBJECTS = PET_TOYS.concat(CHAR_PROPS);

  // Consumables and scenery are separate from the five legacy toys/props.
  var SNACKS = [
{"id": "pet-crunch", "app": "pet", "kind": "snack", "label": {"en": "Crunchy stars", "ja": "星のカリカリ"}, "packId": "pet-snacks-12", "effects": {"health": 2, "hunger": 8, "energy": 4, "affection": 1}, "reactionId": "pet-crunch", "reaction": [{"action": "eat", "duration": 1.8, "emotion": "happy"}, {"action": "nod", "duration": 0.8, "emotion": "happy"}], "duration": 2.6, "flavorFact": {"en": "Crisp little stars.", "ja": "小さな星がさくさく。"}, "temperature": null, "flavor": null, "artId": "pet-crunch"},
{"id": "pet-soft-bite", "app": "pet", "kind": "snack", "label": {"en": "Soft bites", "ja": "ふんわりひとくち"}, "packId": "pet-snacks-12", "effects": {"health": 4, "hunger": 6, "energy": 2, "affection": 2}, "reactionId": "pet-soft-bite", "reaction": [{"action": "eat", "duration": 2.2, "emotion": "happy"}, {"action": "sit", "duration": 1, "emotion": "happy"}], "duration": 3.2, "flavorFact": {"en": "A soft little bite.", "ja": "ふんわりしたひとくち。"}, "temperature": null, "flavor": null, "artId": "pet-soft-bite"},
{"id": "pet-broth", "app": "pet", "kind": "snack", "label": {"en": "Warm broth", "ja": "あったかスープ"}, "packId": "pet-snacks-12", "effects": {"health": 6, "hunger": 3, "energy": 3, "affection": 1}, "reactionId": "pet-broth", "reaction": [{"action": "eat", "duration": 2.4, "emotion": "neutral"}, {"action": "idle", "duration": 1, "emotion": "neutral"}], "duration": 3.4, "flavorFact": {"en": "A warm sip.", "ja": "あたたかなひとくち。"}, "temperature": "warm", "flavor": null, "artId": "pet-broth"},
{"id": "pet-garden", "app": "pet", "kind": "snack", "label": {"en": "Garden nibble", "ja": "お庭のひとくち"}, "packId": "pet-snacks-12", "effects": {"health": 3, "hunger": 4, "energy": 1, "affection": 3}, "reactionId": "pet-garden", "reaction": [{"action": "tilt", "duration": 0.6, "emotion": "playful"}, {"action": "eat", "duration": 1.6, "emotion": "playful"}, {"action": "wave", "duration": 0.8, "emotion": "playful"}], "duration": 3.0, "flavorFact": {"en": "A small garden nibble.", "ja": "お庭の小さなひとくち。"}, "temperature": null, "flavor": null, "artId": "pet-garden"},
{"id": "char-hojicha", "app": "character", "kind": "snack", "label": {"en": "Hojicha", "ja": "ほうじ茶"}, "packId": "char-teatime-12", "effects": {"affinity": 2, "calm": 12, "interest": 0}, "reactionId": "char-hojicha", "reaction": [{"action": "sit", "duration": 1.2, "emotion": "smile"}, {"action": "nod", "duration": 1.2, "emotion": "smile"}], "duration": 2.4, "flavorFact": {"en": "Warm, roasty tea.", "ja": "あたたかく香ばしいお茶。"}, "temperature": "warm", "flavor": "roasty", "artId": "char-hojicha"},
{"id": "char-yuzu", "app": "character", "kind": "snack", "label": {"en": "Yuzu tea", "ja": "ゆず茶"}, "packId": "char-teatime-12", "effects": {"affinity": 2, "calm": 4, "interest": 10}, "reactionId": "char-yuzu", "reaction": [{"action": "tilt", "duration": 0.7, "emotion": "surprised"}, {"action": "nod", "duration": 1.2, "emotion": "smile"}], "duration": 1.9, "flavorFact": {"en": "A citrus scent.", "ja": "ゆずの香り。"}, "temperature": null, "flavor": "citrus", "artId": "char-yuzu"},
{"id": "char-biscuit", "app": "character", "kind": "snack", "label": {"en": "Butter biscuit", "ja": "バタービスケット"}, "packId": "char-teatime-12", "effects": {"affinity": 3, "calm": 3, "interest": 6}, "reactionId": "char-biscuit", "reaction": [{"action": "nod", "duration": 1, "emotion": "happy"}, {"action": "wave", "duration": 0.8, "emotion": "smile"}], "duration": 1.8, "flavorFact": {"en": "A buttery biscuit.", "ja": "バターの香りのビスケット。"}, "temperature": null, "flavor": "buttery", "artId": "char-biscuit"},
{"id": "char-jelly", "app": "character", "kind": "snack", "label": {"en": "Peach jelly", "ja": "桃のゼリー"}, "packId": "char-teatime-12", "effects": {"affinity": 1, "calm": 8, "interest": 12}, "reactionId": "char-jelly", "reaction": [{"action": "tilt", "duration": 0.6, "emotion": "surprised"}, {"action": "bounce", "duration": 0.9, "emotion": "laugh"}, {"action": "idle", "duration": 0.7, "emotion": "laugh"}], "duration": 2.2, "flavorFact": {"en": "Cool peach jelly.", "ja": "ひんやり桃のゼリー。"}, "temperature": "cool", "flavor": "peach", "artId": "char-jelly"}
  ];
  var PET_SCENERY = [
{"id": "pet-scene-mat", "app": "pet", "kind": "scenery", "label": {"en": "Woven mat", "ja": "あみ目のマット"}, "description": {"en": "A soft oval for small paws.", "ja": "小さな足に、やわらかな楕円のマット。"}, "priceUsd": 0, "priceJpy": 0, "free": true, "size": {"w": 520, "h": 100}, "anchor": "bottom-center", "layer": 20, "normalAllowed": true, "placement": "floor", "colorId": "oat", "material": "woven", "artId": "pet-scene-mat", "x": 0.5, "y": 0.9},
{"id": "pet-scene-paper", "app": "pet", "kind": "scenery", "label": {"en": "Paper backdrop", "ja": "紙の背景"}, "description": {"en": "A quiet background for the tabby colours.", "ja": "毛色が引き立つ、静かな背景。"}, "priceUsd": 0, "priceJpy": 0, "free": true, "size": {"w": 820, "h": 560}, "anchor": "bottom-center", "layer": 10, "normalAllowed": false, "placement": "wall", "colorId": "ivory", "material": "paper", "artId": "pet-scene-paper", "x": 0.5, "y": 0.9},
{"id": "pet-scene-bed", "app": "pet", "kind": "scenery", "label": {"en": "Round cushion", "ja": "まるいクッション"}, "description": {"en": "A round spot to settle into.", "ja": "落ち着ける、まるい場所。"}, "priceUsd": 0.99, "priceJpy": 150, "free": false, "size": {"w": 350, "h": 115}, "anchor": "bottom-center", "layer": 20, "normalAllowed": true, "placement": "floor", "colorId": "terracotta", "material": "cloth", "artId": "pet-scene-bed", "x": 0.5, "y": 0.91},
{"id": "pet-scene-tunnel", "app": "pet", "kind": "scenery", "label": {"en": "Cardboard tunnel", "ja": "段ボールのトンネル"}, "description": {"en": "A folded cardboard arch.", "ja": "折り目のついた、段ボールのアーチ。"}, "priceUsd": 0.99, "priceJpy": 150, "free": false, "size": {"w": 320, "h": 180}, "anchor": "bottom-center", "layer": 10, "normalAllowed": false, "placement": "floor", "colorId": "kraft", "material": "cardboard", "artId": "pet-scene-tunnel", "x": 0.25, "y": 0.89},
{"id": "pet-scene-window", "app": "pet", "kind": "scenery", "label": {"en": "Sunny window", "ja": "日だまりの窓"}, "description": {"en": "Afternoon light in a small frame.", "ja": "小さな窓に、午後の光。"}, "priceUsd": 0.99, "priceJpy": 150, "free": false, "size": {"w": 360, "h": 340}, "anchor": "bottom-center", "layer": 10, "normalAllowed": false, "placement": "wall", "colorId": "wood", "material": "wood", "artId": "pet-scene-window", "x": 0.72, "y": 0.6},
{"id": "pet-scene-fern", "app": "pet", "kind": "scenery", "label": {"en": "Little fern", "ja": "小さなシダ"}, "description": {"en": "A little green at the edge.", "ja": "すみっこに、小さな緑。"}, "priceUsd": 0.99, "priceJpy": 150, "free": false, "size": {"w": 150, "h": 230}, "anchor": "bottom-center", "layer": 10, "normalAllowed": true, "placement": "floor", "colorId": "sage", "material": "ceramic", "artId": "pet-scene-fern", "x": 0.83, "y": 0.89}
];
  var CHAR_SCENERY = [
{"id": "char-scene-rug", "app": "character", "kind": "scenery", "label": {"en": "Oval rug", "ja": "楕円のラグ"}, "description": {"en": "A small stage without a spotlight.", "ja": "スポットライトのない、小さな舞台。"}, "priceUsd": 0, "priceJpy": 0, "free": true, "size": {"w": 440, "h": 90}, "anchor": "bottom-center", "layer": 20, "normalAllowed": true, "placement": "floor", "colorId": "mint", "material": "woven", "artId": "char-scene-rug", "x": 0.5, "y": 0.9},
{"id": "char-scene-paper", "app": "character", "kind": "scenery", "label": {"en": "Paper screen", "ja": "紙のスクリーン"}, "description": {"en": "Space for the character’s colours.", "ja": "キャラクターの色が映える余白。"}, "priceUsd": 0, "priceJpy": 0, "free": true, "size": {"w": 820, "h": 560}, "anchor": "bottom-center", "layer": 10, "normalAllowed": false, "placement": "wall", "colorId": "grey", "material": "paper", "artId": "char-scene-paper", "x": 0.5, "y": 0.9},
{"id": "char-scene-table", "app": "character", "kind": "scenery", "label": {"en": "Tea table", "ja": "お茶のテーブル"}, "description": {"en": "A place beside the cup.", "ja": "カップのそばに、小さな台。"}, "priceUsd": 0.99, "priceJpy": 150, "free": false, "size": {"w": 220, "h": 170}, "anchor": "bottom-center", "layer": 40, "normalAllowed": true, "placement": "floor", "colorId": "wood", "material": "wood", "artId": "char-scene-table", "x": 0.76, "y": 0.9},
{"id": "char-scene-lamp", "app": "character", "kind": "scenery", "label": {"en": "Reading lamp", "ja": "読書のランプ"}, "description": {"en": "A warm pool of light.", "ja": "あたたかな、小さな明かり。"}, "priceUsd": 0.99, "priceJpy": 150, "free": false, "size": {"w": 155, "h": 350}, "anchor": "bottom-center", "layer": 10, "normalAllowed": true, "placement": "floor", "colorId": "navy", "material": "metal", "artId": "char-scene-lamp", "x": 0.8, "y": 0.89},
{"id": "char-scene-screen", "app": "character", "kind": "scenery", "label": {"en": "Folding screen", "ja": "折りたたみのついたて"}, "description": {"en": "Three panels of quiet colour.", "ja": "静かな色の、三枚のついたて。"}, "priceUsd": 0.99, "priceJpy": 150, "free": false, "size": {"w": 600, "h": 460}, "anchor": "bottom-center", "layer": 10, "normalAllowed": false, "placement": "wall", "colorId": "sage", "material": "paper", "artId": "char-scene-screen", "x": 0.5, "y": 0.88},
{"id": "char-scene-mobile", "app": "character", "kind": "scenery", "label": {"en": "Paper bird mobile", "ja": "紙の鳥のモビール"}, "description": {"en": "One paper bird overhead.", "ja": "頭の上に、一羽の紙の鳥。"}, "priceUsd": 0.99, "priceJpy": 150, "free": false, "size": {"w": 250, "h": 230}, "anchor": "bottom-center", "layer": 10, "normalAllowed": false, "placement": "hanging", "colorId": "ivory", "material": "paper", "artId": "char-scene-mobile", "x": 0.72, "y": 0.4}
];
  function snacksFor(app) { return SNACKS.filter(function(d){return d.app === app;}); }
  function sceneryFor(app) { return (app === 'pet' ? PET_SCENERY : app === 'character' ? CHAR_SCENERY : []).slice(); }
  function permanentItemsFor(app) { return costumesFor(app).concat(objectsFor(app), sceneryFor(app)); }
  PET_TOYS[0].free = true;
  CHAR_PROPS.find(function(d){return d.id === 'tea';}).free = true;
  var namesJa = ['赤いバンダナ','ミントのニット帽','ニットセーター','ネイビーの蝶ネクタイ','桜色のマフラー','星のパーカー','桜の着物','ネイビーの制服','ミントのベレー帽','月のケープ','ボール','毛糸玉','お魚のおもちゃ','レーザー','羽根','マイク','ティーカップ','本','ギフトボックス','傘'];
  ALL_COSTUMES.concat(ALL_OBJECTS).forEach(function(d,i){ d.labelJa=namesJa[i]; d.artId=d.id;
    if(d.kind==='costume'){d.colorId=d.id.split('-').pop(); d.material=d.id==='sweater-knit'?'knit':'cloth';}
    else { d.size = ({'fish-toy':{w:80,h:60},tea:{w:90,h:70},mic:{w:70,h:130},book:{w:120,h:85},gift:{w:100,h:95},umbrella:{w:180,h:220}})[d.id] || {w:64,h:64}; d.placement='floor'; d.layer=40; }
  });

  function byId(id, app) {
    var all = ALL_COSTUMES.concat(ALL_OBJECTS, SNACKS, PET_SCENERY, CHAR_SCENERY);
    for (var i = 0; i < all.length; i++) if (all[i].id === id && (!app || all[i].app === app)) return all[i];
    return null;
  }
  function costumesFor(app) { return ALL_COSTUMES.filter(function (c) { return c.app === app; }); }
  function objectsFor(app) { return ALL_OBJECTS.filter(function (o) { return o.app === app; }); }
  function ambientFor(app) { return AMBIENT[app] || []; }

  // --- Play-loop state machine (pure logic, no DOM) --------------------
  // A toy instance on the stage.
  function ToyInstance(def, x) {
    this.def = def;
    this.x = x;
    this.interest = 3;      // plays left before boredom
    this.boredUntil = 0;    // timestamp (ms) until which it is ignored
    this.playsInRow = 0;
  }
  ToyInstance.prototype.toss = function (x) {
    this.x = x;
    this.interest = 3;
    this.playsInRow = 0;
    this.boredUntil = 0;
  };
  // Should the pet notice this toy right now? (nowMs = Date.now())
  ToyInstance.prototype.noticeable = function (petX, energy, nowMs, radius) {
    if (this.interest <= 0) return false;
    if (nowMs < this.boredUntil) return false;
    if (Math.abs(this.x - petX) > (radius || 260)) return false;
    return Math.random() < (energy * 0.7 + 0.1);
  };
  // After a play: decay interest, enforce the boredom guard.
  ToyInstance.prototype.afterPlay = function (nowMs) {
    this.interest -= 1;
    this.playsInRow += 1;
    if (this.playsInRow >= 3) {
      this.boredUntil = nowMs + 60000; // ignore this toy for 60s
      this.playsInRow = 0;
    }
    return this.interest;
  };

  // Pick one interaction for a toy (weighted random by energy cost:
  // low-energy pets prefer cheap interactions).
  function pickInteraction(toyDef, energy) {
    var list = toyDef.interactions || [];
    if (!list.length) return null;
    var scored = list.map(function (it) {
      return { it: it, w: Math.max(0.1, 1.5 - it.energy * (1 - energy)) };
    });
    var total = 0;
    scored.forEach(function (s) { total += s.w; });
    var r = Math.random() * total;
    for (var i = 0; i < scored.length; i++) {
      r -= scored[i].w;
      if (r <= 0) return scored[i].it;
    }
    return list[0];
  }

  var api = {
    SNACKS: SNACKS, PET_SCENERY: PET_SCENERY, CHAR_SCENERY: CHAR_SCENERY, snacksFor: snacksFor, sceneryFor: sceneryFor, permanentItemsFor: permanentItemsFor,
    PET_COSTUMES: PET_COSTUMES, CHAR_COSTUMES: CHAR_COSTUMES,
    PET_TOYS: PET_TOYS, CHAR_PROPS: CHAR_PROPS, AMBIENT: AMBIENT,
    byId: byId, costumesFor: costumesFor, objectsFor: objectsFor,
    ambientFor: ambientFor, ToyInstance: ToyInstance,
    pickInteraction: pickInteraction
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.CompanionItems = api;
})(typeof window !== 'undefined' ? window : globalThis);
