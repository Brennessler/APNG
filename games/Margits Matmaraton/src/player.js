/**
 * @module player
 * Player entity: physics, input, coyote time, jump buffer,
 * Permanent double-jump unlock, collision detection with the tilemap.
 */

import {
  TILE_SIZE, GRAVITY, MAX_FALL_SPEED, COYOTE_TIME, JUMP_BUFFER_TIME,
  TILE_SPIKE, TILE_GOAL, FIXED_DT
} from './constants.js';
import * as Input from './input.js';
import { drawPlayer, megaTransformGrowth } from './sprites.js';
import {
  playJump, playDie, playPowerup, playLaunchSound,
  playSpinnerImpactSound, playLongSlideLaugh
} from './audio.js';

// Physics constants
const WALK_SPEED      = 220;   // px/s max horizontal speed
const WALK_ACCEL      = 1800;  // px/s² acceleration
const FRICTION        = 1400;  // px/s² deceleration when no input
const SPINNER_LAUNCH_SPEED = 760;
const SPINNER_TANGENT_SCALE = 1.5;
const MAX_SPINNER_TANGENT_SPEED = 560;
const SLOPE_SLIDE_ACCEL = GRAVITY * 0.4;
const SLOPE_SLIDE_MAX_SPEED = MAX_FALL_SPEED * 0.45;
const JUMP_VELOCITY   = -560;  // px/s initial jump impulse
const JUMP_CUT        = 0.45;  // velocity multiplied on jump-button release
const DOUBLE_JUMP_VEL = -480;  // px/s second jump (folk-beer power-up)
const RUN_FRAME_DURATION = 0.075;
const SLIDE_FRAME_DURATION = 0.075;
const SLIDE_FRAME_COUNT = 8;
const DOUBLE_JUMP_FRAME_DURATION = 0.07;
const DOUBLE_JUMP_FRAME_COUNT = 12;
const DOUBLE_JUMP_ANIMATION_DURATION = DOUBLE_JUMP_FRAME_DURATION * DOUBLE_JUMP_FRAME_COUNT;
const PROJECTILE_FRAME_DURATION = 0.05;
const PROJECTILE_FRAME_COUNT = 12;
const PROJECTILE_ANIMATION_DURATION = PROJECTILE_FRAME_DURATION * PROJECTILE_FRAME_COUNT;
const HIT_FRAME_DURATION = 0.07;
const HIT_ANIMATION_DURATION = HIT_FRAME_DURATION * 8;
const MEGA_WALK_SPEED = 38;
const MEGA_WALK_ACCEL = 120;
const MEGA_WALK_START_BPM = 52;
const MEGA_WALK_FRAMES_PER_STEP = 4;
const MEGA_SPEED_TIERS = [
  { column: 150, multiplier: 12 },
  { column: 130, multiplier: 8 },
  { column: 100, multiplier: 6 },
  { column: 80, multiplier: 5 },
  { column: 60, multiplier: 2 },
  { column: 40, multiplier: 1.5 }
];
const LEVEL_FIVE_MEGA_SPEED_START_COLUMN = 40;
const LEVEL_FIVE_MEGA_SPEED_MULTIPLIER = 2;
const MEGA_TRANSFORM_FRAME_DURATION = 0.2;
const MEGA_TRANSFORM_DURATION = MEGA_TRANSFORM_FRAME_DURATION * 16;
const MEGA_IDLE_FRAME_DURATION = 0.18;
const MEGA_WALK_ANIMATION_FRACTION = 0.6;
const MEGA_THROW_FRAME_DURATION = 0.07;
const MEGA_THROW_FRAME_COUNT = 14;
const MEGA_THROW_RELEASE_FRAME = 8;
const MEGA_THROW_HOLD_FRAME = 3;
const MEGA_THROW_MISS_FRAME_COUNT = 5;

const PLAYER_W = Math.round(TILE_SIZE * 0.90);
const PLAYER_H = Math.round(TILE_SIZE * 1.38);

function autoRunStartsAtLevelStart(sequence) {
  return sequence?.autopilot === true && sequence?.autoRun === true &&
    sequence.autoRunStartOnFirstLaunch !== true;
}

export class Player {
  /**
   * @param {number} startX  World X (pixel)
   * @param {number} startY  World Y (pixel)
   */
  constructor(startX, startY, autoSequence = null) {
    this.x = startX;
    this.y = startY;
    this.vx = 0;
    this.vy = 0;

    this.w = PLAYER_W;
    this.h = PLAYER_H;
    this.megaMode = false;
    this._levelIndex = null;
    this._megaTransforming = false;
    this._megaTransformElapsed = 0;
    this._megaTransformFrame = 0;
    this._megaBaseWidth = this.w;
    this._megaBaseHeight = this.h;
    this._megaIdleTime = 0;
    this._megaWalkTimer = 0;
    this._megaStepCount = 0;
    this._megaThrowActive = false;
    this._megaThrowElapsed = 0;
    this._megaThrowFrame = 0;
    this._megaThrowItem = null;
    this._megaThrowHasItem = false;
    this._megaThrowReleased = false;
    this._megaThrowReleasePending = false;

    /** @type {boolean} On the ground this frame */
    this.onGround = false;

    /** Coyote timer: seconds since last left ground */
    this._coyote = 0;
    /** Jump buffer timer: seconds since jump was requested */
    this._jumpBuf = 0;
    /** Whether the second jump has been used during this airtime */
    this._doubleJumpUsed = false;
    /** @type {boolean} Double jump unlocked */
    this.powerupMode = false;

    /** @type {boolean} Player is alive */
    this.alive = true;
    /** @type {boolean} Player reached the goal */
    this.reachedGoal = false;
    this._deathReason = null;

    // Animation
    this._walkTimer = 0;
    this._walkFrame = 0;
    this._airTime = 0;
    this._airFrame = 0;
    this._landingTimer = 0;
    this._hitElapsed = 0;
    this._hitFrame = 0;
    this._facingLeft = false;
    this._slideAnimationTime = 0;
    this._doubleJumpAnimationTime = 0;
    this._projectileAnimationTime = 0;

    // Invincibility frames after taking damage
    this._iframes = 0;
    this._hit = false;
    this._slopeDirection = 0;
    this._precisionJumpIndex = 0;
    this._precisionLoop = null;
    this._launchMomentumTime = 0;
    this._launchControlLocked = false;
    this._spinAngle = 0;
    this._spinRate = 0;
    this._spinnerCooldowns = new Map();
    this._launchSoundCount = 0;
    this._spinnerImpactSoundCount = 0;
    this._longSlideLaughPlayed = false;
    this.manualDebugZones = false;
    this._autoSequenceConfig = autoSequence;
    this.autoSequenceActive = Boolean(autoSequence?.autopilot ?? autoSequence?.enabled);
    this.manualDebugZones = Boolean(autoSequence?.enabled && !this.autoSequenceActive);
    this._autoSequenceZonesUsed = new Set();
    this._autoSequenceActivationCounts = new Map();
    this._autoSequenceCurrentZone = null;
    this._autoSequenceLastZone = null;
    this._autoSequenceCurrentSection = null;
    this._autoSequenceSectionIndex = -1;
    this._autoSequenceFailureReason = null;
    this._autoSequenceElapsed = 0;
    this._autoRunStarted = autoRunStartsAtLevelStart(autoSequence);
    this._autoRunStopReached = false;
  }

