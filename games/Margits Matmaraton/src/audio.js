/**
 * @module audio
 * Procedural Web Audio sound effects and local music-track playback.
 *
 * Supported sounds:
 *   jump, gem, stomp, powerup, die, levelComplete
 * Sample effects:
 *   launch, spinner impact, long slide
 */

let ctx = null;
let muted = false;
let currentMusic = null;
const activeMusic = new Set();
const activeSoundEffects = new Map();
const soundEffectSources = new Map();
const BACKGROUND_MUSIC_URL = new URL(
  '../../../assets/sound/Its The Most Wonderful Time Of The Year (8 Bit Version).mp3',
  import.meta.url
);
const CRASH_MUSIC_URL = new URL('../Design/crash.mp3', import.meta.url).href;
const MARGIT_SOUND_EFFECTS = {
  launch1: new URL('../Design/Boing1.mp3', import.meta.url).href,
  launch2: new URL('../Design/Boing2.mp3', import.meta.url).href,
  hit1: new URL('../Design/MargitSounds/hit1.mp3', import.meta.url).href,
  hit2: new URL('../Design/MargitSounds/hit2.mp3', import.meta.url).href,
  hit3: new URL('../Design/MargitSounds/hit3.mp3', import.meta.url).href,
  hit4: new URL('../Design/MargitSounds/hit4.mp3', import.meta.url).href,
  aow: new URL('../Design/MargitSounds/AOW.mp3', import.meta.url).href,
  ouf: new URL('../Design/MargitSounds/OUF.mp3', import.meta.url).href,
  ow: new URL('../Design/MargitSounds/Ow.mp3', import.meta.url).href,
  yikes: new URL('../Design/MargitSounds/YIKES.mp3', import.meta.url).href,
  laugh: new URL('../Design/MargitSounds/laugh.mp3', import.meta.url).href
};

/** Lazily create the AudioContext on first use (browser autoplay policy). */
function getCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (ctx.state === 'suspended') {
    ctx.resume();
  }
  return ctx;
}

/**
 * Plays a quick square-wave tone.
 * @param {number}  freq        Frequency in Hz
 * @param {number}  duration    Duration in seconds
 * @param {number}  volume      Gain 0–1
 * @param {number}  [freq2]     Optional second frequency (slides to it)
 */
function beep(freq, duration, volume = 0.3, freq2 = null) {
  if (muted) return;
  const c = getCtx();
  const osc = c.createOscillator();
  const gain = c.createGain();

  osc.type = 'square';
  osc.frequency.setValueAtTime(freq, c.currentTime);
  if (freq2 !== null) {
    osc.frequency.linearRampToValueAtTime(freq2, c.currentTime + duration);
  }

  gain.gain.setValueAtTime(volume, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);

  osc.connect(gain);
  gain.connect(c.destination);

  osc.start(c.currentTime);
  osc.stop(c.currentTime + duration);
}

/**
 * Plays two square-wave tones simultaneously.
 * @param {number} f1
 * @param {number} f2
 * @param {number} dur
 * @param {number} vol
 */
function chord(f1, f2, dur, vol = 0.2) {
  beep(f1, dur, vol);
  beep(f2, dur, vol);
}

// ---------------------------------------------------------------------------
// Sound effects
// ---------------------------------------------------------------------------

/** Short upward chirp played when the player jumps. */
export function playJump() {
  beep(300, 0.08, 0.25, 600);
}

/** Chime played when collecting a gem. */
export function playGem() {
  beep(880, 0.06, 0.2);
  setTimeout(() => beep(1320, 0.08, 0.2), 60);
}

/** Low thud when stomping an enemy. */
export function playStomp() {
  beep(120, 0.12, 0.3, 60);
}

/** Rising arpeggio when picking up the folk-beer power-up. */
export function playPowerup() {
  const notes = [440, 550, 660, 880];
  notes.forEach((n, i) => setTimeout(() => beep(n, 0.07, 0.25), i * 60));
}

