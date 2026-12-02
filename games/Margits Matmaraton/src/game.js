/**
 * @module game
 * Central game-state machine. Orchestrates all subsystems:
 * player, enemies, level, camera, collectibles, HUD, and game screens.
 *
 * States:  'loading' | 'title' | 'playing' | 'paused' | 'dead' | 'levelComplete' | 'gameOver'
 */

import {
  CANVAS_W, CANVAS_H, TILE_SIZE, GRAVITY, PALETTE, COL, TILE_EMPTY, TILE_PLATFORM,
  TILE_SOLID, TILE_SPIKE, TILE_SLIDE_LEFT, TILE_SLIDE_RIGHT
} from './constants.js';
import { Camera }       from './camera.js';
import { Level }        from './level.js';
import { Player }       from './player.js';
import { createEnemy }  from './enemy.js';
import * as Input       from './input.js';
import {
  playBackgroundMusic, playGem, playLevelComplete, playMusic, setMusicVolume,
  stopMusic, stopMusicExcept, toggleMute, isMuted
} from './audio.js';
import {
  buildCollectiblePresentations, COLLECTIBLES, drawBloodSplash, drawEndImage, drawFireEffect,
  drawIntroSequenceImage, drawMegaSequenceImage, drawStoreBackground, loadCharacterSprites,
  loadIntroSequenceImages
} from './sprites.js';
import {
  drawLevel1Background, drawLevel3Background, drawLevel4Background,
  loadEnvironmentSprites
} from './environment.js';
import { LEVEL_DATA } from './levelData.js';
import { Cigarette, CIGARETTE } from './cigarette.js';

const DEBUG_LEVEL = false;
const BEER2_PLATFORM_COLUMN = 12;
const BEER2_PLATFORM_ROW = 3;
const BEER2_FIRST_IMAGE_DURATION = 4.6;
const BEER2_SECOND_IMAGE_DURATION = 4.6;
const BEER2_ANGRY_DURATION = 9.31;
const SCREEN_SHAKE_DURATION = 0.5;
const BLOOD_SPLASH_DURATION = 6 / 18;
const FIRE_EFFECT_DURATION = 0.8;
const CEILING_SHAKE_DURATION = 0.24;
const END_IMAGE_FADE_DURATION = 2;
const END_IMAGE_FADE_DELAY = 2;
const END_RETURN_FADE_DURATION = 0.8;
const INTRO_MUSIC_FADE_DURATION = 3;
const INTRO_WINTER_VOLUME = 0.16;
const INTRO_FALLBACK_DURATION = 65.41;
const INTRO_LAST_IMAGE_END = 69;
const INTRO_REFERENCE_DURATION = 70.955;
const GAME_PROGRESS_STORAGE_KEY = 'margitsMatmaratonProgress';
const GAME_PROGRESS_VERSION = 1;
const INTRO_IMAGE_CUTS = [
  { at: 13.5, frame: 0 },
  { at: 23.5, frame: 1 },
  { at: 25.5, frame: 2 },
  { at: 28.5, frame: 3 },
  { at: 33, frame: 4 },
  { at: 43.5, frame: 5 },
  { at: 47, frame: 8 },
  { at: 49.5, frame: 7 },
  { at: 54.5, frame: 9 },
  { at: 59, frame: 10 }
];
const MEGA_THROW_SPEED = 2000;
const MEGA_THROW_ANGLE = 35 * Math.PI / 180;
const MEGA_THROW_COLLISION_STEP = 8;
const ANGRY_SEQUENCE_FRAMES = [
  { until: 2.84, frame: 2 },
  { until: 4.53, frame: 1 },
  { until: 5.03, frame: 2 },
  { until: 5.52, frame: 1 },
  { until: 7.39, frame: 3 },
  { until: 9.04, frame: 4 },
  { until: BEER2_ANGRY_DURATION, frame: 5 }
];

function designChecksum(level) {
  const values = [level.tiles, level.enemies, level.collectibles, level.checkpoints,
    level.powerUps, level.playerStart, level.timeLimit];
  if (level.goalOverlay) values.push(level.goalOverlay);
  if (level.slidePhysics) values.push(level.slidePhysics);
  if (level.precisionJumpGates) values.push(level.precisionJumpGates);
  if (level.autoSequence) values.push(level.autoSequence);
  const text = JSON.stringify(values);
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return (value >>> 0).toString(16).padStart(8, '0');
}

function cloneDebugValue(value) {
  if (value instanceof Map) {
    return new Map([...value].map(([key, item]) => [key, cloneDebugValue(item)]));
  }
  if (value instanceof Set) return new Set([...value].map(cloneDebugValue));
  if (Array.isArray(value)) return value.map(cloneDebugValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) =>
      [key, cloneDebugValue(item)]));
  }
  return value;
}

function launchSettings(zone) {
  const vx = zone.vx ?? 720;
  const vy = zone.vy ?? -520;
  return {
    launchDirection: zone.launchDirection ?? (Math.sign(vx) || 1),
    launchArc: zone.launchArc ?? Math.atan2(-vy, Math.abs(vx)) * 180 / Math.PI,
    launchLength: zone.launchLength ?? Math.hypot(vx, vy)
  };
}

function launchVelocity(direction, arc, length) {
  const radians = arc * Math.PI / 180;
  return {
    vx: Math.cos(radians) * length * direction,
    vy: -Math.sin(radians) * length
  };
}

function alignPlayerWithSpawnSupport(level, player) {
  if (level.levelIndex !== 4) return;
  const top = player.y;
  const bottom = player.bottom;
  const firstRow = Math.max(0, Math.floor(top / TILE_SIZE));
  const lastRow = Math.min(level.rows - 1, Math.floor(bottom / TILE_SIZE));
  const firstCol = Math.max(0, Math.floor((player.x + 2) / TILE_SIZE));
  const lastCol = Math.min(level.cols - 1, Math.floor((player.right - 2) / TILE_SIZE));

  for (let row = firstRow; row <= lastRow; row++) {
    const surfaceY = row * TILE_SIZE;
    if (top >= surfaceY || bottom <= surfaceY) continue;
    for (let col = firstCol; col <= lastCol; col++) {
      if (!level.isSolid(col, row) && !level.isPlatform(col, row)) continue;
      player.y = surfaceY - player.h;
      player.onGround = true;
      return;
    }
  }
}

export class Game {
  /** @param {CanvasRenderingContext2D} ctx */
  constructor(ctx, { debugLevel = DEBUG_LEVEL } = {}) {
    this._ctx         = ctx;
    this._debugLevel = debugLevel;
    this._state       = 'loading';
    this._levelIndex  = 0;
    this._deaths      = 0;
    this._doubleJumpUnlocked = false;
    this._cigaretteThrowUnlocked = false;
    this._cigarette = null;
    this._cigaretteCooldown = 0;
    this._score       = 0;
    this._timeLeft    = 200;
    this._levelData   = [];     // local level configurations
    this._level       = null;
    this._player      = null;
    this._enemies     = [];
    this._camera      = null;
    this._deathTimer  = 0;
    this._completeTimer = 0;
    this._victory = false;
    this._itemsCollected = 0;
    this._toast = '';
    this._toastTimer = 0;
    this._gameMessage = null;
    this._messageContinuation = null;
    this._checkpointIndex = -1;
    this._overlappingCheckpoints = new Set();
    this._checkpointSnapshot = null;
    this._levelElapsed = 0;
    this._autoSequenceFailureReason = null;
    this._megaSequence = null;
    this._megaAngryTrack = null;
    this._megaLandingPending = false;
    this._megaProjectile = null;
    this._screenShakeTime = 0;
    this._bloodEffects = [];
    this._fireEffects = [];
    this._fallingCeilingBlocks = [];
    this._introSequence = null;
    this._endSequence = null;
    this._fireEffects = [];
    this._fallingCeilingBlocks = [];
    this._introSequence = null;
    this._endSequence = null;
    this._runElapsed = 0;
    this._introSeen = false;
    this._hasSavedProgress = false;
    this._megaPanicTrackIndex = 0;
    this._megaStepsUntilPanic = 4;
    this._megaNextPanicInterval = 4;
    this._debugEditorEnabled = false;
    this._debugGrabMode = false;
    this._debugEditHistory = [];
    this._debugSelection = null;
    this._debugTestCheckpoint = null;
  }

  // ---------------------------------------------------------------------------
  // Initialise: load local level configurations, then start
  // ---------------------------------------------------------------------------

  /** Load the local level configurations and start the game. */
  async init() {
    await Promise.all([loadCharacterSprites(), loadEnvironmentSprites()]);
    this._levelData = LEVEL_DATA;
    const savedProgress = this._debugLevel ? null : this._readSavedProgress();
    this._introSeen = savedProgress?.introSeen ?? false;
    this._hasSavedProgress = savedProgress !== null;
    this._startLevel(savedProgress?.levelIndex ?? 0);
    if (savedProgress) this._restoreSavedProgress(savedProgress);
    this._state = 'title';
  }

  start() {
    if (this._state !== 'title' || this._gameMessage) return;
    if (!this._introSeen) {
      this._prepareIntroSequence();
      return;
    }
    this._showStartInstructions();
  }

  _prepareIntroSequence() {
    this._showGameMessage({
      id: 'intro-loading',
      title: 'Förbereder introduktionen',
      body: 'Laddar bildsekvensen. Spelet startar strax.',
      dismissible: false
    });
    loadIntroSequenceImages().then(() => {
      if (this._gameMessage?.id === 'intro-loading') {
        this._gameMessage = null;
        this._messageContinuation = null;
      }
      this._beginIntroSequence();
    }).catch(error => {
      console.error('Could not load the Margit intro sequence.', error);
      this._showGameMessage({
        id: 'intro-load-error',
        title: 'Introduktionen kunde inte laddas',
        body: 'Du kan fortsätta spela utan introduktionen.'
      }, 'start');
    });
  }

  _showStartInstructions() {
    this._showGameMessage({
      id: 'controls',
      title: 'Så styr du Margit',
      body: 'Ta dig genom butiken, undvik farorna och plocka upp varor.',
      controls: [
        { action: 'VÄNSTER', keys: '← / A' },
        { action: 'HÖGER', keys: '→ / D' },
        { action: 'HOPPA', keys: 'Mellanslag / ↑ / W' },
        { action: 'KASTA CIGG', keys: 'X (låses upp under spelet)' }
      ]
    }, 'start');
  }

  get hasSavedProgress() {
    return this._hasSavedProgress;
  }

  _readSavedProgress() {
    try {
      const serialized = localStorage.getItem(GAME_PROGRESS_STORAGE_KEY);
      if (serialized === null) return null;
      const saved = JSON.parse(serialized);
      if (!saved || typeof saved !== 'object') {
        throw new TypeError('Saved progress must be an object.');
      }
      if (!Number.isInteger(saved.levelIndex) || saved.levelIndex < 0 ||
          saved.levelIndex >= this._levelData.length) {
        throw new TypeError('Saved progress has an invalid level index.');
      }
      const level = this._levelData[saved.levelIndex];
      const checkpointCount = level?.checkpoints?.length ?? 0;
      const validBooleanList = (values, expectedLength) =>
        Array.isArray(values) && values.length === expectedLength &&
        values.every(value => typeof value === 'boolean');
      if (saved.version !== GAME_PROGRESS_VERSION || typeof saved.introSeen !== 'boolean' ||
          !level || !Number.isInteger(saved.checkpointIndex) || saved.checkpointIndex < -1 ||
          saved.checkpointIndex >= checkpointCount ||
          !Number.isInteger(saved.score) || saved.score < 0 ||
          !Number.isInteger(saved.items) || saved.items < 0 ||
          !Number.isInteger(saved.deaths) || saved.deaths < 0 ||
          !Number.isFinite(saved.timeLeft) || saved.timeLeft < 0 ||
          saved.timeLeft > level.timeLimit ||
          !Number.isFinite(saved.levelElapsed) || saved.levelElapsed < 0 ||
          !Number.isFinite(saved.runElapsed) || saved.runElapsed < 0 ||
          typeof saved.bonus !== 'boolean' ||
          typeof saved.doubleJumpUnlocked !== 'boolean' ||
          typeof saved.cigaretteThrowUnlocked !== 'boolean' ||
          !validBooleanList(saved.gems, level.gems.length) ||
          !validBooleanList(saved.enemies, level.enemies.length)) {
        throw new TypeError('Saved Margits Matmaraton progress has an invalid shape.');
      }
      return saved;
    } catch (error) {
      console.error('Could not load Margits Matmaraton progress.', error);
      return null;
    }
  }

  _restoreSavedProgress(saved) {
    this._checkpointIndex = saved.checkpointIndex;
    this._checkpointSnapshot = {
      score: saved.score,
      items: saved.items,
      gems: [...saved.gems],
      enemies: [...saved.enemies],
      bonus: saved.bonus
    };
    this._deaths = saved.deaths;
    this._doubleJumpUnlocked = saved.doubleJumpUnlocked;
    this._cigaretteThrowUnlocked = saved.cigaretteThrowUnlocked;
    this._respawnPlayer();
    this._player.powerupMode = this._doubleJumpUnlocked;
    this._timeLeft = saved.timeLeft;
    this._levelElapsed = saved.levelElapsed;
    this._runElapsed = saved.runElapsed;
  }

