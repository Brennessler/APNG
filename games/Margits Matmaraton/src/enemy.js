/**
 * @module enemy
 * Enemy base class and two concrete variants:
 *   - GroundEnemy  : patrols back and forth on a platform
 *   - JumpEnemy    : bounces up and down periodically
 *
 * Stomp from above defeats enemies (+200 score).
 * Side collision costs the player a life.
 */

import { TILE_SIZE, GRAVITY, MAX_FALL_SPEED } from './constants.js';
import { drawEnemyGround, drawEnemyJump, drawEnemyScared } from './sprites.js';
import { playStomp } from './audio.js';

const SCARED_SPEED_MULTIPLIER = 1.5;

// ---------------------------------------------------------------------------
// Base Enemy class
// ---------------------------------------------------------------------------

export class Enemy {
  /**
   * @param {number} x  World X (pixel)
   * @param {number} y  World Y (pixel)
   * @param {number} w  Width  (pixel)
   * @param {number} h  Height (pixel)
   */
  constructor(x, y, w, h, variant = 'cart', startTime = 0, currentTime = 0,
              appearance = 0) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.w = w;
    this.h = h;
    this.variant = variant;
    this.appearance = appearance;
    this._startDelayRemaining = Math.max(0,
      (Number.isFinite(startTime) ? startTime : 0) -
      (Number.isFinite(currentTime) ? currentTime : 0));
    /** @type {boolean} */
    this.alive = true;
    this._squishTimer = 0;  // death animation
    this._scared = false;
    this._scaredAnimationTime = 0;
  }

  get right()   { return this.x + this.w; }
  get bottom()  { return this.y + this.h; }
  get centerX() { return this.x + this.w / 2; }
  get centerY() { return this.y + this.h / 2; }

  _activeDelta(dt) {
    if (this._startDelayRemaining <= 0) return dt;
    const waiting = Math.min(dt, this._startDelayRemaining);
    this._startDelayRemaining -= waiting;
    return dt - waiting;
  }

  scare() {
    if (this._scared) return;
    this._scared = true;
    this._scaredAnimationTime = 0;
  }

  /**
   * Horizontal tile collision.
   * @param {import('./level.js').Level} level
   */
  _resolveX(level) {
    const top = this.y + 2;
    const bot = this.y + this.h - 2;
    const rTop = Math.floor(top / TILE_SIZE);
    const rBot = Math.floor(bot / TILE_SIZE);

    if (this.vx < 0) {
      const cLeft = Math.floor(this.x / TILE_SIZE);
      for (let r = rTop; r <= rBot; r++) {
        if (level.isSolid(cLeft, r)) {
          this.x = (cLeft + 1) * TILE_SIZE;
          this.vx = -this.vx;
          return;
        }
      }
    } else {
      const cRight = Math.floor((this.x + this.w - 1) / TILE_SIZE);
      for (let r = rTop; r <= rBot; r++) {
        if (level.isSolid(cRight, r)) {
          this.x = cRight * TILE_SIZE - this.w;
          this.vx = -this.vx;
          return;
        }
      }
    }
  }

  /**
   * Vertical tile collision (with floor detection).
   * @param {import('./level.js').Level} level
   * @returns {boolean} true if on ground
   */
  _resolveY(level) {
    const left  = this.x + 2;
    const right = this.x + this.w - 2;
    const cLeft  = Math.floor(left  / TILE_SIZE);
    const cRight = Math.floor(right / TILE_SIZE);

    if (this.vy > 0) {
      const rBot = Math.floor((this.y + this.h) / TILE_SIZE);
      for (let c = cLeft; c <= cRight; c++) {
        if (level.isSolid(c, rBot) || level.isPlatform(c, rBot)) {
          this.y = rBot * TILE_SIZE - this.h;
          this.vy = 0;
          return true;
        }
      }
    } else if (this.vy < 0) {
      const rTop = Math.floor(this.y / TILE_SIZE);
      for (let c = cLeft; c <= cRight; c++) {
        if (level.isSolid(c, rTop)) {
          this.y = (rTop + 1) * TILE_SIZE;
          this.vy = 0;
          break;
        }
      }
    }
    return false;
  }

  /**
   * Checks if this enemy's AABB overlaps with the player.
   * Returns the collision side from the player's perspective.
   * @param {import('./player.js').Player} player
   * @returns {'none'|'top'|'side'}
   */
  overlapWithPlayer(player) {
    const px = player.x + 2, pr = player.right  - 2;
    const py = player.y,     pb = player.bottom;
    const ex = this.x,       er = this.right;
    const ey = this.y + 4,   eb = this.bottom;

    if (pr <= ex || px >= er || pb <= ey || py >= eb) return 'none';

    // Player stomps from above if his bottom overlaps the top quarter
    const topQuarter = ey + (eb - ey) * 0.4;
    if (player.vy > 0 && pb < topQuarter + 8) return 'top';
    return 'side';
  }

  /**
   * Defeat this enemy (stomped from above).
   */
  defeat() {
    this.alive = false;
    playStomp();
  }
}

