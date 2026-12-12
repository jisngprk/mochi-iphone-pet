/* store.js — Entitlement store for the two desktop-companion apps.
 * Shared by pet/ and character/. Dependency-free, no build step.
 * Works in browser (window.Store) and in Node for smoke tests.
 *
 * PRICING MODEL (Park decision, 2026-12-11): FREE download, and
 * EVERYTHING else is sold separately, one item at a time. There is
 * no Pro unlock and no launch bundle — a one-time unlock would stop
 * the money after a single $9.99 payment. Each new companion,
 * personality, action pack, costume, toy/prop and generation is its
 * own purchase. See PRICING.md for the price list and rationale.
 *
 * What is free: the app download, the default companion (cat / Mong),
 * the 13 rig motions (the rig is the engine — the mock brain and the
 * LLM prompt already use all of them), 2 personalities, 1 toy/prop
 * (ball / tea cup), and feeding (pet app, 30-min cooldown).
 * What is sold: extra companions ($2.99), extra personalities
 * ($0.99), action packs ($2.99), costumes ($1.99), toys/props
 * ($0.99), extra generations ($0.99). Multi-buy packs (generation
 * 5-pack, costume 3-pack, toy 5-pack) are quantity discounts on the
 * same item — still individual items, just cheaper in bulk.
 *
 * REALITY CHECK (read this before wiring it to money):
 *   This is the DEMO store. Entitlements live in localStorage and the
 *   "demo unlock" toggle is only for trying packs before launch.
 *   In the shipped Tauri app this MUST be replaced by real receipts:
 *     - Mac App Store: StoreKit 2 (verify signed transactions server-side)
 *     - Steam: Steamworks microtransactions / DLC ownership
 *     - Direct (Stripe): signed licence file verified against a public key
 *   Never trust a localStorage flag as proof of payment in production.
 *   No API keys, no payment credentials, no receipt data are stored here.
 *
 * Price catalog (USD) — see PRICING.md for the rationale. Park decides
 * the final prices; change them in CATALOG, not in the app code.
 */
