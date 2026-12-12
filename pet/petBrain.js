/* petBrain.js — Mock pet brain + pet state + autonomous loops.
 * Dependency-free, no build step. Works in browser (window.PetBrain)
 * and in Node for smoke tests (module.exports when available).
 *
 * Three pieces, all headless-testable:
 *   1. PetState   — Tamagotchi-lite needs: hunger / energy / affection
 *                    (0..100, drift slowly, recovered by feed / nap /
 *                    petting / play). Food is free with a 30-min
 *                    cooldown — never paywalled (see PET-PLAN.md §3).
 *   2. MockPetBrain — rule-based stand-in for the LLM. Keywords in
 *                    English + Japanese + Korean; replies come back in
 *                    the language the user wrote in (ja > ko > en).
 *                    Output matches the pet PROTOCOL below so swapping
 *                    in a real LLM needs no change in index.html:
 *                    { reply, emotion, action, duration, move?, voice? }
 *   3. PetPlayLoop + AmbientLoop — the two autonomous loops from
 *                    PET-PLAN.md §8. Pure logic, no DOM: the page
 *                    passes a mover/rig context and renders events.
 *
 * Pet LLM (BYO) helpers at the bottom: buildPetSystemPrompt +
 * parsePetResponse. The API key is NEVER stored here — the page keeps
 * it in a session variable only (see index.html).
 */