// ---------------------------------------------------------------------------
// Ground Patrol Enemy
// ---------------------------------------------------------------------------

export class GroundEnemy extends Enemy {
  /**
   * @param {number} x        World X
   * @param {number} y        World Y
   * @param {number} [speed]  Walk speed in px/s
   */
  constructor(x, y, speed = 80, variant = 'cart', patrol = null, appearance = 0,
              startTime = 0, currentTime = 0) {
    super(x, y, Math.round(TILE_SIZE * 1.15), Math.round(TILE_SIZE * 1.04),
      variant, startTime, currentTime, appearance);
    this.vx = speed;
    this._speed = speed;
    this._patrolMin = patrol ? patrol[0] * TILE_SIZE : null;
    this._patrolMax = patrol ? (patrol[1] + 1) * TILE_SIZE - this.w : null;
    this._walkTimer = 0;
    this._walkFrame = 0;
  }

  scare() {
    if (this._scared) return;
    super.scare();
    this._speed *= SCARED_SPEED_MULTIPLIER;
    this.vx = (Math.sign(this.vx) || 1) * this._speed;
  }

  /**
   * @param {number} dt
   * @param {import('./level.js').Level} level
   */
  update(dt, level) {
    if (!this.alive) return;
    const activeDt = this._activeDelta(dt);
    if (activeDt <= 0) return;
    if (this._scared) this._scaredAnimationTime += activeDt;

    // Gravity
    this.vy += GRAVITY * activeDt;
    if (this.vy > MAX_FALL_SPEED) this.vy = MAX_FALL_SPEED;

    // Move X
    this.x += this.vx * activeDt;
    this._resolveX(level);

    if (this._patrolMin !== null && this._patrolMax !== null) {
      if (this.x <= this._patrolMin) {
        this.x = this._patrolMin;
        this.vx = Math.abs(this._speed);
      } else if (this.x >= this._patrolMax) {
        this.x = this._patrolMax;
        this.vx = -Math.abs(this._speed);
      }
    } else {
      // Turn around at ledge edge when no explicit patrol is configured.
      const nextCol = Math.floor((this.x + (this.vx > 0 ? this.w + 2 : -2)) / TILE_SIZE);
      const footRow = Math.floor((this.y + this.h + 2) / TILE_SIZE);
      if (!level.isSolid(nextCol, footRow) && !level.isPlatform(nextCol, footRow)) {
        this.vx = -this.vx;
      }
    }

    // Move Y
    this.y += this.vy * activeDt;
    this._resolveY(level);

    // Walk animation
    this._walkTimer += activeDt;
    if (this._walkTimer > 0.2) {
      this._walkTimer = 0;
      this._walkFrame = 1 - this._walkFrame;
    }
  }

  /** @param {CanvasRenderingContext2D} ctx */
  draw(ctx) {
    if (!this.alive) return;
    if (this._scared) {
      drawEnemyScared(ctx, this.x, this.y, this.w, this.h,
        Math.floor(this._scaredAnimationTime * 12) % 4, this.vx < 0, this.appearance);
      return;
    }
    drawEnemyGround(ctx, this.x, this.y, this.w, this.h,
                    this._walkFrame, this.vx < 0, this.appearance);
  }
}

// ---------------------------------------------------------------------------
// Jumping Enemy
// ---------------------------------------------------------------------------