  get centerX() { return this.x + this.w / 2; }
  get centerY() { return this.y + this.h / 2; }
  get right()   { return this.x + this.w; }
  get bottom()  { return this.y + this.h; }
  get launchControlLocked() { return this._launchControlLocked; }

  /**
   * Unlock double jump after collecting the folköl.
   */
  activatePowerup() {
    this.powerupMode = true;
    this._doubleJumpUsed = false;
    playPowerup();
  }

  activateMegaMode() {
    if (this.megaMode) return;
    this._activateMegaModePhysics();
    playPowerup();
  }

  _activateMegaModePhysics() {
    this._megaBaseWidth = this.w;
    this._megaBaseHeight = this.h;
    this.megaMode = true;
    this._setMegaTransformSize(3);
    this.vx = Math.sign(this.vx) * Math.min(Math.abs(this.vx), this._megaWalkSpeed());
    this._megaWalkTimer = 0;
    this._megaStepCount = 0;
    this._megaIdleTime = 0;
  }

  startMegaTransform() {
    if (this.megaMode || this._megaTransforming) return;
    this._megaTransforming = true;
    this._megaTransformElapsed = 0;
    this._megaTransformFrame = 0;
    this._megaBaseWidth = this.w;
    this._megaBaseHeight = this.h;
    this.vx = 0;
    this.vy = 0;
    this._walkTimer = 0;
    this._walkFrame = 0;
  }

  startMegaThrow(item = null) {
    if (!this.megaMode || this._megaTransforming || this._megaThrowActive) return false;
    this._megaThrowActive = true;
    this._megaThrowElapsed = 0;
    this._megaThrowFrame = 0;
    this._megaThrowItem = item && item.image
      ? item
      : item ? { image: item, width: item.width, height: item.height, kind: 'tile' } : null;
    this._megaThrowHasItem = Boolean(item);
    this._megaThrowReleased = false;
    this._megaThrowReleasePending = false;
    return true;
  }

  takeMegaThrowRelease() {
    if (!this._megaThrowReleasePending) return null;
    this._megaThrowReleasePending = false;
    const item = this._megaThrowItem;
    this._megaThrowItem = null;
    return item;
  }

  getMegaThrowHandPosition() {
    return {
      x: this._facingLeft ? this.x + this.w * 0.22 : this.x + this.w * 0.78,
      y: this.y + this.h * 0.44
    };
  }

  _updateMegaThrow(dt) {
    if (!this._megaThrowActive) return;
    this._megaThrowElapsed += dt;
    const frame = Math.floor(this._megaThrowElapsed / MEGA_THROW_FRAME_DURATION);
    if (this._megaThrowHasItem && !this._megaThrowReleased &&
        frame >= MEGA_THROW_RELEASE_FRAME) {
      this._megaThrowReleasePending = true;
      this._megaThrowReleased = true;
    }

    const endFrame = this._megaThrowHasItem
      ? MEGA_THROW_FRAME_COUNT
      : MEGA_THROW_MISS_FRAME_COUNT;
    if (frame >= endFrame) {
      this._megaThrowActive = false;
      this._megaThrowFrame = 0;
      this._megaThrowItem = null;
      return;
    }
    this._megaThrowFrame = frame;
  }

  startProjectileAnimation() {
    this._projectileAnimationTime = PROJECTILE_ANIMATION_DURATION;
  }

  resetAutoSequence() {
    this.autoSequenceActive = Boolean(
      this._autoSequenceConfig?.autopilot ?? this._autoSequenceConfig?.enabled
    );
    this.manualDebugZones = Boolean(
      this._autoSequenceConfig?.enabled && !this.autoSequenceActive
    );
    this._autoSequenceZonesUsed.clear();
    this._autoSequenceActivationCounts.clear();
    this._autoSequenceCurrentZone = null;
    this._autoSequenceLastZone = null;
    this._autoSequenceCurrentSection = null;
    this._autoSequenceSectionIndex = -1;
    this._autoSequenceFailureReason = null;
    this._autoSequenceElapsed = 0;
    this._autoRunStarted = autoRunStartsAtLevelStart(this._autoSequenceConfig);
    this._autoRunStopReached = false;
    this._precisionJumpIndex = 0;
    this._precisionLoop = null;
    this._launchMomentumTime = 0;
    this._launchControlLocked = false;
  }

  stopAutoSequence() {
    this.autoSequenceActive = false;
    this._autoRunStarted = false;
    this._autoRunStopReached = false;
    this._autoSequenceZonesUsed.clear();
    this._autoSequenceCurrentZone = null;
    this._precisionLoop = null;
    this._launchMomentumTime = 0;
    this._launchControlLocked = false;
  }