(function (global) {
  'use strict';

  var PET_EMOTIONS = ['happy', 'sad', 'sleepy', 'hungry', 'playful', 'neutral'];
  var PET_ACTIONS = ['idle', 'walk', 'run', 'jump', 'sit', 'sleep', 'wave', 'nod',
                     'shake', 'tilt', 'bounce', 'droop', 'eat'];
  var SPEEDS = ['sneak', 'walk', 'run'];

  // --- JPY prices (PRICING.md) for items whose catalog entry in
  // shared/store.js only carries USD + JPY. Single source of truth
  // for the pet app's JPY display; smoke-pet checks it against
  // PRICING.md. Costumes/toys carry priceJpy in shared/items.js.
  var PET_JPY_PRICES = {
    dog: 450, rabbit: 450, shy: 150, mischievous: 150,
    'pet-play': 450, 'pet-food': 450, 'pet-rest': 450,
    generation: 150, 'generation-5': 600
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  // ==================================================================
  // 1. PetState — hunger / energy / affection
  // ==================================================================
  // Drift rates are per second: hunger empties in ~80 min, energy in
  // ~2.5 h idle, affection in ~3.5 h. Slow enough to feel like a pet,
  // fast enough that a demo session shows the signals.
  var DRIFT = { hunger: 0.02, energy: 0.011, affection: 0.008 };
  var FEED_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes
  var FEED_AMOUNT = 35;

  function PetState(opts) {
    opts = opts || {};
    this.hunger = Number.isFinite(opts.hunger) ? clamp(opts.hunger, 0, 100) : 80;
    this.energy = Number.isFinite(opts.energy) ? clamp(opts.energy, 0, 100) : 80;
    this.affection = Number.isFinite(opts.affection) ? clamp(opts.affection, 0, 100) : 70;
    this.lastFedAt = Number.isFinite(opts.lastFedAt) ? Math.max(0, opts.lastFedAt) : 0;
    this.health = Number.isFinite(opts.health) ? clamp(opts.health, 0, 100) : 80;
    this.sleeping = false;
  }

  // dtSec: seconds since the last tick. opts.sleeping: pet is napping.
  PetState.prototype.tick = function (dtSec, opts) {
    dtSec = Number.isFinite(dtSec) ? Math.max(0, dtSec) : 0;
    var sleeping = !!(opts && opts.sleeping);
    var rate = -0.10 - (this.hunger < 20 ? .20 : 0) - (this.energy < 15 ? .10 : 0) + (this.hunger >= 50 && this.energy >= 50 ? .30 : 0) + (sleeping && this.hunger >= 30 ? .50 : 0);
    this.health = clamp(this.health + rate * dtSec / 60, 0, 100);
    this.hunger = clamp(this.hunger - DRIFT.hunger * dtSec, 0, 100);
    if (sleeping) this.energy = clamp(this.energy + 0.4 * dtSec, 0, 100);
    else this.energy = clamp(this.energy - DRIFT.energy * dtSec, 0, 100);
    this.affection = clamp(this.affection - DRIFT.affection * dtSec, 0, 100);
    return this.status();
  };

  // Feed: free, but a 30-minute cooldown stops spam-feeding.
  PetState.prototype.feed = function (nowMs) {
    nowMs = typeof nowMs === 'number' ? nowMs : Date.now();
    var waitMs = (this.lastFedAt + FEED_COOLDOWN_MS) - nowMs;
    if (waitMs > 0) return { ok: false, waitMs: waitMs };
    this.lastFedAt = nowMs;
    this.hunger = clamp(this.hunger + FEED_AMOUNT, 0, 100);
    this.health = clamp(this.health + 2, 0, 100);
    return { ok: true, waitMs: 0, hunger: this.hunger };
  };
  PetState.prototype.feedCooldownLeftMs = function (nowMs) {
    nowMs = typeof nowMs === 'number' ? nowMs : Date.now();
    return Math.max(0, (this.lastFedAt + FEED_COOLDOWN_MS) - nowMs);
  };

  // Petting: affection up, a little energy back (comfort).
  PetState.prototype.pet = function () {
    this.affection = clamp(this.affection + 8, 0, 100);
    this.energy = clamp(this.energy + 1, 0, 100);
    return { affection: this.affection, energy: this.energy };
  };

  // Play costs energy, gains affection.
  PetState.prototype.play = function (energyCost) {
    this.energy = clamp(this.energy - (energyCost || 1), 0, 100);
    this.affection = clamp(this.affection + 2, 0, 100);
    return { energy: this.energy, affection: this.affection };
  };

  // The pet's most urgent need, or null when it is content.
  // Thresholds match PET-PLAN.md §3 (the pet signals first).
  PetState.prototype.needs = function () {
    if (this.hunger < 30) return 'hungry';
    if (this.energy < 25) return 'tired';
    if (this.affection < 30) return 'lonely';
    if (this.health < 30) return 'rest';
    return null;
  };

  PetState.prototype.status = function () {
    return { hunger: this.hunger, energy: this.energy, affection: this.affection, health: this.health, needs: this.needs() };
  };

  PetState.prototype.toJSON = function () {
    return { hunger: this.hunger, energy: this.energy, affection: this.affection, health: this.health, lastFedAt: this.lastFedAt };
  };
  PetState.fromJSON = function (data) {
    if (!data || typeof data !== 'object') return new PetState();
    return new PetState(data);
  };

  // ==================================================================
  // 2. MockPetBrain — keyword rules (EN + JA + KO), replies in the
  //    language the user wrote in (Japanese > Korean > English).
  // ==================================================================
  function detectLang(text) {
    if (/[\u3040-\u30ff]/.test(text)) return 'ja';
    if (/[\uac00-\ud7a3]/.test(text)) return 'ko';
    return 'en';
  }

  // reply: { en, ja, ko }. move: { x, speed, style } (x is 0..1).
  var RULES = [
    { re: /(hello|hi\b|hey|こんにちは|こんにちわ|안녕|하이)/i, emotion: 'happy', action: 'wave', duration: 2,
      reply: { en: 'Hi! I was waiting for you. Let\'s play!',
               ja: 'こんにちは！待ってたよ。一緒に遊ぼう！',
               ko: '안녕! 기다리고 있었어. 같이 놀자!' } },
    { re: /(feed|food|eat|hungry|treat|snack|밥|먹|배고|간식|ごはん|ご飯|おやつ|たべ|おなか)/i, emotion: 'hungry', action: 'eat', duration: 4,
      reply: { en: 'Nom nom nom! That was delicious. Thank you!',
               ja: 'モグモグ…おいしい！ありがとう！',
               ko: '냠냠… 맛있다! 고마워!' } },
    { re: /(play|ball|toy|fetch|놀|공|장난감|あそ|遊|ボール|おもちゃ)/i, emotion: 'playful', action: 'run', duration: 4,
      reply: { en: 'Yes! Throw it, throw it! I\'ll catch it!',
               ja: 'やった！投げて、投げて！取ってくるよ！',
               ko: '좋아! 던져, 던져! 물어올게!' } },
    { re: /(sleep|nap|tired|자|졸|잘 자|ねむ|眠|おやすみ|つか)/i, emotion: 'sleepy', action: 'sleep', duration: 6,
      reply: { en: 'Zzz… just a little nap. Wake me up later…',
               ja: 'Zzz…ちょっとだけお昼寝するね…',
               ko: '쿨쿨… 잠깐만 낮잠 잘게…' } },
    { re: /(pet|stroke|cute|pretty|good boy|good girl|쓰다듬|예쁘|귀여|なで|撫で|かわいい|いい子)/i, emotion: 'happy', action: 'bounce', duration: 2,
      reply: { en: 'Hehe! That tickles. Pet me more!',
               ja: 'へへ！くすぐったいよ。もっとなでて！',
               ko: '헤헤! 간지러워. 더 쓰다듬어줘!' } },
    { re: /(jump|점프|ジャンプ|とび)/i, emotion: 'playful', action: 'jump', duration: 1,
      reply: { en: 'Boing! Did you see how high I jumped?',
               ja: 'ぴょん！高く跳べたでしょ？',
               ko: '뿅! 높이 뛰었지?' } },
    { re: /(walk|stroll|산책|걸어|さんぽ|散歩|歩)/i, emotion: 'neutral', action: 'walk', duration: 4,
      reply: { en: 'A walk sounds nice. Slow and easy, okay?',
               ja: 'お散歩いいね。ゆっくり行こう？',
               ko: '산책 좋아. 천천히 가자?' } },
    { re: /(come here|come|おいで|こっち|이리 와|이리와)/i, emotion: 'happy', action: 'run', duration: 4,
      move: { x: 0.5, speed: 'run', style: 'direct' },
      reply: { en: 'Coming, coming! I\'m right here!',
               ja: 'はーい！今行くよ！',
               ko: '가고 있어! 여기 왔어!' } },
    { re: /(go left|left|왼쪽|ひだり|左)/i, emotion: 'neutral', action: 'walk', duration: 4,
      move: { x: 0.08, speed: 'walk', style: 'direct' },
      reply: { en: 'To the left! Slowly, slowly…',
               ja: '左だね！ゆっくり、ゆっくり…',
               ko: '왼쪽으로! 천천히…' } },
    { re: /(go right|right|오른쪽|みぎ|右)/i, emotion: 'neutral', action: 'walk', duration: 4,
      move: { x: 0.92, speed: 'walk', style: 'direct' },
      reply: { en: 'To the right! I\'ll go over there!',
               ja: '右だね！あっちまで行くよ！',
               ko: '오른쪽으로! 저기까지 갈게!' } },
    { re: /(sad|lonely|upset|슬프|외로|さみし|寂し|かなし|悲し)/i, emotion: 'sad', action: 'idle', duration: 3,
      reply: { en: 'It\'s okay, I\'m here. I\'ll stay right beside you.',
               ja: '大丈夫、ここにいるよ。ずっとそばにいるからね。',
               ko: '괜찮아, 내가 여기 있잖아. 옆에 있을게.' } },
    { re: /(thank|고마|감사|ありがとう)/i, emotion: 'happy', action: 'nod', duration: 1,
      reply: { en: 'You\'re welcome! I love being with you.',
               ja: 'どういたしまして！一緒にいられて嬉しいな。',
               ko: '천만에! 너랑 같이 있어서 좋아.' } },
    { re: /(your name|who are you|이름|누구야|名前|だれ)/i, emotion: 'playful', action: 'nod', duration: 2,
      reply: { en: 'I\'m your desktop pet! I live on your screen and I love snacks, naps and playtime.',
               ja: 'ぼくはデスクトップペットだよ！画面の上に住んでて、おやつとお昼寝と遊ぶのが大好き！',
               ko: '나는 네 데스크톱 펫이야! 화면 위에 살고, 간식·낮잠·놀이를 좋아해.' } }
  ];

  var FALLBACKS = [
    { emotion: 'playful', action: 'tilt', duration: 1,
      reply: { en: 'Hm? Tilt… What was that? Tell me more!',
               ja: 'ん？なになに？もっと教えて！',
               ko: '응? 뭐라고? 더 자세히 말해줘!' } },
    { emotion: 'neutral', action: 'idle', duration: 2,
      reply: { en: 'Purr… I\'m listening. Go on!',
               ja: 'ゴロゴロ…聞いてるよ。続けて！',
               ko: '그르릉… 듣고 있어. 계속해!' } },
    { emotion: 'happy', action: 'bounce', duration: 1,
      reply: { en: 'Wiggle wiggle! That sounds fun!',
               ja: 'わくわく！それ楽しそう！',
               ko: '신나신나! 재밌겠다!' } }
  ];

  function respond(text, state) {
    var input = String(text == null ? '' : text);
    var lang = detectLang(input);
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i].re.test(input)) {
        var out = { reply: RULES[i].reply[lang] || RULES[i].reply.en,
                    emotion: RULES[i].emotion, action: RULES[i].action, duration: RULES[i].duration };
        if (RULES[i].move) out.move = clone(RULES[i].move);
        return out;
      }
    }
    // Hungry / tired / lonely pets answer from their needs first.
    if (state && state.needs) {
      var need = state.needs();
      if (need === 'hungry') return { reply: lang === 'ja' ? 'おなかすいた…ごはんちょうだい！' : lang === 'ko' ? '배고파… 밥 줘!' : 'I\'m hungry… food please!', emotion: 'hungry', action: 'eat', duration: 2 };
      if (need === 'tired') return { reply: lang === 'ja' ? 'ねむい…ちょっと休ませて…' : lang === 'ko' ? '피곤해… 잠깐 쉴게…' : 'I\'m sleepy… let me rest a little…', emotion: 'sleepy', action: 'sleep', duration: 4 };
      if (need === 'lonely') return { reply: lang === 'ja' ? 'さみしいよ…なでて？' : lang === 'ko' ? '외로워… 쓰다듬어줘?' : 'I\'m lonely… will you pet me?', emotion: 'sad', action: 'idle', duration: 2 };
    }
    var pick = FALLBACKS[input.length % FALLBACKS.length];
    return { reply: pick.reply[lang] || pick.reply.en, emotion: pick.emotion, action: pick.action, duration: pick.duration };
  }

  function validate(out) {
    if (!out || typeof out !== 'object') return false;
    if (typeof out.reply !== 'string' || out.reply.length === 0) return false;
    if (PET_EMOTIONS.indexOf(out.emotion) === -1) return false;
    if (PET_ACTIONS.indexOf(out.action) === -1) return false;
    if (typeof out.duration !== 'number' || out.duration < 0 || out.duration > 30) return false;
    if (out.move != null) {
      if (typeof out.move !== 'object') return false;
      if (typeof out.move.x !== 'number' || out.move.x < 0 || out.move.x > 1) return false;
      if (SPEEDS.indexOf(out.move.speed) === -1) return false;
      if (out.move.style != null && ['direct', 'wander'].indexOf(out.move.style) === -1) return false;
    }
    if (out.voice != null && typeof out.voice !== 'boolean') return false;
    return true;
  }

  // ==================================================================
  // Pet personalities (PET-PLAN.md §5). Mover knobs use the same
  // shape as mvp/personality.js so Mover.setPersonality accepts them.
  // Free: calm + playful. Paid ($0.99 each): shy + mischievous.
  // ==================================================================
  var PET_PROFILES = {
    calm: {
      id: 'calm', nameEn: 'Calm', nameJa: 'おっとり',
      systemPrompt: 'Personality: You are a calm, gentle pet. You move slowly and rarely, you like naps and quiet company, and you comfort the user with soft, unhurried behaviour. Use idle, nod and walk — almost never run or jump.',
      energy: 0.3, speedMul: 0.7, wanderMin: 12, wanderMax: 25, runChance: 0.02, restlessness: 0.25,
      emotionBias: { neutral: 0.4, sleepy: 0.25, happy: 0.2, sad: 0.15 },
      actionBias: { idle: 0.4, sit: 0.25, walk: 0.2, nod: 0.15 }
    },
    playful: {
      id: 'playful', nameEn: 'Playful', nameJa: '元気',
      systemPrompt: 'Personality: You are a playful, energetic pet. You move around the desktop a lot, you chase toys, jump and bounce, and you love playtime. Your replies are short, upbeat and full of excitement. Use run, jump and bounce a lot.',
      energy: 0.9, speedMul: 1.3, wanderMin: 4, wanderMax: 9, runChance: 0.35, restlessness: 0.85,
      emotionBias: { playful: 0.45, happy: 0.35, neutral: 0.2 },
      actionBias: { run: 0.3, jump: 0.2, bounce: 0.2, walk: 0.2, wave: 0.1 }
    },
    shy: {
      id: 'shy', nameEn: 'Shy', nameJa: 'シャイ',
      systemPrompt: 'Personality: You are a shy pet. You keep a little distance, peek at the user from the corner of the screen, and warm up slowly — then you show affection all at once. You tilt your head a lot and hide behind things. Keep replies short and soft.',
      energy: 0.45, speedMul: 0.9, wanderMin: 10, wanderMax: 20, runChance: 0.05, restlessness: 0.35,
      emotionBias: { neutral: 0.4, sad: 0.2, happy: 0.25, sleepy: 0.15 },
      actionBias: { tilt: 0.35, idle: 0.3, walk: 0.2, droop: 0.15 }
    },
    mischievous: {
      id: 'mischievous', nameEn: 'Mischievous', nameJa: 'いたずら',
      systemPrompt: 'Personality: You are a mischievous pet. You suddenly dash across the screen, pounce on toys for no reason, and tease the user playfully. You are curious about everything and love surprises. Keep replies short and cheeky. Use run, jump and pounce-like actions a lot.',
      energy: 0.85, speedMul: 1.5, wanderMin: 3, wanderMax: 8, runChance: 0.45, restlessness: 0.95,
      emotionBias: { playful: 0.4, happy: 0.35, hungry: 0.15, neutral: 0.1 },
      actionBias: { run: 0.3, jump: 0.25, walk: 0.2, bounce: 0.15, wave: 0.1 }
    }
  };
  var PET_PROFILE_IDS = Object.keys(PET_PROFILES);
  var FREE_PROFILE_IDS = ['calm', 'playful'];

  function getPetProfile(id) {
    if (!id || !PET_PROFILES[id]) return null;
    return clone(PET_PROFILES[id]);
  }
  function pickWeighted(weights, rand) {
    rand = rand || Math.random;
    var keys = Object.keys(weights || {});
    var total = 0;
    keys.forEach(function (k) { total += weights[k]; });
    if (total <= 0 || !keys.length) return null;
    var r = rand() * total;
    for (var i = 0; i < keys.length; i++) {
      r -= weights[keys[i]];
      if (r <= 0) return keys[i];
    }
    return keys[keys.length - 1];
  }
  // Tint a mock-brain output with the personality: only re-rolls a
  // plain neutral/idle answer, never overrides an explicit one.
  function applyPetProfileToOutput(out, profile, rand) {
    if (!profile || !out) return out;
    var next = clone(out);
    if (next.emotion === 'neutral' && profile.emotionBias) {
      var e = pickWeighted(profile.emotionBias, rand);
      if (e && PET_EMOTIONS.indexOf(e) !== -1) next.emotion = e;
    }
    if (next.action === 'idle' && profile.actionBias) {
      var a = pickWeighted(profile.actionBias, rand);
      if (a && PET_ACTIONS.indexOf(a) !== -1) next.action = a;
    }
    return next;
  }

  // Idle behaviour: call every frame with dt; returns an idle action
  // object or null. Cadence: look-around every ~9s, wave rarely.
  function MockPetBrain() {
    this._idleIn = 6 + Math.random() * 4;
    this._waveIn = 40 + Math.random() * 20;
  }
  MockPetBrain.prototype.respond = function (text, state) { return respond(text, state); };
  MockPetBrain.prototype.validate = validate;
  MockPetBrain.prototype.tick = function (dt) {
    this._idleIn -= dt;
    this._waveIn -= dt;
    if (this._waveIn <= 0) {
      this._waveIn = 45 + Math.random() * 25;
      return { emotion: 'happy', action: 'wave', duration: 2 };
    }
    if (this._idleIn <= 0) {
      this._idleIn = 7 + Math.random() * 6;
      var roll = Math.random();
      if (roll < 0.4) return { emotion: 'neutral', action: 'idle', duration: 1, look: roll < 0.2 ? -8 : 8 };
      if (roll < 0.65) return { emotion: 'playful', action: 'tilt', duration: 1 };
      return { emotion: 'neutral', action: 'idle', duration: 1 };
    }
    return null;
  };

  // ==================================================================
  // 3a. PetPlayLoop — autonomous toy play (PET-PLAN.md §8.1).
  //     idle -> notice -> approach -> interact -> play -> done -> idle
  //     Uses shared/items.js ToyInstance + pickInteraction (passed in
  //     via opts so this module stays dependency-free in Node tests
  //     when the caller injects the real implementations).
  // ==================================================================
  function PetPlayLoop(opts) {
    opts = opts || {};
    this.ToyInstance = opts.ToyInstance;   // constructor from items.js
    this.pickInteraction = opts.pickInteraction; // fn from items.js
    this.toys = [];
    this.state = 'idle';
    this.current = null;      // ToyInstance being played with
    this._scanIn = 0;         // seconds until the next notice scan
    this._playT = 0;          // seconds left in the current play
    this._interaction = null;
    this._rand = opts.rand || Math.random;
    this.onEvent = opts.onEvent || function () {};
  }
  PetPlayLoop.NOTICE_RADIUS = 260;
  PetPlayLoop.BORED_PLAYS = 3;

  PetPlayLoop.prototype.addToy = function (def, x) {
    var toy = new this.ToyInstance(def, x);
    this.toys.push(toy);
    return toy;
  };
  PetPlayLoop.prototype.toyById = function (id) {
    for (var i = 0; i < this.toys.length; i++) if (this.toys[i].def.id === id) return this.toys[i];
    return null;
  };
  // User tosses a toy: it flies to a new spot, interest resets
  // (a new toss always re-kindles interest — PET-PLAN.md §8.1).
  PetPlayLoop.prototype.tossToy = function (id, x) {
    var toy = this.toyById(id);
    if (!toy) return null;
    toy.toss(x);
    this.onEvent({ type: 'toss', toy: toy.def.id, x: x });
    return toy;
  };

  // ctx: { petX, energy01 (0..1), nowMs, mover, rig }
  // mover: { goTo(x, speed), x, isMoving() } — real Mover in the page,
  //        a stub in tests. rig: { setAction(action, duration) }.
  // Returns the current state string.
  PetPlayLoop.prototype.tick = function (dt, ctx) {
    dt = dt || 0.016;
    if (this.state === 'idle') {
      this._scanIn -= dt;
      if (this._scanIn > 0) return this.state;
      this._scanIn = 2;
      // Notice: scan toys in range with interest left.
      for (var i = 0; i < this.toys.length; i++) {
        var toy = this.toys[i];
        if (toy.noticeable(ctx.petX, ctx.energy01, ctx.nowMs, PetPlayLoop.NOTICE_RADIUS)) {
          this.current = toy;
          this.state = 'notice';
          this.onEvent({ type: 'notice', toy: toy.def.id });
          break;
        }
      }
      return this.state;
    }
    if (this.state === 'notice') {
      // Approach: walk or run to the toy depending on energy.
      var speed = ctx.energy01 > 0.5 ? 'run' : 'walk';
      if (ctx.mover && ctx.mover.goTo) ctx.mover.goTo(this.current.x, speed, 'direct');
      this.state = 'approach';
      this.onEvent({ type: 'approach', toy: this.current.def.id, speed: speed });
      return this.state;
    }
    if (this.state === 'approach') {
      var dist = Math.abs(ctx.petX - this.current.x);
      var stillMoving = ctx.mover && ctx.mover.isMoving ? ctx.mover.isMoving() : dist > 30;
      if (dist <= 30 || !stillMoving) {
        this._interaction = this.pickInteraction(this.current.def, ctx.energy01);
        this.state = 'interact';
        this.onEvent({ type: 'interact', toy: this.current.def.id,
                       interaction: this._interaction ? this._interaction.id : null });
      }
      return this.state;
    }
    if (this.state === 'interact') {
      if (this._interaction && ctx.rig && ctx.rig.setAction) {
        ctx.rig.setAction(this._interaction.rig, this._interaction.duration);
      }
      this._playT = this._interaction ? this._interaction.duration : 1;
      this.state = 'play';
      this.onEvent({ type: 'play', toy: this.current.def.id,
                     interaction: this._interaction ? this._interaction.id : null,
                     energyCost: this._interaction ? this._interaction.energy : 0 });
      return this.state;
    }
    if (this.state === 'play') {
      this._playT -= dt;
      if (this._playT <= 0) {
        var left = this.current.afterPlay(ctx.nowMs);
        this.onEvent({ type: 'done', toy: this.current.def.id, interestLeft: left,
                       bored: ctx.nowMs < this.current.boredUntil });
        this.current = null;
        this._interaction = null;
        this.state = 'idle';
        this._scanIn = 1;
      }
      return this.state;
    }
    return this.state;
  };

  // ==================================================================
  // 3b. AmbientLoop — ambient object detection (PET-PLAN.md §8.2).
  //     The stage spawns butterfly / leaf / dust / sunbeam on its own
  //     (free, not sold). While idle, every 6-10s the pet scans for
  //     the nearest one and reacts: sniff / bat / play / ignore.
  //     Pure logic — the page renders the objects and the reactions.
  // ==================================================================
  var AMBIENT_KINDS = ['butterfly', 'leaf', 'dust', 'sunbeam'];
  var AMBIENT_LIFE = { butterfly: 30, leaf: 25, dust: 20, sunbeam: 40 };

  function AmbientLoop(opts) {
    opts = opts || {};
    this.objects = []; // { id, kind, x, y, bornMs, lifeMs }
    this._scanIn = 6;
    this._spawnIn = 2;
    this._nextId = 1;
    this._rand = opts.rand || Math.random;
    this.onEvent = opts.onEvent || function () {};
  }
  AmbientLoop.AMBIENT_KINDS = AMBIENT_KINDS;

  AmbientLoop.prototype.spawn = function (nowMs, stageWidth) {
    var kind = AMBIENT_KINDS[Math.floor(this._rand() * AMBIENT_KINDS.length)];
    var obj = {
      id: 'amb-' + (this._nextId++),
      kind: kind,
      x: Math.floor(this._rand() * Math.max(40, (stageWidth || 460) - 40)) + 20,
      y: 20 + Math.floor(this._rand() * 120),
      bornMs: nowMs,
      lifeMs: (AMBIENT_LIFE[kind] || 25) * 1000
    };
    this.objects.push(obj);
    this.onEvent({ type: 'spawn', object: obj });
    return obj;
  };

  // ctx: { nowMs, petX, energy01 (0..1), idle (bool), stageWidth }
  AmbientLoop.prototype.tick = function (dt, ctx) {
    dt = dt || 0.016;
    // Despawn expired objects.
    for (var i = this.objects.length - 1; i >= 0; i--) {
      if (ctx.nowMs - this.objects[i].bornMs > this.objects[i].lifeMs) {
        var gone = this.objects.splice(i, 1)[0];
        this.onEvent({ type: 'despawn', object: gone });
      }
    }
    // Spawn a new one now and then (max 3 on stage at once).
    this._spawnIn -= dt;
    if (this._spawnIn <= 0) {
      this._spawnIn = 12 + this._rand() * 10;
      if (this.objects.length < 3) this.spawn(ctx.nowMs, ctx.stageWidth);
    }
    // Scan + react only while the pet is idle.
    this._scanIn -= dt;
    if (this._scanIn > 0 || !ctx.idle || !this.objects.length) return this.objects.length;
    this._scanIn = 6 + this._rand() * 4;
    var nearest = null, nearestDist = Infinity;
    for (var j = 0; j < this.objects.length; j++) {
      var d = Math.abs(this.objects[j].x - ctx.petX);
      if (d < nearestDist) { nearestDist = d; nearest = this.objects[j]; }
    }
    if (!nearest || nearestDist > 300) return this.objects.length;
    // Weighted reaction: low energy pets mostly ignore things.
    var e = clamp(ctx.energy01 == null ? 0.5 : ctx.energy01, 0, 1);
    var weights = { sniff: 0.4 * e + 0.1, bat: 0.25 * e + 0.05, play: 0.2 * e, ignore: 0.15 + (1 - e) * 0.5 };
    var reaction = pickWeighted(weights, this._rand);
    this.onEvent({ type: 'react', object: nearest, reaction: reaction, dist: nearestDist });
    return this.objects.length;
  };

  // ==================================================================
  // 4. Pet LLM (BYO) — system prompt + response parsing.
  //    The provider call itself lives in index.html (fetch, session
  //    key only). parsePetResponse tolerates fences / prose like
  //    mvp/llm.js does, but sanitizes to PET enums.
  // ==================================================================
  function buildPetSystemPrompt(petName, profile, state, functionList, ambientKinds) {
    var name = petName || 'Mochi';
    var lines = [
      'You are ' + name + ', a cute pet living on the user\'s Mac desktop.',
      'You control the pet on screen. Reply with JSON ONLY — no prose outside the JSON object.',
      'Schema: {"reply": string, "emotion": string, "action": string, "duration": number, "move": {"x": number, "speed": string, "style": string} (optional), "voice": boolean (optional)}',
      '- "reply": one or two short sentences in the user\'s language. You are a pet: keep it simple, cute and short. You may purr, meow or bark in words.',
      '- "emotion": one of happy, sad, sleepy, hungry, playful, neutral.',
      '- "action": one of idle, walk, run, jump, sit, sleep, wave, nod, shake, tilt, bounce, droop, eat.',
      '- "duration": seconds the action should last, 0 to 10. Use 0 for idle.',
      '- "voice" (optional): true = read the reply aloud, false = silent (text bubble only).',
      '- "move" (optional, use with walk/run): where the pet should go on screen.',
      '  "x": 0..1 across the stage, 0 = far left edge, 0.5 = centre, 1 = far right edge.',
      '  "speed": sneak (slow) | walk | run. "style": direct (straight to x) | wander (roam around).',
      '  Omit "move" to patrol in the current direction instead of going to a spot.',
      'Match emotion and action to what you say. You are a pet, not a person: you do not do homework, write code or explain things — you react, play, eat, sleep and ask for pets.'
    ];
    if (profile && profile.systemPrompt) lines.push(profile.systemPrompt);
    if (state) {
      lines.push('Current needs (0-100): hunger ' + Math.round(state.hunger) + ' (100 = full), energy ' +
        Math.round(state.energy) + ', health ' + Math.round(state.health) + ', affection ' + Math.round(state.affection) +
        '. If hunger is low, ask for food. If energy is low, be sleepy. If affection is low, ask for pets.');
    }
    if (functionList) lines.push(functionList);
    if (ambientKinds && ambientKinds.length) {
      lines.push('Things on the desktop right now: ' + ambientKinds.join(', ') +
        '. You may notice them and react (sniff, bat at them, or ignore them).');
    }
    lines.push('Example: {"reply": "Purr… that hit the spot! Let\'s play now!", "emotion": "playful", "action": "run", "duration": 4}');
    return lines.join('\n');
  }

  function extractJson(text) {
    if (typeof text !== 'string') throw new Error('LLM returned a non-string response');
    var t = text.trim();
    var fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fence) t = fence[1].trim();
    if (t.charAt(0) !== '{') {
      var start = t.indexOf('{'), end = t.lastIndexOf('}');
      if (start === -1 || end === -1 || end <= start) throw new Error('LLM response contained no JSON object');
      t = t.slice(start, end + 1);
    }
    return JSON.parse(t);
  }

  function parsePetResponse(text) {
    var parsed = extractJson(text);
    if (!parsed || typeof parsed !== 'object') throw new Error('LLM JSON was not an object');
    var reply = typeof parsed.reply === 'string' && parsed.reply.trim() ? parsed.reply.trim() : '';
    if (!reply) throw new Error('LLM JSON missing "reply"');
    var emotion = PET_EMOTIONS.indexOf(parsed.emotion) !== -1 ? parsed.emotion : 'neutral';
    var action = PET_ACTIONS.indexOf(parsed.action) !== -1 ? parsed.action : 'idle';
    var duration = Number(parsed.duration);
    if (!isFinite(duration)) duration = 0;
    duration = Math.max(0, Math.min(10, duration));
    var out = { reply: reply, emotion: emotion, action: action, duration: duration };
    if (typeof parsed.voice === 'boolean') out.voice = parsed.voice;
    if (parsed.move && typeof parsed.move === 'object') {
      var mx = Number(parsed.move.x);
      if (!isFinite(mx)) mx = 0.5;
      mx = Math.max(0, Math.min(1, mx));
      var mspeed = SPEEDS.indexOf(parsed.move.speed) !== -1 ? parsed.move.speed : 'walk';
      var mstyle = ['direct', 'wander'].indexOf(parsed.move.style) !== -1 ? parsed.move.style : 'direct';
      out.move = { x: mx, speed: mspeed, style: mstyle };
    }
    return out;
  }

  PetState.prototype.applyPlayCost = function(cost) { this.energy=clamp(this.energy-(Number.isFinite(cost)?Math.max(0,cost):0),0,100); };
  PetState.prototype.applyPlayAffection = function(amount) { this.affection=clamp(this.affection+Math.max(0,amount),0,100); };
  PetState.prototype.applyEffects = function(effects) { var self=this; ['health','hunger','energy','affection'].forEach(function(k){if(Number.isFinite(effects[k]))self[k]=clamp(self[k]+effects[k],0,100);}); };
  function derivePetStatus(s, runtime) {
    var r=runtime||{}, id='quiet', emotion='neutral';
    if(r.napActive){id='napping';emotion='sleepy';}
    else if(s.health<30){id='rest';emotion='sleepy';}
    else if(s.hunger<30){id='hungry';emotion='hungry';}
    else if(s.energy<25){id='sleepy';emotion='sleepy';}
    else if(s.affection<30){id='company';emotion='sad';}
    else if(r.lastPlayAt!=null && r.now>=r.lastPlayAt && r.now-r.lastPlayAt<=30000 && ['ball','yarn','fish-toy','laser','feather'].includes(r.toyId) && s.energy>=50 && s.health>=60){id='playful';emotion='playful';}
    else if(s.health>=60 && s.hunger>=50 && s.energy>=40 && s.affection>=60){id='content';emotion='happy';}
    return {id:id, emotion:emotion};
  }
  function respondForUI(text,state,lang) {
    lang=lang==='ja'?'ja':'en';
    var input=String(text||'');
    for(var i=0;i<RULES.length;i++)if(RULES[i].re.test(input)){
      var r=RULES[i], out={reply:r.reply[lang],emotion:r.emotion,action:r.action,duration:r.duration};
      if(r.move)out.move=clone(r.move); return out;
    }
    var need=state && state.needs ? state.needs() : null;
    var needs={hungry:['Ready for a meal.','そろそろごはん。','hungry','eat'],tired:['Time for a little rest.','少し休もう。','sleepy','sleep'],lonely:['A little company?','そばにいてね。','sad','idle'],rest:['Taking things slowly.','今日はゆっくり。','sleepy','sit']};
    if(needs[need]){var n=needs[need];return {reply:n[lang==='ja'?1:0],emotion:n[2],action:n[3],duration:2};}
    var f=FALLBACKS[input.length%FALLBACKS.length];return {reply:f.reply[lang],emotion:f.emotion,action:f.action,duration:f.duration};
  }
  MockPetBrain.prototype.respondForUI=respondForUI;
  var api = { derivePetStatus:derivePetStatus, respondForUI:respondForUI,
    PET_EMOTIONS: PET_EMOTIONS, PET_ACTIONS: PET_ACTIONS,
    PET_JPY_PRICES: PET_JPY_PRICES,
    PetState: PetState, FEED_COOLDOWN_MS: FEED_COOLDOWN_MS, FEED_AMOUNT: FEED_AMOUNT,
    respond: respond, validate: validate, detectLang: detectLang,
    RULES: RULES, FALLBACKS: FALLBACKS,
    PET_PROFILES: PET_PROFILES, PET_PROFILE_IDS: PET_PROFILE_IDS,
    FREE_PROFILE_IDS: FREE_PROFILE_IDS, getPetProfile: getPetProfile,
    pickWeighted: pickWeighted, applyPetProfileToOutput: applyPetProfileToOutput,
    MockPetBrain: MockPetBrain,
    PetPlayLoop: PetPlayLoop, AmbientLoop: AmbientLoop,
    buildPetSystemPrompt: buildPetSystemPrompt,
    parsePetResponse: parsePetResponse, extractJson: extractJson
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PetBrain = api;
})(typeof window !== 'undefined' ? window : globalThis);