  _persistProgress() {
    if (this._debugLevel || !this._introSeen || !this._level || !this._checkpointSnapshot) {
      return false;
    }
    try {
      localStorage.setItem(GAME_PROGRESS_STORAGE_KEY, JSON.stringify({
        version: GAME_PROGRESS_VERSION,
        introSeen: this._introSeen,
        levelIndex: this._levelIndex,
        checkpointIndex: this._checkpointIndex,
        score: this._checkpointSnapshot.score,
        items: this._checkpointSnapshot.items,
        gems: this._checkpointSnapshot.gems,
        enemies: this._checkpointSnapshot.enemies,
        bonus: this._checkpointSnapshot.bonus,
        deaths: this._deaths,
        timeLeft: this._timeLeft,
        levelElapsed: this._levelElapsed,
        runElapsed: this._runElapsed,
        doubleJumpUnlocked: this._doubleJumpUnlocked,
        cigaretteThrowUnlocked: this._cigaretteThrowUnlocked
      }));
      this._hasSavedProgress = true;
      return true;
    } catch (error) {
      console.error('Could not save Margits Matmaraton progress.', error);
      return false;
    }
  }

  get showEndDialog() {
    return this._state === 'ending' &&
      ['message', 'fadeOut'].includes(this._endSequence?.phase);
  }

  get gameMessage() {
    return this._gameMessage;
  }

  dismissGameMessage() {
    if (!this._gameMessage || this._gameMessage.dismissible === false) return;
    const continuation = this._messageContinuation;
    this._gameMessage = null;
    this._messageContinuation = null;
    if (continuation === 'start') this._beginAfterStartMessage();
  }

  _showGameMessage(message, continuation = null) {
    this._gameMessage = message;
    this._messageContinuation = continuation;
  }

  _beginAfterStartMessage() {
    this._state = 'playing';
    this._introSequence = null;
    this._introSeen = true;
    this._persistProgress();
    playBackgroundMusic();
  }

  _beginIntroSequence() {
    this._introSeen = true;
    this._persistProgress();
    this._state = 'intro';
    this._runElapsed = 0;
    this._introSequence = {
      elapsed: 0,
      phase: 'slideshow',
      fadeElapsed: 0,
      holdElapsed: 0,
      blackElapsed: 0,
      finalImageHoldDuration: 0,
      finalBlackDuration: 0.25,
      winterTrack: playMusic('winter', { volume: INTRO_WINTER_VOLUME }),
      introTrack: playMusic('intro', { overlap: true }),
      audioError: ''
    };
  }

  get endingMessageIndex() {
    return this._endSequence?.messageIndex ?? 0;
  }

  get endingFadeOut() {
    return this._endSequence?.phase === 'fadeOut';
  }

  get endingStats() {
    return {
      deaths: this._deaths,
      score: this._score,
      elapsedSeconds: this._runElapsed,
      itemsCollected: this._itemsCollected,
      totalCollectibles: this._levelData.reduce(
        (total, level) => total + (level.gems?.length ?? 0), 0
      )
    };
  }

  advanceEndingMessage() {
    if (!this.showEndDialog || this._endSequence.phase !== 'message' ||
        this._endSequence.messageIndex !== 0) {
      throw new Error('The first end message is not ready to advance.');
    }
    this._endSequence.messageIndex = 1;
  }

  returnToTitle() {
    if (!this.showEndDialog || this._endSequence.phase !== 'message' ||
        this._endSequence.messageIndex !== 1) {
      throw new Error('The second end message is not ready to close.');
    }
    this._endSequence.phase = 'fadeOut';
    this._endSequence.fadeOutElapsed = 0;
    this._endSequence.angryVolume = this._endSequence.angryTrack?.targetVolume ?? 1;
  }

  _finishReturnToTitle() {
    const angryTrack = this._endSequence?.angryTrack;
    if (angryTrack) stopMusic(angryTrack);
    this._megaAngryTrack = null;
    this._deaths = 0;
    this._doubleJumpUnlocked = false;
    this._cigaretteThrowUnlocked = false;
    this._score = 0;
    this._victory = false;
    this._itemsCollected = 0;
    this._runElapsed = 0;
    this._state = 'loading';
    this._startLevel(0);
    this._state = 'title';
    this._persistProgress();
  }

  get debugEnabled() { return this._debugLevel; }
  get canToggleDebugEditor() {
    return this._debugLevel && this._state === 'playing' && this._levelIndex === 3;
  }
  get canUndoDebugEdit() {
    return this._debugEditorEnabled && this._debugEditHistory.length > 0;
  }
  get hasDebugTestCheckpoint() { return this._debugTestCheckpoint !== null; }

  setDebugAbilities(doubleJump, cigaretteThrow) {
    if (!this._debugLevel || !['playing', 'paused', 'dead', 'levelComplete'].includes(this._state)) {
      throw new Error('Starta spelet innan förmågorna ändras.');
    }
    if (typeof doubleJump !== 'boolean' || typeof cigaretteThrow !== 'boolean') {
      throw new Error('Ogiltigt val av förmåga.');
    }
    this._doubleJumpUnlocked = doubleJump;
    this._player.powerupMode = doubleJump;
    this._cigaretteThrowUnlocked = cigaretteThrow;
    if (!cigaretteThrow) this._clearCigarette();
    this._level.abilityPickups.forEach(p => {
      if (p.id === 'snus-tin') p.collected = cigaretteThrow;
    });
  }

  startDebugLevel(index, checkpointIndex, doubleJump, cigaretteThrow) {
    if (!this._debugLevel || this._state === 'loading') {
      throw new Error('Debugläget är inte tillgängligt.');
    }
    if (!Number.isInteger(index) || index < 0 || index >= this._levelData.length ||
        !Number.isInteger(checkpointIndex) || checkpointIndex < -1 ||
        checkpointIndex >= (this._levelData[index].checkpoints ?? []).length ||
        typeof doubleJump !== 'boolean' || typeof cigaretteThrow !== 'boolean') {
      throw new Error('Ogiltigt val av bana, checkpoint eller förmåga.');
    }
    this._debugEditorEnabled = false;
    this._debugGrabMode = false;
    this._debugEditHistory = [];
    this._debugSelection = null;
    this._debugTestCheckpoint = null;
    this._doubleJumpUnlocked = doubleJump;
    this._cigaretteThrowUnlocked = cigaretteThrow;
    this._startLevel(index);
    if (checkpointIndex >= 0) {
      this._checkpointIndex = checkpointIndex;
      this._respawnPlayer();
    }
    this._toast = '';
    this._toastTimer = 0;
  }

  setDebugEditorEnabled(enabled) {
    if (!this.canToggleDebugEditor) {
      throw new Error('Banaeditorn är tillgänglig när Bana 4 körs.');
    }
    this._debugEditorEnabled = Boolean(enabled);
    if (!enabled) {
      this._debugGrabMode = false;
      this._debugSelection = null;
    }
  }

  setDebugGrabMode(enabled) {
    if (!enabled) {
      this._debugGrabMode = false;
      this._debugSelection = null;
      return;
    }
    if (!this._debugEditorEnabled || this._levelIndex !== 3) {
      throw new Error('Grab-läget är bara tillgängligt i Bana 4-editorn.');
    }
    this._debugGrabMode = true;
    this._debugSelection = null;
  }

  setDebugAutoSequence(enabled) {
    if (!this._debugLevel || !this._player || this._levelIndex !== 3) {
      throw new Error('Autopilot kan bara ändras på Bana 4.');
    }
    this._player.autoSequenceActive = Boolean(enabled && this._level.autoSequence?.enabled);
    this._player.manualDebugZones = !this._player.autoSequenceActive;
    this._player._autoSequenceElapsed = 0;
  }

  focusDebugColumn(column) {
    if (!this._debugLevel || this._levelIndex !== 3 ||
        !Number.isInteger(column) || column < 0 || column >= this._level.cols) {
      throw new Error('Välj en giltig kolumn på Bana 4.');
    }
    this._camera.x = Math.max(0, Math.min(
      column * TILE_SIZE - CANVAS_W / 2,
      this._level.cols * TILE_SIZE - CANVAS_W
    ));
  }

  debugScreenToWorld(screenX, screenY) {
    if (!this._debugLevel || !Number.isFinite(screenX) || !Number.isFinite(screenY)) {
      throw new Error('Ogiltiga bildkoordinater.');
    }
    return this._camera.screenToWorld(screenX, screenY);
  }

  panDebugCamera(dx, dy) {
    if (!this._debugEditorEnabled || this._levelIndex !== 3 ||
        !Number.isFinite(dx) || !Number.isFinite(dy)) {
      throw new Error('Panorering är bara tillgänglig med grab-verktyget på Bana 4.');
    }
    this._camera.panBy(dx, dy);
  }

  selectDebugObjectAt(worldX, worldY) {
    if (!this._debugEditorEnabled || this._levelIndex !== 3 ||
        !Number.isFinite(worldX) || !Number.isFinite(worldY)) {
      throw new Error('Objekt kan väljas i grab-läget på Bana 4.');
    }
    const candidates = [];
    for (let index = 0; index < this._enemies.length; index++) {
      const enemy = this._enemies[index];
      if (worldX >= enemy.x && worldX <= enemy.right &&
          worldY >= enemy.y && worldY <= enemy.bottom) {
        candidates.push({ type: 'enemy', index, distance: 0 });
      }
    }
    for (let index = 0; index < (this._level.autoSequence?.zones ?? []).length; index++) {
      const zone = this._level.autoSequence.zones[index];
      if (!['boost', 'launch'].includes(zone.type)) continue;
      if (worldX >= zone.x * TILE_SIZE && worldX <= (zone.x + zone.width) * TILE_SIZE &&
          worldY >= zone.y * TILE_SIZE && worldY <= (zone.y + zone.height) * TILE_SIZE) {
        candidates.push({ type: zone.type, index, distance: 0 });
      }
    }
    for (let index = 0; index < (this._level.autoSequence?.props ?? []).length; index++) {
      const prop = this._level.autoSequence.props[index];
      if (prop.type !== 'spinner') continue;
      const position = this._level._autoSequencePropPosition(prop);
      const radius = Math.max(prop.ballRadius ?? 24, 28) + 12;
      const distance = Math.hypot(worldX - position.x, worldY - position.y);
      if (distance <= radius) candidates.push({ type: 'spinner', index, distance });
    }
    candidates.sort((a, b) => a.distance - b.distance);
    this._debugSelection = candidates[0]
      ? { type: candidates[0].type, index: candidates[0].index }
      : null;
    return this.getDebugSelection();
  }

  getDebugSelection() {
    if (!this._debugSelection) return null;
    const { type, index } = this._debugSelection;
    let settings;
    let location;
    if (type === 'enemy') {
      const enemy = this._level.enemies[index];
      if (!enemy) return null;
      location = { x: enemy.x / TILE_SIZE, y: enemy.y / TILE_SIZE };
      settings = {
        enemyType: enemy.type,
        startTime: enemy.startTime ?? 0,
        enemySpeed: enemy.speed ?? 65,
        jumpForce: enemy.jumpForce ?? -480,
        jumpInterval: enemy.jumpInterval ?? 1.2
      };
    } else if (type === 'spinner') {
      const prop = this._level.autoSequence?.props?.[index];
      if (!prop) return null;
      location = { x: prop.x, y: prop.y };
      settings = {
        startTime: prop.startTime ?? 0,
        spinnerSpeed: prop.angularSpeed ?? 2.4,
        armLength: prop.armLength ?? 96,
        ballRadius: prop.ballRadius ?? 24
      };
    } else {
      const zone = this._level.autoSequence?.zones?.[index];
      if (!zone) return null;
      location = { x: zone.x, y: zone.y };
      settings = type === 'boost'
        ? { startTime: zone.startTime ?? 0, boostSpeed: zone.minSpeed ?? 480, direction: zone.direction ?? 1 }
        : { startTime: zone.startTime ?? 0, ...launchSettings(zone), launchSpin: zone.spin ?? 10 };
    }
    const labels = { enemy: 'Fiende', spinner: 'Slagkula', boost: 'Boostzon', launch: 'Launch-pad' };
    return { type, index, label: `${labels[type] ?? type} ${index + 1}`, location, settings };
  }

  getDebugLaunchPreviews() {
    if (!this._debugEditorEnabled || this._levelIndex !== 3) return [];
    return (this._level.autoSequence?.zones ?? [])
      .map((zone, index) => zone.type === 'launch'
        ? this._createDebugLaunchPreview(zone, index)
        : null)
      .filter(Boolean);
  }

  getDebugLaunchPreview() {
    const selection = this.getDebugSelection();
    if (selection?.type !== 'launch') return null;
    return this.getDebugLaunchPreviews().find(preview => preview.index === selection.index) ?? null;
  }

  _createDebugLaunchPreview(zone, index) {
    const { launchDirection, launchArc, launchLength } = launchSettings(zone);
    const radians = launchArc * Math.PI / 180;
    const previewLength = Math.min(220, launchLength * 0.18);
    const startX = (zone.x + zone.width / 2) * TILE_SIZE;
    const startY = zone.y * TILE_SIZE;
    const { vx, vy } = launchVelocity(launchDirection, launchArc, launchLength);
    const flightTime = Math.max(0.35, Math.min(1.6,
      vy < 0 ? -2 * vy / GRAVITY : 0.7));
    const path = [];
    const segments = 32;
    for (let step = 0; step <= segments; step++) {
      const time = flightTime * step / segments;
      path.push({
        x: startX + vx * time,
        y: startY + vy * time + 0.5 * GRAVITY * time * time
      });
    }
    return {
      startX,
      startY,
      endX: startX + Math.cos(radians) * previewLength * launchDirection,
      endY: startY - Math.sin(radians) * previewLength,
      launchDirection,
      launchArc,
      launchLength,
      index,
      selected: this._debugSelection?.type === 'launch' && this._debugSelection.index === index,
      path
    };
  }