  /**
   * Update player state for one fixed timestep.
   * @param {number}  dt
   * @param {import('./level.js').Level} level
   */
  update(dt, level) {
    this._levelIndex = level.levelIndex;
    this.updateHitAnimation(dt);
    if (!this.alive) return;
    if (this._megaTransforming) {
      this._updateMegaTransform(dt, level);
      return;
    }
    this._landingTimer = Math.max(0, this._landingTimer - dt);
    if (this.megaMode) this._megaIdleTime += dt;
    this._updateMegaThrow(dt);

    // Invincibility frames
    if (this._iframes > 0) this._iframes -= dt;
    for (const [id, remaining] of this._spinnerCooldowns) {
      if (remaining <= dt) this._spinnerCooldowns.delete(id);
      else this._spinnerCooldowns.set(id, remaining - dt);
    }
    this._doubleJumpAnimationTime = Math.max(0, this._doubleJumpAnimationTime - dt);
    this._projectileAnimationTime = Math.max(0, this._projectileAnimationTime - dt);
    this._launchMomentumTime = Math.max(0, this._launchMomentumTime - dt);
    if (this.autoSequenceActive) this._autoSequenceElapsed += dt;
    if (this._autoRunStopReached && this.autoSequenceActive) {
      const stopAfter = level.autoSequence?.autoRunStopAfter ?? 0;
      if (this._autoSequenceElapsed >= stopAfter) {
        this.stopAutoSequence();
        this.manualDebugZones = false;
      } else {
        this.x = this._autoRunStopX;
        this.y = this._autoRunStopY;
        this.vx = 0;
        this.vy = 0;
        this.onGround = true;
        this._updateSpin(dt);
        this._checkHazardsAndGoal(level);
        return;
      }
    }
    this._slideAnimationTime = this.onGround && this._slopeDirection
      ? (this._slideAnimationTime + dt) % (SLIDE_FRAME_DURATION * SLIDE_FRAME_COUNT)
      : 0;

    if (this._precisionLoop) {
      this._updatePrecisionJumpLoop(dt, level);
      this._walkFrame = 0;
      this._walkTimer = 0;
      return;
    }

    // ------------------------------------------------------------------
    // Horizontal input
    // ------------------------------------------------------------------
    const manualControl = !this._launchControlLocked &&
      (!this.autoSequenceActive || this.manualDebugZones);
    const manualLeft = manualControl && Input.isLeft();
    const manualRight = manualControl && Input.isRight();
    const autoRun = level.autoSequence?.autoRun === true;
    const autoRunRight = autoRun && this.autoSequenceActive &&
      this._autoRunStarted && !this._launchControlLocked;
    const left = manualLeft;
    const right = manualRight || autoRunRight;
    const slidePhysics = level.slidePhysics ?? {};
    const megaSpeedScale = this.megaMode ? this._megaWalkSpeedScale() : 1;
    const walkSpeed = this.megaMode ? MEGA_WALK_SPEED * megaSpeedScale
      : autoRunRight ? (level.autoSequence.autoRunSpeed ?? WALK_SPEED) : WALK_SPEED;
    const walkAccel = this.megaMode ? MEGA_WALK_ACCEL * megaSpeedScale
      : autoRunRight ? (level.autoSequence.autoRunAcceleration ?? WALK_ACCEL) : WALK_ACCEL;
    const waitingToStart = this.autoSequenceActive &&
      this._autoSequenceElapsed < (level.autoSequence?.startDelay ?? 0);

    if (this._launchControlLocked) {
      // Preserve the launch trajectory until landing releases player control.
    } else if (this.onGround && this._slopeDirection && !waitingToStart) {
      const downhillSpeed = Math.max(0, this.vx * this._slopeDirection);
      this.vx = this._slopeDirection *
        Math.min(slidePhysics.maxSpeed ?? SLOPE_SLIDE_MAX_SPEED,
          downhillSpeed + (slidePhysics.acceleration ?? SLOPE_SLIDE_ACCEL) * dt);
      this._facingLeft = this._slopeDirection < 0;
    } else if (this._launchMomentumTime > 0) {
      const drag = Math.min(Math.abs(this.vx), (slidePhysics.launchAirDrag ?? FRICTION) * dt);
      this.vx -= Math.sign(this.vx) * drag;
    } else if (this.autoSequenceActive) {
      // Automatic sequences own horizontal velocity outside of slide and launch motion.
    } else if (left && !right) {
      this.vx -= walkAccel * dt;
      if (this.vx < -walkSpeed) this.vx = -walkSpeed;
      this._facingLeft = true;
    } else if (right && !left) {
      this.vx += walkAccel * dt;
      if (this.vx > walkSpeed) this.vx = walkSpeed;
      this._facingLeft = false;
    } else {
      // Friction
      if (this.vx > 0) {
        this.vx -= FRICTION * dt;
        if (this.vx < 0) this.vx = 0;
      } else if (this.vx < 0) {
        this.vx += FRICTION * dt;
        if (this.vx > 0) this.vx = 0;
      }
    }
    if (this.megaMode && Math.abs(this.vx) > walkSpeed) {
      this.vx = Math.sign(this.vx) * walkSpeed;
    }

    // ------------------------------------------------------------------
    // Jump buffer: record if jump was just pressed
    // ------------------------------------------------------------------
    const sequenceGates = this._sequenceGates(level);
    const hasPrecisionJumpGates = sequenceGates.length > 0;
    const jumpsLocked = this.megaMode || this._launchControlLocked ||
      this.autoSequenceActive || hasPrecisionJumpGates;
    if (jumpsLocked) {
      this._jumpBuf = 0;
    } else if (autoRunRight && this.onGround && this._shouldAutoRunJump(level, walkSpeed)) {
      this._jumpBuf = JUMP_BUFFER_TIME;
    } else if (Input.jumpJustPressed()) {
      this._jumpBuf = JUMP_BUFFER_TIME;
    } else {
      this._jumpBuf = Math.max(0, this._jumpBuf - dt);
    }

    // Coyote time: how long we've been off the ground
    if (this.onGround) {
      this._coyote = COYOTE_TIME;
      this._doubleJumpUsed = false;
    } else {
      this._coyote = Math.max(0, this._coyote - dt);
    }

    // ------------------------------------------------------------------
    // Gravity
    // ------------------------------------------------------------------
    this.vy += GRAVITY * dt;
    if (this.vy > MAX_FALL_SPEED) this.vy = MAX_FALL_SPEED;

    // ------------------------------------------------------------------
    // Jump logic
    // ------------------------------------------------------------------
    if (!jumpsLocked && this._jumpBuf > 0) {
      if (this._coyote > 0) {
        // Normal jump
        this.vy = JUMP_VELOCITY;
        this._coyote = 0;
        this._jumpBuf = 0;
        playJump();
      } else if (this.powerupMode && !this._doubleJumpUsed && !this.onGround) {
        // Double jump after the folköl has been collected.
        this.vy = DOUBLE_JUMP_VEL;
        this._doubleJumpUsed = true;
        this._doubleJumpAnimationTime = DOUBLE_JUMP_ANIMATION_DURATION;
        this._jumpBuf = 0;
        playJump();
      }
    }

    // Jump-cut: shorten jump if button released early
    if (!jumpsLocked && Input.jumpJustReleased() && this.vy < 0) {
      this.vy *= JUMP_CUT;
    }

    // ------------------------------------------------------------------
    // Move X then resolve, then move Y then resolve
    // ------------------------------------------------------------------
    if (this.megaMode) {
      const horizontalDelta = this.vx * dt;
      level.destroyMonsterTilesInBounds(
        Math.min(this.x, this.x + horizontalDelta), this.y,
        this.w + Math.abs(horizontalDelta), this.h
      );
    }
    this.x += this.vx * dt;
    this._resolveX(level);

    const wasAirborne = !this.onGround;
    const slopeDirection = this.onGround ? this._slopeDirection : 0;
    const slopeContact = slopeDirection && this.vy >= 0
      ? this._slopeSurfaceUnderfoot(level, slopeDirection)
      : null;
    if (slopeContact) {
      this.y = slopeContact.y - this.h;
      this.vy = 0;
      this._slopeDirection = slopeContact.direction;
      if (!slopeContact.direction) this.vx = 0;
    } else {
      if (this.megaMode) {
        const verticalDelta = this.vy * dt;
        level.destroyMonsterTilesInBounds(
          this.x, Math.min(this.y, this.y + verticalDelta),
          this.w, this.h + Math.abs(verticalDelta)
        );
      }
      this.y += this.vy * dt;
      this.onGround = false;
      this._resolveY(level);
    }
    if (level.levelIndex === 3 && !this._longSlideLaughPlayed &&
        this.onGround && this._slopeDirection &&
        this.centerX >= 115 * TILE_SIZE && this.centerX <= 185 * TILE_SIZE &&
        this.centerY >= 188 * TILE_SIZE && this.centerY <= 258 * TILE_SIZE) {
      this._longSlideLaughPlayed = true;
      playLongSlideLaugh();
    }
    if (this.onGround) {
      this._doubleJumpAnimationTime = 0;
      this._launchMomentumTime = 0;
      this._launchControlLocked = false;
      if (wasAirborne && this._airTime > 0) this._landingTimer = 0.12;
      this._airTime = 0;
      this._airFrame = 0;
    } else {
      this._airTime += dt;
      this._airFrame = Math.min(7, Math.floor(this._airTime / 0.08));
      this._landingTimer = 0;
    }

    // ------------------------------------------------------------------
    // World bounds clamp (don't fall off left edge)
    // ------------------------------------------------------------------
    if (this.x < 0) { this.x = 0; this.vx = 0; }
    if (this.right > level.cols * TILE_SIZE) { this.x = level.cols * TILE_SIZE - this.w; this.vx = 0; }
    if (this.y < 0) { this.y = 0; if (this.vy < 0) this.vy = 0; }

    this._applyAutoZones(dt, level);
    this._updateSpin(dt);

    // ------------------------------------------------------------------
    // Hazard / goal checks on current tile overlaps
    // ------------------------------------------------------------------
    this._checkHazardsAndGoal(level);
    if (this.alive && this._beginPrecisionJumpLoop(level)) return;

    // ------------------------------------------------------------------
    // Walk animation
    // ------------------------------------------------------------------
    if (this.megaMode) {
      this._updateMegaWalkAnimation(dt);
    } else if (this.onGround && !this._slopeDirection && Math.abs(this.vx) > 10) {
      this._walkTimer += dt;
      this._walkTimer %= RUN_FRAME_DURATION * 8;
      this._walkFrame = Math.floor(this._walkTimer / RUN_FRAME_DURATION);
    } else {
      this._walkFrame = 0;
      this._walkTimer = 0;
    }
  }

