/**
 * @module level
 * Builds a level from a local configuration and provides tile queries
 * and a tilemap renderer.
 */

import {
  TILE_SIZE, CANVAS_W, CANVAS_H, TILE_EMPTY, TILE_SOLID, TILE_PLATFORM, TILE_SPIKE, TILE_GOAL,
  TILE_SLIDE_LEFT, TILE_SLIDE_RIGHT,
} from './constants.js';
import {
  drawTileSolid, drawTilePlatform, drawTileSlide, drawTileSpike, drawTileFlag,
  drawCollectible, drawFolkBeer, drawCigarettePickup, drawStoreFixtures, DANGER_VARIANTS
} from './sprites.js';
import { LEVEL5_DEBRIS_SHEET } from './environmentData.js';
import {
  createHorizontalLevelVisuals, drawEnvironmentDebug, drawHorizontalLevelMidground,
  drawHorizontalLevelProps, drawLevel1Scenery, drawLevel1Solid,
  drawLevel1Platform, createVerticalLevelVisuals, drawVerticalLevelMidground,
  drawVerticalLevelProps, drawVerticalLevelSolid, drawVerticalLevelPlatform,
  drawVerticalLevelSlide, drawLevel4Spinner, drawLevel5Debris,
  drawLevel5DestructionEffects, drawShopFloorTile, isGlobalFloorLevel
} from './environment.js';

function destructionMaterialForTile(tile) {
  if (tile === TILE_PLATFORM) return 'shelf';
  if (tile === TILE_SPIKE) return 'glass';
  if (tile === TILE_SLIDE_LEFT || tile === TILE_SLIDE_RIGHT) return 'metal';
  return 'masonry';
}

const DEBRIS_MOTIONS = [
  { x: -7, y: -3, vx: -190, vy: -200, size: 23, spin: -7 },
  { x: 5, y: -8, vx: 90, vy: -250, size: 20, spin: 6 },
  { x: -2, y: 3, vx: -55, vy: -140, size: 18, spin: -9 },
  { x: 8, y: 2, vx: 205, vy: -185, size: 24, spin: 8 },
  { x: 0, y: -5, vx: 35, vy: -295, size: 16, spin: -5 },
  { x: -5, y: 5, vx: -130, vy: -95, size: 21, spin: 10 }
];

export class Level {
  /**
   * @param {object} data  Local level configuration
   */
  constructor(data, collectiblePresentations = null) {
    /** @type {string} */
    this.name = data.name ?? 'Level';
    this.levelIndex = data.levelIndex ?? null;
    this.scenery = data.scenery ?? [];
    this.department = data.department ?? '';
    this.theme = data.theme ?? {};
    /** @type {number} */
    this.timeLimit = data.timeLimit ?? 200;
    /** @type {number[][]} */
    this.tiles = data.tiles.map(row => [...row]);
    /** @type {number} */
    this.rows = this.tiles.length;
    /** @type {number} */
    this.cols = this.tiles[0].length;

    // Mutable game objects (managed by Game, but spawned from level data)
    /** @type {Array<{x:number,y:number,collected:boolean}>} */
    this.gems = (data.gems ?? []).map(g => ({ ...g, collected: false }));
    this.collectiblePresentations = collectiblePresentations;
    this.collectibleBonusAwarded = false;
    /** @type {Array<{x:number,y:number,collected:boolean}>} */
    this.powerUps = (data.powerUps ?? []).map(p => ({ ...p, collected: false }));
    this.abilityPickups = (data.abilityPickups ?? []).map(p => ({ ...p, collected: false }));
    /** @type {{x:number,y:number}} Player spawn (tile coords) */
    this.playerStart = data.playerStart ?? { x: 1, y: this.rows - 3 };
    this.checkpoints = data.checkpoints ?? [];
    this.goalOverlay = data.goalOverlay ?? null;
    this.route = data.route ?? [];
    /** @type {Array<object>} Enemy spawn descriptors */
    this.enemies = data.enemies ?? [];
    this.slidePhysics = data.slidePhysics ?? null;
    this.precisionJumpGates = data.precisionJumpGates ?? [];
    this.autoSequence = data.autoSequence ?? null;
    this._autoSequenceEventTimes = new Map();
    this._debris = [];
    this._debrisSequence = 0;
    this._destroyedTiles = new Map();
    this._destroyedFixtures = new Set();
    this._destroyedFloorTiles = new Set();
    this._destructionEffects = [];

    // Animation timer for collectibles
    this._t = 0;
    this._environmentVisuals = [0, 1, 4].includes(this.levelIndex)
      ? createHorizontalLevelVisuals(this)
      : null;
    this._verticalEnvironmentVisuals = [2, 3].includes(this.levelIndex)
      ? createVerticalLevelVisuals(this)
      : null;
  }