(function (global) {
  'use strict';

  // ------------------------------------------------------------------
  // Price catalog (single source of truth for both apps)
  // ------------------------------------------------------------------
  var CATALOG = {
    // Extra companions, one by one. The free default companion is in
    // FREE_TIER. A companion is a full rigged character: the pet app's
    // dog/rabbit are separate rig species; the character app's
    // Yuki/Sora are curated module presets (fixed hair/eyes/outfit/
    // background + name) applied on top of the same rig.
    companions: [
      { id: 'dog', kind: 'companion', app: 'pet', priceUsd: 2.99, priceJpy: 450,
        label: 'Dog', labelKo: '개',
        desc: 'A loyal dog companion — barks, fetches, wags its tail' },
      { id: 'rabbit', kind: 'companion', app: 'pet', priceUsd: 2.99, priceJpy: 450,
        label: 'Rabbit', labelKo: '토끼',
        desc: 'A rabbit companion — hops, twitches its ears' },
      { id: 'yuki', kind: 'companion', app: 'character', priceUsd: 2.99, priceJpy: 450,
        label: 'Yuki', labelKo: '유키',
        desc: 'Extra character — silver hair, sky eyes, mono outfit, night sky' },
      { id: 'sora', kind: 'companion', app: 'character', priceUsd: 2.99, priceJpy: 450,
        label: 'Sora', labelKo: '소라',
        desc: 'Extra character — sky hair, amber eyes, sky outfit, day sky' }
    ],
    // Extra personalities, one by one. The free personalities are in
    // FREE_TIER. A personality is a behaviour preset (mover knobs +
    // system prompt) that works with any companion the user owns.
    personalities: [
      { id: 'shy', kind: 'personality', app: 'pet', priceUsd: 0.99, priceJpy: 150,
        label: 'Shy', labelKo: '샤이',
        desc: 'Shy personality — keeps its distance, warms up slowly' },
      { id: 'mischievous', kind: 'personality', app: 'pet', priceUsd: 0.99, priceJpy: 150,
        label: 'Mischievous', labelKo: '장난꾸러기',
        desc: 'Mischievous personality — sudden dashes and playful pounces' },
      { id: 'tsundere', kind: 'personality', app: 'character', priceUsd: 0.99, priceJpy: 150,
        label: 'Tsundere', labelKo: '츤데레',
        desc: 'Tsundere personality — sharp words, kind actions' },
      { id: 'mischievous', kind: 'personality', app: 'character', priceUsd: 0.99, priceJpy: 150,
        label: 'Mischievous', labelKo: '장난꾸러기',
        desc: 'Mischievous personality — unpredictable, suddenly runs and jumps' }
    ],
    // Action packs: 3-5 actions each, usable by any companion in
    // the app that owns the pack. Packs are per-app (a pet pack does
    // not unlock character actions and vice versa).
    packs: [
      // Pet packs (ids must start with 'pet-')
      { id: 'pet-play', kind: 'pack', app: 'pet', priceUsd: 2.99, priceJpy: 450,
        label: 'Play Pack', labelKo: '놀이 팩',
        actions: ['fetch', 'hide', 'spin', 'pounce'],
        desc: '물어오기, 숨바꼭질, 빙글 돌기, 덮치기' },
      { id: 'pet-food', kind: 'pack', app: 'pet', priceUsd: 2.99, priceJpy: 450,
        label: 'Food actions', labelKo: '간식 팩',
        actions: ['eat-treat', 'drink', 'beg', 'sniff'],
        desc: '4 reusable actions; no food included', labelJa: '食事のしぐさ', descJa: '何度でも使える4つのしぐさ。食べ物は含まれません' },
      { id: 'pet-rest', kind: 'pack', app: 'pet', priceUsd: 2.99, priceJpy: 450,
        label: 'Rest Pack', labelKo: '휴식 팩',
        actions: ['stretch', 'yawn', 'curl-sleep', 'groom'],
        desc: '기력 스트레칭, 하품, 동그랗게 자기, 그루밍' },
      // Character packs (ids must start with 'char-')
      { id: 'char-dance', kind: 'pack', app: 'character', priceUsd: 2.99, priceJpy: 450,
        label: 'Dance Pack', labelKo: '댄스 팩',
        actions: ['dance', 'spin', 'jump-twirl', 'bow'],
        desc: '춤추기, 빙글 돌기, 점프 턴, 인사' },
      { id: 'char-mood', kind: 'pack', app: 'character', priceUsd: 2.99, priceJpy: 450,
        label: 'Mood Pack', labelKo: '감정 팩',
        actions: ['cheer', 'pout', 'shy-hide', 'excited'],
        desc: '응원하기, 토라지기, 수줍게 숨기, 신나하기' },
      { id: 'char-stage', kind: 'pack', app: 'character', priceUsd: 2.99, priceJpy: 450,
        label: 'Stage Pack', labelKo: '무대 팩',
        actions: ['spotlight', 'wave-crowd', 'curtain', 'encore'],
        desc: '스포트라이트, 관객 인사, 커튼콜, 앙코르' }
    ],
    snackPacks: [
      {id:'pet-snacks-12',app:'pet',kind:'snack-pack',label:{en: "Mochi's snack tin",ja:'モチのおやつ缶'},priceUsd:.99,priceJpy:150,contents:['pet-crunch','pet-soft-bite','pet-broth','pet-garden'].map(function(id){return {snackId:id,count:3};})},
      {id:'char-teatime-12',app:'character',kind:'snack-pack',label:{en:'Tea-break tin',ja:'ひと休みのおやつ缶'},priceUsd:.99,priceJpy:150,contents:['char-hojicha','char-yuzu','char-biscuit','char-jelly'].map(function(id){return {snackId:id,count:3};})}
    ],
    // Extra custom generations. No generations are included for free —
    // every generation is a separate $0.99 purchase (or $3.99 for 5).
    generation: { id: 'generation', kind: 'consumable', priceUsd: 0.99, priceJpy: 150,
                  label: 'Extra Generation', labelKo: '추가 생성 1회' },
    generationBundle: { id: 'generation-5', kind: 'consumable', priceUsd: 3.99, priceJpy: 600,
                  label: 'Generation 5-pack', labelKo: '생성 5회 팩', count: 5 },
    // 47-part full pack (LangCore P0): one character split into 47
    // rigged layers via 5 group calls. PLACEHOLDER $4.99 — Park
    // decision needed (a $0.99 generation cannot cover 5-10 calls).
    // Price lives in shared/pricing.js; keep the numbers in sync.
    full47Pack: { id: 'full47-pack', kind: 'generation', priceUsd: 4.99, priceJpy: 750,
                  label: '47-part full pack', labelKo: '47파트 풀팩',
                  desc: 'PLACEHOLDER price — Park decision needed. Full 47-part rigged character pack.' }
  };

  var catalogJa={dog:['犬','しっぽを振る犬の仲間。'],rabbit:['うさぎ','耳を動かすうさぎの仲間。'],yuki:['ユキ','銀色の髪・空色の目・モノトーンの衣装・夜空。'],sora:['ソラ','空色の髪・琥珀色の目・空色の衣装・昼の空。'],shy:['シャイ','少しずつなじむ、静かな性格。'],mischievous:['いたずら','突然走ったり跳ねたりする、好奇心のある性格。'],tsundere:['ツンデレ','そっけない言葉と、やさしい動き。'],'pet-play':['遊びのしぐさ','何度でも使える4つの遊びのしぐさ。'],'pet-food':['食事のしぐさ','何度でも使える4つのしぐさ。食べ物は含まれません'],'pet-rest':['休むしぐさ','何度でも使える4つの休むしぐさ。'],'char-dance':['ダンスのしぐさ','何度でも使える4つのダンスのしぐさ。'],'char-mood':['気持ちのしぐさ','何度でも使える4つの気持ちを表すしぐさ。'],'char-stage':['舞台のしぐさ','何度でも使える4つの舞台のしぐさ。']};
  CATALOG.companions.concat(CATALOG.personalities,CATALOG.packs).forEach(function(d){d.labelJa=catalogJa[d.id][0];d.descJa=catalogJa[d.id][1];});
  // What the FREE base app includes (no purchase).
  var FREE_TIER = {
    pet: { defaults: ['cat'], baseActions: ['idle', 'walk', 'run', 'jump', 'sit', 'sleep'],
           personalities: ['calm', 'playful'], generations: 0 },
    character: { defaults: ['mong'], baseActions: ['idle', 'wave', 'walk', 'run', 'jump', 'sleep'],
           personalities: ['calm', 'cheerful'], generations: 0 }
  };

  function lsKey(app) { return 'companion-store-' + app; }

  function Store(app, options) {
    if (app !== 'pet' && app !== 'character') throw new Error('Store: app must be "pet" or "character"');
    options=options||{};this.app = app;this._listeners=[];this._busy=false;this.pendingDrift=null;
    this.now=options.now||Date.now;this.readOnly=!!options.readOnly;this.sessionOnly=!!options.sessionOnly;
    this._writer=options.writer||(typeof localStorage!=='undefined'?localStorage:null);
    if(!this._writer)this.sessionOnly=true;
    if(!this.sessionOnly&&!this.readOnly){try{this._writer.setItem(lsKey(app)+'-probe','1');this._writer.removeItem(lsKey(app)+'-probe');this._worked=true;}catch(e){this.sessionOnly=true;}}

    this.state = { companions: [], personalities: [], packs: [], generations: 0, demoUnlock: false };
    this._load();
  }

  Store.prototype._load = function () {
    try {
      if (!this._writer || this.sessionOnly) return;
      var raw = this._writer.getItem(lsKey(this.app));
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        // NOTE: a legacy `pro` flag from the old model is ignored on
        // purpose — there is no Pro unlock anymore.
        if (Array.isArray(s.companions)) this.state.companions = s.companions.filter(function (c) { return typeof c === 'string'; });
        if (Array.isArray(s.personalities)) this.state.personalities = s.personalities.filter(function (p) { return typeof p === 'string'; });
        if (Array.isArray(s.packs)) this.state.packs = s.packs.filter(function (p) { return typeof p === 'string'; });
        if (typeof s.generations === 'number') this.state.generations = Math.max(0, Math.floor(s.generations));
        if (typeof s.demoUnlock === 'boolean') this.state.demoUnlock = s.demoUnlock;
        if(global.CompanionExperience && s.experience && s.experience.version===1)this.state=global.CompanionExperience.sanitize(this.app,s,this.now());
        else {this.state.revision=0;this.state.schemaVersion=2;}

      }
    } catch (e) { /* corrupted storage: start clean, never throw */ }
  };

  Store.prototype._save = function () {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(lsKey(this.app), JSON.stringify(this.state));
    } catch (e) { /* storage unavailable (private mode): entitlements are session-only */ }
  };

  // --- Catalog lookups (scoped to this app where ids repeat) ---------
  function findCompanion(app, id) {
    for (var i = 0; i < CATALOG.companions.length; i++) {
      var c = CATALOG.companions[i];
      if (c.app === app && c.id === id) return c;
    }
    return null;
  }
  function findPersonality(app, id) {
    for (var i = 0; i < CATALOG.personalities.length; i++) {
      var p = CATALOG.personalities[i];
      if (p.app === app && p.id === id) return p;
    }
    return null;
  }
  function findPack(id) {
    for (var i = 0; i < CATALOG.packs.length; i++) {
      if (CATALOG.packs[i].id === id) return CATALOG.packs[i];
    }
    return null;
  }

  // --- Queries -------------------------------------------------------
  // The free default companion is always owned.
  Store.prototype.ownsCompanion = function (id) {
    if (this.state.demoUnlock) return true;
    if (FREE_TIER[this.app].defaults.indexOf(id) !== -1) return true;
    return this.state.companions.indexOf(id) !== -1;
  };
  Store.prototype.ownedCompanions = function () {
    var self = this;
    return CATALOG.companions.filter(function (c) { return c.app === self.app && self.ownsCompanion(c.id); });
  };
  // A free personality is always owned; a paid one needs a purchase.
  Store.prototype.ownsPersonality = function (id) {
    if (this.state.demoUnlock) return true;
    if (FREE_TIER[this.app].personalities.indexOf(id) !== -1) return true;
    return this.state.personalities.indexOf(id) !== -1;
  };
  Store.prototype.ownedPersonalities = function () {
    var self = this;
    return CATALOG.personalities.filter(function (p) { return p.app === self.app && self.ownsPersonality(p.id); });
  };
  // "packs" is the owned shop-item list: action packs, costumes and
  // toys/props all live here (they are all individually priced items).
  Store.prototype.ownsPack = function (packId) {
    if (this.state.demoUnlock) return true;
    return this.state.packs.indexOf(packId) !== -1;
  };
  Store.prototype.ownedPacks = function () {
    var self = this;
    return CATALOG.packs.filter(function (p) { return p.app === self.app && self.ownsPack(p.id); });
  };
  // Generations are never included for free — only purchased ones count.
  Store.prototype.generationsLeft = function () {
    return this.state.generations;
  };
  // The rig motions are the free engine: the mock brain and the LLM
  // prompt already use all of them, so they are never gated. What is
  // sold is content (companions, personalities, action functions),
  // not the rig. Kept for API compatibility with the old store.
  Store.prototype.availableActions = function (baseActions, allActions) {
    return (allActions || []).slice();
  };
  Store.prototype.priceOf = function (id) {
    var found = findCompanion(this.app, id);
    if (found) return found;
    found = findPersonality(this.app, id);
    if (found) return found;
    found = findPack(id);
    if (found) return found.app===this.app?found:null;
    found=CATALOG.snackPacks.find(p=>p.id===id&&p.app===this.app);if(found)return found;
    if (id === 'generation') return CATALOG.generation;
    if (id === 'generation-5') return CATALOG.generationBundle;
    if (id === 'full47-pack') return CATALOG.full47Pack;
    // Costumes / objects live in shared/items.js; merge them in when
    // that module is loaded (script order: items.js before store use).
    if (typeof global !== 'undefined' && global.CompanionItems && global.CompanionItems.byId) {
      found = global.CompanionItems.byId(id, this.app);
      if(found&&found.kind==='snack')return null;
    }
    return found;
  };

  // --- Demo-only mutations (NOT a purchase) --------------------------
  // In the shipped app these are replaced by the store's purchase flow
  // (StoreKit / Steamworks / Stripe). They exist so the demo can show
  // the locked/unlocked states and so Park can try packs before launch.
  Store.prototype.demoGrant = function (id) {
    if (findCompanion(this.app, id)) {
      if (this.state.companions.indexOf(id) === -1) this.state.companions.push(id);
    } else if (findPersonality(this.app, id)) {
      if (this.state.personalities.indexOf(id) === -1) this.state.personalities.push(id);
    } else if (id === 'generation') { this.state.generations += 1; }
    else if (id === 'generation-5') { this.state.generations += 5; }
    else if (this.priceOf(id)) {
      if (this.state.packs.indexOf(id) === -1) this.state.packs.push(id);
    } else { return false; }
    this._save();
    return true;
  };
  Store.prototype.demoUnlockAll = function (on) {
    this.state.demoUnlock = !!on;
    this._save();
    return this.state.demoUnlock;
  };
  Store.prototype.demoReset = function () {
    this.state = { companions: [], personalities: [], packs: [], generations: 0, demoUnlock: false };
    this._save();
  };
  Store.prototype.useGeneration = function () {
    if (this.generationsLeft() <= 0) return false;
    this.state.generations -= 1;
    this._save();
    return true;
  };

  // v2 feature mutations: write a cloned snapshot once, then publish once.
  function experience(){if(!global.CompanionExperience)throw new Error('experience.js must load before feature APIs');return global.CompanionExperience;}
  function items(){return global.CompanionItems;}
  Store.prototype.subscribe=function(fn){this._listeners.push(fn);return ()=>{this._listeners=this._listeners.filter(x=>x!==fn);};};
  Store.prototype._publish=function(result){this.lastResult=result;this._publishing=true;try{this._listeners.forEach(fn=>fn(result,this.state));}finally{this._publishing=false;}};
  Store.prototype._persist=function(next,result){
    if(this.readOnly||this._publishing)return Object.assign(result,{ok:false,code:'busy',persisted:false});
    next.revision=(this.state.revision||0)+1;
    try{if(!this.sessionOnly){this._writer.setItem(lsKey(this.app),JSON.stringify(next));this._worked=true;}}
    catch(e){return Object.assign(result,{ok:false,code:'storage-failed',deltas:{},persisted:false});}
    this.state=next;result.persisted=!this.sessionOnly;this._publish(result);return result;
  };
  Store.prototype.initializeExperience=function(opts){
    if(this.state.experience&&this.state.experience.version===1)return {ok:true,persisted:!this.sessionOnly};
    var E=experience(),s=E.copy(this.state),o=opts||{},now=this.now();s.experience=E.defaults(this.app,now);
    if(this.app==='pet'&&o.legacyPetState)s.experience.pet=Object.assign({},s.experience.pet,o.legacyPetState,{health:80});
    var id=o.legacyIdentity||{};s.experience.presentation={companionId:id.species||id.companionId||(this.app==='pet'?'cat':'mong'),costumeId:id.costumeId||null,lang:o.lang==='ja'?'ja':'en',thoughtsEnabled:true};
    E.sanitize(this.app,s,now);s.experience.score.seenOwned=E.copy([].concat(CATALOG.companions,CATALOG.personalities,CATALOG.packs,items().permanentItemsFor(this.app)).filter(d=>d.app===this.app&&!d.free&&E.owns(this.app,s,d.id)).map(d=>E.qualified(this.app,d)));
    if(this.readOnly){this.state=s;return {ok:true,code:'read-only',persisted:false};}
    var initialized=this._persist(s,{ok:true,code:'initialized',deltas:{},eventId:''});if(!initialized.ok){this.state=s;this.readOnly=true;this.initializationFailed=true;}return initialized;
  };
  Store.prototype.ownsItem=function(id,opts){return experience().owns(this.app,this.state,id,opts&&opts.allowDemoPreview);};
  Store.prototype.snackCount=function(id){var d=items().byId(id,this.app);return d&&d.kind==='snack'?(this.state.snacks||{})[id]||0:0;};
  Store.prototype.snackInventory=function(){var inv={};items().snacksFor(this.app).forEach(d=>{inv[d.id]=this.snackCount(d.id);});return inv;};
  Store.prototype.previewSnack=function(id,now){return experience().previewInteraction(this.app,this.state,{id:'preview',type:'snack-given',itemId:id,source:'user'},now==null?this.now():now);};
  Store.prototype.commitInteraction=function(event,reducer){
    var E=experience();if(reducer&&reducer!==E.reduce)return {ok:false,code:'unknown-item',deltas:{}};
    if(this._busy||this.readOnly)return {ok:false,code:'busy',deltas:{}};
    this._busy=true;try{var s=E.copy(this.state);if(this.pendingDrift)this._applyDrift(s,this.pendingDrift);
      var r=E.reduce(this.app,s,event,this.now());if(!r.ok)return r;var saved=this._persist(s,r);if(saved.ok)this.pendingDrift=null;return saved;
    }finally{this._busy=false;}
  };
  Store.prototype.consumeSnack=function(id,context){return this.commitInteraction({id:context&&context.id||experience().eventId(),type:'snack-given',itemId:id,source:'user'});};
  Store.prototype._applyDrift=function(s,d){
    if(d.baseRevision!==this.state.revision)return false;
    var key=this.app==='pet'?'pet':'relationship',current=s.experience[key];
    Object.keys(current).forEach(k=>{if(Number.isFinite(d.model[k]))current[k]=Math.round(d.model[k]*1e4)/1e4;else if(k==='lastThoughtFacts'&&Array.isArray(d.model[k]))current[k]=d.model[k].filter(v=>typeof v==='string').slice(-8);});
    s.experience.activeSec=d.activeSec;experience().advanceClock(s.experience,this.now());return true;
  };
  Store.prototype.stageDrift=function(model,activeSec,baseRevision){if(baseRevision!==this.state.revision||this.readOnly)return false;this.pendingDrift={model:experience().copy(model),activeSec:activeSec,baseRevision:baseRevision};return true;};
  Store.prototype.flushDrift=function(modelSnapshot,baseRevision){
    var d=modelSnapshot?{model:modelSnapshot.model||modelSnapshot,activeSec:modelSnapshot.activeSec==null?this.state.experience.activeSec:modelSnapshot.activeSec,baseRevision:baseRevision}:this.pendingDrift;
    if(!d)return {ok:true,code:'unchanged'};if(d.baseRevision!==this.state.revision)return {ok:false,code:'duplicate'};
    var s=experience().copy(this.state);this._applyDrift(s,d);var r=this._persist(s,{ok:true,code:'drift',deltas:{},eventId:''});if(r.ok)this.pendingDrift=null;return r;
  };
  Store.prototype.updatePresentation=function(patch){
    var E=experience(),s=E.copy(this.state),p=s.experience.presentation;
    if(this.pendingDrift)this._applyDrift(s,this.pendingDrift);
    for(var k of Object.keys(patch)){if(!['costumeId','companionId','lang','thoughtsEnabled'].includes(k))return {ok:false,code:'unknown-item'};
      var v=patch[k];if(k==='costumeId'&&v!==null){var d=items().byId(v,this.app);if(!d||d.kind!=='costume'||!this.ownsItem(v))return {ok:false,code:'not-owned'};}
      if(k==='companionId'&&!FREE_TIER[this.app].defaults.concat(CATALOG.companions.filter(d=>d.app===this.app).map(d=>d.id)).includes(v))return {ok:false,code:'unknown-item'};
      if(k==='companionId'&&!this.ownsItem(v))return {ok:false,code:'not-owned'};
      if(k==='lang'&&!['en','ja'].includes(v)||k==='thoughtsEnabled'&&typeof v!=='boolean')return {ok:false,code:'unknown-item'};p[k]=v;
    }
    var r=this._persist(s,{ok:true,code:'presentation',deltas:{},eventId:''});if(r.ok)this.pendingDrift=null;return r;
  };
  Store.prototype.commitScene=function(draft,eventId){
    var E=experience();if(this.state.experience.score.processedIds.includes(eventId))return {ok:false,code:'duplicate'};
    var s=E.copy(this.state);if(this.pendingDrift)this._applyDrift(s,this.pendingDrift);
    s.experience.scene=global.PhotoScene.validate(this.app,draft,id=>E.owns(this.app,s,id));
    var summaries=[];s.experience.scene.objects.slice().sort((a,b)=>a.order-b.order).forEach(o=>{
      var d=items().byId(o.itemId,this.app);if(d.kind!=='scenery')return;
      var r=E.reduce(this.app,s,{id:eventId+':'+o.itemId,type:'scene-used',itemId:o.itemId,source:'user'},this.now());if(r.ok)summaries.push(r);
    });
    var r=E.reduce(this.app,s,{id:eventId,type:'scene-layout-applied',source:'user'},this.now());r.summaries=summaries;if(r.ok){r.deltas={};summaries.forEach(child=>Object.keys(child.deltas).forEach(k=>r.deltas[k]=(r.deltas[k]||0)+child.deltas[k]));}
    if(r.ok)r=this._persist(s,r);if(r.ok)this.pendingDrift=null;return r;
  };
  var legacyGrant=Store.prototype.demoGrant,legacyReset=Store.prototype.demoReset,legacyUnlock=Store.prototype.demoUnlockAll,legacyGeneration=Store.prototype.useGeneration;
  Store.prototype.demoGrant=function(id){
    var d=this.priceOf(id);if(!d||d.kind==='snack')return false;
    if(!this.state.experience){if(d.kind==='snack-pack')return false;return legacyGrant.call(this,id);}
    var E=experience(),s=E.copy(this.state);if(this.pendingDrift)this._applyDrift(s,this.pendingDrift);var event={id:E.eventId(),type:'item-acquired',itemId:id,source:'demo'},r;
    if(d.kind==='snack-pack'){
      if(d.contents.some(c=>s.snacks[c.snackId]+c.count>999)){this.lastResult={ok:false,code:'full'};return false;}
      d.contents.forEach(c=>{s.snacks[c.snackId]+=c.count;});r={ok:true,code:'snack-pack-added',eventId:event.id,deltas:{}};
    }else if(id==='generation'||id==='generation-5'){s.generations+=d.count||1;r={ok:true,code:'generation-added',eventId:event.id,deltas:{}};}
    else{if(E.owns(this.app,s,id))return true;var key=d.kind==='companion'?'companions':d.kind==='personality'?'personalities':'packs';s[key].push(id);
      r=E.reduce(this.app,s,event,this.now());if(r.code==='duplicate')r={ok:true,code:'visual-only',eventId:event.id,deltas:{}};}
    if(!r.ok)return false;var saved=this._persist(s,r);if(saved.ok)this.pendingDrift=null;this.lastResult=saved;return saved.ok;
  };
  Store.prototype.demoUnlockAll=function(on){if(!this.state.experience)return legacyUnlock.call(this,on);var s=experience().copy(this.state);s.demoUnlock=!!on;var r=this._persist(s,{ok:true,code:'preview',eventId:'',deltas:{}});return r.ok&&s.demoUnlock;};
  Store.prototype.demoReset=function(){
    if(!this.state.experience)return legacyReset.call(this);var E=experience(),s=E.copy(this.state);if(this.pendingDrift)this._applyDrift(s,this.pendingDrift);
    s.companions=[];s.personalities=[];s.packs=[];s.generations=0;s.demoUnlock=false;Object.keys(s.snacks).forEach(k=>s.snacks[k]=0);
    s.experience.presentation.costumeId=null;s.experience.presentation.companionId=FREE_TIER[this.app].defaults[0];
    if(global.PhotoScene)s.experience.scene=global.PhotoScene.validate(this.app,s.experience.scene,id=>E.owns(this.app,s,id));
    var r=this._persist(s,{ok:true,code:'reset',eventId:'',deltas:{}});if(r.ok)this.pendingDrift=null;return r;
  };
  Store.prototype.useGeneration=function(){if(!this.state.experience)return legacyGeneration.call(this);if(!this.state.generations)return false;var s=experience().copy(this.state);s.generations--;return this._persist(s,{ok:true,code:'generation-used',eventId:'',deltas:{}}).ok;};
  Store.open=async function(app){
    var release=null,store;
    if(!global.navigator||!navigator.locks)return new Store(app,{sessionOnly:true});
    var acquired=await new Promise(resolve=>{navigator.locks.request(lsKey(app),{ifAvailable:true},async lock=>{resolve(!!lock);if(lock)await new Promise(done=>{release=done;});});});
    store=new Store(app,{readOnly:!acquired});store.releaseWriter=function(){if(release)release();release=null;store.readOnly=true;};return store;
  };

  var api = { Store: Store, CATALOG: CATALOG, FREE_TIER: FREE_TIER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.CompanionStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