  _updateMegaTransform(dt, level) {
    this._megaTransformElapsed = Math.min(
      MEGA_TRANSFORM_DURATION, this._megaTransformElapsed + dt
    );
    this._megaTransformFrame = Math.min(15,
      Math.floor(this._megaTransformElapsed / MEGA_TRANSFORM_FRAME_DURATION));
    const growth = megaTransformGrowth(this._megaTransformFrame);
    if (this._megaTransformFrame >= 4) this._setMegaTransformSize(growth);
    if (this._megaTransformFrame >= 8 && !this.megaMode) {
      this.megaMode = true;
      this._megaWalkTimer = 0;
      this._megaStepCount = 0;
      this._megaIdleTime = 0;
      this.vx = Math.sign(this.vx) * Math.min(Math.abs(this.vx), this._megaWalkSpeed());
      playPowerup();
    }
    if (this.megaMode) {
      level.destroyMonsterTilesInBounds(this.x, this.y, this.w, this.h);
    }
    if (this._megaTransformElapsed >= MEGA_TRANSFORM_DURATION) {
      this._megaTransforming = false;
      this._megaIdleTime = 0;
    }
  }

  _setMegaTransformSize(scale) {
    const centerX = this.centerX;
    const bottom = this.bottom;
    this.w = this._megaBaseWidth * scale;
    this.h = this._megaBaseHeight * scale;
    this.x = centerX - this.w / 2;
    this.y = bottom - this.h;
  }

  _shouldAutoRunJump(level, speed) {
    const groundRow = Math.floor((this.bottom + 1) / TILE_SIZE);
    const firstColumn = Math.floor(this.right / TILE_SIZE);
    const lastColumn = Math.floor(
      (this.right + Math.min(TILE_SIZE * 10, speed * 0.6)) / TILE_SIZE
    );
    for (let column = firstColumn; column <= lastColumn; column++) {
      if (level.tileAt(column, groundRow) === TILE_SPIKE) return true;
    }
    return false;
  }

  _megaColumn() {
    return Math.floor(this.centerX / TILE_SIZE);
  }

  _megaWalkSpeedScale() {
    const column = this._megaColumn();
    const tierMultiplier = MEGA_SPEED_TIERS.find(tier => column >= tier.column)?.multiplier ?? 1;
    return this._levelIndex === 4 && column >= LEVEL_FIVE_MEGA_SPEED_START_COLUMN
      ? tierMultiplier * LEVEL_FIVE_MEGA_SPEED_MULTIPLIER
      : tierMultiplier;
  }

  _megaGait() {
    const column = this._megaColumn();
    if (column >= 100) return 'megaRun';
    if (column >= 60) return 'megaJog';
    return 'megaWalk';
  }

  _megaWalkSpeed() {
    return MEGA_WALK_SPEED * this._megaWalkSpeedScale();
  }

  _updateMegaWalkAnimation(dt) {
    if (!this.onGround || this._slopeDirection || Math.abs(this.vx) <= 10) {
      this._megaWalkTimer = 0;
      this._walkFrame = 0;
      return;
    }

    const previousTimer = this._megaWalkTimer;
    const stepDuration = 60 / (MEGA_WALK_START_BPM * this._megaWalkSpeedScale());
    this._megaWalkTimer += dt / stepDuration;
    const footfallOffset = MEGA_WALK_ANIMATION_FRACTION;
    const previousFootfall = Math.floor(previousTimer - footfallOffset);
    const currentFootfall = Math.floor(this._megaWalkTimer - footfallOffset);
    this._megaStepCount += currentFootfall - previousFootfall;

    const timeSinceFootfall = this._megaWalkTimer - footfallOffset;
    const stepIndex = Math.floor(timeSinceFootfall);
    const stepProgress = timeSinceFootfall - stepIndex;
    const stepGroup = ((stepIndex + 1) % 2 + 2) % 2;
    const firstFrame = stepGroup * MEGA_WALK_FRAMES_PER_STEP;
    const pauseDuration = 1 - MEGA_WALK_ANIMATION_FRACTION;
    if (stepProgress < pauseDuration) {
      this._walkFrame = firstFrame;
      return;
    }

    const animatedProgress = (stepProgress - pauseDuration) / MEGA_WALK_ANIMATION_FRACTION;
    const frameInStep = 1 + Math.min(MEGA_WALK_FRAMES_PER_STEP - 2,
      Math.floor(animatedProgress * (MEGA_WALK_FRAMES_PER_STEP - 1)));
    this._walkFrame = firstFrame + frameInStep;
  }