export class JumpEnemy extends Enemy {
  /**
   * @param {number} x
   * @param {number} y
   * @param {object|null} [autoJump]
   */
  constructor(x, y, variant = 'package', autoJump = null, startTime = 0, currentTime = 0,
              jumpForce = -480, jumpInterval = 1.2, appearance = 0) {
    super(x, y, Math.round(TILE_SIZE * 1.03), Math.round(TILE_SIZE * 0.97),
      variant, startTime, currentTime, appearance);
    this._onGround = false;
    this._jumpTimer = 0;
    this._jumpInterval = jumpInterval;
    this._jumpForce = jumpForce;
    this.autoJump = autoJump;
    this._scriptedJumpPending = false;
    this._scriptedJumpCount = 0;
  }

  /**
   * @param {number} dt
   * @param {import('./level.js').Level} level
   */
  update(dt, level) {
    if (!this.alive) return;
    const activeDt = this._activeDelta(dt);
    if (activeDt <= 0) return;
    if (this._scared) this._scaredAnimationTime += activeDt;

    // Gravity
    this.vy += GRAVITY * activeDt;
    if (this.vy > MAX_FALL_SPEED) this.vy = MAX_FALL_SPEED;

    // Scripted jumps are triggered by a level-specific sequence zone.
    this._jumpTimer += activeDt;
    if (this.autoJump && this._scriptedJumpPending && this._onGround) {
      this._scriptedJumpPending = false;
      this._scriptedJumpCount += 1;
      this.vy = this.autoJump.jumpForce ?? this._jumpForce;
      this._onGround = false;
      this._jumpTimer = 0;
    } else if (!this.autoJump && this._onGround && this._jumpTimer >= this._jumpInterval) {
      this.vy = this._jumpForce;
      this._onGround = false;
      this._jumpTimer = 0;
    }

    // Move Y
    this.y += this.vy * activeDt;
    this._onGround = this._resolveY(level);

    // Small horizontal drift toward spawn — keep it simple: no drift
  }

  triggerJump() {
    if (!this.autoJump || this._scriptedJumpPending) return;
    if (!this._onGround) {
      this._scriptedJumpPending = true;
      return;
    }
    this._scriptedJumpCount += 1;
    this.vy = this.autoJump.jumpForce ?? this._jumpForce;
    this._onGround = false;
    this._jumpTimer = 0;
  }

  scare() {
    if (this._scared) return;
    super.scare();
    this._jumpInterval /= SCARED_SPEED_MULTIPLIER;
  }

  /** @param {CanvasRenderingContext2D} ctx */
  draw(ctx) {
    if (!this.alive) return;
    if (this._scared) {
      drawEnemyScared(ctx, this.x, this.y, this.w, this.h,
        Math.floor(this._scaredAnimationTime * 12) % 4, false, this.appearance);
      return;
    }
    let frame;
    if (this._onGround) {
      frame = this._jumpTimer < 0.75 ? 5 : this._jumpTimer >= this._jumpInterval - 0.15 ? 1 : 0;
    } else {
      frame = this.vy < -220 ? 2 : this.vy < 80 ? 3 : 4;
    }
    drawEnemyJump(ctx, this.x, this.y, this.w, this.h, frame);
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/**
 * Create an enemy from a spawn descriptor object.
 * @param {object} desc
 * @param {string} desc.type   'ground' | 'jump'
 * @param {number} desc.x      Tile column
 * @param {number} desc.y      Tile row
 * @param {number} [desc.speed]
 * @param {[number, number]} [desc.patrol] Inclusive tile bounds for ground enemies
 * @param {number} [appearance] Row in the walking spritesheet
 * @param {number|null} [levelIndex] Level-specific jump settings are enabled only on level 4.
 * @returns {Enemy}
 */
export function createEnemy(desc, appearance = 0, currentTime = 0, levelIndex = null) {
  const wx = desc.x * TILE_SIZE;
  const wy = desc.y * TILE_SIZE;
  const startTime = Number.isFinite(desc.startTime) ? Math.max(0, desc.startTime) : 0;
  switch (desc.type) {
    case 'jump':   return new JumpEnemy(wx, wy, desc.variant, desc.autoJump ?? null,
      startTime, currentTime,
      levelIndex === 3 ? desc.jumpForce ?? -480 : -480,
      levelIndex === 3 ? desc.jumpInterval ?? 1.2 : 1.2, appearance);
    case 'ground':
    default:       return new GroundEnemy(wx, wy, desc.speed ?? 80, desc.variant,
      desc.patrol, appearance, startTime, currentTime);
  }
}
