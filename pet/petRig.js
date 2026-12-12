/* petRig.js — PetRig: procedural rig for a four-legged desktop pet.
 * Dependency-free, no build step. Works in browser (window.PetRig)
 * and in Node for smoke tests (module.exports when available).
 *
 * The pet is drawn in side view, facing right, on a 400x260 viewBox:
 *   tail (left) — body — head (right), four legs, two ears, whiskers.
 * Species variants change ears, tail and colours, not the skeleton:
 *   cat    — cheese tabby (orange, pointy ears, long curved tail)
 *   dog    — brown, floppy ears, short wagging tail
 *   rabbit — pale grey-white, long upright ears, round puff tail
 *
 * Parameters (all 0..1 unless noted) — same style as mvp/rig.js:
 *   blink        eye closure 0=open, 1=closed
 *   mouthOpen    mouth openness
 *   headTilt     degrees, -15..15 (roll)
 *   headYaw      degrees, -10..10 (look left/right)
 *   headPitch    degrees, -15..15 (nod down/up)
 *   earAngle     degrees, ear base angle from the emotion preset
 *   earTwitch    0..1, impulse — a quick ear flick (decays)
 *   tailWag      0..1, wag amplitude (happy/playful raise it)
 *   tailAngle    degrees, current tail rotation (driven by wag)
 *   legFL/legFR  degrees, front-leg swing (hip)
 *   legBL/legBR  degrees, back-leg swing (hip)
 *   bounce       px, vertical body bounce
 *   breath       0..1 breathing phase (drives body scale)
 *   emotion      string id, drives ear/mouth/tail presets
 *   action       string id, drives the gait / pose
 *   species      'cat' | 'dog' | 'rabbit'
 *   tint         hex override for the body colour (custom upload demo)
 *
 * Pet emotions: happy / sad / sleepy / hungry / playful / neutral.
 * Pet actions: idle / walk / run / jump / sit / sleep / wave / nod /
 *   shake / tilt / bounce / droop / eat. (wave = raised front paw.)
 */