  /**
   * Advance the Happy Wheels-style tumble started by a spin launch zone.
   * The tumble runs while airborne and rights itself on any landing.
   */
  _updateSpin(dt) {
    if (this._spinRate === 0 && this._spinAngle === 0) return;
    if (this.onGround || this._slopeDirection || this._precisionLoop) {
      this._spinRate = 0;
      this._spinAngle = 0;
    } else {
      this._spinAngle += this._spinRate * dt;
    }
  }

  _applyLaunch(vx, vy, spin = 0, momentumDuration = 0, lockControls = true) {
    this.vx = vx;
    this.vy = vy;
    this.onGround = false;
    this._slopeDirection = 0;
    this._coyote = 0;
    if (lockControls) this._jumpBuf = 0;
    this._airTime = 0;
    this._airFrame = 0;
    this._launchMomentumTime = momentumDuration;
    this._launchControlLocked = lockControls;
    if (Number.isFinite(spin) && spin !== 0) {
      this._spinRate = spin;
      this._spinAngle = 0;
    }
  }

  _sequenceGates(level) {
    if (this.autoSequenceActive && level.autoSequence?.enabled) {
      return level.autoSequence.sequenceGates ?? [];
    }
    return level.precisionJumpGates;
  }

  _applyAutoZones(dt, level) {
    if (this.manualDebugZones && level.levelIndex !== 3) return;
    if ((!this.autoSequenceActive && !this.manualDebugZones) || !level.autoSequence?.enabled) return;
    if (this.autoSequenceActive && this._autoSequenceElapsed < (level.autoSequence.startDelay ?? 0)) return;
    const zones = level.autoSequence.zones ?? [];
    const stopArea = level.autoSequence.autoRunStop;
    if (this.autoSequenceActive && this._autoRunStarted && stopArea &&
        this.right > stopArea.x * TILE_SIZE &&
        this.x < (stopArea.x + stopArea.width) * TILE_SIZE &&
        this.bottom > stopArea.y * TILE_SIZE &&
        this.y < (stopArea.y + stopArea.height) * TILE_SIZE) {
      this._autoRunStopReached = true;
      this._autoRunStopX = this.x;
      this._autoRunStopY = this.y;
      this.vx = 0;
      this.vy = 0;
      this.onGround = true;
      if (this._autoSequenceElapsed >= (level.autoSequence.autoRunStopAfter ?? 0)) {
        this.stopAutoSequence();
        this.manualDebugZones = false;
      }
      return;
    }
    const firstLaunchZone = zones.find(zone => zone.type === 'launch');
    this._autoSequenceCurrentZone = null;

    for (const zone of zones) {
      if (level.levelIndex === 3 && Number.isFinite(zone.startTime) && level._t < zone.startTime) continue;
      const zoneLeft = zone.x * TILE_SIZE;
      const zoneTop = zone.y * TILE_SIZE;
      const overlaps = this.right > zoneLeft &&
        this.x < zoneLeft + zone.width * TILE_SIZE &&
        this.bottom > zoneTop &&
        this.y < zoneTop + zone.height * TILE_SIZE;
      if (!overlaps) continue;

      this._autoSequenceCurrentZone = zone.id;
      if (zone.requiresGround && !this.onGround) continue;
      const once = zone.once !== false;
      if (once && this._autoSequenceZonesUsed.has(zone.id)) continue;
      if (zone.sectionId) this._setAutoSequenceSection(zone.sectionId, level);
      if (once) this._autoSequenceZonesUsed.add(zone.id);
      this._autoSequenceLastZone = zone.id;
      this._autoSequenceActivationCounts.set(zone.id,
        (this._autoSequenceActivationCounts.get(zone.id) ?? 0) + 1);

      if (zone.type === 'launch') {
        if (level.autoSequence.autoRunStartOnFirstLaunch && zone === firstLaunchZone) {
          this.autoSequenceActive = true;
          this.manualDebugZones = false;
          this._autoRunStarted = true;
        }
        playLaunchSound(this._launchSoundCount++);
        this._applyLaunch(zone.vx, zone.vy, zone.spin, zone.momentumDuration ??
          level.slidePhysics?.launchMomentumDuration ?? 0, level.levelIndex === 3);
      } else if (zone.type === 'boost') {
        const direction = zone.direction;
        if (this.vx !== 0 && Math.sign(this.vx) !== direction) continue;
        const speedInDirection = Math.abs(this.vx);
        this.vx = direction * Math.max(speedInDirection, zone.minSpeed);
        if (Number.isFinite(zone.maxSpeed)) {
          this.vx = direction * Math.min(Math.abs(this.vx), zone.maxSpeed);
        }
      } else if (zone.type === 'correct') {
        const direction = zone.direction ?? Math.sign(this.vx);
        if (direction) {
          let speed = this.vx * direction;
          if (speed < 0) speed = 0;
          if (Number.isFinite(zone.minSpeed)) speed = Math.max(speed, zone.minSpeed);
          if (Number.isFinite(zone.maxSpeed)) speed = Math.min(speed, zone.maxSpeed);
          this.vx = direction * speed;
        }
        if (Number.isFinite(zone.vx)) this.vx = zone.vx;
        if (Number.isFinite(zone.vy)) this.vy = zone.vy;
        if (Number.isFinite(zone.minVy)) this.vy = Math.max(this.vy, zone.minVy);
        if (Number.isFinite(zone.maxVy)) this.vy = Math.min(this.vy, zone.maxVy);
        if (Number.isFinite(zone.targetX) && Number.isFinite(zone.positionTolerance)) {
          const targetX = zone.targetX * TILE_SIZE;
          const difference = targetX - this.x;
          if (Math.abs(difference) <= zone.positionTolerance * TILE_SIZE) {
            const maxStep = zone.maxPositionCorrection ?? 2;
            this.x += Math.max(-maxStep, Math.min(maxStep, difference));
          }
        }
      } else if (zone.type === 'brake') {
        const direction = zone.direction ?? (Math.sign(this.vx) || 1);
        if (!this.vx || Math.sign(this.vx) !== direction) continue;
        const targetSpeed = Number.isFinite(zone.targetVx)
          ? Math.max(0, zone.targetVx * direction) : (zone.targetSpeed ?? 0);
        const maxChange = (zone.deceleration ?? FRICTION) * dt;
        const speed = Math.abs(this.vx);
        this.vx = direction * Math.min(speed, Math.max(targetSpeed, speed - maxChange));
      }
    }
  }

  _setAutoSequenceSection(sectionId, level) {
    const sections = level.autoSequence?.sections ?? [];
    const index = sections.findIndex(section => section.id === sectionId);
    if (index < 0) {
      this._autoSequenceFailureReason = `unknown-section:${sectionId}`;
      return;
    }
    if (index < this._autoSequenceSectionIndex) {
      this._autoSequenceFailureReason = `backtracked-section:${sectionId}`;
      return;
    }
    if (index > this._autoSequenceSectionIndex + 1) {
      this._autoSequenceFailureReason = `skipped-section:${sectionId}`;
      return;
    }
    this._autoSequenceSectionIndex = index;
    this._autoSequenceCurrentSection = sectionId;
  }