  updateDebugSelection(settings = {}) {
    if (!this._debugEditorEnabled || this._levelIndex !== 3 || !this._debugSelection) {
      throw new Error('Markera först ett objekt med grab-verktyget.');
    }
    const number = (name, fallback, { min = -Infinity, max = Infinity } = {}) => {
      const value = settings[name] === undefined ? fallback : settings[name];
      if (!Number.isFinite(value) || value < min || value > max) {
        throw new Error(`Ogiltigt värde för ${name}.`);
      }
      return value;
    };
    const { type, index } = this._debugSelection;
    if (type === 'enemy') {
      const previous = this._level.enemies[index];
      if (!previous) throw new Error('Den markerade fienden finns inte längre.');
      const startTime = number('startTime', previous.startTime ?? 0, { min: 0 });
      const enemyType = settings.enemyType ?? previous.type;
      if (!['ground', 'jump'].includes(enemyType)) throw new Error('Ogiltig fiendetyp.');
      const next = { ...previous, type: enemyType, startTime };
      if (enemyType === 'ground') {
        next.speed = number('enemySpeed', previous.speed ?? 65, { min: 0, max: 2000 });
        delete next.jumpForce;
        delete next.jumpInterval;
      } else {
        next.jumpForce = number('jumpForce', previous.jumpForce ?? -480, { min: -2000, max: 0 });
        next.jumpInterval = number('jumpInterval', previous.jumpInterval ?? 1.2, { min: 0.1, max: 60 });
        delete next.speed;
      }
      this._pushDebugEditSnapshot();
      this._level.enemies[index] = next;
      this._levelData[3].enemies = this._level.enemies;
      if (enemyType !== previous.type) {
        this._enemies[index] = createEnemy(next, index % 6, this._level._t, this._levelIndex);
      } else {
        const runtime = this._enemies[index];
        runtime._startDelayRemaining = Math.max(0, startTime - this._level._t);
        if (enemyType === 'ground') {
          const direction = Math.sign(runtime.vx) || 1;
          runtime._speed = next.speed;
          runtime.vx = direction * next.speed;
        } else {
          runtime._jumpForce = next.jumpForce;
          runtime._jumpInterval = next.jumpInterval;
        }
      }
    } else if (type === 'spinner') {
      const prop = this._level.autoSequence?.props?.[index];
      if (!prop) throw new Error('Den markerade slagkulan finns inte längre.');
      const startTime = number('startTime', prop.startTime ?? 0, { min: 0 });
      const angularSpeed = number('spinnerSpeed', prop.angularSpeed ?? 2.4, { min: -100, max: 100 });
      const armLength = number('armLength', prop.armLength ?? 96, { min: 0, max: 10000 });
      const ballRadius = number('ballRadius', prop.ballRadius ?? 24, { min: 1, max: 1000 });
      this._pushDebugEditSnapshot();
      Object.assign(prop, { startTime, angularSpeed, armLength, ballRadius });
    } else {
      const zone = this._level.autoSequence?.zones?.[index];
      if (!zone) throw new Error('Den markerade zonen finns inte längre.');
      const startTime = number('startTime', zone.startTime ?? 0, { min: 0 });
      if (type === 'boost') {
        const minSpeed = number('boostSpeed', zone.minSpeed ?? 480, { min: 0, max: 2000 });
        const direction = number('direction', zone.direction ?? 1, { min: -1, max: 1 });
        if (direction !== -1 && direction !== 1) throw new Error('Boostriktningen måste vara vänster eller höger.');
        this._pushDebugEditSnapshot();
        Object.assign(zone, { startTime, minSpeed, direction });
      } else if (type === 'launch') {
        const previousSettings = launchSettings(zone);
        const launchDirection = number('launchDirection', previousSettings.launchDirection, { min: -1, max: 1 });
        if (launchDirection !== -1 && launchDirection !== 1) {
          throw new Error('Launchriktningen måste vara vänster eller höger.');
        }
        const launchArc = number('launchArc', previousSettings.launchArc, { min: -89, max: 89 });
        const launchLength = number('launchLength', previousSettings.launchLength, { min: 0, max: 2000 });
        const spin = number('launchSpin', zone.spin ?? 10, { min: -100, max: 100 });
        const { vx, vy } = launchVelocity(launchDirection, launchArc, launchLength);
        this._pushDebugEditSnapshot();
        Object.assign(zone, {
          startTime, vx, vy, spin, launchDirection, launchArc, launchLength
        });
      } else {
        throw new Error('Den markerade objekttypen kan inte redigeras.');
      }
    }
    this._levelData[3].autoSequence = this._level.autoSequence;
  }

  saveDebugTestCheckpoint() {
    if (!this._debugEditorEnabled || this._levelIndex !== 3 || this._state !== 'playing') {
      throw new Error('Pausa Bana 4 i editläget innan du sparar en testcheckpoint.');
    }
    const player = {};
    for (const [key, value] of Object.entries(this._player)) {
      if (key !== '_autoSequenceConfig') player[key] = cloneDebugValue(value);
    }
    this._debugTestCheckpoint = {
      player,
      enemies: this._enemies.map(enemy => cloneDebugValue(enemy)),
      enemyFingerprint: JSON.stringify(this._level.enemies),
      levelTime: this._level._t,
      levelElapsed: this._levelElapsed,
      timeLeft: this._timeLeft,
      score: this._score,
      itemsCollected: this._itemsCollected,
      gems: this._level.gems.map(gem => gem.collected),
      powerUps: this._level.powerUps.map(powerUp => powerUp.collected),
      abilityPickups: this._level.abilityPickups.map(pickup => pickup.collected),
      collectibleBonusAwarded: this._level.collectibleBonusAwarded,
      autoSequenceEventTimes: new Map(this._level._autoSequenceEventTimes),
      checkpointIndex: this._checkpointIndex,
      overlappingCheckpoints: new Set(this._overlappingCheckpoints),
      camera: { x: this._camera.x, y: this._camera.y }
    };
  }

  startFromDebugTestCheckpoint() {
    const checkpoint = this._debugTestCheckpoint;
    if (!checkpoint || !this._debugLevel || this._levelIndex !== 3) {
      throw new Error('Spara först en testcheckpoint på Bana 4.');
    }
    if (checkpoint.gems.length !== this._level.gems.length ||
        checkpoint.powerUps.length !== this._level.powerUps.length ||
        checkpoint.abilityPickups.length !== this._level.abilityPickups.length) {
      throw new Error('Testcheckpointen blev inaktuell efter en banändring. Spara en ny.');
    }
    this._clearCigarette();
    for (const [key, value] of Object.entries(checkpoint.player)) {
      this._player[key] = cloneDebugValue(value);
    }
    this._player._autoSequenceConfig = this._level.autoSequence;
    this._level._t = checkpoint.levelTime;
    if (checkpoint.enemyFingerprint === JSON.stringify(this._level.enemies) &&
        checkpoint.enemies.length === this._enemies.length) {
      this._enemies.forEach((enemy, index) => {
        Object.assign(enemy, cloneDebugValue(checkpoint.enemies[index]));
      });
    } else {
      this._enemies = this._level.enemies.map((enemy, index) =>
        createEnemy(enemy, (this._levelIndex + index) % 6, checkpoint.levelTime, this._levelIndex));
    }
    this._levelElapsed = checkpoint.levelElapsed;
    this._timeLeft = checkpoint.timeLeft;
    this._score = checkpoint.score;
    this._itemsCollected = checkpoint.itemsCollected;
    this._level.gems.forEach((gem, index) => { gem.collected = checkpoint.gems[index]; });
    this._level.powerUps.forEach((powerUp, index) => { powerUp.collected = checkpoint.powerUps[index]; });
    this._level.abilityPickups.forEach((pickup, index) => {
      pickup.collected = checkpoint.abilityPickups[index];
    });
    this._level.collectibleBonusAwarded = checkpoint.collectibleBonusAwarded;
    const propIds = new Set((this._level.autoSequence?.props ?? []).map(prop => prop.id));
    this._level._autoSequenceEventTimes = new Map(
      [...checkpoint.autoSequenceEventTimes].filter(([id]) => propIds.has(id)));
    this._checkpointIndex = checkpoint.checkpointIndex;
    this._overlappingCheckpoints = new Set(checkpoint.overlappingCheckpoints);
    this._camera.x = checkpoint.camera.x;
    this._camera.y = checkpoint.camera.y;
    this._autoSequenceFailureReason = null;
    this._toast = '';
    this._toastTimer = 0;
    this._deathTimer = 0;
    this._debugEditorEnabled = false;
    this._debugGrabMode = false;
    this._debugSelection = null;
    this._state = 'playing';
  }

  editDebugAt(column, row, tool, settings = {}) {
    if (!this._debugLevel || !this._debugEditorEnabled ||
        !Number.isInteger(column) || !Number.isInteger(row) ||
        column < 0 || column >= this._level.cols || row < 0 || row >= this._level.rows) {
      throw new Error('Klicka på en ruta inom banan i aktivt editläge.');
    }
    const level = this._level;
    const data = this._levelData[this._levelIndex];
    this._pushDebugEditSnapshot();
    const ensureSequence = () => {
      if (!level.autoSequence) {
        level.autoSequence = { enabled: true, startDelay: 0, zones: [], sequenceGates: [], sections: [], props: [] };
        data.autoSequence = level.autoSequence;
      }
      level.autoSequence.enabled = true;
      level.autoSequence.zones ??= [];
      level.autoSequence.props ??= [];
    };
    const id = prefix => `${prefix}-${Date.now()}-${this._debugEditHistory.length}`;

    if (tool === 'solid' || tool === 'platform' || tool === 'hazard') {
      level.tiles[row][column] = tool === 'solid' ? 1 : tool === 'platform' ? 2 : 3;
    } else if (tool === 'slide-left') {
      level.tiles[row][column] = TILE_SLIDE_LEFT;
    } else if (tool === 'slide-right') {
      level.tiles[row][column] = TILE_SLIDE_RIGHT;
    } else if (tool === 'enemy') {
      const enemy = settings.enemyType === 'ground'
        ? {
          type: 'ground',
          x: column,
          y: row,
          startTime: Number.isFinite(settings.startTime) ? Math.max(0, settings.startTime) : 0,
          speed: 65,
          variant: 'cart',
          patrol: [Math.max(0, column - 1), Math.min(level.cols - 1, column + 1)]
        }
        : {
          type: 'jump',
          x: column,
          y: row,
          startTime: Number.isFinite(settings.startTime) ? Math.max(0, settings.startTime) : 0,
          jumpForce: Number.isFinite(settings.jumpForce) ? settings.jumpForce : -480,
          jumpInterval: Number.isFinite(settings.jumpInterval) ? settings.jumpInterval : 1.2,
          variant: 'package'
        };
      level.enemies.push(enemy);
      this._enemies.push(createEnemy(enemy, (this._levelIndex + this._enemies.length) % 6,
        level._t, this._levelIndex));
    } else if (tool === 'spinner') {
      ensureSequence();
      level.autoSequence.props.push({
        id: id('debug-spinner'),
        type: 'spinner',
        x: column + 0.5,
        y: row + 0.5,
        armLength: Number.isFinite(settings.armLength) ? settings.armLength : 96,
        ballRadius: Number.isFinite(settings.ballRadius) ? settings.ballRadius : 24,
        angularSpeed: Number.isFinite(settings.spinnerSpeed) ? settings.spinnerSpeed : 2.4,
        startTime: Number.isFinite(settings.startTime) ? Math.max(0, settings.startTime) : 0,
        phase: 0
      });
    } else if (tool === 'boost') {
      ensureSequence();
      level.autoSequence.zones.push({
        id: id('debug-boost'),
        type: 'boost',
        x: column,
        y: row,
        width: 1,
        height: 1,
        direction: settings.direction === -1 ? -1 : 1,
        minSpeed: Number.isFinite(settings.boostSpeed) ? settings.boostSpeed : 480,
        startTime: Number.isFinite(settings.startTime) ? Math.max(0, settings.startTime) : 0,
        once: true
      });
    } else if (tool === 'launch') {
      ensureSequence();
      level.tiles[row][column] = 2;
      const zoneY = Math.max(0, row - 1);
      const direction = settings.launchDirection === -1 ? -1 : 1;
      const arc = Number.isFinite(settings.launchArc)
        ? Math.max(-89, Math.min(89, settings.launchArc)) : 36;
      const length = Number.isFinite(settings.launchLength)
        ? Math.max(0, settings.launchLength) : 900;
      const hasLegacyVelocity = Number.isFinite(settings.launchX) || Number.isFinite(settings.launchY);
      const hasLaunchControls = Number.isFinite(settings.launchDirection) ||
        Number.isFinite(settings.launchArc) || Number.isFinite(settings.launchLength);
      const velocity = hasLegacyVelocity
        ? {
          vx: Number.isFinite(settings.launchX) ? settings.launchX : 720,
          vy: Number.isFinite(settings.launchY) ? settings.launchY : -520
        }
        : hasLaunchControls ? launchVelocity(direction, arc, length) : { vx: 720, vy: -520 };
      const launchDirection = hasLegacyVelocity
        ? Math.sign(velocity.vx) || 1 : direction;
      const launchArc = hasLegacyVelocity || !hasLaunchControls
        ? Math.atan2(-velocity.vy, Math.abs(velocity.vx)) * 180 / Math.PI : arc;
      const launchLength = hasLegacyVelocity || !hasLaunchControls
        ? Math.hypot(velocity.vx, velocity.vy) : length;
      level.autoSequence.zones.push({
        id: id('debug-launch'),
        type: 'launch',
        x: column,
        y: zoneY,
        width: 1,
        height: Math.min(1.15, level.rows - zoneY),
        startTime: Number.isFinite(settings.startTime) ? Math.max(0, settings.startTime) : 0,
        ...velocity,
        launchDirection,
        launchArc,
        launchLength,
        spin: Number.isFinite(settings.launchSpin) ? settings.launchSpin : 10,
        requiresGround: true,
        once: true
      });
    } else if (tool === 'erase') {
      level.tiles[row][column] = 0;
      level.enemies = level.enemies.filter(enemy => enemy.x !== column || enemy.y !== row);
      level.autoSequence?.props?.splice(0, level.autoSequence.props.length, ...level.autoSequence.props.filter(prop =>
        prop.type !== 'spinner' || Math.floor(prop.x) !== column || Math.floor(prop.y) !== row));
      level.autoSequence?.zones?.splice(0, level.autoSequence.zones.length, ...level.autoSequence.zones.filter(zone =>
        column < zone.x || column >= zone.x + zone.width || row < zone.y || row >= zone.y + zone.height));
      this._levelData[this._levelIndex].enemies = level.enemies;
      this._enemies = level.enemies.map((enemy, index) =>
        createEnemy(enemy, (this._levelIndex + index) % 6, 0, this._levelIndex));
    } else {
      this._debugEditHistory.pop();
      throw new Error(`Okänt ritverktyg: ${tool}`);
    }

    data.tiles = level.tiles;
    data.enemies = level.enemies;
    data.autoSequence = level.autoSequence;
    this._debugSelection = null;
  }