(function (global) {
  'use strict';

  // Optional physics module (shared/physics.js), same fallback pattern
  // as mvp/rig.js: without it the pet keeps its sine wag + preset ears.
  var Physics = null;
  try {
    if (typeof require !== 'undefined') {
      try { Physics = require('../shared/physics.js'); }
      catch (e1) { try { Physics = require('./physics.js'); } catch (e2) { /* ignore */ } }
    }
  } catch (e) { /* browser: fall back to window global */ }
  if (!Physics && global.Physics) Physics = global.Physics;

  // Per-species ear stiffness (our own tuning): pointy cat ears are
  // stiff, floppy dog ears are soft, long rabbit ears are slow.
  var EAR_TUNING = {
    cat: { stiffness: 60, damping: 10 },
    dog: { stiffness: 30, damping: 7 },
    rabbit: { stiffness: 22, damping: 6 }
  };

  var EMOTIONS = ['happy', 'sad', 'sleepy', 'hungry', 'playful', 'neutral'];
  var ACTIONS = ['idle', 'walk', 'run', 'jump', 'sit', 'sleep', 'wave', 'nod',
                 'shake', 'tilt', 'bounce', 'droop', 'eat'];
  var SPECIES = ['cat', 'dog', 'rabbit'];

  // Ear angle + mouth shape + tail-wag amplitude per emotion.
  var EMOTION_PRESETS = {
    neutral: { ear: 0,   mouth: 'flat',  mouthOpen: 0.10, tailWag: 0.30, blinkMin: 0 },
    happy:   { ear: 6,   mouth: 'smile', mouthOpen: 0.30, tailWag: 0.90, blinkMin: 0 },
    sad:     { ear: -14, mouth: 'frown', mouthOpen: 0.12, tailWag: 0.10, blinkMin: 0 },
    sleepy:  { ear: -6,  mouth: 'flat',  mouthOpen: 0.15, tailWag: 0.10, blinkMin: 0.55 },
    hungry:  { ear: 4,   mouth: 'o',     mouthOpen: 0.50, tailWag: 0.40, blinkMin: 0 },
    playful: { ear: 10,  mouth: 'smile', mouthOpen: 0.40, tailWag: 1.00, blinkMin: 0 }
  };

  // Base colours per species (body / belly / ear / tail / markings).
  var SPECIES_STYLE = {
    cat:    { body: '#f2a541', belly: '#ffe3b3', ear: '#f2a541', tail: '#f2a541', mark: '#d97f1e' },
    dog:    { body: '#b07a4a', belly: '#e8c9a0', ear: '#7a4a22', tail: '#b07a4a', mark: '#8a5a30' },
    rabbit: { body: '#e8e4de', belly: '#ffffff', ear: '#e8e4de', tail: '#ffffff', mark: '#c9c2b8' }
  };

  // Mouth shape per lipsync vowel (mirrors voice.js VOWEL_MOUTH so the
  // rig stays usable without voice.js loaded).
  var VOWEL_MOUTH = {
    closed: { mouthOpen: 0.08, shape: 'flat' },
    a:      { mouthOpen: 0.60, shape: 'o' },
    i:      { mouthOpen: 0.25, shape: 'smile' },
    u:      { mouthOpen: 0.35, shape: 'o' },
    e:      { mouthOpen: 0.45, shape: 'smile' },
    o:      { mouthOpen: 0.55, shape: 'o' }
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  function PetRig(svgRoot) {
    this.svg = svgRoot || null;
    this.parts = {};
    if (svgRoot && svgRoot.querySelector) {
      var ids = ['shadow', 'tail', 'tailCat', 'tailDog', 'tailRabbit',
        'body', 'belly', 'mark1', 'mark2', 'mark3',
        'legFL', 'legFR', 'legBL', 'legBR',
        'head', 'earCat', 'earDog', 'earRabbit',
        'eyeL', 'eyeR', 'pupilL', 'pupilR', 'nose', 'mouth', 'whiskers', 'blush',
        'costumeHead', 'costumeNeck', 'costumeBody',
        'costumeHeadFill', 'costumeNeckFill', 'costumeBodyFill'];
      for (var i = 0; i < ids.length; i++) {
        var el = svgRoot.querySelector('#' + ids[i]);
        if (el) this.parts[ids[i]] = el;
      }
    }
    this.params = {
      blink: 0, mouthOpen: 0.10, headTilt: 0, headYaw: 0, headPitch: 0,
      lookX: 0, lookY: 0,
      earAngle: 0, earTwitch: 0, tailWag: 0.3, tailAngle: 0, tailTip: 0,
      legFL: 0, legFR: 0, legBL: 0, legBR: 0,
      bounce: 0, breath: 0, emotion: 'neutral', action: 'idle',
      species: 'cat', tint: null
    };
    // Current costume definition ({ id, parts: ['head'|'neck'|'body'], tint })
    // or null. Only the matching costume layer is shown.
    this.costume = null;
    this._mouthOverride = null;
    this._locked = {};
    this._nextBlinkIn = 2.5 + Math.random() * 2;
    this._blinkT = -1;
    this._blinkAgain = false;
    this._phase = 0;   // gait cycle phase (radians)
    this._time = 0;
    this._actionT = 0;
    this._actionDuration = 0;
    this._twitchT = -1; // ear-twitch progress, -1 = idle
    this._tailChain = null;
    this._earChain = null;
  }

  PetRig.EMOTIONS = EMOTIONS;
  PetRig.ACTIONS = ACTIONS;
  PetRig.SPECIES = SPECIES;
  PetRig.EMOTION_PRESETS = EMOTION_PRESETS;
  PetRig.SPECIES_STYLE = SPECIES_STYLE;
  PetRig.VOWEL_MOUTH = VOWEL_MOUTH;

  PetRig.prototype.setEmotion = function (emotion) {
    if (EMOTIONS.indexOf(emotion) === -1) return false;
    this.params.emotion = emotion;
    this._mouthOverride = null;
    return true;
  };

  PetRig.prototype.setAction = function (action, durationSec) {
    if (ACTIONS.indexOf(action) === -1) return false;
    this.params.action = action;
    this._actionT = 0;
    this._actionDuration = durationSec || 0;
    return true;
  };

  PetRig.prototype.setParam = function (name, value) {
    if (!(name in this.params)) return false;
    this.params[name] = value;
    return true;
  };

  PetRig.prototype.setSpecies = function (species) {
    if (SPECIES.indexOf(species) === -1) return false;
    this.params.species = species;
    return true;
  };

  // Custom-upload demo tint: body colour sampled from the photo.
  PetRig.prototype.setTint = function (hex) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
    this.params.tint = hex;
    return true;
  };
  PetRig.prototype.clearTint = function () { this.params.tint = null; return true; };

  // Costume: { id, parts: ['head'|'neck'|'body'], tint } or null to remove.
  PetRig.prototype.setCostume = function (def) {
    if (def == null) { this.costume = null; return true; }
    if (typeof def !== 'object' || typeof def.id !== 'string') return false;
    this.costume = { id: def.id, parts: (def.parts || []).slice(), tint: def.tint || null };
    return true;
  };

  // Lipsync: drive the mouth from a vowel (voice.js calls this).
  PetRig.prototype.setMouthVowel = function (vowel) {
    var m = VOWEL_MOUTH[vowel] || VOWEL_MOUTH.closed;
    this.params.mouthOpen = m.mouthOpen;
    this._mouthOverride = m.shape;
    return m.shape;
  };

  PetRig.prototype.lockParam = function (name) {
    if (!(name in this.params)) return false;
    this._locked[name] = true;
    return true;
  };
  PetRig.prototype.unlockParam = function (name) {
    delete this._locked[name];
    return true;
  };
  PetRig.prototype.isParamLocked = function (name) { return !!this._locked[name]; };
  PetRig.prototype.unlockAllParams = function () { this._locked = {}; return true; };

  PetRig.prototype.blink = function () { if (this._blinkT < 0) this._blinkT = 0; };

  // One quick ear flick (a pet noticing something).
  PetRig.prototype.earTwitch = function () { if (this._twitchT < 0) this._twitchT = 0; };

  PetRig.prototype._updateBlink = function (dt) {
    // Sleeping pets keep their eyes shut, whatever the emotion.
    if (this.params.action === 'sleep') { this.params.blink = 1; this._blinkT = -1; return; }
    if (this.params.emotion === 'happy' || this.params.emotion === 'playful') {
      this.params.blink = 0;
      this._blinkT = -1;
      return;
    }
    this._nextBlinkIn -= dt;
    if (this._nextBlinkIn <= 0 && this._blinkT < 0) {
      this._blinkT = 0;
      this._nextBlinkIn = 2.0 + Math.random() * 3.5;
    }
    if (this._blinkT >= 0) {
      this._blinkT += dt / 0.22;
      if (this._blinkT >= 1) {
        this._blinkT = -1;
        this.params.blink = 0;
        if (this._blinkAgain) { this._blinkAgain = false; this._nextBlinkIn = 0.14; }
        else if (Math.random() < 0.18) this._blinkAgain = true;
      } else {
        var t = this._blinkT;
        this.params.blink = t < 0.4 ? smooth(t / 0.4) : smooth(1 - (t - 0.4) / 0.6);
      }
    }
    var preset = EMOTION_PRESETS[this.params.emotion] || EMOTION_PRESETS.neutral;
    if (preset.blinkMin) this.params.blink = Math.max(this.params.blink, preset.blinkMin);
  };

  // Four-legged trot: diagonal pairs (front-left + back-right) move
  // together, opposite to the other diagonal. Returns nothing.
  PetRig.prototype._updateGait = function (dt) {
    var action = this.params.action;
    var freq = 0, amp = 0, bounceAmp = 0;
    if (action === 'walk') { freq = 5.0; amp = 25; bounceAmp = 3; }
    else if (action === 'run') { freq = 10.0; amp = 42; bounceAmp = 7; }
    else {
      // Ease legs/arms back to rest when not walking — unless the
      // current action owns the legs/bounce itself (sit / sleep pose
      // the legs and lower the body; easing here would fight them).
      var ownsLegs = action === 'sit' || action === 'sleep';
      var k = Math.min(1, dt * 8);
      if (!ownsLegs) {
        this.params.legFL = lerp(this.params.legFL, 0, k);
        if (action !== 'wave') this.params.legFR = lerp(this.params.legFR, 0, k);
        this.params.legBL = lerp(this.params.legBL, 0, k);
        this.params.legBR = lerp(this.params.legBR, 0, k);
      }
      if (!ownsLegs && action !== 'eat') this.params.bounce = lerp(this.params.bounce, 0, k);
      return;
    }
    this._phase += dt * freq;
    var s = Math.sin(this._phase);
    this.params.legFL = s * amp;
    this.params.legBR = s * amp;
    this.params.legFR = -s * amp;
    this.params.legBL = -s * amp;
    this.params.bounce = Math.abs(Math.cos(this._phase)) * -bounceAmp;
  };

  PetRig.prototype._updateActionPose = function (dt) {
    var action = this.params.action;
    var t = this._actionT;
    var k = Math.min(1, dt * 6);
    if (action === 'idle') {
      if (!this.isParamLocked('headTilt')) this.params.headTilt = lerp(this.params.headTilt, 0, Math.min(1, dt * 5));
      if (!this.isParamLocked('headPitch')) this.params.headPitch = lerp(this.params.headPitch, 0, Math.min(1, dt * 5));
      if (!this.isParamLocked('headYaw')) this.params.headYaw = lerp(this.params.headYaw, 0, Math.min(1, dt * 5));
    }
    if (action === 'jump') {
      var jt = clamp(t / 0.6, 0, 1);
      this.params.bounce = -Math.sin(jt * Math.PI) * 40;
      this.params.legFL = -35 * Math.sin(jt * Math.PI);
      this.params.legFR = -35 * Math.sin(jt * Math.PI);
      this.params.legBL = 25 * Math.sin(jt * Math.PI);
      this.params.legBR = 25 * Math.sin(jt * Math.PI);
      if (t >= 0.6) this.setAction('idle');
    } else if (action === 'sit') {
      // Rear legs fold, body drops, front legs stay straight.
      this.params.bounce = lerp(this.params.bounce, 14, k);
      this.params.legBL = lerp(this.params.legBL, 65, k);
      this.params.legBR = lerp(this.params.legBR, 65, k);
      this.params.legFL = lerp(this.params.legFL, 5, k);
      this.params.legFR = lerp(this.params.legFR, 5, k);
      this.params.headPitch = lerp(this.params.headPitch, -4, k);
    } else if (action === 'sleep') {
      // Lying down: body low, head drooped, tail still.
      this.params.bounce = lerp(this.params.bounce, 18, Math.min(1, dt * 3));
      this.params.headPitch = lerp(this.params.headPitch, 12, Math.min(1, dt * 3));
      this.params.legFL = lerp(this.params.legFL, 55, k);
      this.params.legFR = lerp(this.params.legFR, 55, k);
      this.params.legBL = lerp(this.params.legBL, 55, k);
      this.params.legBR = lerp(this.params.legBR, 55, k);
    } else if (action === 'wave') {
      // Raised front paw, held up while waving.
      this.params.legFR = lerp(this.params.legFR, -85, Math.min(1, dt * 10));
      this.params.legFR += Math.sin(t * 8) * 5;
      this.params.headTilt = Math.sin(t * 4) * 4;
    } else if (action === 'nod') {
      this.params.headPitch = Math.sin(t * 7) * 8 * Math.max(0, 1 - t / 1.2);
      if (t >= 1.2) this.setAction('idle');
    } else if (action === 'shake') {
      this.params.headYaw = Math.sin(t * 9) * 10 * Math.max(0, 1 - t / 1.0);
      if (t >= 1.0) this.setAction('idle');
    } else if (action === 'tilt') {
      this.params.headTilt = lerp(this.params.headTilt, 14, k);
    } else if (action === 'bounce') {
      this.params.bounce = -Math.abs(Math.sin(t * 6)) * 9;
      this.params.headTilt = Math.sin(t * 6) * 3;
    } else if (action === 'droop') {
      this.params.headTilt = lerp(this.params.headTilt, 10, Math.min(1, dt * 3));
      this.params.headPitch = lerp(this.params.headPitch, 12, Math.min(1, dt * 3));
      this.params.blink = Math.max(this.params.blink, 0.4);
    } else if (action === 'eat') {
      // Head down at the bowl, bobbing while chewing.
      this.params.headPitch = lerp(this.params.headPitch, 16, Math.min(1, dt * 5));
      this.params.headPitch += Math.sin(t * 8) * 2.5;
      this.params.mouthOpen = 0.25 + Math.abs(Math.sin(t * 8)) * 0.35;
      this.params.bounce = lerp(this.params.bounce, 6, k);
    }
    if (this._actionDuration > 0 && t >= this._actionDuration && action !== 'idle') {
      this.setAction('idle');
    }
  };

  // Tail (2-node chain) + ear (1-node chain) physics (P1). The wag
  // amplitude still comes from the emotion preset, but the motion
  // itself is the chain's — so the tail keeps swinging once after the
  // pet stops, and the tip lags the base.
  PetRig.prototype._ensurePetChains = function () {
    if (!Physics) return null;
    if (!this._tailChain) {
      var C = Physics.PendulumChain;
      this._tailChain = new C([
        { length: 1, reaction: 1, damping: 6, stiffness: 36, scale: 57.3 },
        { length: 1.4, reaction: 1, damping: 6, stiffness: 36, scale: 57.3 }
      ]);
    }
    var tune = EAR_TUNING[this.params.species] || EAR_TUNING.cat;
    if (!this._earChain || this._earChain._tune !== this.params.species) {
      this._earChain = new Physics.PendulumChain([
        { length: 1, reaction: 1, damping: tune.damping, stiffness: tune.stiffness, scale: 57.3 }
      ]);
      this._earChain._tune = this.params.species;
    }
    return { tail: this._tailChain, ear: this._earChain };
  };

  PetRig.prototype.update = function (dt) {
    dt = clamp(dt || 0.016, 0, 0.05);
    this._time += dt;
    this._actionT += dt;
    var p = this.params;
    var preset = EMOTION_PRESETS[p.emotion] || EMOTION_PRESETS.neutral;

    p.breath = (Math.sin(this._time * 1.6) + 1) / 2;
    var breathBob = Math.sin(this._time * 1.6) * 1.2;

    this._updateBlink(dt);
    this._updateGait(dt);
    this._updateActionPose(dt);

    // Tail wag: continuous oscillation, amplitude from the emotion
    // preset (sleep stills the tail, play makes it blur). With
    // physics the chain follows the sine target, so it lags, rings
    // once after stopping, and the tip trails the base.
    var wagAmp = p.action === 'sleep' ? 0 : (6 + (preset.tailWag || 0.3) * 14);
    p.tailWag = preset.tailWag || 0.3;
    if (!this.isParamLocked('tailAngle')) {
      var chains = this._ensurePetChains();
      if (chains) {
        var wagTarget = Math.sin(this._time * (4 + (preset.tailWag || 0.3) * 6)) * wagAmp / 57.3;
        chains.tail.step(dt, wagTarget, 0);
        var tailOut = chains.tail.getOutputs();
        p.tailAngle = tailOut[0];
        p.tailTip = tailOut[1];
      } else {
        p.tailAngle = Math.sin(this._time * (4 + (preset.tailWag || 0.3) * 6)) * wagAmp;
        p.tailTip = 0;
      }
    }

    // Ear base angle follows the emotion preset; a twitch adds a
    // quick flick on top and decays over ~0.3s.
    if (this._twitchT >= 0) {
      this._twitchT += dt / 0.3;
      if (this._twitchT >= 1) { this._twitchT = -1; p.earTwitch = 0; }
      else p.earTwitch = Math.sin(this._twitchT * Math.PI);
    }
    if (!this.isParamLocked('earAngle')) {
      var droopEar = p.action === 'droop' ? -12 : 0;
      var earTarget = (preset.ear || 0) + droopEar + p.earTwitch * 14;
      var echains = this._ensurePetChains();
      if (echains) {
        echains.ear.step(dt, earTarget / 57.3, p.earTwitch > 0.8 ? 0.5 : 0);
        p.earAngle = echains.ear.getOutput(0);
      } else {
        p.earAngle = earTarget;
      }
    }

    // Mouth follows the emotion preset unless lipsync / an action
    // (eat) owns it.
    if (!this._mouthOverride && p.action !== 'eat') {
      p.mouthOpen = preset.mouthOpen;
    }

    this._apply(p, breathBob);
    return p;
  };

  // Write params into SVG transforms. Missing parts are skipped so the
  // rig also works headless (no DOM) for tests.
  // viewBox 0 0 400 260, facing right: tail pivot (92,178), body
  // centre (200,190), head pivot (300,150), legs y=210..242,
  // ears (282/322,108), eyes y=146, nose (338,158), mouth y=170.
  PetRig.prototype._apply = function (p, breathBob) {
    var parts = this.parts;
    if (!parts || Object.keys(parts).length === 0) return;
    var preset = EMOTION_PRESETS[p.emotion] || EMOTION_PRESETS.neutral;
    var style = SPECIES_STYLE[p.species] || SPECIES_STYLE.cat;
    function tf(el, s) { if (el) el.setAttribute('transform', s); }
    function op(el, v) { if (el) el.setAttribute('opacity', v); }
    function fill(el, c) { if (el) el.setAttribute('fill', c); }
    var b = p.bounce.toFixed(2);
    var bodyColor = p.tint || style.body;
    // Species colours + tint.
    fill(parts.body, bodyColor);
    fill(parts.head, bodyColor);
    fill(parts.legFL, bodyColor);
    fill(parts.legFR, bodyColor);
    fill(parts.legBL, bodyColor);
    fill(parts.legBR, bodyColor);
    fill(parts.belly, style.belly);
    fill(parts.tailCat, style.tail);
    fill(parts.tailDog, style.tail);
    fill(parts.tailRabbit, style.tail);
    fill(parts.earCat, style.ear);
    fill(parts.earDog, style.ear);
    fill(parts.earRabbit, style.ear);
    fill(parts.mark1, style.mark);
    fill(parts.mark2, style.mark);
    fill(parts.mark3, style.mark);
    // Species-specific ears / tail: only the current species shows.
    op(parts.earCat, p.species === 'cat' ? '1' : '0');
    op(parts.earDog, p.species === 'dog' ? '1' : '0');
    op(parts.earRabbit, p.species === 'rabbit' ? '1' : '0');
    op(parts.tailCat, p.species === 'cat' ? '1' : '0');
    op(parts.tailDog, p.species === 'dog' ? '1' : '0');
    op(parts.tailRabbit, p.species === 'rabbit' ? '1' : '0');
    // Costume layers: show only the slots the costume uses.
    var cparts = this.costume ? this.costume.parts : [];
    op(parts.costumeHead, cparts.indexOf('head') !== -1 ? '1' : '0');
    op(parts.costumeNeck, cparts.indexOf('neck') !== -1 ? '1' : '0');
    op(parts.costumeBody, cparts.indexOf('body') !== -1 ? '1' : '0');
    if (this.costume && this.costume.tint) {
      fill(parts.costumeHeadFill, this.costume.tint);
      fill(parts.costumeNeckFill, this.costume.tint);
      fill(parts.costumeBodyFill, this.costume.tint);
    }
    // Tail wags around its base; rabbit puff tail barely moves.
    // The chain tip trails the base (P1) — added at half weight.
    var tailAmp = p.species === 'rabbit' ? 0.3 : 1;
    tf(parts.tail, 'rotate(' + ((p.tailAngle + (p.tailTip || 0) * 0.5) * tailAmp).toFixed(2) + ' 92 178)');
    // Body breathes (scale) and rides the bounce.
    var chest = 1 + p.breath * 0.015;
    tf(parts.body, 'translate(0 ' + b + ') scale(' + chest.toFixed(3) + ' ' + chest.toFixed(3) + ')');
    // Legs swing around their hip pivots.
    tf(parts.legFL, 'translate(0 ' + b + ') rotate(' + p.legFL.toFixed(2) + ' 252 210)');
    tf(parts.legFR, 'translate(0 ' + b + ') rotate(' + p.legFR.toFixed(2) + ' 272 210)');
    tf(parts.legBL, 'translate(0 ' + b + ') rotate(' + p.legBL.toFixed(2) + ' 138 210)');
    tf(parts.legBR, 'translate(0 ' + b + ') rotate(' + p.legBR.toFixed(2) + ' 158 210)');
    // Head: pitch nods it down/up, tilt rolls it, bounce lifts it.
    var headY = (breathBob + p.bounce + p.headPitch * 0.6).toFixed(2);
    tf(parts.head, 'translate(' + p.headYaw.toFixed(2) + ' ' + headY + ') rotate(' + p.headTilt.toFixed(2) + ' 300 150)');
    // Ears sit on the head group in the SVG, so the head transform
    // carries them; earAngle is applied as a small extra rotation here
    // via the ear groups themselves (they are children of #head, so
    // their own rotate is relative to the head pivot).
    tf(parts.earCat, 'rotate(' + p.earAngle.toFixed(2) + ' 300 110)');
    tf(parts.earDog, 'rotate(' + (p.earAngle * 0.6).toFixed(2) + ' 300 110)');
    tf(parts.earRabbit, 'rotate(' + (p.earAngle * 0.4).toFixed(2) + ' 300 100)');
    // Eyes: scaleY by blink around eye centre (y=146). Sleepy/hungry
    // keep them half-closed; happy/playful eyes stay open (no squash).
    var eyeScale = Math.max(0.06, 1 - p.blink);
    tf(parts.eyeL, 'translate(0 ' + (146 * (1 - eyeScale)).toFixed(2) + ') scale(1 ' + eyeScale.toFixed(3) + ')');
    tf(parts.eyeR, 'translate(0 ' + (146 * (1 - eyeScale)).toFixed(2) + ') scale(1 ' + eyeScale.toFixed(3) + ')');
    // Pupils drift with the gaze.
    tf(parts.pupilL, 'translate(' + (p.lookX * 2 || 0).toFixed(2) + ' ' + (p.lookY * 1.5 || 0).toFixed(2) + ')');
    tf(parts.pupilR, 'translate(' + (p.lookX * 2 || 0).toFixed(2) + ' ' + (p.lookY * 1.5 || 0).toFixed(2) + ')');
    // Blush: only happy / playful show it.
    op(parts.blush, (p.emotion === 'happy' || p.emotion === 'playful') ? '0.9' : '0');
    // Mouth shape: lipsync override wins, else the emotion preset.
    if (parts.mouth) parts.mouth.setAttribute('data-shape', this._mouthOverride || preset.mouth);
    var mScale = 0.35 + p.mouthOpen * 1.1;
    tf(parts.mouth, 'translate(0 ' + (170 * (1 - mScale)).toFixed(2) + ') scale(1 ' + mScale.toFixed(3) + ')');
    if (parts.shadow) {
      var sh = 1 - Math.abs(p.bounce) / 120;
      parts.shadow.setAttribute('opacity', Math.max(0.12, sh * 0.3).toFixed(3));
    }
  };

  PetRig.prototype.snapshot = function () {
    var snap = JSON.parse(JSON.stringify(this.params));
    snap.costume = this.costume ? this.costume.id : null;
    return snap;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PetRig;
  global.PetRig = PetRig;
})(typeof window !== 'undefined' ? window : globalThis);