  _beginPrecisionJumpLoop(level) {
    const gate = this._sequenceGates(level)[this._precisionJumpIndex];
    if (!gate || !this.onGround || !this._slopeDirection) return false;

    const trigger = gate.trigger;
    const playerX = this.centerX / TILE_SIZE;
    const playerY = this.centerY / TILE_SIZE;
    if (Math.abs(playerX - trigger.x) > trigger.radiusX ||
        Math.abs(playerY - trigger.y) > trigger.radiusY) return false;

    this._precisionLoop = { progress: 0 };
    this._autoSequenceCurrentZone = `loop-${gate.id ?? this._precisionJumpIndex + 1}`;
    this._autoSequenceLastZone = this._autoSequenceCurrentZone;
    if (gate.sectionId) this._setAutoSequenceSection(gate.sectionId, level);
    const loop = gate.loop;
    const angle = loop.startAngle;
    this.x = (loop.centerX + loop.radiusX * Math.cos(angle)) * TILE_SIZE;
    this.y = (loop.centerY + loop.radiusY * Math.sin(angle)) * TILE_SIZE;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this._slopeDirection = 1;
    return true;
  }

  _updatePrecisionJumpLoop(dt, level) {
    const gate = this._sequenceGates(level)[this._precisionJumpIndex];
    if (!gate) {
      this._precisionLoop = null;
      return;
    }
    const loop = gate.loop;
    const physics = level.slidePhysics;
    const averageRadius = Math.sqrt((loop.radiusX ** 2 + loop.radiusY ** 2) / 2);
    const circumference = Math.PI * 2 * averageRadius * TILE_SIZE;
    const speed = physics.loopSpeed;
    const rotation = loop.rotation;

    this._precisionLoop.progress =
      (this._precisionLoop.progress + speed * dt / circumference) % 1;
    const progress = this._precisionLoop.progress;
    const angle = loop.startAngle + rotation * Math.PI * 2 * progress;
    this.x = (loop.centerX + loop.radiusX * Math.cos(angle)) * TILE_SIZE;
    this.y = (loop.centerY + loop.radiusY * Math.sin(angle)) * TILE_SIZE;
    const angularSpeed = rotation * Math.PI * 2 * speed / circumference;
    this.vx = -Math.sin(angle) * loop.radiusX * TILE_SIZE * angularSpeed;
    this.vy = 0;
    this.onGround = true;
    this._slopeDirection = this.vx < 0 ? -1 : 1;
    this._facingLeft = this.vx < 0;
    this._jumpBuf = 0;

    const autoLaunch = this.autoSequenceActive && loop.autoLaunch === true &&
      progress >= loop.autoLaunchProgress;
    const manualLaunch = !this.autoSequenceActive && Input.jumpJustPressed() &&
      progress >= loop.jumpWindowStart && progress <= loop.jumpWindowEnd;
    if (autoLaunch || manualLaunch) {
      this._precisionJumpIndex++;
      this._precisionLoop = null;
      this.vx = gate.launch.direction * gate.launch.horizontalSpeed;
      this.vy = gate.launch.verticalSpeed;
      this.onGround = false;
      this._slopeDirection = 0;
      this._launchMomentumTime = physics.launchMomentumDuration;
      this._airTime = 0;
      this._airFrame = 0;
      this._coyote = 0;
      this._jumpBuf = 0;
      this._landingTimer = 0;
      this._slideAnimationTime = 0;
      this._autoSequenceCurrentZone = null;
      this._autoSequenceLastZone = `loop-launch-${gate.id ?? this._precisionJumpIndex}`;
      playJump();
    }
  }

  // ---------------------------------------------------------------------------
  // Tile collision helpers
  // ---------------------------------------------------------------------------

  /**
   * Resolve horizontal tile collisions.
   * @param {import('./level.js').Level} level
   */
  _resolveX(level) {
    const left  = this.x;
    const right = this.x + this.w - 1;
    const top   = this.y + 2;          // small top margin
    const bot   = this.y + this.h - 2; // small bottom margin

    const cLeft  = Math.floor(left  / TILE_SIZE);
    const cRight = Math.floor(right / TILE_SIZE);
    const rTop   = Math.floor(top   / TILE_SIZE);
    const rBot   = Math.floor(bot   / TILE_SIZE);

    for (let r = rTop; r <= rBot; r++) {
      if (this.vx < 0 && level.isSolid(cLeft, r)) {
        this.x = (cLeft + 1) * TILE_SIZE;
        this.vx = 0;
        break;
      }
      if (this.vx > 0 && level.isSolid(cRight, r)) {
        this.x = cRight * TILE_SIZE - this.w;
        this.vx = 0;
        break;
      }

      const direction = level.getSlideDirection(cRight, r);
      if (this.vx > 0 && direction && direction !== this._slopeDirection) {
        const surfaceY = level.getSlideSurfaceY(cRight, r, this.right - 1);
        if (this.bottom > surfaceY + 2 && this.y + 2 < (r + 1) * TILE_SIZE) {
          this.x = cRight * TILE_SIZE - this.w;
          this.vx = 0;
          break;
        }
      }

      const leftDirection = level.getSlideDirection(cLeft, r);
      if (this.vx < 0 && leftDirection && leftDirection !== this._slopeDirection) {
        const surfaceY = level.getSlideSurfaceY(cLeft, r, this.x + 1);
        if (this.bottom > surfaceY + 2 && this.y + 2 < (r + 1) * TILE_SIZE) {
          this.x = (cLeft + 1) * TILE_SIZE;
          this.vx = 0;
          break;
        }
      }
    }
  }

  _slopeSurfaceUnderfoot(level, direction) {
    const footX = direction > 0 ? this.x + this.w - 2 : this.x + 2;
    const col = Math.floor(footX / TILE_SIZE);
    const bottom = this.bottom;
    const bottomRow = Math.floor(bottom / TILE_SIZE);
    for (let row = Math.max(0, bottomRow - 1); row <= Math.min(level.rows - 1, bottomRow + 1); row++) {
      const tileDirection = level.getSlideDirection(col, row);
      if (tileDirection === direction) {
        return { y: level.getSlideSurfaceY(col, row, footX), direction };
      }
      if ((level.isSolid(col, row) || level.isPlatform(col, row)) &&
          Math.abs(row * TILE_SIZE - bottom) <= Math.abs(this.vx) * FIXED_DT + 2) {
        return { y: row * TILE_SIZE, direction: 0 };
      }
    }
    return null;
  }