  _pushDebugEditSnapshot() {
    const snapshot = JSON.parse(JSON.stringify({
      tiles: this._level.tiles,
      enemies: this._level.enemies,
      autoSequence: this._level.autoSequence
    }));
    this._debugEditHistory.push(snapshot);
    if (this._debugEditHistory.length > 60) this._debugEditHistory.shift();
  }

  undoDebugEdit() {
    if (!this._debugLevel || !this._debugEditorEnabled || this._debugEditHistory.length === 0) return false;
    const snapshot = this._debugEditHistory.pop();
    const data = this._levelData[this._levelIndex];
    data.tiles = snapshot.tiles;
    data.enemies = snapshot.enemies;
    data.autoSequence = snapshot.autoSequence;
    this._level.tiles = snapshot.tiles;
    this._level.enemies = snapshot.enemies;
    this._level.autoSequence = snapshot.autoSequence;
    this._level.rows = snapshot.tiles.length;
    this._level.cols = snapshot.tiles[0].length;
    this._level.resetAutoSequenceObjects();
    this._enemies = snapshot.enemies.map((enemy, index) =>
      createEnemy(enemy, (this._levelIndex + index) % 6, 0, this._levelIndex));
    this._debugSelection = null;
    return true;
  }

  loadDebugDesign(design) {
    if (!this._debugLevel || this._levelIndex !== 3 || !this._debugEditorEnabled) {
      throw new Error('Aktivera Bana 4-editorn innan du läser in en JSON-fil.');
    }
    const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    const fail = message => { throw new Error(`Ogiltig banfil: ${message}`); };
    if (!record(design) || design.format !== 'margits-matmaraton-level-design' ||
        design.version !== 1 || !Array.isArray(design.levels) || design.levels.length !== 1) {
      fail('formatet eller versionen stöds inte.');
    }
    const source = design.levels[0];
    if (!record(source) || source.levelIndex !== 3 || source.tileSize !== TILE_SIZE ||
        !Array.isArray(source.tiles) || source.tiles.length < 2 || source.tiles.length > 512) {
      fail('Bana 4 saknar en giltig tile-karta.');
    }
    const columns = source.tiles[0]?.length;
    if (!Number.isInteger(columns) || columns < 2 || columns > 512 ||
        !source.tiles.every(row => Array.isArray(row) && row.length === columns &&
          row.every(tile => Number.isInteger(tile) && tile >= 0 && tile <= TILE_SLIDE_RIGHT))) {
      fail('tile-kartan måste vara rektangulär och innehålla tile-ID 0–6.');
    }
    if (!Number.isFinite(source.timeLimit) || source.timeLimit <= 0 ||
        !record(source.playerStart) ||
        !Number.isFinite(source.playerStart.x) || !Number.isFinite(source.playerStart.y) ||
        source.playerStart.x < 0 || source.playerStart.x >= columns ||
        source.playerStart.y < 0 || source.playerStart.y >= source.tiles.length) {
      fail('startposition eller tidsgräns är ogiltig.');
    }
    const arrays = ['enemies', 'collectibles', 'checkpoints', 'powerUps', 'precisionJumpGates'];
    for (const key of arrays) {
      if (!Array.isArray(source[key] ?? (key === 'precisionJumpGates' ? [] : undefined))) {
        fail(`fältet ${key} måste vara en lista.`);
      }
    }
    for (const enemy of source.enemies) {
      if (!record(enemy) || !['ground', 'jump'].includes(enemy.type) ||
          !Number.isFinite(enemy.x) || !Number.isFinite(enemy.y) ||
          !Number.isInteger(enemy.x) || !Number.isInteger(enemy.y) ||
          enemy.x < 0 || enemy.x >= columns || enemy.y < 0 || enemy.y >= source.tiles.length ||
          (enemy.speed !== undefined && (!Number.isFinite(enemy.speed) || enemy.speed < 0)) ||
          (enemy.jumpForce !== undefined && !Number.isFinite(enemy.jumpForce)) ||
          (enemy.jumpInterval !== undefined && (!Number.isFinite(enemy.jumpInterval) || enemy.jumpInterval <= 0))) {
        fail('en fiendepost har ogiltiga koordinater eller typ.');
      }
    }
    for (const item of [...source.collectibles, ...source.powerUps]) {
      if (!record(item) || !Number.isFinite(item.x) || !Number.isFinite(item.y)) {
        fail('ett föremål har ogiltiga koordinater.');
      }
    }
    for (const checkpoint of source.checkpoints) {
      if (!record(checkpoint) || !Number.isFinite(checkpoint.x) || !Number.isFinite(checkpoint.y ?? 10) ||
          checkpoint.x < 0 || checkpoint.x >= columns || (checkpoint.y ?? 10) < 0 ||
          (checkpoint.y ?? 10) >= source.tiles.length) fail('en checkpoint har ogiltiga koordinater.');
    }
    const route = source.route ?? [];
    if (!Array.isArray(route) || route.some(point => point !== null &&
        (!record(point) || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
         point.x < 0 || point.x >= columns || point.y < 0 || point.y >= source.tiles.length))) {
      fail('rutten måste innehålla giltiga kartkoordinater.');
    }
    const sequence = source.autoSequence ?? null;
    if (sequence !== null && (!record(sequence) || !Array.isArray(sequence.zones) ||
        !Array.isArray(sequence.props))) fail('autosekvensen saknar listor för zoner eller objekt.');
    if (sequence) {
      for (const zone of sequence.zones) {
        if (!record(zone) || typeof zone.type !== 'string' ||
            !Number.isFinite(zone.x) || !Number.isFinite(zone.y) ||
            !Number.isFinite(zone.width) || zone.width <= 0 ||
            !Number.isFinite(zone.height) || zone.height <= 0) fail('en zon har ogiltig storlek.');
      }
      for (const prop of sequence.props) {
        if (!record(prop) || typeof prop.type !== 'string' ||
            (prop.type === 'rail'
              ? !Array.isArray(prop.points) || prop.points.some(point =>
                !record(point) || !Number.isFinite(point.x) || !Number.isFinite(point.y))
              : !Number.isFinite(prop.x) || !Number.isFinite(prop.y))) {
          fail('ett objekt har ogiltiga koordinater.');
        }
      }
    }
    if (source.goalOverlay !== undefined &&
        (!record(source.goalOverlay) || !Number.isFinite(source.goalOverlay.x) ||
         !Number.isFinite(source.goalOverlay.y))) fail('målets position är ogiltig.');
    const imported = cloneDebugValue(source);
    const data = this._levelData[3];
    Object.assign(data, {
      columns,
      rows: imported.tiles.length,
      name: imported.name ?? data.name,
      timeLimit: imported.timeLimit,
      tiles: imported.tiles,
      gems: imported.collectibles,
      enemies: imported.enemies,
      checkpoints: imported.checkpoints,
      powerUps: imported.powerUps,
      playerStart: imported.playerStart,
      goalOverlay: imported.goalOverlay ?? null,
      slidePhysics: imported.slidePhysics ?? null,
      precisionJumpGates: imported.precisionJumpGates ?? [],
      autoSequence: imported.autoSequence ?? null,
      route: imported.route ?? [],
      notes: imported.notes ?? ''
    });
    this._debugEditHistory = [];
    this._debugSelection = null;
    this._debugTestCheckpoint = null;
    this._startLevel(3);
    this._debugEditorEnabled = true;
  }

  getDebugDesign() {
    if (!this._debugLevel || this._levelIndex !== 3) {
      throw new Error('Välj Bana 4 innan du sparar banan.');
    }
    const data = this._levelData[3];
    const levelDesign = {
      levelIndex: 3,
      name: data.name,
      columns: this._level.cols,
      rows: this._level.rows,
      tileSize: TILE_SIZE,
      timeLimit: this._level.timeLimit,
      tiles: this._level.tiles,
      enemies: this._level.enemies,
      collectibles: this._level.gems,
      checkpoints: this._level.checkpoints,
      powerUps: this._level.powerUps,
      playerStart: this._level.playerStart,
      ...(this._level.goalOverlay ? { goalOverlay: this._level.goalOverlay } : {}),
      ...(this._level.slidePhysics ? { slidePhysics: this._level.slidePhysics } : {}),
      precisionJumpGates: this._level.precisionJumpGates,
      ...(this._level.autoSequence ? { autoSequence: this._level.autoSequence } : {}),
      route: data.route ?? [],
      notes: data.notes ?? ''
    };
    levelDesign.baselineChecksum = designChecksum(levelDesign);
    return {
      format: 'margits-matmaraton-level-design',
      version: 1,
      source: 'games\\Margits Matmaraton\\src\\levelData.js',
      description: 'Bana 4 redigerad i debugeditorn.',
      tiles: {
        0: 'tomt', 1: 'massivt', 2: 'genomhoppsplattform', 3: 'fara', 4: 'mål',
        5: 'slide vänster', 6: 'slide höger'
      },
      levels: [levelDesign]
    };
  }

  // ---------------------------------------------------------------------------
  // Level management
  // ---------------------------------------------------------------------------

  /**
   * Prepare and start a level.
   * @param {number} index
   */
  _startLevel(index) {
    const shouldStartBackgroundMusic = this._state !== 'loading';
    const shouldPersistProgress = this._state === 'levelComplete';
    this._gameMessage = null;
    this._messageContinuation = null;
    this._megaSequence = null;
    this._megaLandingPending = false;
    this._megaProjectile = null;
    this._screenShakeTime = 0;
    this._bloodEffects = [];
    this._fireEffects = [];
    this._fallingCeilingBlocks = [];
    this._introSequence = null;
    this._endSequence = null;
    this._levelIndex = index;
    const data = this._levelData[index];
    this._level = new Level(data, buildCollectiblePresentations(this._levelData)[index]);
    this._clearCigarette();
    this._level.abilityPickups.forEach(p => p.collected = this._cigaretteThrowUnlocked);
    this._camera  = new Camera(this._level.cols, this._level.rows);
    this._timeLeft = this._level.timeLimit;
    this._levelElapsed = 0;
    this._autoSequenceFailureReason = null;
    this._checkpointIndex = -1;
    this._overlappingCheckpoints.clear();

    // Spawn player
    const sp = this._level.playerStart;
    const playerSequence = this._level.levelIndex === 3 && this._level.autoSequence &&
      this._level.autoSequence.autopilot === undefined
      ? { ...this._level.autoSequence, autopilot: false }
      : this._level.autoSequence;
    this._player = new Player(
      sp.x * TILE_SIZE,
      sp.y * TILE_SIZE,
      playerSequence
    );
    this._player.powerupMode = this._doubleJumpUnlocked;
    alignPlayerWithSpawnSupport(this._level, this._player);

    // Snap camera immediately to player
    this._camera.snap(this._player.centerX, this._player.centerY);

    // Spawn enemies
    this._enemies = this._level.enemies.map((enemy, index) =>
      createEnemy(enemy, (this._levelIndex + index) % 6, 0, this._levelIndex));
    this._saveCheckpoint(shouldPersistProgress);

    this._state = 'playing';
    if (shouldStartBackgroundMusic) playBackgroundMusic();
  }