function playSampleEffect(name, volume = 0.75) {
  if (muted) return;
  const url = MARGIT_SOUND_EFFECTS[name];
  if (!url) throw new TypeError(`Unsupported sound effect: ${name}`);

  let source = soundEffectSources.get(name);
  if (!source) {
    source = new Audio(url);
    source.preload = 'auto';
    soundEffectSources.set(name, source);
    source.load();
  }

  const effect = source.cloneNode();
  effect.volume = volume;
  activeSoundEffects.set(effect, volume);
  let finished = false;
  const cleanup = () => {
    if (finished) return false;
    finished = true;
    activeSoundEffects.delete(effect);
    return true;
  };
  const reportFailure = error => {
    if (cleanup()) console.error(`Could not play sound effect ${name}`, error);
  };
  effect.addEventListener('ended', cleanup, { once: true });
  effect.addEventListener('error', () => reportFailure(effect.error), { once: true });
  const playPromise = effect.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(reportFailure);
  }
}

export function playLaunchSound(index) {
  playSampleEffect(index % 2 === 0 ? 'launch1' : 'launch2');
}

export function playSpinnerImpactSound(index) {
  const sounds = ['hit1', 'aow', 'hit2', 'ouf', 'hit3', 'ow', 'hit4', 'yikes'];
  playSampleEffect(sounds[index % sounds.length]);
}

export function playLongSlideLaugh() {
  playSampleEffect('laugh');
}

export function stopMusic(track = null) {
  const tracks = track ? [track] : [...activeMusic];
  for (const music of tracks) {
    music.pause();
    music.currentTime = 0;
    activeMusic.delete(music);
    if (currentMusic === music) currentMusic = null;
  }
}

export function stopMusicExcept(track) {
  for (const music of [...activeMusic]) {
    if (music !== track) stopMusic(music);
  }
}

function startMusic(url, label, { loop = false, overlap = false, volume = 1 } = {}) {
  if (!overlap) stopMusic();
  const music = new Audio(url);
  music.preload = 'auto';
  music.loop = loop;
  music.targetVolume = volume;
  music.volume = muted ? 0 : volume;
  activeMusic.add(music);
  if (!overlap) currentMusic = music;
  music.addEventListener('ended', () => {
    activeMusic.delete(music);
    if (currentMusic === music) currentMusic = null;
  }, { once: true });
  const playPromise = music.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(error => {
      music.playbackError = error;
      console.error(`Could not play ${label}`, error);
    });
  }
  return music;
}

export function playBackgroundMusic() {
  const background = [...activeMusic].find(music =>
    music.src === BACKGROUND_MUSIC_URL.href && !music.paused && !music.ended);
  if (background) return background;
  const crashIsPlaying = [...activeMusic].some(music =>
    music.src === CRASH_MUSIC_URL && !music.paused && !music.ended);
  return startMusic(BACKGROUND_MUSIC_URL.href, 'background music', {
    loop: true, overlap: crashIsPlaying
  });
}

const MUSIC_FILES = {
  sad: 'sad',
  angry1: 'angry1',
  angry2: 'angry2',
  crash: 'crash',
  panic1: 'panic1',
  panic2: 'panic2',
  panic3: 'panic3',
  footstep: 'footstep',
  intro: 'intro',
  winter: "Winter's First Snow"
};

export function playMusic(filename, { overlap = false, volume = 1, loop = false } = {}) {
  const assetName = MUSIC_FILES[filename];
  if (!assetName) {
    throw new TypeError(`Unsupported music track: ${filename}`);
  }
  const url = new URL(`../Design/${assetName}.mp3`, import.meta.url).href;
  return startMusic(url, `Design/${assetName}.mp3`, { loop, overlap, volume });
}

export function setMusicVolume(track, volume) {
  if (!activeMusic.has(track) || !Number.isFinite(volume)) {
    throw new TypeError('A playing track and a finite volume are required.');
  }
  track.targetVolume = Math.max(0, Math.min(1, volume));
  track.volume = muted ? 0 : track.targetVolume;
}

/** Descending tone on player death. */
export function playDie() {
  beep(400, 0.08, 0.3, 200);
  setTimeout(() => beep(200, 0.15, 0.3, 80), 100);
}

/** Fanfare for completing a level. */
export function playLevelComplete() {
  const seq = [523, 659, 784, 1047];
  seq.forEach((n, i) => setTimeout(() => beep(n, 0.12, 0.25), i * 100));
}

/** Toggle mute state. */
export function toggleMute() {
  muted = !muted;
  for (const music of activeMusic) {
    music.volume = muted ? 0 : music.targetVolume;
  }
  for (const [effect, volume] of activeSoundEffects) {
    effect.volume = muted ? 0 : volume;
  }
  return muted;
}

/** Current mute state. */
export function isMuted() { return muted; }
