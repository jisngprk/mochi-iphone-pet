/* mover.js — Mover: free desktop roaming for the avatar.
 * Dependency-free, no build step. Works in browser (window.Mover)
 * and in Node for smoke tests (module.exports when available).
 *
 * The mover owns the avatar's horizontal position on the stage
 * (the "desktop"), its facing direction and its travel speed.
 * It does NOT draw anything: the page loop reads mover.x /
 * mover.facing / mover.moving / mover.gait and writes them into
 * the avatar wrapper transform and the rig (walk/run gait).
 *
 * Modes:
 *   idle    standing still; a wander timer (personality-driven)
 *           eventually picks a new target and starts roaming.
 *   roam    walking/running toward a target x (wander or LLM goto).
 *   patrol  walking/running in the current facing direction;
 *           turns around at the stage edges (default when the LLM
 *           says walk/run without a move target).
 *   goto    like roam but toward an explicit target (LLM move).
 *   drag    the user is dragging the avatar; x follows the pointer.
 *   home    returning to the home (centre) position.
 *
 * Speeds are px/s at multiplier 1.0; a personality profile scales
 * them with speedMul and stretches the wander interval.
 */
(function (global) {
  'use strict';

  var SPEEDS = { sneak: 30, walk: 70, run: 190 };
  var SPEED_NAMES = ['sneak', 'walk', 'run'];
  var ACCEL = 700; // px/s^2 — smooth start/stop instead of instant speed

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function Mover(opts) {
    opts = opts || {};
    this.stageWidth = opts.width || 460;          // px, stage inner width
    this.avatarWidth = opts.avatarWidth || 240;   // px, wrapper width
    this.homeX = (opts.homeX != null) ? opts.homeX : this._centerX();
    this.x = this.homeX;                          // left edge of wrapper, px
    this.facing = 1;                              // 1 = right, -1 = left
    this.mode = 'idle';
    this.speed = 'walk';                          // current gait name
    this.speedPx = 0;                             // current px/s
    this.targetX = null;
    this._now = 0;
    this._nextWanderAt = 6;                       // first wander ~6s in
    this._resumeAt = 0;                           // wander paused until
    this._vel = 0;                                // current px/s (signed), eased toward speedPx
    // Personality knobs (defaults = neutral profile).
    this.speedMul = 1.0;
    this.wanderMin = 6;
    this.wanderMax = 14;
    this.runChance = 0.15;                        // wander at run speed
    this.restlessness = 0.5;                      // 0..1, wander eagerness
  }

  Mover.SPEEDS = SPEEDS;
  Mover.SPEED_NAMES = SPEED_NAMES;

  Mover.prototype._maxX = function () {
    return Math.max(0, this.stageWidth - this.avatarWidth);
  };
  Mover.prototype._centerX = function () {
    return Math.max(0, (this.stageWidth - this.avatarWidth) / 2);
  };

  Mover.prototype.setBounds = function (width, avatarWidth) {
    if (width) this.stageWidth = width;
    if (avatarWidth) this.avatarWidth = avatarWidth;
    this.homeX = this._centerX();
    this.x = clamp(this.x, 0, this._maxX());
    if (this.targetX != null) this.targetX = clamp(this.targetX, 0, this._maxX());
  };

  // Personality knobs: { speedMul, wanderMin, wanderMax, runChance, restlessness }
  Mover.prototype.setPersonality = function (p) {
    if (!p || typeof p !== 'object') return false;
    if (typeof p.speedMul === 'number' && p.speedMul > 0) this.speedMul = p.speedMul;
    if (typeof p.wanderMin === 'number' && p.wanderMin >= 0) this.wanderMin = p.wanderMin;
    if (typeof p.wanderMax === 'number' && p.wanderMax >= this.wanderMin) this.wanderMax = p.wanderMax;
    if (typeof p.runChance === 'number') this.runChance = clamp(p.runChance, 0, 1);
    if (typeof p.restlessness === 'number') this.restlessness = clamp(p.restlessness, 0, 1);
    return true;
  };

  Mover.prototype._speedPx = function (speed) {
    return (SPEEDS[speed] || SPEEDS.walk) * this.speedMul;
  };

  Mover.prototype._pickWanderTarget = function (rand) {
    rand = rand || Math.random;
    var maxX = this._maxX();
    var target = rand() * maxX;
    // Don't pick a spot basically where we already are.
    if (Math.abs(target - this.x) < 60 && maxX > 120) {
      target = target < maxX / 2 ? maxX : 0;
    }
    return clamp(target, 0, maxX);
  };

  Mover.prototype._startMove = function (targetX, speed, mode) {
    this.targetX = clamp(targetX, 0, this._maxX());
    this.speed = SPEED_NAMES.indexOf(speed) !== -1 ? speed : 'walk';
    this.speedPx = this._speedPx(this.speed);
    this.mode = mode;
    if (this.targetX > this.x) this.facing = 1;
    else if (this.targetX < this.x) this.facing = -1;
  };

  // Walk/run toward an explicit target (LLM move, style 'direct').
  Mover.prototype.goTo = function (x, speed, style) {
    if (style === 'wander') return this.wander();
    this._startMove(x, speed || 'walk', 'goto');
    return true;
  };

  // Pick a random nearby spot and wander there.
  Mover.prototype.wander = function (rand) {
    var speed = (rand || Math.random)() < this.runChance ? 'run' : 'walk';
    this._startMove(this._pickWanderTarget(rand), speed, 'roam');
    return true;
  };

  // Patrol in the current facing direction until an edge, then turn.
  Mover.prototype.patrol = function (speed) {
    this.speed = SPEED_NAMES.indexOf(speed) !== -1 ? speed : 'walk';
    this.speedPx = this._speedPx(this.speed);
    this.targetX = this.facing === 1 ? this._maxX() : 0;
    this.mode = 'patrol';
    return true;
  };

  // User drag: x follows the pointer (page loop passes the pointer x,
  // already converted to stage coordinates, centred on the avatar).
  Mover.prototype.dragTo = function (x) {
    this.mode = 'drag';
    this.speedPx = 0;
    this._vel = 0;
    this.x = clamp(x, 0, this._maxX());
    return true;
  };

  Mover.prototype.endDrag = function () {
    this.mode = 'idle';
    this.speedPx = 0;
    this._vel = 0;
    this.targetX = null;
    // Resume wandering a little later so the avatar rests where dropped.
    this._resumeAt = this._now + 3;
    this._nextWanderAt = this._now + 5 + Math.random() * 4;
    return true;
  };

  Mover.prototype.goHome = function (speed) {
    this._startMove(this._centerX(), speed || 'walk', 'home');
    return true;
  };

  Mover.prototype.stop = function () {
    this.mode = 'idle';
    this.speedPx = 0;
    this._vel = 0;
    this.targetX = null;
    return true;
  };

  // Read-only movement state for the page loop / rig driver.
  Mover.prototype.isMoving = function () {
    return this.mode === 'roam' || this.mode === 'goto' || this.mode === 'patrol' || this.mode === 'home';
  };
  Mover.prototype.gait = function () {
    return this.isMoving() ? this.speed : null;
  };

  Mover.prototype.update = function (dt, rand) {
    dt = clamp(dt || 0.016, 0, 0.05);
    this._now += dt;
    rand = rand || Math.random;

    if (this.mode === 'drag') return this._state();

    if (this.isMoving()) {
      // Facing follows the target direction (not the instantaneous
      // velocity, so the avatar turns at the edge while decelerating).
      var dx0 = this.targetX - this.x;
      if (dx0 !== 0) this.facing = dx0 > 0 ? 1 : -1;
      // Ease velocity: accelerate toward the target speed, brake inside
      // the stopping distance so arrivals don't slam to a halt.
      var desired = this.facing * this.speedPx;
      var stopDist = (this._vel * this._vel) / (2 * ACCEL);
      if (Math.abs(dx0) <= Math.max(2, stopDist)) {
        var dec = ACCEL * dt;
        if (Math.abs(this._vel) <= dec) this._vel = 0;
        else this._vel -= Math.sign(this._vel) * dec;
      } else {
        var dv = ACCEL * dt;
        if (this._vel < desired) this._vel = Math.min(desired, this._vel + dv);
        else if (this._vel > desired) this._vel = Math.max(desired, this._vel - dv);
      }
      this.x += this._vel * dt;
      // Never cross the target: crossing would flip `facing` (dx changes
      // sign) and leave the avatar arrived but facing backwards. This
      // also covers starting exactly on the target with residual
      // velocity — the step would carry it past, so snap it back and let
      // the velocity decay in place.
      if ((dx0 >= 0 && this.x > this.targetX) || (dx0 <= 0 && this.x < this.targetX)) this.x = this.targetX;
      this.x = clamp(this.x, 0, this._maxX());
      var dx = this.targetX - this.x;
      if (Math.abs(dx) <= 2 && Math.abs(this._vel) < 30) {
        this.x = this.targetX;
        this._vel = 0;
        if (this.mode === 'patrol') {
          // Reached an edge: turn around and keep patrolling. The next
          // frame flips facing from the new target direction and the
          // velocity eases around — a visible turn, not a teleport.
          // (facing still points at the edge we just reached, so the
          // new target is the opposite edge.)
          this.targetX = this.facing === 1 ? 0 : this._maxX();
          return this._state();
        }
        this.mode = 'idle';
        this.speedPx = 0;
        this.targetX = null;
        this._scheduleWander(rand);
        return this._state();
      }
      return this._state();
    }

    // Idle: wander timer (scaled by restlessness — a calm avatar
    // wanders rarely, a restless one often).
    if (this._now >= this._nextWanderAt && this._now >= this._resumeAt) {
      if (rand() < 0.35 + this.restlessness * 0.65) {
        this.wander(rand);
      } else {
        this._scheduleWander(rand);
      }
    }
    return this._state();
  };

  Mover.prototype._scheduleWander = function (rand) {
    rand = rand || Math.random;
    var span = Math.max(0.5, this.wanderMax - this.wanderMin);
    this._nextWanderAt = this._now + this.wanderMin + rand() * span;
  };

  Mover.prototype._state = function () {
    return { x: this.x, facing: this.facing, mode: this.mode, moving: this.isMoving(), gait: this.gait() };
  };

  Mover.prototype.snapshot = function () {
    return { x: this.x, facing: this.facing, mode: this.mode, speed: this.speed, speedPx: this.speedPx, vel: this._vel, targetX: this.targetX, homeX: this.homeX, stageWidth: this.stageWidth, avatarWidth: this.avatarWidth };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Mover;
  global.Mover = Mover;
})(typeof window !== 'undefined' ? window : globalThis);