  /**
   * Respawn player at the last checkpoint and restore its progress snapshot.
   */
  _respawnPlayer() {
    this._clearCigarette();
    this._level.resetAutoSequenceObjects();
    const sp = this._checkpointIndex < 0
      ? this._level.playerStart : this._level.checkpoints[this._checkpointIndex];
    const y = this._checkpointIndex < 0 ? sp.y * TILE_SIZE : ((sp.y ?? 10) + 1) * TILE_SIZE - this._player.h;
    this._player.respawn(sp.x * TILE_SIZE, y);
    alignPlayerWithSpawnSupport(this._level, this._player);
    this._overlappingCheckpoints = new Set(this._checkpointIndex < 0 ? [] : [this._checkpointIndex]);
    this._enemies = this._level.enemies.map((enemy, index) =>
      createEnemy(enemy, (this._levelIndex + index) % 6, 0, this._levelIndex));
    this._enemies.forEach((enemy, i) => enemy.alive = this._checkpointSnapshot.enemies[i]);
    this._score = this._checkpointSnapshot.score;
    this._itemsCollected = this._checkpointSnapshot.items;
    this._level.gems.forEach((gem, i) => gem.collected = this._checkpointSnapshot.gems[i]);
    this._level.powerUps.forEach(p => {
      p.collected = p.id === 'beer2'
        ? this._player.megaMode
        : this._doubleJumpUnlocked;
    });
    this._level.abilityPickups.forEach(p => p.collected = this._cigaretteThrowUnlocked);
    this._level.collectibleBonusAwarded = this._checkpointSnapshot.bonus;
    this._timeLeft = this._level.timeLimit;
    this._camera.snap(this._player.centerX, this._player.centerY);
    this._state = 'playing';
  }

  _saveCheckpoint(persistProgress = false) {
    this._checkpointSnapshot = {
      score: this._score,
      items: this._itemsCollected,
      gems: this._level.gems.map(gem => gem.collected),
      enemies: this._enemies.map(enemy => enemy.alive),
      bonus: this._level.collectibleBonusAwarded
    };
    if (persistProgress) this._persistProgress();
  }

  _checkCheckpoints() {
    const p = this._player;
    const overlapping = new Set();
    let activated = false;
    for (let i = 0; i < this._level.checkpoints.length; i++) {
      const cp = this._level.checkpoints[i];
      if (p.right > cp.x * TILE_SIZE && p.x < (cp.x + 1) * TILE_SIZE &&
          (cp.y === undefined || (p.bottom > cp.y * TILE_SIZE && p.y < (cp.y + 1) * TILE_SIZE))) {
        overlapping.add(i);
        if (activated || i === this._checkpointIndex ||
            (cp.y === undefined && i <= this._checkpointIndex) ||
            (cp.y !== undefined && this._overlappingCheckpoints.has(i))) continue;
        this._checkpointIndex = i;
        this._saveCheckpoint(true);
        this._toast = 'CHECKPOINT!';
        this._toastTimer = 2;
        activated = true;
      }
    }
    this._overlappingCheckpoints = overlapping;
  }

  // ---------------------------------------------------------------------------
  // Main update (called with fixed dt)
  // ---------------------------------------------------------------------------

  /**
   * @param {number} dt  Fixed timestep in seconds
   */
  update(dt) {
    // Global input regardless of state
    if (Input.isMute()) toggleMute();
    if (this._gameMessage) return;
    if (this._debugEditorEnabled) return;
    switch (this._state) {
      case 'playing':
        this._updatePlaying(dt);
        break;
      case 'intro':        this._updateIntroSequence(dt); break;
      case 'ending':       this._updateEndSequence(dt); break;
      case 'paused':        this._updatePaused();    break;
      case 'dead':          this._updateDead(dt);    break;
      case 'levelComplete': this._updateComplete(dt);break;
      case 'gameOver':      this._updateGameOver();  break;
    }
  }

  _updatePlaying(dt) {
    this._runElapsed += dt;
    if (this._megaSequence) {
      this._updateMegaSequence(dt);
      return;
    }
    if (Input.isPause()) { this._state = 'paused'; return; }
    this._screenShakeTime = Math.max(0, this._screenShakeTime - dt);
    this._levelElapsed += dt;
    if (this._toastTimer > 0) this._toastTimer = Math.max(0, this._toastTimer - dt);
    this._cigaretteCooldown = Math.max(0, this._cigaretteCooldown - dt);

    // Countdown timer
    this._timeLeft -= dt;
    if (this._timeLeft <= 0 && !this._player.megaMode) {
      this._timeLeft = 0;
      this._player._deathReason = 'time-limit';
      this._recordDeath();
      return;
    }
    if (this._timeLeft <= 0) this._timeLeft = 0;

    // Level update
    this._level.update(dt);
    this._bloodEffects = this._bloodEffects.filter(effect => {
      effect.elapsed += dt;
      return effect.elapsed < BLOOD_SPLASH_DURATION;
    });
    this._fireEffects = this._fireEffects.filter(effect => {
      effect.elapsed += dt;
      return effect.elapsed < FIRE_EFFECT_DURATION;
    });
    const rowTenBefore = this._levelIndex === 4 ? [...this._level.tiles[10]] : null;

    // Player update
    const previousMegaStepCount = this._player._megaStepCount;
    this._player.update(dt, this._level);
    const newMegaSteps = this._player._megaStepCount - previousMegaStepCount;
    if (newMegaSteps > 0) {
      this._screenShakeTime = SCREEN_SHAKE_DURATION;
      for (let step = 0; step < newMegaSteps; step++) {
        playMusic('footstep', { overlap: true });
        this._advanceMegaPanicSequence();
      }
    }
    this._updateFallingCeilingBlocks(dt);
    if (this._player.megaMode && Input.justPressed('Space')) this._startMegaThrow();
    const thrownTile = this._player.takeMegaThrowRelease();
    if (thrownTile) this._launchMegaProjectile(thrownTile);
    if (this._megaLandingPending && !this._player._megaTransforming &&
        this._player.onGround) {
      this._megaLandingPending = false;
      this._startMegaModeLanding();
    }
    if (!this._player.alive) {
      this._recordDeath();
      return;
    }

    this._level.updateAutoSequenceObjects(this._player);
    for (const enemy of this._enemies) {
      const triggerZoneId = enemy.autoJump?.triggerZoneId;
      if (triggerZoneId && !enemy._autoJumpTriggered &&
          this._player._autoSequenceActivationCounts.get(triggerZoneId) > 0) {
        enemy._autoJumpTriggered = true;
        enemy.triggerJump();
      }
    }

    this._checkAbilityPickups();
    if (Input.isThrow() && !this._player.launchControlLocked && this._cigaretteThrowUnlocked &&
        !this._cigarette && this._cigaretteCooldown <= 0) {
      this._cigarette = new Cigarette(this._player);
      this._player.startProjectileAnimation();
      this._cigaretteCooldown = CIGARETTE.cooldown;
    }

    // Enemies update
    for (const e of this._enemies) {
      if (e.alive) e.update(dt, this._level);
    }

    if (this._cigarette) {
      const hit = this._cigarette.update(dt, this._level, this._enemies);
      if (hit.enemy) this._defeatEnemy(hit.enemy, false);
      if (hit.expired) this._cigarette = null;
    }
    this._updateMegaProjectile(dt);
    if (rowTenBefore) this._spawnDestroyedRowTenFires(rowTenBefore);

    // Camera follow player
    this._camera.update(this._player.centerX, this._player.centerY, dt);

    // Collision: player ↔ enemies
    this._checkEnemyCollisions();
    if (this._state !== 'playing') return;

    // Collision: player ↔ gems
    this._checkGemCollection();

    // Collision: player ↔ power-ups
    this._checkPowerUpCollection();
    if (this._megaSequence) return;
    this._checkCheckpoints();

    // Player dead?
    if (!this._player.alive) {
      this._recordDeath();
      return;
    }

    // Player reached goal?
    if (this._player.reachedGoal) {
      this._clearCigarette();
      if (this._levelIndex === 4) {
        this._startEndSequence();
        return;
      }
      this._state = 'levelComplete';
      this._completeTimer = 3;
      playLevelComplete();
      return;
    }
  }

  _updateIntroSequence(dt) {
    const sequence = this._introSequence;
    if (!sequence) throw new Error('The intro sequence is missing its state.');
    sequence.elapsed += dt;
    if (sequence.phase === 'slideshow') {
      const track = sequence.introTrack;
      const duration = Number.isFinite(track?.duration) && track.duration > 0
        ? track.duration
        : INTRO_FALLBACK_DURATION;
      const failed = track?.playbackError;
      const finished = track?.ended || sequence.elapsed >= duration;
      if (failed || finished) {
        if (failed) sequence.audioError = 'Kunde inte spela Design/intro.mp3.';
        sequence.finalImageHoldDuration = failed
          ? 0
          : Math.max(0, INTRO_LAST_IMAGE_END - duration - INTRO_MUSIC_FADE_DURATION);
        sequence.finalBlackDuration = failed
          ? 0.25
          : INTRO_REFERENCE_DURATION - INTRO_LAST_IMAGE_END;
        sequence.phase = 'fade';
        sequence.fadeElapsed = 0;
      }
    } else if (sequence.phase === 'fade') {
      sequence.fadeElapsed += dt;
      setMusicVolume(sequence.winterTrack,
        INTRO_WINTER_VOLUME * Math.max(0, 1 - sequence.fadeElapsed / INTRO_MUSIC_FADE_DURATION));
      if (sequence.fadeElapsed >= INTRO_MUSIC_FADE_DURATION) {
        stopMusic();
        sequence.phase = sequence.finalImageHoldDuration > 0 ? 'hold' : 'black';
        sequence.holdElapsed = 0;
        sequence.blackElapsed = 0;
      }
    } else if (sequence.phase === 'hold') {
      sequence.holdElapsed += dt;
      if (sequence.holdElapsed >= sequence.finalImageHoldDuration) {
        sequence.phase = 'black';
        sequence.blackElapsed = 0;
      }
    } else {
      sequence.blackElapsed += dt;
      if (sequence.blackElapsed >= sequence.finalBlackDuration) {
        stopMusic();
        this._introSequence = null;
        this._state = 'title';
        this._showStartInstructions();
      }
    }
  }

  _startEndSequence() {
    if (this._megaAngryTrack) stopMusicExcept(this._megaAngryTrack);
    else stopMusic();
    this._endSequence = {
      phase: 'black',
      elapsed: 0,
      fadeElapsed: 0,
      fadeOutElapsed: 0,
      messageIndex: 0,
      angryTrack: this._megaAngryTrack,
      crashTrack: playMusic('crash', { overlap: true }),
      panicTrack: playMusic('panic2', { overlap: true })
    };
    this._state = 'ending';
  }

  _updateEndSequence(dt) {
    const sequence = this._endSequence;
    if (!sequence) throw new Error('The ending sequence is missing its state.');
    if (sequence.phase === 'fadeOut') {
      sequence.fadeOutElapsed = Math.min(
        END_RETURN_FADE_DURATION, sequence.fadeOutElapsed + dt
      );
      const progress = sequence.fadeOutElapsed / END_RETURN_FADE_DURATION;
      if (sequence.angryTrack && !sequence.angryTrack.ended && !sequence.angryTrack.paused) {
        setMusicVolume(sequence.angryTrack, sequence.angryVolume * (1 - progress));
      }
      if (sequence.fadeOutElapsed >= END_RETURN_FADE_DURATION) this._finishReturnToTitle();
      return;
    }
    if (sequence.phase === 'message') return;
    sequence.elapsed += dt;
    if (sequence.elapsed < END_IMAGE_FADE_DELAY) return;

    sequence.fadeElapsed = Math.min(
      END_IMAGE_FADE_DURATION, sequence.elapsed - END_IMAGE_FADE_DELAY
    );
    if (sequence.fadeElapsed >= END_IMAGE_FADE_DURATION) {
      stopMusic(sequence.panicTrack);
      sequence.phase = 'message';
    } else {
      sequence.phase = 'fade';
    }
  }

  _updateFallingCeilingBlocks(dt) {
    if (this._levelIndex !== 4 || !this._player.megaMode ||
        this._player._megaTransforming) return;

    if (this._player.onGround && Math.abs(this._player.vx) > 10) {
      const direction = Math.sign(this._player.vx);
      const playerColumn = Math.floor(this._player.centerX / TILE_SIZE);
      for (const [row, distance] of [[2, 6], [1, 3]]) {
        for (let offset = 1; offset <= distance; offset++) {
          const col = playerColumn + direction * offset;
          if (col < 0 || col >= this._level.cols) break;
          const takenTile = this._level.takeMonsterTile(col, row);
          if (takenTile) {
            this._fallingCeilingBlocks.push({
              image: takenTile.image,
              material: takenTile.material,
              x: col * TILE_SIZE,
              y: row * TILE_SIZE,
              vy: 0,
              shakeTime: CEILING_SHAKE_DURATION
            });
          }
        }
      }
    }

    this._fallingCeilingBlocks = this._fallingCeilingBlocks.filter(block => {
      if (block.shakeTime > 0) {
        block.shakeTime = Math.max(0, block.shakeTime - dt);
        return true;
      }
      const nextVelocity = block.vy + GRAVITY * dt;
      const nextY = block.y + nextVelocity * dt;
      const firstRow = Math.max(0, Math.floor((block.y + TILE_SIZE + 0.01) / TILE_SIZE));
      const lastRow = Math.min(this._level.rows - 1,
        Math.floor((nextY + TILE_SIZE) / TILE_SIZE));
      let landed = false;
      for (let row = firstRow; row <= lastRow && !landed; row++) {
        const col = Math.floor(block.x / TILE_SIZE);
        if (!this._level.isSolid(col, row) && !this._level.isPlatform(col, row)) continue;
        block.y = row * TILE_SIZE - TILE_SIZE;
        block.vy = 0;
        this._spawnFireEffect(block.x + TILE_SIZE / 2, block.y + TILE_SIZE);
        this._level.handleBlockImpact(
          block.x + TILE_SIZE / 2, block.y + TILE_SIZE, block.material
        );
        landed = true;
      }
      if (landed) return false;
      if (!landed) {
        block.vy = nextVelocity;
        block.y = nextY;
        if (block.y >= this._level.rows * TILE_SIZE) {
          this._spawnFireEffect(block.x + TILE_SIZE / 2, this._level.rows * TILE_SIZE);
          return false;
        }
      }
      return true;
    });
  }