  /**
   * Resolve vertical tile collisions.
   * @param {import('./level.js').Level} level
   */
  _resolveY(level) {
    const previousSlopeDirection = this._slopeDirection;
    this._slopeDirection = 0;
    const left  = this.x + 2;
    const right = this.x + this.w - 2;
    const top   = this.y;
    const bot   = this.y + this.h;

    const cLeft  = Math.floor(left  / TILE_SIZE);
    const cRight = Math.floor(right / TILE_SIZE);
    const rTop   = Math.floor(top   / TILE_SIZE);
    const rBot   = Math.floor(bot   / TILE_SIZE);

    if (this.vy < 0) {
      // Moving up — check ceiling (solid only, not platform)
      for (let c = cLeft; c <= cRight; c++) {
        if (level.isSolid(c, rTop) || level.getSlideDirection(c, rTop)) {
          this.y = (rTop + 1) * TILE_SIZE;
          this.vy = 0;
          break;
        }
      }
    } else {
      const previousBottom = bot - this.vy * FIXED_DT;
      const firstRow = Math.max(0, Math.floor(previousBottom / TILE_SIZE) - 1);
      let landing = null;
      for (let c = cLeft; c <= cRight; c++) {
        for (let r = firstRow; r <= Math.min(rBot, level.rows - 1); r++) {
          const tileTop = r * TILE_SIZE;
          let surfaceY = null;
          let direction = 0;

          if (level.isSolid(c, r) || level.isPlatform(c, r)) {
            surfaceY = tileTop;
          } else {
            direction = level.getSlideDirection(c, r);
            if (direction) {
              const contactX = direction > 0
                ? Math.max(this.x + 2, c * TILE_SIZE)
                : Math.min(this.x + this.w - 2, (c + 1) * TILE_SIZE);
              surfaceY = level.getSlideSurfaceY(c, r, contactX);
            }
          }

          if (surfaceY === null) continue;
          const crossedSurface = previousBottom <= surfaceY + 2 && bot >= surfaceY;
          const followingSlope = direction !== 0 && direction === previousSlopeDirection &&
            this.vx !== 0 && Math.abs(surfaceY - previousBottom) <= Math.abs(this.vx) * FIXED_DT + 2;
          if (!crossedSurface && !followingSlope) continue;
          if (!landing || surfaceY < landing.y ||
              (surfaceY === landing.y && direction === 0 && landing.direction !== 0)) {
            landing = { y: surfaceY, direction };
          }
        }
      }

      if (landing) {
        this.y = landing.y - this.h;
        this.vy = 0;
        this.onGround = true;
        this._slopeDirection = landing.direction;
        if (previousSlopeDirection && !landing.direction) this.vx = 0;
      }
    }
  }

  /**
   * Check for hazards and goal overlaps across the player's full AABB.
   * @param {import('./level.js').Level} level
   */
  _checkHazardsAndGoal(level) {
    // Tile columns / rows covered by the player bounding box
    const cL = Math.floor(this.x / TILE_SIZE);
    const cR = Math.floor((this.x + this.w - 1) / TILE_SIZE);
    const rT = Math.floor(this.y / TILE_SIZE);
    const rB = Math.floor((this.y + this.h - 1) / TILE_SIZE);

    for (let r = rT; r <= rB; r++) {
      for (let c = cL; c <= cR; c++) {
        const t = level.tileAt(c, r);
        if (this.megaMode && t === TILE_SPIKE) {
          level.destroyMonsterTile(c, r);
          continue;
        }
        if (t === TILE_SPIKE && this._iframes <= 0) {
          this._die('spike');
          return;
        }
        if (t === TILE_GOAL) {
          this.reachedGoal = true;
          this.stopAutoSequence();
          return;
        }
      }
    }

    if (!this.megaMode && this._iframes <= 0) {
      for (const spinner of level.getSpinnerColliders()) {
        if (this._spinnerCooldowns.has(spinner.id)) continue;
        const closestX = Math.max(this.x, Math.min(spinner.x, this.right));
        const closestY = Math.max(this.y, Math.min(spinner.y, this.bottom));
        const dx = spinner.x - closestX;
        const dy = spinner.y - closestY;
        if (dx * dx + dy * dy > spinner.radius * spinner.radius) continue;

        let contactX = closestX - spinner.x;
        let contactY = closestY - spinner.y;
        let contactDistance = Math.hypot(contactX, contactY);
        if (contactDistance === 0) {
          contactX = this.centerX - spinner.x;
          contactY = this.centerY - spinner.y;
          contactDistance = Math.hypot(contactX, contactY);
        }
        const spinnerVX = Number.isFinite(spinner.velocityX) ? spinner.velocityX : 0;
        const spinnerVY = Number.isFinite(spinner.velocityY) ? spinner.velocityY : 0;
        if (contactDistance === 0) {
          contactX = spinnerVX || 1;
          contactY = spinnerVY;
          contactDistance = Math.hypot(contactX, contactY);
        }
        const normalX = contactX / contactDistance;
        const normalY = contactY / contactDistance;
        const tangentSpeed = Math.hypot(spinnerVX, spinnerVY);
        const tangentScale = tangentSpeed > 0
          ? Math.min(SPINNER_TANGENT_SCALE, MAX_SPINNER_TANGENT_SPEED / tangentSpeed)
          : 0;
        playSpinnerImpactSound(this._spinnerImpactSoundCount++);
        this._applyLaunch(
          normalX * SPINNER_LAUNCH_SPEED + spinnerVX * tangentScale,
          normalY * SPINNER_LAUNCH_SPEED + spinnerVY * tangentScale,
          spinner.angularSpeed * 7.5,
          0.35
        );
        this._spinnerCooldowns.set(spinner.id, 0.45);
        break;
      }
    }

    if (!this.megaMode && this._iframes <= 0) {
      for (const saw of level.getSawBladeColliders()) {
        const closestX = Math.max(this.x, Math.min(saw.x, this.right));
        const closestY = Math.max(this.y, Math.min(saw.y, this.bottom));
        const dx = saw.x - closestX;
        const dy = saw.y - closestY;
        if (dx * dx + dy * dy <= saw.radius * saw.radius) {
          this._die('sawblade');
          return;
        }
      }
    }

    const goal = level.goalOverlay;
    if (goal) {
      const goalX = goal.x * TILE_SIZE;
      const goalY = goal.y * TILE_SIZE;
      const horizontalOverlap = this.x < goalX + TILE_SIZE && this.x + this.w > goalX;
      const standingOnGoalBlock = level.isSolid(goal.x, goal.y) && this.onGround &&
        Math.abs(this.y + this.h - goalY) < 1;
      const overlapsGoalSpace = !level.isSolid(goal.x, goal.y) &&
        this.y < goalY + TILE_SIZE && this.y + this.h > goalY;
      if (horizontalOverlap && (standingOnGoalBlock || overlapsGoalSpace)) {
        this.reachedGoal = true;
        this.stopAutoSequence();
        return;
      }
    }

    // Fall off bottom of map
    if (!this.megaMode && this.y > level.rows * TILE_SIZE) {
      this._die('fell-out-of-map');
    }
  }

