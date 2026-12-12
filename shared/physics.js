/* physics.js — pendulum-chain physics + One-Euro filter.
 * Shared by pet/ and character/. Dependency-free, no build step.
 * Pure math only: no DOM, no network. Works in browser
 * (window.Physics) and in Node for smoke tests.
 *
 * PendulumChain (from LANGCORE-PLAN.md §4, clean-room — the damped
 * oscillator ODE is general maths, implemented here in our own code):
 * N linked pendulum nodes. Each node is a damped spring toward its
 * target angle; a child node takes its parent's angle as its target
 * and inherits part of the parent's velocity, which makes the wave
 * travel down the chain with a visible delay (hair, skirt, tail).
 * Node config: { length (longer = slower, wider swing),
 * reaction (how strongly it answers impulses), damping (how fast it
 * settles), stiffness (restoring force), scale (output multiplier) }.
 * dt is clamped to 0.001..0.05. Angles soft-clamp at +/-1.35 rad
 * (velocity reverses at -0.2 on clamp).
 *
 * OneEuroFilter: adaptive low-pass filter — kills tiny jitter when
 * still, stays responsive to fast moves. One instance per channel.
 * Reused by face tracking (P2) as well as physics smoothing.
 *
 * NOT implemented here, by design (plan §4.2): bust 2D spring (no
 * such part in our characters), whale-tail chain (no such part),
 * cat-ear metal spring (pet ears use per-species stiffness instead).
 */
(function (global) {
  'use strict';

  var MAX_ANGLE = 1.35;
  var DT_MIN = 0.001;
  var DT_MAX = 0.05;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function PendulumChain(nodes) {
    if (!Array.isArray(nodes) || nodes.length === 0) {
      throw new Error('physics.PendulumChain: nodes must be a non-empty array');
    }
    this.nodes = nodes.map(function (n) {
      return {
        length: (n && n.length) || 1,
        reaction: (n && n.reaction != null) ? n.reaction : 1,
        damping: (n && n.damping != null) ? n.damping : 8,
        stiffness: (n && n.stiffness != null) ? n.stiffness : 40,
        scale: (n && n.scale != null) ? n.scale : 1,
        angle: 0, vel: 0
      };
    });
  }

  PendulumChain.prototype.reset = function () {
    this.nodes.forEach(function (n) { n.angle = 0; n.vel = 0; });
    return this;
  };

  // Advance one frame. targetAngle is the root target (radians),
  // rootImpulse an extra velocity kick (e.g. a head flick).
  // stiffnessMult / dampingMult scale the whole chain (e.g. the
  // physics inspector, or a sleepy/calm state).
  PendulumChain.prototype.step = function (dt, targetAngle, rootImpulse, stiffnessMult, dampingMult) {
    dt = clamp(dt || 0.016, DT_MIN, DT_MAX);
    var kMult = (stiffnessMult != null) ? stiffnessMult : 1;
    var cMult = (dampingMult != null) ? dampingMult : 1;
    var parentAngle = targetAngle || 0;
    for (var i = 0; i < this.nodes.length; i++) {
      var n = this.nodes[i];
      var target = (i === 0) ? (targetAngle || 0) : parentAngle;
      // Damped oscillator: restore toward target, lose energy to damping.
      n.vel += ((target - n.angle) * n.stiffness * kMult - n.vel * n.damping * cMult) * dt;
      // Root impulse is a one-frame velocity kick (rad/s), e.g. a head
      // flick. The cascade delay comes from each child targeting its
      // parent's angle, not from extra velocity hand-offs.
      if (i === 0 && rootImpulse) n.vel += rootImpulse * n.reaction;
      // Longer links swing slower: scale the integration by length.
      n.angle += n.vel * dt / Math.sqrt(n.length);
      if (n.angle > MAX_ANGLE) { n.angle = MAX_ANGLE; n.vel *= -0.2; }
      else if (n.angle < -MAX_ANGLE) { n.angle = -MAX_ANGLE; n.vel *= -0.2; }
      parentAngle = n.angle;
    }
    return this;
  };

  // Scaled output angles, one per node.
  PendulumChain.prototype.getOutputs = function () {
    return this.nodes.map(function (n) { return n.angle * n.scale; });
  };
  PendulumChain.prototype.getOutput = function (i) {
    var n = this.nodes[i || 0];
    return n ? n.angle * n.scale : 0;
  };

  // Gentle ambient wind so a still character never fully freezes:
  // a sum of slow sines, amplitude ~0.04-0.05 rad.
  function windAngle(t, seed) {
    var s = seed || 0;
    return 0.03 * Math.sin(t * 0.9 + s) + 0.015 * Math.sin(t * 1.7 + s * 2.1);
  }

  // One-Euro filter (adaptive low-pass). minCutoff: steady-state
  // smoothing, beta: how fast it opens up for quick moves.
  function OneEuroFilter(minCutoff, beta) {
    this.minCutoff = (minCutoff != null) ? minCutoff : 1.0;
    this.beta = (beta != null) ? beta : 0.0;
    this._xPrev = null;
    this._dxPrev = 0;
    this._tPrev = null;
  }
  OneEuroFilter.prototype._alpha = function (cutoff, dt) {
    var tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  };
  OneEuroFilter.prototype.filter = function (x, t) {
    if (this._tPrev == null) {
      this._tPrev = t; this._xPrev = x; return x;
    }
    var dt = clamp(t - this._tPrev, DT_MIN, DT_MAX);
    this._tPrev = t;
    var dx = (x - this._xPrev) / dt;
    var aD = this._alpha(1.0, dt);
    var dxHat = aD * dx + (1 - aD) * this._dxPrev;
    var cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    var a = this._alpha(cutoff, dt);
    var xHat = a * x + (1 - a) * this._xPrev;
    this._xPrev = xHat;
    this._dxPrev = dxHat;
    return xHat;
  };
  OneEuroFilter.prototype.reset = function () {
    this._xPrev = null; this._dxPrev = 0; this._tPrev = null;
    return this;
  };

  var api = {
    MAX_ANGLE: MAX_ANGLE, DT_MIN: DT_MIN, DT_MAX: DT_MAX,
    PendulumChain: PendulumChain, OneEuroFilter: OneEuroFilter,
    windAngle: windAngle
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.Physics = api;
})(typeof window !== 'undefined' ? window : globalThis);