  _spawnDestroyedRowTenFires(previousRow) {
    const row = this._level.tiles[10];
    if (!row) return;
    for (let col = 0; col < row.length; col++) {
      if (previousRow[col] !== TILE_EMPTY && row[col] === TILE_EMPTY) {
        this._spawnFireEffect((col + 0.5) * TILE_SIZE, 11 * TILE_SIZE);
      }
    }
  }

  _spawnFireEffect(x, y) {
    this._fireEffects.push({ x, y, elapsed: 0 });
  }

  _drawIntroSequence(ctx) {
    const sequence = this._introSequence;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    if (!sequence || sequence.phase === 'black') return;

    const track = sequence.introTrack;
    const elapsed = Number.isFinite(track?.currentTime) && track.currentTime > 0 && !track.ended
      ? track.currentTime
      : sequence.elapsed;
    let frame = -1;
    for (const cut of INTRO_IMAGE_CUTS) {
      if (elapsed < cut.at) break;
      frame = cut.frame;
    }
    if (frame >= 0) drawIntroSequenceImage(ctx, frame);
    if (sequence.audioError) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(0, CANVAS_H - 32, CANVAS_W, 32);
      ctx.fillStyle = '#f9f2df';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(sequence.audioError, CANVAS_W / 2, CANVAS_H - 12);
      ctx.textAlign = 'left';
    }
  }

  _drawEnding(ctx) {
    const sequence = this._endSequence;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    if (sequence?.phase === 'fade') {
      drawEndImage(ctx, Math.min(1, sequence.fadeElapsed / END_IMAGE_FADE_DURATION));
    } else if (sequence?.phase === 'message') {
      drawEndImage(ctx);
    } else if (sequence?.phase === 'fadeOut') {
      drawEndImage(ctx, Math.max(0,
        1 - sequence.fadeOutElapsed / END_RETURN_FADE_DURATION));
    }
  }

  _startMegaSequence() {
    stopMusic();
    this._megaAngryTrack = null;
    this._megaSequence = {
      elapsed: 0,
      phase: 'sad',
      phaseElapsed: 0,
      sadTrack: playMusic('sad'),
      angryTrack: null,
      audioError: ''
    };
  }

  _updateMegaSequence(dt) {
    const sequence = this._megaSequence;
    sequence.elapsed += dt;
    const sadFailed = sequence.sadTrack?.error || sequence.sadTrack?.playbackError;
    if (sequence.phase === 'sad') {
      sequence.phaseElapsed += dt;
      const sadElapsed = Number.isFinite(sequence.sadTrack?.currentTime)
      ? sequence.sadTrack.currentTime
      : sequence.phaseElapsed;
      if (sadFailed) sequence.audioError = 'Kunde inte spela Design/sad.mp3.';
      if (sequence.sadTrack?.ended || sadFailed) {
        sequence.angryTrack = playMusic('angry1');
        sequence.phase = 'angry';
        sequence.phaseElapsed = 0;
      }
      sequence.imageTime = sadElapsed;
    } else if (sequence.phase === 'angry') {
      sequence.phaseElapsed += dt;
      const angryFailed = sequence.angryTrack?.error || sequence.angryTrack?.playbackError;
      if (angryFailed) {
        sequence.audioError = 'Kunde inte spela Design/angry1.mp3.';
      }
      const angryElapsed = angryFailed || !Number.isFinite(sequence.angryTrack?.currentTime)
        ? sequence.phaseElapsed
        : sequence.angryTrack.currentTime;
      if (sequence.angryTrack?.ended || angryElapsed >= BEER2_ANGRY_DURATION) {
        stopMusic();
        this._megaSequence = null;
        this._player.startMegaTransform();
        this._megaLandingPending = true;
      }
    }
  }

  _startMegaModeLanding() {
    this._scareEnemies();
    this._megaAngryTrack = playMusic('angry2', { loop: true });
    playMusic('footstep', { overlap: true });
    playMusic('panic1', { overlap: true });
    this._megaPanicTrackIndex = 1;
    this._megaStepsUntilPanic = 4;
    this._megaNextPanicInterval = 4;
    this._screenShakeTime = SCREEN_SHAKE_DURATION;
    this._toast = '';
    this._toastTimer = 0;
    this._showGameMessage({
      id: 'mega-transform',
      title: 'MEGA-MARGIT HAR TRANSFORMERAT!',
      body: 'Nu tål Margit mer och kan slå ut fiender. Tryck på mellanslag för att kasta rutor hon plockar upp.'
    });
  }

  _advanceMegaPanicSequence() {
    this._megaStepsUntilPanic--;
    if (this._megaStepsUntilPanic > 0) return;
    const tracks = ['panic1', 'panic2', 'panic3'];
    playMusic(tracks[this._megaPanicTrackIndex], { overlap: true });
    this._megaPanicTrackIndex = (this._megaPanicTrackIndex + 1) % tracks.length;
    this._megaStepsUntilPanic = this._megaNextPanicInterval;
    this._megaNextPanicInterval = this._megaNextPanicInterval === 4 ? 5 : 4;
  }

  _startMegaThrow() {
    const player = this._player;
    if (!player?.megaMode || player._megaTransforming || player._megaThrowActive) return;

    const direction = player._facingLeft ? -1 : 1;
    const firstCol = direction > 0
      ? Math.floor((player.right - 0.01) / TILE_SIZE) + 1
      : Math.floor((player.x - 0.01) / TILE_SIZE);
    const hand = player.getMegaThrowHandPosition();
    const firstRow = Math.max(0, Math.floor(player.y / TILE_SIZE));
    const lastRow = Math.min(this._level.rows - 2,
      Math.floor((player.bottom - 0.01) / TILE_SIZE));
    const rows = Array.from({ length: Math.max(0, lastRow - firstRow + 1) },
      (_, index) => firstRow + index)
      .sort((a, b) => Math.abs((a + 0.5) * TILE_SIZE - hand.y) -
        Math.abs((b + 0.5) * TILE_SIZE - hand.y));

    const candidates = [];
    for (let distance = 0; distance < 2; distance++) {
      const col = firstCol + direction * distance;
      for (const row of rows) {
        const tile = this._level.tileAt(col, row);
        if ([TILE_SOLID, TILE_PLATFORM, TILE_SPIKE, TILE_SLIDE_LEFT, TILE_SLIDE_RIGHT]
          .includes(tile)) {
          candidates.push({
            kind: 'tile',
            col,
            row,
            distance: Math.hypot((col + 0.5) * TILE_SIZE - hand.x,
              (row + 0.5) * TILE_SIZE - hand.y)
          });
        }
      }
    }
    for (const enemy of this._enemies) {
      if (!enemy.alive) continue;
      const frontDistance = direction * (enemy.centerX - player.centerX);
      if (frontDistance < 0 || frontDistance >= 2 * TILE_SIZE ||
          enemy.centerY < player.y || enemy.centerY > player.bottom) continue;
      candidates.push({
        kind: 'enemy',
        enemy,
        distance: Math.hypot(enemy.centerX - hand.x, enemy.centerY - hand.y)
      });
    }

    candidates.sort((a, b) => {
      const distance = a.distance - b.distance;
      if (distance) return distance;
      return (a.kind === 'tile' ? 0 : 1) - (b.kind === 'tile' ? 0 : 1);
    });
    const candidate = candidates[0];
    let item = null;
    if (candidate?.kind === 'tile') {
      const takenTile = this._level.takeMonsterTile(candidate.col, candidate.row);
      if (takenTile) {
        item = {
          image: takenTile.image,
          width: takenTile.image.width,
          height: takenTile.image.height,
          kind: 'tile',
          material: takenTile.material
        };
      }
    } else if (candidate?.kind === 'enemy') {
      const { enemy } = candidate;
      const image = document.createElement('canvas');
      image.width = Math.ceil(enemy.w);
      image.height = Math.ceil(enemy.h);
      const context = image.getContext('2d');
      if (!context) throw new Error('Could not capture the enemy for Mega-Margit.');
      context.translate(-enemy.x, -enemy.y);
      enemy.draw(context);
      enemy.alive = false;
      item = { image, width: image.width, height: image.height, kind: 'enemy' };
    }
    player.startMegaThrow(item);
  }

  _launchMegaProjectile(item) {
    const hand = this._player.getMegaThrowHandPosition();
    const direction = this._player._facingLeft ? -1 : 1;
    const width = item.width ?? item.naturalWidth ?? TILE_SIZE;
    const height = item.height ?? item.naturalHeight ?? TILE_SIZE;
    this._megaProjectile = {
      image: item.image ?? item,
      kind: item.kind ?? 'tile',
      x: hand.x - width / 2,
      y: hand.y - height / 2,
      w: width,
      h: height,
      material: item.material ?? 'masonry',
      vx: Math.cos(MEGA_THROW_ANGLE) * MEGA_THROW_SPEED * direction,
      vy: -Math.sin(MEGA_THROW_ANGLE) * MEGA_THROW_SPEED
    };
  }

  _updateMegaProjectile(dt) {
    const projectile = this._megaProjectile;
    if (!projectile) return;
    const steps = Math.max(1, Math.ceil(
      MEGA_THROW_SPEED * dt / MEGA_THROW_COLLISION_STEP
    ));
    const stepX = projectile.vx * dt / steps;
    const stepY = projectile.vy * dt / steps;

    for (let step = 0; step < steps; step++) {
      projectile.x += stepX;
      projectile.y += stepY;
      const hitWorldEdge = projectile.kind === 'enemy'
        ? projectile.y + projectile.h < 0
        : projectile.x + projectile.w < 0 ||
          projectile.x > this._level.cols * TILE_SIZE ||
          projectile.y + projectile.h < 0 ||
          projectile.y > this._level.rows * TILE_SIZE;
      if (hitWorldEdge) {
        this._megaProjectile = null;
        return;
      }

      if (projectile.kind === 'enemy') continue;

      const left = Math.floor(projectile.x / TILE_SIZE);
      const right = Math.floor((projectile.x + projectile.w - 0.01) / TILE_SIZE);
      const top = Math.floor(projectile.y / TILE_SIZE);
      const bottom = Math.floor((projectile.y + projectile.h - 0.01) / TILE_SIZE);
      for (let row = top; row <= bottom; row++) {
        for (let col = left; col <= right; col++) {
          if (this._level.tileAt(col, row) === TILE_EMPTY) continue;
          this._level.destroyMonsterTile(col, row);
          this._level.handleBlockImpact(
            projectile.x + projectile.w / 2,
            projectile.y + projectile.h / 2,
            projectile.material
          );
          this._megaProjectile = null;
          return;
        }
      }

      const enemy = this._enemies.find(candidate =>
        candidate.alive && projectile.x < candidate.x + candidate.w &&
        projectile.x + projectile.w > candidate.x &&
        projectile.y < candidate.y + candidate.h &&
        projectile.y + projectile.h > candidate.y);
      if (enemy) {
        this._defeatEnemy(enemy, false);
        this._megaProjectile = null;
        return;
      }
    }
  }

  _scareEnemies() {
    for (const enemy of this._enemies) {
      if (enemy.alive) enemy.scare();
    }
  }

  _updatePaused() {
    if (Input.isPause() || Input.isRestart()) {
      this._state = 'playing';
    }
  }

  _updateDead(dt) {
    this._player.updateHitAnimation(dt);
    this._deathTimer -= dt;
    if (this._deathTimer <= 0 || Input.isRestart()) this._respawnPlayer();
  }

  _updateComplete(dt) {
    this._completeTimer -= dt;
    if (this._completeTimer <= 0 || Input.isRestart()) {
      const nextIndex = this._levelIndex + 1;
      if (nextIndex < this._levelData.length) {
        this._startLevel(nextIndex);
      } else {
        // All levels done — game over with victory
        this._state = 'gameOver';
        this._victory = true;
      }
    }
  }

  _updateGameOver() {
    if (Input.isRestart()) {
      this._fullReset();
    }
  }

  /**
   * Reset everything and restart from level 1.
   */
  _fullReset() {
    this._deaths = 0;
    this._doubleJumpUnlocked = false;
    this._cigaretteThrowUnlocked = false;
    this._score  = 0;
    this._victory = false;
    this._itemsCollected = 0;
    this._runElapsed = 0;
    this._toast = '';
    this._toastTimer = 0;
    this._gameMessage = null;
    this._messageContinuation = null;
    this._startLevel(0);
    this._persistProgress();
  }

  /**
   * Count a death once and trigger the retry state.
   */
  _recordDeath() {
    if (this._state !== 'playing' || this._player.megaMode) return;
    this._clearCigarette();
    this._autoSequenceFailureReason =
      this._player._autoSequenceFailureReason ?? this._player._deathReason ?? 'unknown';
    this._player.stopAutoSequence();
    this._deaths += 1;
    this._player.alive = false;
    this._player._hit = true;
    this._state = 'dead';
    this._deathTimer = 2.0;
  }

  // ---------------------------------------------------------------------------
  // Collision helpers
  // ---------------------------------------------------------------------------

  _clearCigarette() {
    this._cigarette = null;
    this._cigaretteCooldown = 0;
  }

  _defeatEnemy(enemy, awardPoints) {
    if (!enemy.alive) return;
    if (this._player.megaMode) {
      this._bloodEffects.push({ x: enemy.centerX, y: enemy.centerY, elapsed: 0 });
    }
    enemy.defeat();
    if (awardPoints) this._score += 200;
  }

  _checkEnemyCollisions() {
    if (this._player._megaTransforming) return;
    for (const e of this._enemies) {
      if (!e.alive) continue;
      const side = e.overlapWithPlayer(this._player);
      if ((side === 'top' || side === 'side') && this._player.megaMode) {
        this._defeatEnemy(e, true);
        continue;
      }
      if (side === 'top') {
        // Stomp!
        this._defeatEnemy(e, true);
        this._player.vy = -300; // bounce up
      } else if (side === 'side') {
        const died = this._player.hurt();
        if (died) {
          this._recordDeath();
          return;
        }
      }
    }
  }

  _checkAbilityPickups() {
    const p = this._player;
    for (const pickup of this._level.abilityPickups) {
      if (pickup.collected || pickup.id !== 'snus-tin') continue;
      const x = pickup.x * TILE_SIZE, y = pickup.y * TILE_SIZE;
      if (p.x < x + TILE_SIZE && p.right > x &&
          p.y < y + TILE_SIZE && p.bottom > y) {
        pickup.collected = true;
        this._cigaretteThrowUnlocked = true;
        this._showGameMessage({
          id: 'cigarette-unlock',
          title: 'CIGGKAST UPPLÅST!',
          body: 'Tryck på X för att kasta cigaretter mot kunderna och slå ut dem på avstånd.'
        });
        playGem();
      }
    }
  }

  _checkGemCollection() {
    const px = this._player.x, pw = this._player.w;
    const py = this._player.y, ph = this._player.h;

    for (const [gemIndex, gem] of this._level.gems.entries()) {
      if (gem.collected) continue;
      const gx = gem.x * TILE_SIZE + TILE_SIZE * 0.15;
      const gy = gem.y * TILE_SIZE + TILE_SIZE * 0.15;
      const gs = TILE_SIZE * 0.7;

      if (px < gx + gs && px + pw > gx &&
          py < gy + gs && py + ph > gy) {
        gem.collected = true;
        this._score += COLLECTIBLES[gem.id]?.value ?? 100;
        this._itemsCollected += 1;
        const collectibleName = this._level.collectiblePresentations?.[gemIndex]?.name;
        if (!collectibleName) {
          throw new Error(`Collectible ${gemIndex} has no display name.`);
        }
        this._toast = `${collectibleName}!`;
        this._toastTimer = 1.1;
        playGem();
      }
    }

    if (this._level.gems.length > 0 && !this._level.collectibleBonusAwarded &&
        this._level.gems.every(gem => gem.collected)) {
      this._level.collectibleBonusAwarded = true;
      this._score += 1000;
      this._toast = 'ALL COLLECTIBLES! +1000';
      this._toastTimer = 2.2;
    }
  }

  _checkPowerUpCollection() {
    const px = this._player.x, pw = this._player.w;
    const py = this._player.y, ph = this._player.h;

    for (const pu of this._level.powerUps) {
      if (pu.collected) continue;
      const gx = pu.x * TILE_SIZE;
      const gy = pu.y * TILE_SIZE;
      const gs = TILE_SIZE;

      if (px < gx + gs && px + pw > gx &&
          py < gy + gs && py + ph > gy) {
        if (pu.id === 'beer2') {
          if (this._levelIndex !== 4 || !this._isStandingOnBeer2Platform()) continue;
          pu.collected = true;
          this._startMegaSequence();
          continue;
        }
        pu.collected = true;
        this._doubleJumpUnlocked = true;
        this._player.activatePowerup();
        this._toast = '';
        this._toastTimer = 0;
        this._showGameMessage({
          id: 'double-jump',
          title: 'DUBBELHOPP UPPLÅST!',
          body: 'Tryck på hoppa igen medan Margit är i luften för att göra ett extra hopp.'
        });
      }
    }
  }

  _isStandingOnBeer2Platform() {
    const platformX = BEER2_PLATFORM_COLUMN * TILE_SIZE;
    const platformY = BEER2_PLATFORM_ROW * TILE_SIZE;
    return this._level.tileAt(BEER2_PLATFORM_COLUMN, BEER2_PLATFORM_ROW) === TILE_PLATFORM &&
      this._player.onGround &&
      Math.abs(this._player.bottom - platformY) < 1 &&
      this._player.centerX >= platformX &&
      this._player.centerX < platformX + TILE_SIZE;
  }

  _drawCheckpoints(ctx) {
    this._level.checkpoints.forEach((cp, i) => {
      const x = cp.x * TILE_SIZE + TILE_SIZE / 2;
      const y = ((cp.y ?? 10) + 1) * TILE_SIZE;
      ctx.fillStyle = '#e8d8a4';
      ctx.fillRect(x - 2, y - 58, 4, 58);
      ctx.fillStyle = i <= this._checkpointIndex ? '#56dca1' : '#dcaa43';
      ctx.fillRect(x + 2, y - 58, 22, 16);
      ctx.fillStyle = '#1b2020';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('CP', x + 5, y - 47);
    });
  }

  _drawDebug(ctx) {
    const level = this._level;
    const minCol = Math.max(0, Math.floor(this._camera.x / TILE_SIZE));
    const maxCol = Math.min(level.cols - 1, Math.ceil((this._camera.x + CANVAS_W) / TILE_SIZE));
    ctx.save();
    ctx.font = '9px monospace';
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.fillStyle = '#fff';
    for (let col = minCol; col <= maxCol; col++) {
      const x = col * TILE_SIZE;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, level.rows * TILE_SIZE);
      ctx.stroke();
      if (col % 5 === 0) ctx.fillText(String(col), x + 2, this._camera.y + 55);
    }
    for (let row = 0; row <= level.rows; row++) {
      const y = row * TILE_SIZE;
      ctx.beginPath();
      ctx.moveTo(minCol * TILE_SIZE, y);
      ctx.lineTo((maxCol + 1) * TILE_SIZE, y);
      ctx.stroke();
      if (row < level.rows) ctx.fillText(String(row), this._camera.x + 2, y + 10);
    }
    const label = (x, y, text, color) => {
      ctx.strokeStyle = color;
      ctx.strokeRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      ctx.fillStyle = color;
      ctx.fillText(text, x * TILE_SIZE + 1, y * TILE_SIZE + 10);
    };
    const data = this._levelData[this._levelIndex];
    label(level.playerStart.x, level.playerStart.y, 'START', '#8cf');
    for (let row = 0; row < level.rows; row++) {
      for (let col = minCol; col <= maxCol; col++) if (level.tileAt(col, row) === 4) label(col, row, 'GOAL', '#8f8');
    }
    for (const [a, b] of data.gaps ?? []) {
      for (let col = Math.max(a, minCol); col <= Math.min(b, maxCol); col++) label(col, 11, 'GAP', '#f86');
    }
    for (const col of data.hazards ?? []) label(col, 10, 'SPILL', '#f66');
    for (const pu of level.powerUps) label(pu.x, pu.y, 'BEER', '#ff6');
    for (const pickup of level.abilityPickups) if (!pickup.collected) label(pickup.x, pickup.y, 'SNUS', '#fff');
    for (const cp of level.checkpoints) label(cp.x, cp.y ?? 10, 'CP', '#6f9');
    for (const e of this._enemies) {
      if (!e.alive) continue;
      ctx.strokeStyle = '#f9f';
      ctx.strokeRect(e.x, e.y, e.w, e.h);
      if (e._patrolMin !== null && e._patrolMin !== undefined) {
        ctx.beginPath();
        ctx.moveTo(e._patrolMin, e.y + e.h);
        ctx.lineTo(e._patrolMax + e.w, e.y + e.h);
        ctx.stroke();
      }
      if (this._cigarette) {
        ctx.strokeStyle = '#ffae34';
        ctx.strokeRect(this._cigarette.x, this._cigarette.y, this._cigarette.w, this._cigarette.h);
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  /** Draw everything for the current frame. */
  draw() {
    const ctx = this._ctx;
    if (this._state === 'intro') {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      this._drawIntroSequence(ctx);
      ctx.restore();
      return;
    }
    if (this._state === 'ending') {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      this._drawEnding(ctx);
      ctx.restore();
      return;
    }
    if (this._megaSequence) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      this._drawMegaSequence(ctx);
      ctx.restore();
      return;
    }

    ctx.save();
    if (this._screenShakeTime > 0) {
      const progress = (SCREEN_SHAKE_DURATION - this._screenShakeTime) /
        SCREEN_SHAKE_DURATION;
      const strength = this._screenShakeTime / SCREEN_SHAKE_DURATION;
      const angle = progress * Math.PI * 2 * 18;
      ctx.translate(Math.sin(angle) * 6 * strength, Math.cos(angle) * 4 * strength);
    }
    this._drawBackground(ctx);

    if (this._state === 'loading') {
      this._drawLoading(ctx);
      ctx.restore();
      return;
    }

    // World
    this._camera.apply(ctx);
    this._level.draw(ctx, this._camera);
    this._drawDebugRoute(ctx);
    this._drawCheckpoints(ctx);
    for (const e of this._enemies) if (e.alive) e.draw(ctx);
    for (const block of this._fallingCeilingBlocks) {
      const shake = block.shakeTime > 0
        ? Math.sin((CEILING_SHAKE_DURATION - block.shakeTime) * 55) * 3
        : 0;
      ctx.drawImage(block.image, block.x + shake, block.y, TILE_SIZE, TILE_SIZE);
    }
    this._player.draw(ctx);
    if (this._megaProjectile) {
      ctx.drawImage(this._megaProjectile.image,
        this._megaProjectile.x, this._megaProjectile.y,
        this._megaProjectile.w, this._megaProjectile.h);
    }
    for (const effect of this._bloodEffects) {
      drawBloodSplash(ctx, effect.x, effect.y, effect.elapsed);
    }
    for (const effect of this._fireEffects) {
      drawFireEffect(ctx, effect.x, effect.y);
    }
    if (this._cigarette) this._cigarette.draw(ctx);
    if (this._debugLevel) this._drawDebug(ctx);
    if (this._debugGrabMode) this._drawDebugGrabTargets(ctx);
    if (this._debugEditorEnabled) this._drawDebugLaunchPreview(ctx);
    this._camera.restore(ctx);
    ctx.restore();

    // HUD (screen-space)
    this._drawHUD(ctx);
    if (this._debugLevel) this._drawProjectileDebug(ctx);

    // Overlays
    if (this._state === 'paused')        this._drawPauseOverlay(ctx);
    if (this._state === 'dead')          this._drawDeadOverlay(ctx);
    if (this._state === 'levelComplete') this._drawCompleteOverlay(ctx);
    if (this._state === 'gameOver')      this._drawGameOverScreen(ctx);
  }

  _drawMegaSequence(ctx) {
    const sequence = this._megaSequence;
    ctx.fillStyle = '#11131a';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (sequence.phase === 'sad') {
      const elapsed = sequence.imageTime ?? sequence.phaseElapsed;
      if (elapsed < BEER2_FIRST_IMAGE_DURATION - 0.6) {
        drawMegaSequenceImage(ctx, 0, 1 + elapsed * 0.008);
      } else if (elapsed < BEER2_FIRST_IMAGE_DURATION) {
        const transition = (elapsed - (BEER2_FIRST_IMAGE_DURATION - 0.6)) / 0.6;
        drawMegaSequenceImage(ctx, 0, 1.04, 1 - transition);
        drawMegaSequenceImage(ctx, 1, 1, transition);
      } else {
        const secondElapsed = elapsed - BEER2_FIRST_IMAGE_DURATION;
        const secondZoom = 1 + Math.min(0.06, secondElapsed * 0.008);
        if (secondElapsed < BEER2_SECOND_IMAGE_DURATION - 0.8) {
          drawMegaSequenceImage(ctx, 1, secondZoom);
        } else {
          const transition = Math.min(1,
            (secondElapsed - (BEER2_SECOND_IMAGE_DURATION - 0.8)) / 0.8);
          drawMegaSequenceImage(ctx, 1, secondZoom, 1 - transition);
          drawMegaSequenceImage(ctx, 2, secondZoom, transition);
        }
      }
    } else {
      const angryFailed = sequence.angryTrack?.error || sequence.angryTrack?.playbackError;
      const angryElapsed = angryFailed || !Number.isFinite(sequence.angryTrack?.currentTime)
        ? sequence.phaseElapsed
        : sequence.angryTrack.currentTime;
      drawMegaSequenceImage(ctx, this._angrySequenceFrame(angryElapsed), 1.14);
    }

    if (sequence.audioError) {
      ctx.fillStyle = 'rgba(17,19,26,0.9)';
      ctx.fillRect(12, CANVAS_H - 38, CANVAS_W - 24, 26);
      ctx.fillStyle = '#f9f2df';
      ctx.font = '12px monospace';
      ctx.fillText(sequence.audioError, 20, CANVAS_H - 21);
    }
  }

  _angrySequenceFrame(elapsed) {
    return ANGRY_SEQUENCE_FRAMES.find(segment => elapsed < segment.until)?.frame ?? 5;
  }

  // ---------------------------------------------------------------------------
  // Background
  // ---------------------------------------------------------------------------

  _drawBackground(ctx) {
    const levelIndex = this._level?.levelIndex;
    if ([0, 1, 4].includes(levelIndex)) {
      drawLevel1Background(ctx, this._camera?.x ?? 0);
    } else if (levelIndex === 2) {
      drawLevel3Background(ctx, this._camera?.x ?? 0, this._camera?.y ?? 0);
    } else if (levelIndex === 3) {
      drawLevel4Background(ctx, this._camera?.x ?? 0, this._camera?.y ?? 0);
    } else {
      drawStoreBackground(ctx, this._camera?.x ?? 0, this._level?.theme, this._level?._t ?? 0);
    }
  }

  _drawDebugRoute(ctx) {
    if (!this._debugEditorEnabled || this._levelIndex !== 3 ||
        !Array.isArray(this._level.route) || this._level.route.length < 2) return;
    const route = this._level.route;
    const firstPoint = route.find(Boolean);
    const lastPoint = [...route].reverse().find(Boolean);
    if (!firstPoint || !lastPoint) return;
    const toWorld = point => ({
      x: point.x * TILE_SIZE + TILE_SIZE / 2,
      y: point.y * TILE_SIZE + TILE_SIZE / 2
    });
    const first = toWorld(firstPoint);
    const last = toWorld(lastPoint);

    ctx.save();
    ctx.strokeStyle = '#ffe18a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    let drawing = false;
    for (const point of route) {
      if (!point) {
        drawing = false;
        continue;
      }
      const { x, y } = toWorld(point);
      if (drawing) ctx.lineTo(x, y);
      else {
        ctx.moveTo(x, y);
        drawing = true;
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#66e3d3';
    ctx.beginPath();
    ctx.arc(first.x, first.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e87835';
    ctx.beginPath();
    ctx.arc(last.x, last.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawDebugLaunchPreview(ctx) {
    for (const preview of this.getDebugLaunchPreviews()) {
      const angle = Math.atan2(preview.endY - preview.startY, preview.endX - preview.startX);
      ctx.save();
      ctx.strokeStyle = '#66e3d3';
      ctx.fillStyle = '#66e3d3';
      ctx.lineWidth = preview.selected ? 4 : 2;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      preview.path.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      for (let index = 0; index < preview.path.length; index += 4) {
        const point = preview.path[index];
        ctx.beginPath();
        ctx.arc(point.x, point.y, preview.selected ? 3 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#ffe66d';
      ctx.fillStyle = '#ffe66d';
      ctx.lineWidth = preview.selected ? 3 : 2;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(preview.startX, preview.startY);
      ctx.lineTo(preview.endX, preview.endY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(preview.endX, preview.endY);
      ctx.lineTo(preview.endX - Math.cos(angle - 0.55) * 13,
        preview.endY - Math.sin(angle - 0.55) * 13);
      ctx.lineTo(preview.endX - Math.cos(angle + 0.55) * 13,
        preview.endY - Math.sin(angle + 0.55) * 13);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _drawDebugGrabTargets(ctx) {
    if (!this._debugGrabMode) return;
    const selection = this._debugSelection;
    const drawBox = (x, y, width, height, type, index, label) => {
      const selected = selection?.type === type && selection.index === index;
      const color = selected ? '#ffe66d' : '#84b5a0';
      ctx.save();
      ctx.fillStyle = selected ? 'rgba(255,230,109,0.18)' : 'rgba(132,181,160,0.08)';
      ctx.strokeStyle = color;
      ctx.lineWidth = selected ? 4 : 2;
      ctx.setLineDash(selected ? [] : [7, 5]);
      ctx.fillRect(x, y, width, height);
      ctx.strokeRect(x, y, width, height);
      ctx.setLineDash([]);
      const text = `${label} ${index + 1}`;
      ctx.font = 'bold 10px monospace';
      const tagWidth = ctx.measureText(text).width + 10;
      ctx.fillStyle = color;
      ctx.fillRect(x, y - 16, tagWidth, 16);
      ctx.fillStyle = '#11131a';
      ctx.textAlign = 'left';
      ctx.fillText(text, x + 5, y - 4);
      ctx.restore();
    };

    for (let index = 0; index < this._enemies.length; index++) {
      const enemy = this._enemies[index];
      if (enemy.alive) drawBox(enemy.x, enemy.y, enemy.width, enemy.height, 'enemy', index, 'FIENDE');
    }
    for (let index = 0; index < (this._level.autoSequence?.zones ?? []).length; index++) {
      const zone = this._level.autoSequence.zones[index];
      if (!['boost', 'launch'].includes(zone.type)) continue;
      drawBox(zone.x * TILE_SIZE, zone.y * TILE_SIZE,
        zone.width * TILE_SIZE, zone.height * TILE_SIZE, zone.type, index,
        zone.type === 'launch' ? 'LAUNCH' : 'BOOST');
    }
    for (let index = 0; index < (this._level.autoSequence?.props ?? []).length; index++) {
      const prop = this._level.autoSequence.props[index];
      if (prop.type !== 'spinner') continue;
      const position = this._level._autoSequencePropPosition(prop);
      const radius = Math.max(prop.ballRadius ?? 24, 28) + 12;
      const selected = selection?.type === 'spinner' && selection.index === index;
      const color = selected ? '#ffe66d' : '#84b5a0';
      ctx.save();
      ctx.fillStyle = selected ? 'rgba(255,230,109,0.18)' : 'rgba(132,181,160,0.08)';
      ctx.strokeStyle = color;
      ctx.lineWidth = selected ? 4 : 2;
      ctx.setLineDash(selected ? [] : [7, 5]);
      ctx.beginPath();
      ctx.arc(position.x, position.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      const text = `SLAGKULA ${index + 1}`;
      ctx.font = 'bold 10px monospace';
      const tagWidth = ctx.measureText(text).width + 10;
      ctx.fillStyle = color;
      ctx.fillRect(position.x + radius, position.y - 8, tagWidth, 16);
      ctx.fillStyle = '#11131a';
      ctx.textAlign = 'left';
      ctx.fillText(text, position.x + radius + 5, position.y + 4);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------------

  _drawProjectileDebug(ctx) {
    const p = this._cigarette;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(4, CANVAS_H - 52, 420, 48);
    ctx.font = '10px monospace';
    ctx.fillStyle = '#fff';
    ctx.fillText(`Cigarette unlocked: ${this._cigaretteThrowUnlocked}  Projectile active: ${!!p}`, 8, CANVAS_H - 37);
    ctx.fillText(`Cooldown: ${Math.ceil(this._cigaretteCooldown * 1000)} ms`, 8, CANVAS_H - 23);
    if (p) ctx.fillText(`x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}  vx ${p.vx.toFixed(1)}  vy ${p.vy.toFixed(1)}`, 8, CANVAS_H - 9);
    ctx.restore();
  }

  _drawHUD(ctx) {
    const pad = 8;
    ctx.fillStyle = 'rgba(17,19,26,0.94)';
    ctx.fillRect(0, 0, CANVAS_W, 43);
    ctx.fillStyle = PALETTE[this._level?.theme?.accent ?? 10];
    ctx.fillRect(0, 42, CANVAS_W, 2);

    ctx.font = 'bold 12px monospace';
    const t = Math.ceil(this._timeLeft);
    const timeLabel = `TIME ${String(t).padStart(3,'0')}`;
    const deathsLabel = `DEATHS ${this._deaths}`;
    const scoreLabel = `SCORE ${String(this._score).padStart(6,'0')}`;
    const deathsWidth = ctx.measureText(deathsLabel).width;
    ctx.fillStyle = t < 30 ? PALETTE[COL.RED] : PALETTE[COL.WHITE];
    ctx.textAlign = 'right';
    ctx.fillText(timeLabel, CANVAS_W / 2 - deathsWidth / 2 - 8, 17);

    ctx.fillStyle = PALETTE[COL.RED];
    ctx.textAlign = 'center';
    ctx.fillText(deathsLabel, CANVAS_W / 2, 17);

    ctx.fillStyle = PALETTE[COL.GOLD];
    ctx.textAlign = 'left';
    ctx.fillText(scoreLabel, CANVAS_W / 2 + deathsWidth / 2 + 8, 17);
    ctx.textAlign = 'left';

    if (isMuted()) {
      ctx.fillStyle = PALETTE[COL.GREY];
      ctx.textAlign = 'right';
      ctx.fillText('M', CANVAS_W - pad, 34);
      ctx.textAlign = 'left';
    }

    const autoSequenceActive = this._player?.autoSequenceActive &&
      this._level?.autoSequence?.enabled && this._state === 'playing';
    if (this._player?.powerupMode && !autoSequenceActive) {
      ctx.fillStyle = PALETTE[COL.GOLD];
      ctx.textAlign = 'center';
      ctx.fillText('DOUBLE JUMP', CANVAS_W / 2, 34);
      ctx.textAlign = 'left';
    }

    if (autoSequenceActive) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = PALETTE[COL.GOLD];
      const currentSection = this._level.autoSequence.sections?.find(section =>
        section.id === this._player?._autoSequenceCurrentSection);
      const instruction = this._level.autoSequence.instruction ?? 'SLÄPP KONTROLLERNA';
      ctx.fillText(currentSection ? `${instruction} · ${currentSection.label}` : instruction,
        CANVAS_W / 2, 34);
      ctx.textAlign = 'left';
    }

    if (this._toastTimer > 0 && this._toast) {
      ctx.save();
      const maxTextWidth = CANVAS_W - 56;
      let fontSize = 20;
      ctx.font = `bold ${fontSize}px monospace`;
      while (ctx.measureText(this._toast).width > maxTextWidth && fontSize > 14) {
        fontSize--;
        ctx.font = `bold ${fontSize}px monospace`;
      }
      const boxWidth = Math.min(CANVAS_W - 24, ctx.measureText(this._toast).width + 36);
      const boxX = (CANVAS_W - boxWidth) / 2;
      const boxY = 49;
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = 'rgba(8,10,14,0.94)';
      ctx.fillRect(boxX, boxY, boxWidth, 34);
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#D3A94A';
      ctx.strokeRect(boxX, boxY, boxWidth, 34);
      ctx.textAlign = 'center';
      ctx.font = `bold ${fontSize}px monospace`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#11131A';
      ctx.strokeText(this._toast, CANVAS_W / 2, 72, maxTextWidth);
      ctx.fillStyle = '#FFF2C9';
      ctx.fillText(this._toast, CANVAS_W / 2, 72, maxTextWidth);
      ctx.textAlign = 'left';
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Overlay screens
  // ---------------------------------------------------------------------------

  _drawLoading(ctx) {
    this._centreText(ctx, 'LOADING…', CANVAS_H / 2, PALETTE[COL.GOLD], '24px');
  }

  _drawPauseOverlay(ctx) {
    this._dimOverlay(ctx);
    this._centreText(ctx, 'PAUSED', CANVAS_H / 2 - 20, PALETTE[COL.GOLD], '28px');
    this._centreText(ctx, 'Press P or Enter to continue', CANVAS_H / 2 + 20, PALETTE[COL.PALE], '16px');
  }

  _drawDeadOverlay(ctx) {
    this._dimOverlay(ctx);
    this._centreText(ctx, 'YOU DIED!',
                     CANVAS_H / 2 - 20, PALETTE[COL.RED], '28px');
    this._centreText(ctx, `Deaths: ${this._deaths}  –  Press Enter to retry`,
      CANVAS_H / 2 + 20, PALETTE[COL.PALE], '14px');
  }

  _drawCompleteOverlay(ctx) {
    this._dimOverlay(ctx);
    this._centreText(ctx, 'DEPARTMENT CLEARED!', CANVAS_H / 2 - 28, PALETTE[COL.MINT], '24px');
    this._centreText(ctx, this._level?.name ?? '', CANVAS_H / 2, PALETTE[COL.GOLD], '14px');
    this._centreText(ctx, `Score: ${this._score}  •  Items: ${this._itemsCollected}  •  Enter: continue`,
                     CANVAS_H / 2 + 28, PALETTE[COL.PALE], '12px');
  }

  _drawGameOverScreen(ctx) {
    this._dimOverlay(ctx, 0.85);
    if (this._victory) {
      this._centreText(ctx, 'MARGIT KLARADE JULHANDELN!', CANVAS_H / 2 - 48, PALETTE[COL.GOLD], '20px');
      this._centreText(ctx, `Final score: ${this._score}`, CANVAS_H / 2 - 10, PALETTE[COL.MINT], '18px');
      this._centreText(ctx, `Deaths: ${this._deaths}  •  Collectibles: ${this._itemsCollected}`, CANVAS_H / 2 + 20, PALETTE[COL.PALE], '13px');
    } else {
      this._centreText(ctx, 'GAME OVER', CANVAS_H / 2 - 40, PALETTE[COL.RED], '32px');
      this._centreText(ctx, `Score: ${this._score}  •  Items: ${this._itemsCollected}`, CANVAS_H / 2, PALETTE[COL.PALE], '16px');
    }
    this._centreText(ctx, 'Press Enter to play again', CANVAS_H / 2 + 40, PALETTE[COL.GREY], '16px');
  }

  // ---------------------------------------------------------------------------
  // Overlay helpers
  // ---------------------------------------------------------------------------

  _dimOverlay(ctx, alpha = 0.6) {
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  _centreText(ctx, text, y, colour, size = '18px') {
    ctx.font = `bold ${size} monospace`;
    ctx.fillStyle = colour;
    ctx.textAlign = 'center';
    ctx.fillText(text, CANVAS_W / 2, y);
    ctx.textAlign = 'left';
  }
}