  // ---------------------------------------------------------------------------
  // Tile queries
  // ---------------------------------------------------------------------------

  /**
   * Returns the tile ID at (col, row), or TILE_EMPTY if out of bounds.
   * @param {number} col
   * @param {number} row
   * @returns {number}
   */
  tileAt(col, row) {
    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) {
      return TILE_EMPTY;
    }
    return this.tiles[row][col];
  }

  /**
   * Returns true if the tile blocks horizontal/vertical movement.
   * @param {number} col
   * @param {number} row
   */
  isSolid(col, row) {
    const t = this.tileAt(col, row);
    return t === TILE_SOLID;
  }

  /**
   * Returns true if the tile is a one-way platform.
   * @param {number} col
   * @param {number} row
   */
  isPlatform(col, row) {
    return this.tileAt(col, row) === TILE_PLATFORM;
  }

  getSlideDirection(col, row) {
    const tile = this.tileAt(col, row);
    if (tile === TILE_SLIDE_LEFT) return -1;
    if (tile === TILE_SLIDE_RIGHT) return 1;
    return 0;
  }

  getSlideSurfaceY(col, row, worldX) {
    const direction = this.getSlideDirection(col, row);
    if (!direction) return null;
    const localX = Math.max(0, Math.min(TILE_SIZE, worldX - col * TILE_SIZE));
    return row * TILE_SIZE + (direction > 0 ? localX : TILE_SIZE - localX);
  }

  /**
   * Returns true if the tile is a spike (lethal to player).
   * @param {number} col
   * @param {number} row
   */
  isSpike(col, row) {
    return this.tileAt(col, row) === TILE_SPIKE;
  }

  spikeVisualAt(col, row) {
    if (!this.isSpike(col, row)) return null;
    const above = this.tileAt(col, row - 1);
    if (above === TILE_SOLID || above === TILE_PLATFORM) {
      return { variant: DANGER_VARIANTS.ceiling, flipX: false };
    }

    const below = this.tileAt(col, row + 1);
    if (below === TILE_PLATFORM) {
      return { variant: DANGER_VARIANTS.platform, flipX: false };
    }
    if (below === TILE_SOLID) {
      return { variant: DANGER_VARIANTS.floor, flipX: false };
    }

    const attachedLeft = this.tileAt(col - 1, row) === TILE_SOLID;
    const attachedRight = this.tileAt(col + 1, row) === TILE_SOLID;
    if (attachedLeft || attachedRight) {
      return { variant: DANGER_VARIANTS.wall, flipX: !attachedLeft && attachedRight };
    }
    return {
      variant: row === 0 ? DANGER_VARIANTS.ceiling : DANGER_VARIANTS.wall,
      flipX: false
    };
  }

  /**
   * Returns true if the tile is a solid or one-way platform blocking downward passage.
   * @param {number} col
   * @param {number} row
   */
  isFloor(col, row) {
    return this.isSolid(col, row) || this.isPlatform(col, row) ||
      this.getSlideDirection(col, row) !== 0;
  }

  destroyMonsterTile(col, row) {
    if (this.levelIndex !== 4 || row < 0 || row >= this.rows - 1 ||
        col < 0 || col >= this.cols) return false;
    const tile = this.tileAt(col, row);
    if (![TILE_SOLID, TILE_PLATFORM, TILE_SPIKE, TILE_SLIDE_LEFT, TILE_SLIDE_RIGHT].includes(tile)) {
      return false;
    }

    this.tiles[row][col] = TILE_EMPTY;
    const tileKey = row * this.cols + col;
    const material = destructionMaterialForTile(tile);
    this._destroyedTiles.set(tileKey, { col, row, frame: 'removed', material });
    const tileX = col * TILE_SIZE;
    const tileY = row * TILE_SIZE;
    let destroyedFixture = false;
    for (const fixture of this._environmentVisuals?.midground ?? []) {
      if (!fixture.destructionFrame ||
          tileX + TILE_SIZE <= fixture.x || tileX >= fixture.x + fixture.width ||
          tileY + TILE_SIZE <= fixture.y || tileY >= fixture.y + fixture.height) continue;
      this._destroyedFixtures.add(fixture.id);
      destroyedFixture = true;
    }
    const centerX = (col + 0.5) * TILE_SIZE;
    const impactY = (row + 1) * TILE_SIZE;
    this.spawnDestructionDebris(centerX, impactY, material);
    if (destroyedFixture) this.spawnDestructionDebris(centerX, impactY, 'shelf', 4);
    this.addDestructionEffect(
      LEVEL5_DEBRIS_SHEET.materials[material].impact,
      centerX, impactY, tile === TILE_SPIKE ? 64 : 56
    );
    return true;
  }

  spawnDestructionDebris(x, y, material, count = 6) {
    if (this.levelIndex !== 4) {
      throw new Error('Level 5 destruction visuals can only be added to Level 5.');
    }
    const spriteSet = LEVEL5_DEBRIS_SHEET.materials[material];
    if (!spriteSet) throw new RangeError(`Unknown Level 5 debris material "${material}".`);
    if (!Number.isInteger(count) || count < 0) {
      throw new RangeError('Level 5 debris count must be a non-negative integer.');
    }
    for (let index = 0; index < count; index++) {
      const motion = DEBRIS_MOTIONS[(this._debrisSequence + index) % DEBRIS_MOTIONS.length];
      this._debris.push({
        x: x + motion.x,
        y: y + motion.y,
        vx: motion.vx,
        vy: motion.vy,
        size: motion.size,
        frameIndex: spriteSet.frames[(this._debrisSequence + index) % spriteSet.frames.length],
        angle: 0,
        spin: motion.spin,
        life: 0.85
      });
    }
    this._debrisSequence += count;
  }

  addDestructionEffect(frameIndex, x, y, width, life = 0.38) {
    if (this.levelIndex !== 4) {
      throw new Error('Level 5 destruction visuals can only be added to Level 5.');
    }
    if (!Number.isInteger(frameIndex) ||
        frameIndex < 0 || frameIndex >= LEVEL5_DEBRIS_SHEET.columns * LEVEL5_DEBRIS_SHEET.rows) {
      throw new RangeError(`Unknown Level 5 debris effect frame "${frameIndex}".`);
    }
    this._destructionEffects.push({ frameIndex, x, y, width, life });
  }

  handleBlockImpact(x, y, material) {
    if (this.levelIndex !== 4) {
      throw new Error('Block impacts can only be handled in Level 5.');
    }
    const spriteSet = LEVEL5_DEBRIS_SHEET.materials[material];
    if (!spriteSet) throw new RangeError(`Unknown Level 5 debris material "${material}".`);
    this.spawnDestructionDebris(x, y, material, 8);
    this.addDestructionEffect(spriteSet.impact, x, y, 72);
  }

  damageFloorTile(col) {
    if (this.levelIndex !== 4 || !Number.isInteger(col) ||
        col < 0 || col >= this.cols || this.tileAt(col, this.rows - 1) !== TILE_SOLID ||
        this._destroyedFloorTiles.has(col)) return false;
    this._destroyedFloorTiles.add(col);
    const x = (col + 0.5) * TILE_SIZE;
    const y = (this.rows - 1) * TILE_SIZE;
    this.spawnDestructionDebris(x, y, 'masonry', 4);
    this.addDestructionEffect(LEVEL5_DEBRIS_SHEET.materials.masonry.impact, x, y, 48);
    return true;
  }

  takeMonsterTile(col, row) {
    if (this.levelIndex !== 4 || row < 0 || row >= this.rows - 1 ||
        col < 0 || col >= this.cols) return null;
    const tile = this.tileAt(col, row);
    if (![TILE_SOLID, TILE_PLATFORM, TILE_SPIKE, TILE_SLIDE_LEFT, TILE_SLIDE_RIGHT]
      .includes(tile)) return null;

    const sprite = document.createElement('canvas');
    sprite.width = TILE_SIZE;
    sprite.height = TILE_SIZE;
    const context = sprite.getContext('2d');
    if (!context) throw new Error('Could not capture Mega-Margit pickup tile.');
    switch (tile) {
      case TILE_SOLID: drawTileSolid(context, 0, 0, this.theme, false); break;
      case TILE_PLATFORM: drawTilePlatform(context, 0, 0, this.theme); break;
      case TILE_SPIKE: {
        const visual = this.spikeVisualAt(col, row);
        drawTileSpike(context, 0, 0, visual.variant, this._t, visual.flipX);
        break;
      }
      case TILE_SLIDE_LEFT: drawTileSlide(context, 0, 0, this.theme, true); break;
      case TILE_SLIDE_RIGHT: drawTileSlide(context, 0, 0, this.theme); break;
    }
    this.tiles[row][col] = TILE_EMPTY;
    return { image: sprite, material: destructionMaterialForTile(tile) };
  }

  destroyMonsterTilesInBounds(x, y, width, height) {
    if (this.levelIndex !== 4 || width <= 0 || height <= 0) return 0;
    const floorY = (this.rows - 1) * TILE_SIZE;
    if (y < floorY && y + height >= floorY - 1) {
      const firstFloorCol = Math.max(0, Math.floor(x / TILE_SIZE));
      const lastFloorCol = Math.min(this.cols - 1,
        Math.floor((x + width - 0.01) / TILE_SIZE));
      for (let col = firstFloorCol; col <= lastFloorCol; col++) this.damageFloorTile(col);
    }
    const firstCol = Math.max(0, Math.floor(x / TILE_SIZE));
    const lastCol = Math.min(this.cols - 1, Math.floor((x + width - 0.01) / TILE_SIZE));
    const firstRow = Math.max(0, Math.floor(y / TILE_SIZE));
    const lastRow = Math.min(this.rows - 2, Math.floor((y + height - 0.01) / TILE_SIZE));
    let destroyed = 0;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        if (this.destroyMonsterTile(col, row)) destroyed++;
      }
    }
    return destroyed;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  /**
   * Update animations for collectibles.
   * @param {number} dt
   */
  update(dt) {
    this._t += dt;
    for (const piece of this._debris) {
      piece.life -= dt;
      piece.vy += 900 * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.angle += piece.spin * dt;
    }
    this._debris = this._debris.filter(piece => piece.life > 0);
    for (const effect of this._destructionEffects) effect.life -= dt;
    this._destructionEffects = this._destructionEffects.filter(effect => effect.life > 0);
  }

  updateAutoSequenceObjects(player) {
    for (const prop of this.autoSequence?.props ?? []) {
      if (!prop.triggerZoneId || this._autoSequenceEventTimes.has(prop.id)) continue;
      if (player._autoSequenceActivationCounts.get(prop.triggerZoneId) > 0) {
        this._autoSequenceEventTimes.set(prop.id, this._t);
      }
    }
  }

  resetAutoSequenceObjects() {
    this._t = 0;
    this._autoSequenceEventTimes.clear();
  }

  getSawBladeColliders() {
    return (this.autoSequence?.props ?? [])
      .filter(prop => prop.type === 'sawblade')
      .map(prop => {
        const position = this._autoSequencePropPosition(prop);
        return {
          x: position.x + TILE_SIZE / 2,
          y: position.y + TILE_SIZE / 2,
          radius: prop.collisionRadius
        };
      });
  }

  getSpinnerColliders() {
    if (this.levelIndex !== 3) return [];
    return (this.autoSequence?.props ?? [])
      .filter(prop => prop.type === 'spinner')
      .map(prop => {
        const position = this._autoSequencePropPosition(prop);
        const angularSpeed = prop.angularSpeed ?? 0;
        return {
          id: prop.id,
          x: position.x,
          y: position.y,
          radius: prop.ballRadius,
          angularSpeed,
          velocityX: -Math.sin(position.angle) * prop.armLength * angularSpeed,
          velocityY: Math.cos(position.angle) * prop.armLength * angularSpeed
        };
      });
  }

  _autoSequencePropPosition(prop) {
    const x = prop.x * TILE_SIZE;
    const y = prop.y * TILE_SIZE;
    const eventStartTime = this._autoSequenceEventTimes.get(prop.id);
    const startTime = Number.isFinite(prop.startTime) ? Math.max(0, prop.startTime) : 0;
    const animationElapsed = Math.max(0, this._t - startTime);

    if (prop.type === 'sawblade' && prop.motion && eventStartTime !== undefined) {
      const motionStartTime = Math.max(startTime, eventStartTime);
      const motionElapsed = Math.max(0, this._t - motionStartTime);
      const phase = motionElapsed * Math.PI * 2 / prop.motion.period;
      const offset = Math.sin(phase) * prop.motion.amplitude;
      return {
        x: x + (prop.motion.axis === 'horizontal' ? offset : 0),
        y: y + (prop.motion.axis === 'vertical' ? offset : 0),
        angle: animationElapsed * (prop.rotationSpeed ?? 4)
      };
    }

    if (prop.type === 'fallingShelf' && eventStartTime !== undefined) {
      const dropStartTime = Math.max(startTime, eventStartTime);
      const elapsed = Math.max(0, this._t - dropStartTime);
      const progress = Math.min(1, elapsed / prop.duration);
      const eased = 1 - (1 - progress) ** 3;
      return {
        x,
        y: y + prop.drop * eased,
        angle: prop.rotation * eased
      };
    }

    if (prop.type === 'spinner') {
      const angle = (prop.phase ?? 0) + animationElapsed * prop.angularSpeed;
      return {
        x: x + Math.cos(angle) * prop.armLength,
        y: y + Math.sin(angle) * prop.armLength,
        angle
      };
    }

    return { x, y, angle: animationElapsed * (prop.rotationSpeed ?? 4) };
  }

  _drawAutoSequenceProps(ctx, camera) {
    for (const prop of this.autoSequence?.props ?? []) {
      if (prop.type === 'rail') {
        ctx.save();
        ctx.strokeStyle = prop.color ?? '#7a2bd6';
        ctx.lineWidth = prop.lineWidth ?? 7;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        prop.points.forEach((point, index) => {
          const px = point.x * TILE_SIZE;
          const py = point.y * TILE_SIZE;
          if (index === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
        continue;
      }
      const position = this._autoSequencePropPosition(prop);
      let cullX = position.x;
      let cullY = position.y;
      let cullW = prop.type === 'fallingShelf' ? prop.width : (prop.radius ?? 24) * 2;
      let cullH = prop.type === 'fallingShelf' ? prop.height : (prop.radius ?? 24) * 2;
      if (prop.type === 'spinner') {
        const reach = prop.armLength + prop.ballRadius;
        cullX = prop.x * TILE_SIZE - reach;
        cullY = prop.y * TILE_SIZE - reach;
        cullW = reach * 2;
        cullH = reach * 2;
      }
      if (cullX + cullW < camera.x || cullX > camera.x + CANVAS_W ||
          cullY + cullH < camera.y || cullY > camera.y + CANVAS_H) continue;

      if (prop.type === 'spinner') {
        if (this.levelIndex === 3) {
          drawLevel4Spinner(ctx, prop, position);
          continue;
        }
        const pivotX = prop.x * TILE_SIZE;
        const pivotY = prop.y * TILE_SIZE;
        ctx.save();
        ctx.strokeStyle = '#3b3f4a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(pivotX, pivotY);
        ctx.lineTo(position.x, position.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pivotX, pivotY, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#23262e';
        ctx.fill();
        ctx.translate(position.x, position.y);
        ctx.rotate(position.angle);
        ctx.beginPath();
        ctx.arc(0, 0, prop.ballRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#6d6f78';
        ctx.fill();
        ctx.strokeStyle = '#23262e';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, prop.ballRadius * 0.55, -0.6, 1.1);
        ctx.strokeStyle = '#d8dce2';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      } else if (prop.type === 'sawblade') {
        const x = position.x + TILE_SIZE / 2;
        const y = position.y + TILE_SIZE / 2;
        const radius = prop.radius;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(position.angle);
        ctx.fillStyle = '#d8dce2';
        ctx.strokeStyle = '#521d27';
        ctx.lineWidth = 3;
        for (let tooth = 0; tooth < 8; tooth++) {
          ctx.rotate(Math.PI / 4);
          ctx.beginPath();
          ctx.moveTo(radius * 0.62, -radius * 0.25);
          ctx.lineTo(radius * 1.18, 0);
          ctx.lineTo(radius * 0.62, radius * 0.25);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
        ctx.fillStyle = '#aeb8c2';
        ctx.fill();
        ctx.strokeStyle = '#3b4650';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.18, 0, Math.PI * 2);
        ctx.fillStyle = '#4c1722';
        ctx.fill();
        ctx.restore();
      } else if (prop.type === 'fallingShelf') {
        ctx.save();
        ctx.translate(position.x + prop.width / 2, position.y + prop.height / 2);
        ctx.rotate(position.angle);
        ctx.fillStyle = '#382b29';
        ctx.fillRect(-prop.width / 2, -prop.height / 2, prop.width, prop.height);
        ctx.fillStyle = '#b96d37';
        ctx.fillRect(-prop.width / 2 + 5, -prop.height / 2 + 5, prop.width - 10, 7);
        ctx.fillRect(-prop.width / 2 + 5, 0, prop.width - 10, 7);
        ctx.fillStyle = '#e6b45e';
        for (let crate = 0; crate < 3; crate++) {
          ctx.fillRect(-prop.width / 2 + 10 + crate * 26, -prop.height / 2 + 14, 20, 15);
        }
        ctx.restore();
      }
    }
  }

  /**
   * Render the tilemap and collectibles.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Camera} camera
   */
  draw(ctx, camera) {
    // Determine visible tile range (+ 1 tile margin)
    const minCol = Math.max(0, Math.floor(camera.x / TILE_SIZE) - 1);
    const maxCol = Math.min(this.cols - 1, Math.ceil((camera.x + CANVAS_W) / TILE_SIZE) + 1);
    const minRow = Math.max(0, Math.floor(camera.y / TILE_SIZE) - 1);
    const maxRow = Math.min(this.rows - 1, Math.ceil((camera.y + CANVAS_H) / TILE_SIZE) + 1);

    if (this._environmentVisuals && this.levelIndex === 0) {
      drawLevel1Scenery(ctx, this.scenery, camera);
    } else if (this._environmentVisuals) {
      drawHorizontalLevelMidground(ctx, this._environmentVisuals, this,
        this._destroyedFixtures, camera);
    } else if (this._verticalEnvironmentVisuals) {
      drawVerticalLevelMidground(ctx, this._verticalEnvironmentVisuals, this, camera);
    } else {
      drawStoreFixtures(ctx, minCol, maxCol, this.theme, this._t);
    }

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const tile = this.tileAt(c, r);
        const px = c * TILE_SIZE;
        const py = r * TILE_SIZE;
        if (tile === TILE_EMPTY) {
          if (r === this.rows - 1) {
            ctx.fillStyle = '#11131A';
            ctx.fillRect(px, py, TILE_SIZE, Math.max(TILE_SIZE, CANVAS_H - py));
          }
          continue;
        }
        switch (tile) {
          case TILE_SOLID:
            if (r === this.rows - 1 && isGlobalFloorLevel(this.levelIndex)) {
              drawShopFloorTile(ctx, c, px, py,
                this.levelIndex === 4 && this._destroyedFloorTiles.has(c));
            } else if (this._environmentVisuals) {
              const sprite = this._environmentVisuals.solidSprites.get(r * this.cols + c);
              if (!sprite) throw new Error(`Missing Level 1 solid visual at ${c},${r}.`);
              drawLevel1Solid(ctx, px, py, sprite, this.levelIndex);
            } else if (this._verticalEnvironmentVisuals && r < this.rows - 1) {
              const sprite = this._verticalEnvironmentVisuals.solidSprites.get(r * this.cols + c);
              if (!sprite) throw new Error(`Missing Level ${this.levelIndex + 1} solid visual at ${c},${r}.`);
              drawVerticalLevelSolid(ctx, px, py, sprite, this.levelIndex);
            } else {
              drawTileSolid(ctx, px, py, this.theme, r === this.rows - 1);
            }
            break;
          case TILE_PLATFORM:
            if (this._environmentVisuals) {
              const variant = this._environmentVisuals.platformSprites.get(r * this.cols + c);
              if (!variant) throw new Error(`Missing Level 1 platform visual at ${c},${r}.`);
              drawLevel1Platform(ctx, px, py, variant, this.levelIndex);
            } else if (this._verticalEnvironmentVisuals) {
              const variant = this._verticalEnvironmentVisuals.platformSprites.get(r * this.cols + c);
              if (!variant) throw new Error(`Missing Level ${this.levelIndex + 1} platform visual at ${c},${r}.`);
              drawVerticalLevelPlatform(ctx, px, py, variant, this.levelIndex);
            } else {
              drawTilePlatform(ctx, px, py, this.theme);
            }
            break;
          case TILE_SLIDE_LEFT:
          case TILE_SLIDE_RIGHT:
            if (this._verticalEnvironmentVisuals) {
              const frame = this._verticalEnvironmentVisuals.slideSprites.get(r * this.cols + c);
              if (!frame) throw new Error(`Missing Level ${this.levelIndex + 1} slide visual at ${c},${r}.`);
              drawVerticalLevelSlide(ctx, px, py, frame, this.levelIndex);
            } else {
              drawTileSlide(ctx, px, py, this.theme, tile === TILE_SLIDE_LEFT);
            }
            break;
          case TILE_SPIKE: {
            const visual = this.spikeVisualAt(c, r);
            drawTileSpike(ctx, px, py, visual.variant, this._t, visual.flipX);
            break;
          }
          case TILE_GOAL:
            if (!this._environmentVisuals && !this._verticalEnvironmentVisuals) {
              drawTileFlag(ctx, px, py, this.theme);
            }
            break;
        }
      }
    }

    if (this._environmentVisuals) {
      drawHorizontalLevelProps(ctx, this._environmentVisuals, this);
    } else if (this._verticalEnvironmentVisuals) {
      drawVerticalLevelProps(ctx, this._verticalEnvironmentVisuals, this);
    }

    if (this.levelIndex === 4) {
      drawLevel5DestructionEffects(ctx, this._destructionEffects, camera);
      drawLevel5Debris(ctx, this._debris, camera);
    }

    const gates = this.autoSequence?.enabled
      ? this.autoSequence.sequenceGates ?? []
      : this.precisionJumpGates;
    for (const gate of gates) {
      const loop = gate.loop;
      const centerX = loop.centerX * TILE_SIZE + TILE_SIZE * 0.45;
      const centerY = loop.centerY * TILE_SIZE + TILE_SIZE * 0.69;
      const radiusX = loop.radiusX * TILE_SIZE;
      const radiusY = loop.radiusY * TILE_SIZE;
      if (centerX + radiusX < camera.x || centerX - radiusX > camera.x + CANVAS_W ||
          centerY + radiusY < camera.y || centerY - radiusY > camera.y + CANVAS_H) continue;

      const markerProgress = loop.autoLaunch
        ? loop.autoLaunchProgress
        : (loop.jumpWindowStart + loop.jumpWindowEnd) / 2;
      const markerAngle = loop.startAngle +
        loop.rotation * Math.PI * 2 * markerProgress;
      ctx.save();
      ctx.strokeStyle = '#d3a94a';
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f9f2df';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(loop.autoLaunch ? 'AUTO' : 'HOPPA', centerX, centerY + 4);
      ctx.fillStyle = '#d3a94a';
      ctx.beginPath();
      ctx.arc(centerX + Math.cos(markerAngle) * radiusX,
        centerY + Math.sin(markerAngle) * radiusY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.levelIndex !== 3) {
      for (const zone of this.autoSequence?.zones ?? []) {
        const x = (zone.x + zone.width / 2) * TILE_SIZE;
        const y = zone.y * TILE_SIZE - 18;
        if (x < camera.x - 48 || x > camera.x + CANVAS_W + 48 ||
            y < camera.y - 20 || y > camera.y + CANVAS_H + 20) continue;
        const label = zone.type.toUpperCase();
        const width = Math.max(50, label.length * 8 + 12);
        ctx.fillStyle = 'rgba(17,19,26,0.88)';
        ctx.fillRect(x - width / 2, y - 10, width, 16);
        ctx.fillStyle = zone.type === 'brake' ? '#f2b84b' : '#f7f1df';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, x, y + 2);
        ctx.textAlign = 'left';
      }
    }

    this._drawAutoSequenceProps(ctx, camera);

    if (this.goalOverlay && !this._environmentVisuals &&
        !this._verticalEnvironmentVisuals &&
        this.goalOverlay.x >= minCol && this.goalOverlay.x <= maxCol &&
        this.goalOverlay.y >= minRow && this.goalOverlay.y <= maxRow) {
      drawTileFlag(ctx, this.goalOverlay.x * TILE_SIZE, this.goalOverlay.y * TILE_SIZE, this.theme);
    }

    // Draw gems (with bobbing animation)
    const bob = Math.sin(this._t * 3) * 4;
    for (const [gemIndex, gem] of this.gems.entries()) {
      if (gem.collected) continue;
      const wx = gem.x * TILE_SIZE + TILE_SIZE / 2;
      const wy = gem.y * TILE_SIZE + TILE_SIZE / 2 + bob * (gem.animationSpeed ?? 1);
      drawCollectible(ctx, wx, wy, gem.id, TILE_SIZE * 0.9, this.theme, this._t,
        this.collectiblePresentations?.[gemIndex]?.frameIndex ??
          gemIndex + (this.levelIndex ?? 0));
    }

    // Draw power-ups (with pulsing animation)
    const pulse = 0.85 + 0.15 * Math.sin(this._t * 4);
    for (const pu of this.powerUps) {
      if (pu.collected) continue;
      const wx = pu.x * TILE_SIZE + TILE_SIZE / 2;
      const wy = pu.y * TILE_SIZE + TILE_SIZE / 2;
      drawFolkBeer(ctx, wx, wy, TILE_SIZE * pulse, this._t);
    }

    for (const pickup of this.abilityPickups) {
      if (pickup.collected) continue;
      const x = pickup.x * TILE_SIZE + TILE_SIZE / 2;
      const y = pickup.y * TILE_SIZE + TILE_SIZE / 2 + Math.round(bob / 2);
      if (pickup.id === 'snus-tin') {
        drawCigarettePickup(ctx, x, y, TILE_SIZE * pulse, this._t);
        continue;
      }
      const iconX = x - 8;
      const iconY = y - 7;
      ctx.fillStyle = '#11131a';
      ctx.fillRect(iconX, iconY, 16, 14);
      ctx.fillStyle = '#e7e2d3';
      ctx.fillRect(iconX + 2, iconY + 2, 12, 10);
      ctx.fillStyle = '#22262d';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('S', iconX + 5, iconY + 10);
    }

    drawEnvironmentDebug(ctx, this,
      this._verticalEnvironmentVisuals ?? this._environmentVisuals, camera);
  }
}