  /**
   * Kill the player.
   */
  _die(reason = 'unknown') {
    if (this.megaMode) return;
    if (this._iframes > 0) return;
    this.stopAutoSequence();
    this._deathReason = reason;
    this.alive = false;
    this._hit = true;
    this._hitElapsed = 0;
    this._hitFrame = 0;
    playDie();
  }

  /**
   * Called by the game when the player is hit by an enemy.
   * @param {number} lives  Current lives (used to decide die vs hurt)
   * @returns {boolean} true if player died (lost last life)
   */
  hurt() {
    if (this.megaMode) return false;
    if (this._iframes > 0) return false;
    this.stopAutoSequence();
    this._deathReason = 'enemy';
    this._iframes = 1.5;       // 1.5 s of invincibility
    this._hit = true;
    this._hitElapsed = 0;
    this._hitFrame = 0;
    this.vy = JUMP_VELOCITY * 0.5;  // small knockback bounce
    playDie();
    return true;               // consumed a life
  }

  updateHitAnimation(dt) {
    if (!this._hit) return;
    this._hitElapsed = Math.min(HIT_ANIMATION_DURATION, this._hitElapsed + dt);
    this._hitFrame = Math.min(7, Math.floor(this._hitElapsed / HIT_FRAME_DURATION));
    if (this.alive && this._hitElapsed >= HIT_ANIMATION_DURATION) {
      this._hit = false;
      this._hitFrame = 0;
    }
  }

  /**
   * Respawn player at a position.
   * @param {number} x
   * @param {number} y
   */
  respawn(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.alive = true;
    this.onGround = false;
    this.reachedGoal = false;
    this._deathReason = null;
    this._hit = false;
    this._hitElapsed = 0;
    this._hitFrame = 0;
    this._iframes = 1.0;
    this._coyote = 0;
    this._jumpBuf = 0;
    this._doubleJumpUsed = false;
    this._airTime = 0;
    this._airFrame = 0;
    this._landingTimer = 0;
    this._precisionJumpIndex = 0;
    this._precisionLoop = null;
    this._launchMomentumTime = 0;
    this._spinAngle = 0;
    this._spinRate = 0;
    this._spinnerCooldowns.clear();
    this._launchSoundCount = 0;
    this._spinnerImpactSoundCount = 0;
    this._longSlideLaughPlayed = false;
    this.resetAutoSequence();
    this._megaTransforming = false;
    this._megaTransformElapsed = 0;
    this._megaTransformFrame = 0;
    this._megaWalkTimer = 0;
    this._megaStepCount = 0;
    this._walkTimer = 0;
    this._walkFrame = 0;
    this._slopeDirection = 0;
    this._slideAnimationTime = 0;
    this._doubleJumpAnimationTime = 0;
    this._projectileAnimationTime = 0;
  }

  /**
   * Draw the player on the canvas.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    if (!this.alive && !this._hit) return;

    // Blink during invincibility
    if (this.alive && !this.megaMode && this._iframes > 0 &&
        Math.floor(this._iframes * 10) % 2 === 0) return;

    if (this._megaTransforming) {
      drawPlayer(ctx, this.x, this.y, this.w, this.h, false, this._facingLeft,
        this._megaTransformFrame, 'megaTransform', this._megaBaseHeight);
      return;
    }

    if (this.megaMode) {
      if (this._megaThrowActive) {
        drawPlayer(ctx, this.x, this.y, this.w, this.h, false, this._facingLeft,
          this._megaThrowFrame, 'megaThrow');
        if (this._megaThrowItem && !this._megaThrowReleased &&
            this._megaThrowFrame >= MEGA_THROW_HOLD_FRAME) {
          const hand = this.getMegaThrowHandPosition();
          const item = this._megaThrowItem;
          const scale = Math.min(1, TILE_SIZE / Math.max(item.width, item.height));
          const width = item.width * scale;
          const height = item.height * scale;
          ctx.drawImage(item.image, hand.x - width / 2, hand.y - height / 2, width, height);
        }
        return;
      }
      const animationState = this.onGround && Math.abs(this.vx) > 10
        ? this._megaGait() : 'megaIdle';
      const frame = animationState !== 'megaIdle'
        ? this._walkFrame
        : Math.floor(this._megaIdleTime / MEGA_IDLE_FRAME_DURATION) % 8;
      drawPlayer(ctx, this.x, this.y, this.w, this.h, false, this._facingLeft, frame, animationState);
      return;
    }

    const animationState = this._hit
      ? 'hurt'
      : this._projectileAnimationTime > 0
        ? 'projectile'
        : this._slopeDirection
          ? 'slide'
          : this._doubleJumpAnimationTime > 0
            ? 'doubleJump'
            : !this.onGround || this._landingTimer > 0
              ? 'jump'
              : Math.abs(this.vx) > 10
                ? 'run'
                : 'idle';
    const frame = animationState === 'hurt'
      ? this._hitFrame
      : animationState === 'slide'
        ? Math.floor(this._slideAnimationTime / SLIDE_FRAME_DURATION) % SLIDE_FRAME_COUNT
        : animationState === 'doubleJump'
          ? Math.min(DOUBLE_JUMP_FRAME_COUNT - 1,
            Math.floor((DOUBLE_JUMP_ANIMATION_DURATION - this._doubleJumpAnimationTime) / DOUBLE_JUMP_FRAME_DURATION))
          : animationState === 'projectile'
            ? Math.min(PROJECTILE_FRAME_COUNT - 1,
              Math.floor((PROJECTILE_ANIMATION_DURATION - this._projectileAnimationTime) / PROJECTILE_FRAME_DURATION))
      : animationState === 'jump'
        ? (this.onGround ? 7 : this._airFrame)
        : animationState === 'run'
          ? this._walkFrame
          : 0;

    const spinning = this._spinAngle !== 0 && !this._hit;
    if (spinning) {
      ctx.save();
      ctx.translate(this.x + this.w / 2, this.y + this.h / 2);
      ctx.rotate(this._spinAngle);
      ctx.translate(-(this.x + this.w / 2), -(this.y + this.h / 2));
    }
    drawPlayer(
      ctx,
      this._slopeDirection ? Math.round(this.x) : this.x,
      this._slopeDirection ? Math.round(this.y) : this.y,
      this.w, this.h,
      this.powerupMode, this._facingLeft, frame, animationState
    );
    if (spinning) ctx.restore();

    if (this.powerupMode && this.alive) {
      ctx.save();
      ctx.globalAlpha = 0.18 + 0.07 * Math.sin(Date.now() * 0.01);
      ctx.fillStyle = '#D3A94A';
      ctx.beginPath();
      ctx.ellipse(
        this.x + this.w / 2, this.y + this.h - 4,
        this.w * 0.6, 5, 0, 0, Math.PI * 2
      );
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }
}
