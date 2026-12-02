/**
 * @module sprites
 * Canvas sprite renderer. Most scenery is drawn procedurally; characters use
 * spritesheets.
 */

import { PALETTE, TILE_SIZE, CANVAS_W, CANVAS_H } from './constants.js';

const margitSheet = new Image();
const margitRunSheet = new Image();
const margitSpecialSheet = new Image();
const enemyWalkSheet = new Image();
const enemyJumpSheet = new Image();
const ENEMY_SCARED_FRAMES = [];
const MARGIT_FRAME_WIDTH = 192;
const MARGIT_FRAME_HEIGHT = 256;
const MARGIT_ROWS = { idle: 0, run: 256, jump: 512, hurt: 768 };
const MARGIT_SPECIAL_SHEETS = {
  slide: { firstFrame: 0 },
  doubleJump: { firstFrame: 8 },
  projectile: { firstFrame: 20 }
};
const MONSTER_SPRITE_ALPHA_THRESHOLD = 32;
const MONSTER_SPRITE_CROP_PADDING = 4;
const DANGER_SHEET = { frameWidth: 256, frameHeight: 256, columns: 6, rows: 4, fps: 8 };
const COLLECTIBLE_SPRITE_FRAMES = [
  { x: 39, y: 48, width: 330, height: 368 },
  { x: 411, y: 77, width: 372, height: 336 },
  { x: 820, y: 91, width: 364, height: 313 },
  { x: 1238, y: 65, width: 247, height: 354 },
  { x: 116, y: 501, width: 397, height: 465 },
  { x: 610, y: 492, width: 355, height: 467 }
];
const COLLECTIBLE_SPRITE_PADDING = 5;
const COLLECTIBLE_DISPLAY_NAMES = [
  [
    'Birgittas Napoleonbakelse',
    'Gerds Gräddbakelse',
    'Maj-Britts Wienerlängd',
    'Gunillas Vaniljhjärta',
    'Margits Mazarin',
    'Sivs Sockerkaka',
    'Ingers Budapeststubbe'
  ],
  [
    'Karins Lasagne',
    'Viltfärsbiffar med Lingongrova',
    'Kåldolmar med Gräddsås',
    'Wallenbergare med Potatismos',
    'Flygande Jakob',
    'Kalops med Kokt Potatis',
    'Pannbiff med Lök',
    'Levergryta med Lingon'
  ],
  [
    'Bullens Kalops',
    'Gulasch à la Gudrun',
    'Ingas Köttfärssås',
    'Syltas Kalops',
    'Farmors Dillkött',
    'Husets Köttbullar',
    'Söndagsgrytan'
  ],
  [
    'Persikor i Sockerlag',
    'Päronhalvor Deluxe',
    'Mormors Äppelmos',
    'Inlagda Plommon',
    'Konserverad Fruktcocktail',
    'Mandarinklyftor i Lag',
    'Hjortron Extra Prima',
    'Inlagda Rödbetor'
  ],
  [
    'Gerds Vinglögg',
    'Märtas Sherry',
    'Gun-Britts Punsch',
    'Ingas Körsbärslikör',
    'Margits Finaste Portvin',
    'Birgittas Svartvinbärssaft',
    'Hemkokt Flädersaft'
  ],
  [
    'Kupongfyndet',
    'Veckohandlingen',
    'Pensionärsrabatten',
    'Tre för Två',
    'Sista Exemplaret',
    'Extraprispåsen',
    'Bra-att-ha-påsen'
  ]
];
const SCARED_VARIANT_COUNT = 6;
const SCARED_FRAME_COUNT = 8;
const SCARED_FRAME_SET_OFFSET = 2;
const MEGA_TRANSFORM_FRAMES = [];
const MEGA_IDLE_FRAMES = [];
const MEGA_WALK_FRAMES = [];
const MEGA_JOG_FRAMES = [];
const MEGA_RUN_FRAMES = [];
const MEGA_WALK_SHEET = { columns: 4, rows: 2, frameWidth: 288, frameHeight: 384 };
const MEGA_WALK_DISPLAY_SCALE = 0.58;
const MEGA_JOG_RUN_DISPLAY_SCALE = 0.8;
const MEGA_GAIT_MIN_COMPONENT_AREA = 200;
const MEGA_THROW_FRAMES = [];
const MEGA_THROW_SHEET = { columns: 5, rows: 3, width: 1024, height: 1024 };
const MEGA_THROW_FRAME_COUNTS = [5, 4, 5];
const MEGA_THROW_MIN_COMPONENT_AREA = 5000;
const MEGA_THROW_DISPLAY_SCALE = 0.57;
const MEGA_SEQUENCE_IMAGES = [];
const INTRO_SEQUENCE_IMAGES = [];
const BLOOD_SPLASH_FRAMES = [];
let introSequenceLoadPromise = null;
let END_IMAGE = null;
let FIRE_IMAGE = null;
let DANGER_SHEET_IMAGE = null;
let COLLECTIBLE_SHEET_IMAGE = null;
let BEER_POWERUP_IMAGE = null;
let CIGARETTE_PICKUP_IMAGE = null;
let dangerSpriteLoadPromise = null;
const ENEMY_WALK_ROWS = [0, 127, 257, 384, 507, 635, 768];
const ENEMY_JUMP_CENTERS = [127, 120, 104, 94, 80, 70];

export function buildCollectiblePresentations(levels) {
  const nameIndices = COLLECTIBLE_DISPLAY_NAMES.map(() => 0);
  let nextFrameIndex = 0;

  return levels.map(level => (level.gems ?? []).map(() => {
    let frameIndex = -1;
    for (let offset = 0; offset < COLLECTIBLE_DISPLAY_NAMES.length; offset++) {
      const candidate = (nextFrameIndex + offset) % COLLECTIBLE_DISPLAY_NAMES.length;
      if (nameIndices[candidate] < COLLECTIBLE_DISPLAY_NAMES[candidate].length) {
        frameIndex = candidate;
        break;
      }
    }
    if (frameIndex < 0) {
      throw new RangeError('Collectible name lists do not cover every placed collectible.');
    }

    const name = COLLECTIBLE_DISPLAY_NAMES[frameIndex][nameIndices[frameIndex]++];
    nextFrameIndex = (frameIndex + 1) % COLLECTIBLE_DISPLAY_NAMES.length;
    return { frameIndex, name };
  }));
}
export const DANGER_VARIANTS = Object.freeze({
  platform: 0,
  floor: 1,
  ceiling: 2,
  wall: 3
});

function loadSheet(image, filename, width = 1152, height = 768) {
  return new Promise((resolve, reject) => {
    image.onload = () => {
      if (image.naturalWidth !== width || image.naturalHeight !== height) {
        reject(new Error(`${filename} must be ${width} × ${height} pixels.`));
        return;
      }
      resolve();
    };
    image.onerror = () => reject(new Error(`Could not load ${filename}.`));
    image.src = new URL(`../Design/${filename}`, import.meta.url).href;
  });
}

function loadEnemyScaredFrame(variant, frame) {
  const filename = `enemy_scared_${String(variant).padStart(2, '0')}_` +
    `${String(frame).padStart(2, '0')}.webp`;
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth !== 220 || image.naturalHeight !== 180) {
        reject(new Error(`${filename} must be 220 × 180 pixels.`));
        return;
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error(`Could not load ${filename}.`));
    image.src = new URL(
      `../Design/scared/__Ladda ner enemy-scared-frames.zip__/frames/${filename}`,
      import.meta.url
    ).href;
  });
}

function loadEnemyScaredFrames() {
  const failedFrames = [];
  return Promise.all(Array.from({ length: SCARED_VARIANT_COUNT }, (_, index) =>
    Promise.all(Array.from({ length: SCARED_FRAME_COUNT }, (_, frame) =>
      loadEnemyScaredFrame(index + SCARED_FRAME_SET_OFFSET, frame + 1)
        .catch(error => {
          failedFrames.push(error.message);
          return null;
        })
    ))
  )).then(frames => {
    if (failedFrames.length > 0) {
      console.warn(
        `${failedFrames.length} scared enemy sprite frame(s) failed to load; using regular enemy sprites as fallback.`,
        failedFrames
      );
    }
    return frames;
  });
}

function loadMonsterFrame(filename, width = null, height = null) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if ((width !== null && image.naturalWidth !== width) ||
          (height !== null && image.naturalHeight !== height)) {
        reject(new Error(`${filename} must be ${width} × ${height} pixels.`));
        return;
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error(`Could not load ${filename}.`));
    image.src = new URL(`../Design/mega-margit/${filename}`, import.meta.url).href;
  });
}

function loadDesignImage(filename, width = null, height = null) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if ((width !== null && image.naturalWidth !== width) ||
          (height !== null && image.naturalHeight !== height)) {
        reject(new Error(`${filename} must be ${width} × ${height} pixels.`));
        return;
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error(`Could not load ${filename}.`));
    image.src = new URL(`../Design/${filename}`, import.meta.url).href;
  });
}

export function loadDangerSprites() {
  if (dangerSpriteLoadPromise) return dangerSpriteLoadPromise;
  dangerSpriteLoadPromise = loadDesignImage('dangers-spritesheet.webp',
    DANGER_SHEET.frameWidth * DANGER_SHEET.columns,
    DANGER_SHEET.frameHeight * DANGER_SHEET.rows)
    .then(image => {
      DANGER_SHEET_IMAGE = image;
    })
    .catch(error => {
      dangerSpriteLoadPromise = null;
      throw error;
    });
  return dangerSpriteLoadPromise;
}

function loadBloodSplashFrame(index) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth !== 188 || image.naturalHeight !== 179) {
        reject(new Error(`Blood splash frame ${index} must be 188 × 179 pixels.`));
        return;
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error(`Could not load blood splash frame ${index}.`));
    image.src = new URL(
      `../Design/blood-splash/blood-splash-${String(index).padStart(2, '0')}.webp`,
      import.meta.url
    ).href;
  });
}

function removeWhiteBackground(context, width, height) {
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let queueEnd = 0;
  let queueStart = 0;
  const enqueueIfBackground = index => {
    if (visited[index]) return;
    const offset = index * 4;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    if (data[offset + 3] <= MONSTER_SPRITE_ALPHA_THRESHOLD ||
        red < 238 || green < 238 || blue < 238 ||
        Math.max(red, green, blue) - Math.min(red, green, blue) > 16) return;
    visited[index] = 1;
    queue[queueEnd++] = index;
  };

  for (let x = 0; x < width; x++) {
    enqueueIfBackground(x);
    enqueueIfBackground((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    enqueueIfBackground(y * width);
    enqueueIfBackground(y * width + width - 1);
  }

  while (queueStart < queueEnd) {
    const index = queue[queueStart++];
    data[index * 4 + 3] = 0;
    const x = index % width;
    const y = Math.floor(index / width);
    if (x > 0) enqueueIfBackground(index - 1);
    if (x + 1 < width) enqueueIfBackground(index + 1);
    if (y > 0) enqueueIfBackground(index - width);
    if (y + 1 < height) enqueueIfBackground(index + width);
  }
  context.putImageData(image, 0, 0);
}

function removeSmallSpriteComponents(image, width, height, minimumArea) {
  const { data } = image;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  for (let start = 0; start < visited.length; start++) {
    if (visited[start] || data[start * 4 + 3] <= MONSTER_SPRITE_ALPHA_THRESHOLD) continue;
    let queueStart = 0;
    let queueEnd = 1;
    queue[0] = start;
    visited[start] = 1;
    while (queueStart < queueEnd) {
      const index = queue[queueStart++];
      const x = index % width;
      const add = neighbor => {
        if (neighbor < 0 || neighbor >= visited.length || visited[neighbor] ||
            data[neighbor * 4 + 3] <= MONSTER_SPRITE_ALPHA_THRESHOLD) return;
        visited[neighbor] = 1;
        queue[queueEnd++] = neighbor;
      };
      if (x > 0) add(index - 1);
      if (x + 1 < width) add(index + 1);
      add(index - width);
      add(index + width);
    }
    if (queueEnd < minimumArea) {
      for (let i = 0; i < queueEnd; i++) data[queue[i] * 4 + 3] = 0;
    }
  }
}

function createMonsterFrame(
  image, filename, sourceRect = null, displayScale = 1, whiteBackground = false,
  minimumComponentArea = 0
) {
  const sourceX = sourceRect?.x ?? 0;
  const sourceY = sourceRect?.y ?? 0;
  const sourceWidth = sourceRect?.width ?? image.naturalWidth;
  const sourceHeight = sourceRect?.height ?? image.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = sourceWidth;
  canvas.height = sourceHeight;
  const source = canvas.getContext('2d', { willReadFrequently: true });
  if (!source) throw new Error(`Could not inspect ${filename}.`);
  source.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight,
    0, 0, sourceWidth, sourceHeight);
  if (whiteBackground) removeWhiteBackground(source, canvas.width, canvas.height);
  const sourcePixels = source.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width;
  let top = canvas.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const alpha = sourcePixels.data[(y * canvas.width + x) * 4 + 3];
      if (alpha <= MONSTER_SPRITE_ALPHA_THRESHOLD) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) throw new Error(`${filename} is empty.`);

  const cropLeft = Math.max(0, left - MONSTER_SPRITE_CROP_PADDING);
  const cropTop = Math.max(0, top - MONSTER_SPRITE_CROP_PADDING);
  const cropRight = Math.min(canvas.width, right + 1 + MONSTER_SPRITE_CROP_PADDING);
  const cropBottom = Math.min(canvas.height, bottom + 1 + MONSTER_SPRITE_CROP_PADDING);
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = cropRight - cropLeft;
  frameCanvas.height = cropBottom - cropTop;
  const frameContext = frameCanvas.getContext('2d', { willReadFrequently: true });
  if (!frameContext) throw new Error(`Could not prepare ${filename}.`);
  frameContext.drawImage(canvas, cropLeft, cropTop,
    frameCanvas.width, frameCanvas.height, 0, 0, frameCanvas.width, frameCanvas.height);
  const framePixels = frameContext.getImageData(0, 0, frameCanvas.width, frameCanvas.height);
  for (let i = 3; i < framePixels.data.length; i += 4) {
    if (framePixels.data[i] <= MONSTER_SPRITE_ALPHA_THRESHOLD) framePixels.data[i] = 0;
  }
  if (minimumComponentArea > 0) {
    removeSmallSpriteComponents(
      framePixels, frameCanvas.width, frameCanvas.height, minimumComponentArea
    );
  }
  frameContext.putImageData(framePixels, 0, 0);
  return {
    image: frameCanvas,
    x: cropLeft,
    y: cropTop,
    width: frameCanvas.width,
    height: frameCanvas.height,
    contentBottom: bottom + 1,
    sourceWidth,
    sourceHeight,
    displayScale
  };
}

function createMegaThrowFrames(image) {
  // The poses cross the sheet's nominal grid boundaries, so isolate each connected figure.
  const { width, height } = MEGA_THROW_SHEET;
  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const context = sheet.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not inspect the Mega-Margit throw sheet.');
  context.drawImage(image, 0, 0);
  removeWhiteBackground(context, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  const labels = new Int32Array(width * height);
  const queue = new Int32Array(width * height);
  const components = [];
  let nextComponentId = 1;

  for (let start = 0; start < labels.length; start++) {
    if (labels[start] || pixels.data[start * 4 + 3] <= MONSTER_SPRITE_ALPHA_THRESHOLD) continue;
    let queueStart = 0;
    let queueEnd = 1;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    const componentId = nextComponentId++;
    queue[0] = start;
    labels[start] = componentId;
    while (queueStart < queueEnd) {
      const index = queue[queueStart++];
      const x = index % width;
      const y = Math.floor(index / width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      for (const neighbor of [
        x > 0 ? index - 1 : -1,
        x + 1 < width ? index + 1 : -1,
        y > 0 ? index - width : -1,
        y + 1 < height ? index + width : -1
      ]) {
        if (neighbor < 0 || labels[neighbor] ||
            pixels.data[neighbor * 4 + 3] <= MONSTER_SPRITE_ALPHA_THRESHOLD) continue;
        labels[neighbor] = componentId;
        queue[queueEnd++] = neighbor;
      }
    }
    if (queueEnd >= MEGA_THROW_MIN_COMPONENT_AREA) {
      components.push({
        id: componentId,
        area: queueEnd,
        x: minX,
        y: minY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
        row: Math.floor(((minY + maxY) / 2) / (height / MEGA_THROW_SHEET.rows))
      });
    }
  }

  const rows = Array.from({ length: MEGA_THROW_SHEET.rows }, () => []);
  for (const component of components) {
    if (!rows[component.row]) continue;
    rows[component.row].push(component);
  }
  if (rows.some((row, index) => row.length !== MEGA_THROW_FRAME_COUNTS[index])) {
    throw new Error(
      `The Mega-Margit throw sheet must contain ${MEGA_THROW_FRAME_COUNTS.join('/')} isolated poses by row.`
    );
  }

  const sourceWidth = Math.ceil(width / MEGA_THROW_SHEET.columns);
  const sourceHeight = Math.ceil(height / MEGA_THROW_SHEET.rows);
  return rows.flatMap(row => row.sort((a, b) => a.x - b.x))
    .map((component, frameIndex) => {
      const cropLeft = Math.max(0, component.x - MONSTER_SPRITE_CROP_PADDING);
      const cropTop = Math.max(0, component.y - MONSTER_SPRITE_CROP_PADDING);
      const cropRight = Math.min(width,
        component.x + component.width + MONSTER_SPRITE_CROP_PADDING);
      const cropBottom = Math.min(height,
        component.y + component.height + MONSTER_SPRITE_CROP_PADDING);
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = cropRight - cropLeft;
      frameCanvas.height = cropBottom - cropTop;
      const frameContext = frameCanvas.getContext('2d');
      if (!frameContext) {
        throw new Error(`Could not prepare Mega-Margit throw frame ${frameIndex + 1}.`);
      }
      const framePixels = frameContext.createImageData(frameCanvas.width, frameCanvas.height);
      for (let y = cropTop; y < cropBottom; y++) {
        for (let x = cropLeft; x < cropRight; x++) {
          const sheetIndex = y * width + x;
          if (labels[sheetIndex] !== component.id) continue;
          const sourceOffset = sheetIndex * 4;
          const frameOffset =
            ((y - cropTop) * frameCanvas.width + x - cropLeft) * 4;
          framePixels.data[frameOffset] = pixels.data[sourceOffset];
          framePixels.data[frameOffset + 1] = pixels.data[sourceOffset + 1];
          framePixels.data[frameOffset + 2] = pixels.data[sourceOffset + 2];
          framePixels.data[frameOffset + 3] = pixels.data[sourceOffset + 3];
        }
      }
      frameContext.putImageData(framePixels, 0, 0);
      return {
        image: frameCanvas,
        x: Math.floor((sourceWidth - frameCanvas.width) / 2),
        y: sourceHeight - frameCanvas.height,
        width: frameCanvas.width,
        height: frameCanvas.height,
        contentBottom: sourceHeight,
        sourceWidth,
        sourceHeight,
        displayScale: MEGA_THROW_DISPLAY_SCALE
      };
    });
}

export function loadIntroSequenceImages() {
  if (introSequenceLoadPromise) return introSequenceLoadPromise;
  introSequenceLoadPromise = Promise.all(Array.from({ length: 11 }, (_, index) =>
    loadDesignImage(`Seq1/seq1-pic${index + 1}.webp`, 1536, 1024)
  )).then(images => {
    INTRO_SEQUENCE_IMAGES.splice(0, INTRO_SEQUENCE_IMAGES.length, ...images);
  }).catch(error => {
    introSequenceLoadPromise = null;
    throw error;
  });
  return introSequenceLoadPromise;
}

export function loadCharacterSprites() {
  return Promise.all([
    loadSheet(margitSheet, 'Margit-spritesheet.webp', 1536, 1024),
    loadSheet(margitRunSheet, 'Margit-run-spritesheet.webp'),
    loadSheet(margitSpecialSheet, 'margit-2nd-sprite.webp', 1536, 1024),
    loadSheet(enemyWalkSheet, 'Enemy-walk-spritesheet.webp'),
    loadSheet(enemyJumpSheet, 'Enemy-jump-spritesheet.webp'),
    Promise.all(Array.from({ length: 8 }, (_, index) =>
      loadMonsterFrame(`idle/idle_${String(index + 1).padStart(2, '0')}.webp`, 192, 512))),
    loadMonsterFrame('walk-spritesheet.webp',
      MEGA_WALK_SHEET.columns * MEGA_WALK_SHEET.frameWidth,
      MEGA_WALK_SHEET.rows * MEGA_WALK_SHEET.frameHeight),
    Promise.all(Array.from({ length: 8 }, (_, index) =>
      loadMonsterFrame(`jog/jog_${String(index + 1).padStart(2, '0')}.webp`))),
    Promise.all(Array.from({ length: 8 }, (_, index) =>
      loadMonsterFrame(`run/run_${String(index + 1).padStart(2, '0')}.webp`))),
    loadMonsterFrame('throw.webp', MEGA_THROW_SHEET.width, MEGA_THROW_SHEET.height),
    Promise.all(Array.from({ length: 16 }, (_, index) =>
      loadMonsterFrame(`transform/transform_${String(index + 1).padStart(2, '0')}.webp`,
        index === 15 ? 380 : 384, 256))),
    Promise.all(Array.from({ length: 6 }, (_, index) =>
      loadDesignImage(`Seq2/seq2-pic${index + 1}.webp`, 1536, 1024))),
    loadDesignImage('end.webp', 1536, 1024),
    loadDesignImage(
      'Pixel fire asset pack v1.2/Pixel fire asset pack v1.2/Pixel Fire Asset Pack Colored/' +
      'fire asset yellow/Group 4 - 1/Group 4 - 1.gif'
    ),
    loadEnemyScaredFrames(),
    ...Array.from({ length: 6 }, (_, index) => loadBloodSplashFrame(index)),
    loadDangerSprites(),
    loadDesignImage('collectables.webp', 1536, 1024),
    loadDesignImage('beer.webp'),
    loadDesignImage('cigg.webp')
  ]).then((loaded) => {
    MEGA_IDLE_FRAMES.splice(0, MEGA_IDLE_FRAMES.length,
      ...loaded[5].map((image, index) =>
        createMonsterFrame(image, `idle_${String(index + 1).padStart(2, '0')}.webp`)));
    MEGA_WALK_FRAMES.splice(0, MEGA_WALK_FRAMES.length,
      ...Array.from({ length: MEGA_WALK_SHEET.columns * MEGA_WALK_SHEET.rows },
        (_, index) => createMonsterFrame(loaded[6],
          `walk_${String(index + 1).padStart(2, '0')}.webp`, {
            x: (index % MEGA_WALK_SHEET.columns) * MEGA_WALK_SHEET.frameWidth,
            y: Math.floor(index / MEGA_WALK_SHEET.columns) * MEGA_WALK_SHEET.frameHeight,
            width: MEGA_WALK_SHEET.frameWidth,
            height: MEGA_WALK_SHEET.frameHeight
          }, MEGA_WALK_DISPLAY_SCALE)));
    MEGA_JOG_FRAMES.splice(0, MEGA_JOG_FRAMES.length,
      ...loaded[7].map((image, index) =>
        createMonsterFrame(image, `jog_${String(index + 1).padStart(2, '0')}.webp`,
          null, MEGA_JOG_RUN_DISPLAY_SCALE, false, MEGA_GAIT_MIN_COMPONENT_AREA)));
    MEGA_RUN_FRAMES.splice(0, MEGA_RUN_FRAMES.length,
      ...loaded[8].map((image, index) =>
        createMonsterFrame(image, `run_${String(index + 1).padStart(2, '0')}.webp`,
          null, MEGA_JOG_RUN_DISPLAY_SCALE, false, MEGA_GAIT_MIN_COMPONENT_AREA)));
    MEGA_THROW_FRAMES.splice(0, MEGA_THROW_FRAMES.length,
      ...createMegaThrowFrames(loaded[9]));
    MEGA_TRANSFORM_FRAMES.splice(0, MEGA_TRANSFORM_FRAMES.length,
      ...loaded[10].map((image, index) =>
        createMonsterFrame(image, `transform_${String(index + 1).padStart(2, '0')}.webp`)));
    MEGA_SEQUENCE_IMAGES.splice(0, MEGA_SEQUENCE_IMAGES.length, ...loaded[11]);
    END_IMAGE = loaded[12];
    FIRE_IMAGE = loaded[13];
    ENEMY_SCARED_FRAMES.splice(0, ENEMY_SCARED_FRAMES.length, ...loaded[14]);
    BLOOD_SPLASH_FRAMES.splice(0, BLOOD_SPLASH_FRAMES.length, ...loaded.slice(15, 21));
    COLLECTIBLE_SHEET_IMAGE = loaded[22];
    BEER_POWERUP_IMAGE = loaded[23];
    CIGARETTE_PICKUP_IMAGE = loaded[24];
  });
}

export function drawEnemyScared(ctx, x, y, w, h, frame, facingLeft, appearance) {
  const variant = Math.max(0, Math.min(
    ENEMY_SCARED_FRAMES.length - 1, Math.trunc(appearance) || 0
  ));
  const frameIndex = (facingLeft ? 0 : 4) + (Math.abs(Math.trunc(frame)) % 4);
  const image = ENEMY_SCARED_FRAMES[variant]?.[frameIndex];
  if (!image) {
    drawEnemyGround(ctx, x, y, w, h, frame, facingLeft, variant);
    return;
  }
  const drawHeight = h * 1.35;
  const drawWidth = drawHeight * image.naturalWidth / image.naturalHeight;
  ctx.drawImage(
    image,
    x + (w - drawWidth) / 2, y + h - drawHeight, drawWidth, drawHeight
  );
}

export function drawBloodSplash(ctx, x, y, elapsed) {
  const frame = BLOOD_SPLASH_FRAMES[Math.floor(elapsed * 18)];
  if (!frame) return;
  const scale = 0.42;
  ctx.drawImage(frame, x - 75 * scale, y - 76 * scale,
    frame.naturalWidth * scale, frame.naturalHeight * scale);
}

export function drawMegaSequenceImage(ctx, frame, zoom = 1, alpha = 1) {
  const image = MEGA_SEQUENCE_IMAGES[frame];
  if (!image) throw new Error('Mega-Margit sequence images must load before drawing.');
  drawFullscreenImage(ctx, image, zoom, alpha);
}

export function drawIntroSequenceImage(ctx, frame, zoom = 1, alpha = 1) {
  const image = INTRO_SEQUENCE_IMAGES[frame];
  if (!image) throw new Error('The intro sequence images must load before drawing.');
  drawFullscreenImage(ctx, image, zoom, alpha);
}

export function drawEndImage(ctx, alpha = 1) {
  if (!END_IMAGE) throw new Error('The ending image must load before drawing.');
  drawFullscreenImage(ctx, END_IMAGE, 1, alpha);
}

export function drawFireEffect(ctx, x, y, scale = 1) {
  if (!FIRE_IMAGE) throw new Error('The fire animation must load before drawing.');
  const height = TILE_SIZE * 1.6 * scale;
  const width = height * FIRE_IMAGE.naturalWidth / FIRE_IMAGE.naturalHeight;
  ctx.drawImage(FIRE_IMAGE, x - width / 2, y - height, width, height);
}

function drawFullscreenImage(ctx, image, zoom, alpha) {
  const scale = Math.max(CANVAS_W / image.naturalWidth, CANVAS_H / image.naturalHeight) * zoom;
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, (CANVAS_W - width) / 2, (CANVAS_H - height) / 2, width, height);
  ctx.restore();
}

export function megaTransformGrowth(frame) {
  if (frame < 4) return 1;
  if (frame <= 8) return 1.1 + (frame - 4) / 4 * 0.9;
  return Math.min(3, 2 + (frame - 8) / 7);
}

const PIXEL_COLOURS = {
  '.': -1, a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7,
  h: 8, i: 9, j: 10, k: 11, l: 12, m: 13, n: 14, o: 15
};

function pixelArt(rows) {
  const width = rows[0].length;
  if (rows.some(row => row.length !== width)) throw new TypeError('Pixel-art rows must have equal widths.');
  return rows.map(row => [...row].map(pixel => {
    if (!(pixel in PIXEL_COLOURS)) throw new TypeError(`Unknown pixel-art colour: ${pixel}`);
    return PIXEL_COLOURS[pixel];
  }));
}

const DETAIL = {
  outline: '#34262C',
  hairShadow: '#625762',
  hair: '#A49AA2',
  hairLight: '#D5C9CA',
  hairBright: '#F3E4DD',
  skinShadow: '#A35C49',
  skin: '#D88968',
  skinLight: '#F0A27F',
  robeShadow: '#8E3B54',
  robeDark: '#AD4D68',
  robe: '#D76582',
  robeLight: '#F08AA0',
  robeBright: '#F8B3B7',
  patch: '#77704C',
  cream: '#F1DFC6',
  gold: '#E7B45A',
  slipper: '#625056',
  slipperLight: '#B9A5A1'
};

const BEER_CAN = pixelArt([
  '.jjjjjj.',
  '.jggggj.',
  '.jgnngj.',
  '.jggggj.',
  '.jggggj.',
  '.jgnngj.',
  '.jggggj.',
  '.jjjjjj.'
]);

const STORE_TILES = {
  floor: pixelArt(['dddddddd', 'd.d.d.d.', 'dddddddd', '.d.d.d.d', 'dddddddd', 'd.d.d.d.', 'dddddddd', '.d.d.d.d']),
  shelf: pixelArt(['aaaaaaaa', 'bbbbbbbb', '........', '........', 'aaaaaaaa', 'bbbbbbbb', '........', '........']),
  crate: pixelArt(['bbbbbbbb', 'bccccccb', 'bcbbcccb', 'bcbcc bcb'.replace(/ /g, ''), 'bcbbcccb', 'bccccccb', 'bbbbbbbb', 'aaaaaaaa']),
  checkout: pixelArt(['.kkkkkk.', '.kggggk.', '.kgnngk.', '.kggggk.', '.kkkkkk.', '..k..k..', '..k..k..', 'hhhhhhhh']),
  beer: BEER_CAN,
  cart: pixelArt(['........', '.bbbbbb.', '.bggggb.', '.bggggb.', '.bbbbbb.', '..a..a..', '.a....a.', '.a....a.']),
  package: pixelArt(['..bbbb..', '.bggggb.', 'bggggggb', 'bggkkggb', 'bggkkggb', 'bggggggb', '.bggggb.', '..bbbb..']),
  catfood: pixelArt(['..jjjj..', '.jggggj.', '.jgnngj.', '.jggggj.', '.jggggj.', '.jggggj.', '.jggggj.', '..jjjj..']),
  yarn: pixelArt(['...nn...', '..nmmn..', '.nmmmmn.', 'nmmmnnmn', 'nmmmmmmn', '.nmmmmn.', '..nmmn..', '...nn...']),
  mouse: pixelArt(['..nn....', '.nmnn...', 'nmmmnn..', 'nmmmmmn.', 'nmmmmmn.', '.nmmmmn.', '..nnnn..', '...nn...'])
};

export const COLLECTIBLES = {
  'cat-food': { name: 'Cat food tin', value: 100, sprite: pixelArt(['..jjjj..', '.jggggj.', 'jggkkggj', 'jggkkggj', 'jggggggj', 'jggggggj', '.jggggj.', '..jjjj..']) },
  'open-cat-food': { name: 'Opened cat food', value: 100, sprite: pixelArt(['..jjjj..', '.j....j.', 'j......j', 'jggkkggj', 'jggggggj', 'jggggggj', '.jggggj.', '..jjjj..']) },
  yarn: { name: 'Ball of yarn', value: 100, sprite: STORE_TILES.yarn },
  catnip: { name: 'Catnip', value: 200, sprite: pixelArt(['...ll...', '..lmml..', '.llmmll.', '..mmmm..', '..mmmm..', '.nnnnnn.', '.nnnnnn.', '...nn...']) },
  'cat-pillow': { name: 'Little cat pillow', value: 100, sprite: pixelArt(['.jjjjjj.', 'jggggggj', 'jggnnngj', 'jggggggj', 'jggggggj', 'jggggggj', 'jggggggj', '.jjjjjj.']) },
  'porcelain-cat': { name: 'Porcelain cat', value: 200, sprite: pixelArt(['...nn...', '..nmmn..', '.nmmmn..', '.nmnmn..', '.nnnnnn.', '..n..n..', '.nn..nn.', '........']) },
  'cat-photo': { name: 'Framed cat photo', value: 200, sprite: pixelArt(['jjjjjjjj', 'jggggggj', 'jgnnnggj', 'jgnnnngj', 'jggggggj', 'jggggggj', 'jggggggj', 'jjjjjjjj']) },
  'big-cat-photo': { name: 'Giant framed cat photo', value: 500, sprite: pixelArt(['jjjjjjjj', 'jggggggj', 'jgnnnngj', 'jgnnngnj', 'jgnnnngj', 'jggggggj', 'jggggggj', 'jjjjjjjj']) },
  'cat-mug': { name: 'Cat-patterned mug', value: 100, sprite: pixelArt(['.jjjjj..', '.jggggj.', '.jgnngj.', '.jggggj.', '.jggggj.', '.jggggjj', '..jjjj..', '........']) },
  'cat-ears': { name: 'Cat ear headband', value: 100, sprite: pixelArt(['.n....n.', 'nn....nn', '.nn..nn.', '..nnnn..', '..n..n..', '..n..n..', '........', '........']) },
  slipper: { name: 'Leopard-print slipper', value: 200, sprite: pixelArt(['........', '........', '.jjjjjj.', 'jggggggg', 'jgkgkgkg', 'jggggggg', '.jjjjjjj', '........']) },
  coupon: { name: 'Half-broken coupon', value: 100, sprite: pixelArt(['jjjjjjjj', 'jggggggj', 'jggkkggj', 'jggggggj', 'jggkkggj', 'jggggggj', 'jggggggj', 'jjjjjjjj']) },
  'bag-bags': { name: 'Bag of plastic bags', value: 200, sprite: pixelArt(['...nn...', '..nmmn..', '.nmmmmn.', '.nmnmmn.', '.nmmmmn.', '..nmmn..', '..n..n..', '..n..n..']) },
  litter: { name: 'Small bag of cat litter', value: 100, sprite: pixelArt(['..jjjj..', '.jggggj.', 'jggggggj', 'jggkkggj', 'jggggggj', 'jggggggj', '.jggggj.', '..jjjj..']) },
  'cat-gift': { name: 'Christmas gift for the cat', value: 200, sprite: pixelArt(['...nn...', '.nnnnnn.', 'nnnllnnn', '.nnnnnn.', '.jjjjjj.', '.jjlljj.', '.jjlljj.', '.jjjjjj.']) },
  'toy-mouse': { name: 'Toy mouse', value: 100, sprite: STORE_TILES.mouse }
};

function drawPackage(ctx, x, y, w, h, body, label) {
  ctx.fillStyle = DETAIL.outline;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = body;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,244,215,0.52)';
  ctx.fillRect(x + 1, y + 1, Math.max(1, w * 0.18), h - 2);
  ctx.fillStyle = 'rgba(30,24,28,0.28)';
  ctx.fillRect(x + w - Math.max(1, w * 0.2), y + 1, Math.max(1, w * 0.2), h - 2);
  ctx.fillStyle = label;
  ctx.fillRect(x + 2, y + Math.floor(h * 0.42), w - 4, Math.max(2, Math.floor(h * 0.3)));
  ctx.fillStyle = DETAIL.outline;
  ctx.fillRect(x + 3, y + Math.floor(h * 0.49), Math.max(2, w - 7), 1);
}

export function drawStoreBackground(ctx, cameraX, theme = {}, time = 0) {
  const wall = PALETTE[theme.wall ?? 2];
  const ceiling = PALETTE[theme.ceiling ?? 7];
  const shelf = PALETTE[theme.shelf ?? 8];
  const accent = PALETTE[theme.accent ?? 10];
  const sign = PALETTE[theme.sign ?? 11];
  const offset = Math.round(cameraX * 0.18);

  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = ceiling;
  ctx.fillRect(0, 0, CANVAS_W, 58);
  ctx.fillStyle = PALETTE[theme.floor ?? 9];
  ctx.fillRect(0, 290, CANVAS_W, CANVAS_H - 290);
  ctx.fillStyle = 'rgba(35,25,24,0.14)';
  for (let x = -((offset % 32) + 32); x < CANVAS_W + 32; x += 32) {
    ctx.fillRect(x, 291, 1, CANVAS_H - 291);
    ctx.fillRect(x + 16, 316, 8, 1);
    ctx.fillRect(x + 5, 358, 12, 1);
  }
  ctx.fillStyle = 'rgba(255,235,192,0.13)';
  for (let x = -((offset % 64) + 64); x < CANVAS_W + 64; x += 64) {
    ctx.fillRect(x + 6, 304, 9, 2);
    ctx.fillRect(x + 34, 340, 5, 2);
    ctx.fillRect(x + 20, 382, 12, 2);
  }
  ctx.fillStyle = PALETTE[theme.shelf ?? 8];
  ctx.fillRect(0, 56, CANVAS_W, 8);

  for (let x = -((offset % 170) + 170); x < CANVAS_W + 170; x += 170) {
    ctx.fillStyle = DETAIL.outline;
    ctx.fillRect(x + 22, 76, 122, 192);
    ctx.fillStyle = PALETTE[1];
    ctx.fillRect(x + 26, 80, 114, 184);
    ctx.fillStyle = shelf;
    ctx.fillRect(x + 32, 86, 102, 170);
    ctx.fillStyle = PALETTE[3];
    ctx.fillRect(x + 25, 82, 3, 180);
    ctx.fillRect(x + 138, 82, 3, 180);
    for (let y = 101; y < 246; y += 38) {
      ctx.fillStyle = DETAIL.outline;
      ctx.fillRect(x + 29, y + 2, 108, 5);
      ctx.fillStyle = PALETTE[theme.accent ?? 10];
      ctx.fillRect(x + 29, y, 108, 4);
      ctx.fillStyle = 'rgba(255,245,219,0.38)';
      ctx.fillRect(x + 29, y, 108, 1);
      for (let item = 0; item < 6; item++) {
        const colour = PALETTE[(theme.variety + item * 3 + Math.floor(y / 38)) % 5 + 9];
        const productX = x + 34 + item * 16;
        const productY = y - 15 + (item % 2);
        drawPackage(ctx, productX, productY, 10, 13, colour, PALETTE[theme.holiday ?? 11]);
      }
    }

    ctx.fillStyle = DETAIL.outline;
    ctx.fillRect(x + 16, 63, 134, 27);
    ctx.fillStyle = sign;
    ctx.fillRect(x + 18, 65, 130, 23);
    ctx.fillStyle = 'rgba(255,245,219,0.35)';
    ctx.fillRect(x + 20, 67, 126, 2);
    ctx.fillStyle = DETAIL.outline;
    ctx.fillRect(x + 24, 84, 3, 2);
    ctx.fillRect(x + 140, 84, 3, 2);
    ctx.fillStyle = PALETTE[7];
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(theme.signText ?? 'SALE', x + 83, 80, 124);
  }

  for (let x = -((offset % 210) + 210); x < CANVAS_W + 210; x += 210) {
    ctx.fillStyle = DETAIL.outline;
    ctx.fillRect(x + 18, 18, 122, 11);
    ctx.fillStyle = PALETTE[3];
    ctx.fillRect(x + 20, 20, 118, 7);
    ctx.fillStyle = Math.sin(time * 5 + x) > 0.97 ? PALETTE[5] : PALETTE[7];
    ctx.fillRect(x + 23, 22, 112, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillRect(x + 24, 22, 108, 1);
    ctx.fillStyle = PALETTE[2];
    ctx.fillRect(x + 3, 39, 155, 5);
    ctx.fillStyle = PALETTE[4];
    ctx.fillRect(x + 10, 40, 142, 1);
  }

  ctx.fillStyle = PALETTE[theme.holiday ?? 11];
  for (let x = -((offset % 32) + 32); x < CANVAS_W + 32; x += 32) {
    const y = 57 + Math.round(Math.sin((x + offset) / 42) * 5);
    ctx.fillRect(x, y, 4, 4);
    ctx.fillStyle = PALETTE[theme.sign ?? 10];
    ctx.fillRect(x + 5, y + 3, 3, 3);
    ctx.fillStyle = PALETTE[theme.holiday ?? 11];
  }

  ctx.textAlign = 'left';
}

export function drawStoreFixtures(ctx, minCol, maxCol, theme = {}, time = 0) {
  const first = Math.floor(minCol / 18) * 18;
  ctx.save();
  ctx.translate(0, 96);
  for (let col = first; col <= maxCol; col += 18) {
    const x = col * TILE_SIZE;
    ctx.fillStyle = DETAIL.outline;
    ctx.fillRect(x + 6, 116, 170, 116);
    ctx.fillStyle = PALETTE[theme.shelf ?? 8];
    ctx.fillRect(x + 9, 119, 164, 110);
    ctx.fillStyle = PALETTE[2];
    ctx.fillRect(x + 13, 123, 156, 102);
    ctx.fillStyle = PALETTE[3];
    ctx.fillRect(x + 15, 125, 3, 96);
    ctx.fillRect(x + 164, 125, 3, 96);
    for (let row = 0; row < 3; row++) {
      const y = 130 + row * 29;
      ctx.fillStyle = DETAIL.outline;
      ctx.fillRect(x + 12, y + 23, 160, 5);
      ctx.fillStyle = PALETTE[theme.accent ?? 10];
      ctx.fillRect(x + 12, y + 22, 158, 4);
      ctx.fillStyle = 'rgba(255,244,215,0.42)';
      ctx.fillRect(x + 12, y + 22, 158, 1);
      for (let item = 0; item < 7; item++) {
        const colour = (theme.variety + row + item * 2) % 6 + 9;
        const productHeight = item % 3 === 0 ? 18 : 15;
        const productY = y + 22 - productHeight - (item % 2);
        drawPackage(
          ctx,
          x + 18 + item * 21,
          productY,
          13,
          productHeight,
          PALETTE[colour],
          PALETTE[item % 2 ? theme.holiday ?? 11 : theme.sign ?? 10]
        );
        ctx.fillStyle = PALETTE[7];
        ctx.fillRect(x + 21 + item * 21, productY + productHeight - 3, 2, 1);
      }
    }
    ctx.fillStyle = DETAIL.outline;
    ctx.fillRect(x + 25, 100, 130, 21);
    ctx.fillStyle = PALETTE[theme.sign ?? 10];
    ctx.fillRect(x + 27, 102, 126, 17);
    ctx.fillStyle = 'rgba(255,245,219,0.4)';
    ctx.fillRect(x + 29, 104, 122, 2);
    ctx.fillStyle = PALETTE[7];
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(theme.shortSign ?? 'MARKET', x + 90, 114, 118);

    if (theme.variety === 1 || theme.variety === 3) {
      ctx.fillStyle = DETAIL.outline;
      ctx.fillRect(x + 180, 140, 42, 94);
      ctx.fillStyle = PALETTE[theme.cold ?? 4];
      ctx.fillRect(x + 182, 142, 38, 90);
      ctx.fillStyle = PALETTE[5];
      ctx.fillRect(x + 187, 148, 28, 72);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(x + 190, 151, 3, 65);
      ctx.fillStyle = DETAIL.outline;
      ctx.fillRect(x + 184, 164, 34, 2);
      ctx.fillRect(x + 184, 187, 34, 2);
      ctx.fillStyle = PALETTE[theme.accent ?? 10];
      ctx.fillRect(x + 182, 137, 38, 5);
      ctx.fillStyle = PALETTE[7];
      ctx.fillRect(x + 211, 176, 3, 6);
    }

    if (col % 36 === 0) {
      const sparkle = Math.sin(time * 3 + col) > 0 ? 11 : 10;
      ctx.fillStyle = PALETTE[theme.holiday ?? sparkle];
      ctx.fillRect(x + 4, 84 + Math.round(Math.sin(time * 2 + col) * 2), 8, 8);
      ctx.fillStyle = PALETTE[theme.sign ?? 10];
      ctx.fillRect(x + 2, 91, 12, 2);

      ctx.fillStyle = PALETTE[9];
      ctx.fillRect(x + 187, 172, 44, 6);
      ctx.fillRect(x + 194, 178, 4, 5);
      ctx.fillRect(x + 220, 178, 4, 5);
      ctx.fillStyle = PALETTE[7];
      ctx.fillRect(x + 192, 174, 34, 1);
      ctx.fillStyle = PALETTE[theme.accent ?? 10];
      ctx.fillRect(x + 194, 150, 30, 22);
      ctx.fillStyle = PALETTE[theme.shelf ?? 8];
      ctx.fillRect(x + 197, 154, 24, 15);
      ctx.fillStyle = PALETTE[theme.sign ?? 10];
      ctx.fillRect(x + 200, 156, 18, 3);
      ctx.fillStyle = PALETTE[7];
      ctx.fillRect(x + 201, 161, 12, 2);
    }

    if (theme.variety === 0 && col === 0) {
      ctx.fillStyle = PALETTE[4];
      ctx.fillRect(x + 2, 128, 42, 126);
      ctx.fillStyle = PALETTE[7];
      ctx.fillRect(x + 5, 132, 17, 119);
      ctx.fillRect(x + 24, 132, 17, 119);
      ctx.fillStyle = PALETTE[theme.holiday ?? 11];
      ctx.fillRect(x + 17, 151, 14, 14);
    }
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

// ---------------------------------------------------------------------------
// Low-level pixel-matrix renderer
// ---------------------------------------------------------------------------

/**
 * Draws a pixel matrix scaled to fit a given rectangle on the canvas.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number[][]} matrix  - 2-D array of palette indices; -1 = transparent
 * @param {number} x           - Canvas X (top-left)
 * @param {number} y           - Canvas Y (top-left)
 * @param {number} w           - Target draw width  (default: TILE_SIZE)
 * @param {number} h           - Target draw height (default: TILE_SIZE)
 * @param {boolean} [flipX]    - Mirror horizontally
 */
export function drawPixels(ctx, matrix, x, y, w = TILE_SIZE, h = TILE_SIZE, flipX = false) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const pw = w / cols;
  const ph = h / rows;

  ctx.save();
  if (flipX) {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    x = 0;
    y = 0;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = matrix[r][c];
      if (idx < 0) continue;          // transparent
      ctx.fillStyle = PALETTE[idx & 0xf];
      ctx.fillRect(
        (flipX ? 0 : x) + c * pw,
        (flipX ? 0 : y) + r * ph,
        pw, ph
      );
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Sprite definitions (pixel matrices, 8×8 unless stated)
// ---------------------------------------------------------------------------

// Solid ground tile (stone / brick look)
const TILE_SOLID_MAT = [
  [ 9, 9, 9, 9, 9, 9, 9, 9],
  [ 9,10,10, 9,10,10, 9, 9],
  [ 9,10,10, 9,10,10, 9, 9],
  [ 8, 8, 8, 8, 8, 8, 8, 8],
  [ 9, 9,10,10, 9, 9,10, 9],
  [ 9, 9,10,10, 9, 9,10, 9],
  [ 9, 9,10,10, 9, 9,10, 9],
  [ 8, 8, 8, 8, 8, 8, 8, 8],
];

// One-way platform tile (wooden plank look)
const TILE_PLATFORM_MAT = [
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [ 9,10, 9,10, 9,10, 9,10],
  [ 9, 9,10, 9,10, 9, 9, 9],
  [ 8, 8, 8, 8, 8, 8, 8, 8],
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
];

// Gem / collectible (diamond shape, cyan/mint)
const GEM_MAT = [
  [-1,-1, 4, 4,-1,-1,-1,-1],
  [-1, 4, 5,14, 4,-1,-1,-1],
  [ 4, 5,14,14, 5, 4,-1,-1],
  [ 4,14,14,14,14, 4,-1,-1],
  [-1, 4,14,14, 4,-1,-1,-1],
  [-1,-1, 4, 4,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
];

// Spike hazard tile (pointing up)
const SPIKE_MAT = [
  [-1, 8,-1,-1,-1, 8,-1,-1],
  [-1, 8, 8,-1, 8, 8,-1,-1],
  [-1, 7, 8,-1, 7, 8,-1,-1],
  [ 8, 7, 8, 8, 7, 8, 8, 8],
  [ 8, 7, 7, 7, 7, 7, 7, 8],
  [ 8, 8, 8, 8, 8, 8, 8, 8],
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
];

// Goal flag (pole + flag)
const FLAG_MAT = [
  [-1,-1,13,13,13,-1,-1,-1],
  [-1,-1,13, 6, 6,13,-1,-1],
  [-1,-1,13, 6, 6,-1,-1,-1],
  [-1,-1,13,-1,-1,-1,-1,-1],
  [-1,-1,13,-1,-1,-1,-1,-1],
  [-1,-1,13,-1,-1,-1,-1,-1],
  [-1,-1,13,-1,-1,-1,-1,-1],
  [ 8, 8,13, 8, 8, 8, 8, 8],
];

// Legacy crystal power-up (unused)
const PRISMA_MAT = [
  [-1,-1,15,15,-1,-1,-1,-1],
  [-1,15, 6,15,15,-1,-1,-1],
  [15, 6,15,15, 6,15,-1,-1],
  [15,15,15,15,15,15,-1,-1],
  [-1,15,15,15,15,-1,-1,-1],
  [-1,-1,15,15,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
];

// ---------------------------------------------------------------------------
// Player sprites (8×12 logical pixels, drawn at variable size)
// Normal mode: cornflower/blue
// ---------------------------------------------------------------------------

// Normal mode — idle / walking frames
const PLAYER_NORMAL = [
  [-1,-1, 3, 3, 3,-1,-1,-1],  // hair
  [-1, 3, 5, 5, 5, 3,-1,-1],  // face
  [-1, 3, 5,11, 5, 3,-1,-1],  // face w/ eye
  [-1, 3, 3, 3, 3, 3,-1,-1],  // chin
  [-1, 3, 2, 3, 2, 3,-1,-1],  // body
  [ 3, 2, 2, 2, 2, 2, 3,-1],  // body wide
  [ 3, 2, 2, 2, 2, 2, 3,-1],  // body wide
  [-1, 3, 3, 3, 3, 3,-1,-1],  // waist
  [-1, 2, 9,-1, 9, 2,-1,-1],  // legs apart
  [-1, 2, 9,-1, 9, 2,-1,-1],  // legs apart
  [-1, 2, 9,-1, 9, 2,-1,-1],  // legs
  [-1, 9, 9,-1, 9, 9,-1,-1],  // feet
];

// Legacy alternate player palette (unused)
const PLAYER_PRISMA = [
  [-1,-1,15,15,15,-1,-1,-1],
  [-1,15, 5, 5, 5,15,-1,-1],
  [-1,15, 5,10, 5,15,-1,-1],
  [-1,15,15,15,15,15,-1,-1],
  [-1,14,15,14,15,14,-1,-1],
  [15,14,14,14,14,14,15,-1],
  [15,14,14,14,14,14,15,-1],
  [-1,15,15,15,15,15,-1,-1],
  [-1,14,15,-1,15,14,-1,-1],
  [-1,14,15,-1,15,14,-1,-1],
  [-1,14,15,-1,15,14,-1,-1],
  [-1,15,15,-1,15,15,-1,-1],
];

// Walk frame 2 (legs swapped – reuse matrix with slight offset)
const PLAYER_WALK2_NORMAL = [
  [-1,-1, 3, 3, 3,-1,-1,-1],
  [-1, 3, 5, 5, 5, 3,-1,-1],
  [-1, 3, 5,11, 5, 3,-1,-1],
  [-1, 3, 3, 3, 3, 3,-1,-1],
  [-1, 3, 2, 3, 2, 3,-1,-1],
  [ 3, 2, 2, 2, 2, 2, 3,-1],
  [ 3, 2, 2, 2, 2, 2, 3,-1],
  [-1, 3, 3, 3, 3, 3,-1,-1],
  [-1, 9, 2,-1, 2, 9,-1,-1],
  [-1, 9, 2,-1, 2, 9,-1,-1],
  [-1, 9, 2,-1, 2, 9,-1,-1],
  [-1, 9, 9,-1, 9, 9,-1,-1],
];

// ---------------------------------------------------------------------------
// Ground enemy (patrol) — orange/red crab-like creature
// ---------------------------------------------------------------------------
const ENEMY_GROUND = [
  [-1, 8,-1,-1,-1,-1, 8,-1],
  [ 8,12,12,12,12,12,12, 8],
  [ 8,12,11,12,11,12,12, 8],
  [ 8,12,12,12,12,12,12, 8],
  [-1, 8,12,12,12,12, 8,-1],
  [-1,-1, 8, 8, 8, 8,-1,-1],
  [-1, 8,-1,-1,-1,-1, 8,-1],
  [-1, 8,-1,-1,-1,-1, 8,-1],
];

// Ground enemy walk frame 2
const ENEMY_GROUND2 = [
  [-1, 8,-1,-1,-1,-1, 8,-1],
  [ 8,12,12,12,12,12,12, 8],
  [ 8,12,11,12,11,12,12, 8],
  [ 8,12,12,12,12,12,12, 8],
  [-1, 8,12,12,12,12, 8,-1],
  [-1,-1, 8, 8, 8, 8,-1,-1],
  [ 8,-1,-1,-1,-1,-1,-1, 8],
  [ 8,-1,-1,-1,-1,-1,-1, 8],
];

// Jumping enemy — green bouncy slime
const ENEMY_JUMP = [
  [-1,-1,13,13,13,13,-1,-1],
  [-1,13,14,14,14,13,-1,-1],
  [13,14,14,11,14,14,13,-1],
  [13,14,14,14,14,14,13,-1],
  [13,13,14,14,14,13,13,-1],
  [-1,13,13,13,13,13,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
];

// Jumping enemy squished frame (on ground)
const ENEMY_JUMP_SQUAT = [
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,13,14,14,14,13,-1,-1],
  [13,14,14,11,14,14,13,-1],
  [13,14,14,14,14,14,13,-1],
  [13,13,14,14,14,13,13,-1],
  [-1,13,13,13,13,13,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
  [-1,-1,-1,-1,-1,-1,-1,-1],
];

// ---------------------------------------------------------------------------
// Public draw functions
// ---------------------------------------------------------------------------

/**
 * Draw a solid ground tile.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 */
export function drawTileSolid(ctx, x, y, theme = {}, floor = false) {
  if (floor) {
    ctx.fillStyle = PALETTE[theme.floor ?? 9];
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = 'rgba(25,19,19,0.28)';
    ctx.fillRect(x, y, TILE_SIZE, 2);
    ctx.fillRect(x + 2, y + 8, 1, 21);
    ctx.fillRect(x + 16, y + 3, 1, 9);
    ctx.fillRect(x + 24, y + 17, 1, 12);
    ctx.fillStyle = PALETTE[theme.shelf ?? 8];
    ctx.fillRect(x, y, TILE_SIZE, 4);
    ctx.fillStyle = 'rgba(245,224,190,0.4)';
    ctx.fillRect(x, y + 3, TILE_SIZE, 1);
    ctx.fillStyle = PALETTE[theme.ceiling ?? 7];
    ctx.fillRect(x + ((x / TILE_SIZE) % 2) * 8, y + 9, 8, 2);
    ctx.fillRect(x + (((x / TILE_SIZE) + 1) % 2) * 8 + 16, y + 23, 8, 2);
    return;
  }
  drawPixels(ctx, STORE_TILES.crate, x, y, TILE_SIZE, TILE_SIZE);
  ctx.fillStyle = 'rgba(22,18,19,0.5)';
  ctx.fillRect(x + 4, y + 9, TILE_SIZE - 8, 2);
  ctx.fillRect(x + 4, y + 20, TILE_SIZE - 8, 2);
  ctx.fillStyle = 'rgba(245,224,190,0.55)';
  ctx.fillRect(x + 5, y + 10, TILE_SIZE - 10, 1);
  ctx.fillRect(x + 5, y + 21, TILE_SIZE - 10, 1);
  ctx.fillStyle = PALETTE[10];
  for (const boltX of [4, TILE_SIZE - 7]) {
    ctx.fillRect(x + boltX, y + 5, 2, 2);
    ctx.fillRect(x + boltX, y + TILE_SIZE - 8, 2, 2);
  }
}

/**
 * Draw a one-way platform tile.
 */
export function drawTilePlatform(ctx, x, y, theme = {}) {
  ctx.fillStyle = 'rgba(20,16,19,0.4)';
  ctx.fillRect(x, y + 15, TILE_SIZE, 8);
  ctx.fillStyle = PALETTE[theme.shelf ?? 8];
  ctx.fillRect(x, y + 12, TILE_SIZE, 8);
  ctx.fillStyle = PALETTE[theme.sign ?? 10];
  ctx.fillRect(x, y + 10, TILE_SIZE, 3);
  ctx.fillStyle = 'rgba(255,244,215,0.55)';
  ctx.fillRect(x, y + 10, TILE_SIZE, 1);
  ctx.fillStyle = PALETTE[7];
  ctx.fillRect(x + 4, y + 22, 3, 5);
  ctx.fillRect(x + TILE_SIZE - 7, y + 22, 3, 5);
  ctx.fillStyle = DETAIL.outline;
  ctx.fillRect(x + 5, y + 23, 1, 2);
  ctx.fillRect(x + TILE_SIZE - 6, y + 23, 1, 2);
}

/**
 * Draw a triangular slide block. Downhill-left has its right angle at bottom-right.
 */
export function drawTileSlide(ctx, x, y, theme = {}, downhillLeft = false) {
  const points = downhillLeft
    ? [[x + TILE_SIZE, y], [x, y + TILE_SIZE], [x + TILE_SIZE, y + TILE_SIZE]]
    : [[x, y], [x, y + TILE_SIZE], [x + TILE_SIZE, y + TILE_SIZE]];
  drawShape(ctx, PALETTE[theme.shelf ?? 8], points);
  ctx.beginPath();
  if (downhillLeft) {
    ctx.moveTo(x + TILE_SIZE, y);
    ctx.lineTo(x, y + TILE_SIZE);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x + TILE_SIZE, y + TILE_SIZE);
  }
  ctx.strokeStyle = PALETTE[theme.sign ?? 10];
  ctx.lineWidth = 2;
  ctx.stroke();
}

/**
 * Draw a spike hazard tile.
 */
export function drawTileSpike(ctx, x, y, variant = DANGER_VARIANTS.floor,
  elapsed = 0, flipX = false) {
  if (!DANGER_SHEET_IMAGE) {
    throw new Error('Danger sprites must load before drawing a hazard.');
  }
  if (!Number.isInteger(variant) || variant < 0 || variant >= DANGER_SHEET.rows ||
      !Number.isFinite(elapsed)) {
    throw new Error('Invalid danger sprite frame or animation time.');
  }
  const frame = Math.floor(Math.max(0, elapsed) * DANGER_SHEET.fps) %
    DANGER_SHEET.columns;
  const sourceX = frame * DANGER_SHEET.frameWidth;
  const sourceY = variant * DANGER_SHEET.frameHeight;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (flipX) {
    ctx.translate(x + TILE_SIZE, y);
    ctx.scale(-1, 1);
    ctx.drawImage(DANGER_SHEET_IMAGE, sourceX, sourceY,
      DANGER_SHEET.frameWidth, DANGER_SHEET.frameHeight,
      0, 0, TILE_SIZE, TILE_SIZE);
  } else {
    ctx.drawImage(DANGER_SHEET_IMAGE, sourceX, sourceY,
      DANGER_SHEET.frameWidth, DANGER_SHEET.frameHeight,
      x, y, TILE_SIZE, TILE_SIZE);
  }
  ctx.restore();
}

/**
 * Draw the goal flag tile.
 */
export function drawTileFlag(ctx, x, y, theme = {}) {
  ctx.fillStyle = PALETTE[theme.accent ?? 10];
  ctx.fillRect(x + 1, y + 3, TILE_SIZE - 2, TILE_SIZE - 5);
  ctx.fillStyle = PALETTE[theme.shelf ?? 8];
  ctx.fillRect(x + 4, y + 6, TILE_SIZE - 8, TILE_SIZE - 10);
  ctx.fillStyle = PALETTE[7];
  ctx.font = 'bold 7px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CHECKOUT', x + TILE_SIZE / 2, y + 19, TILE_SIZE - 4);
  ctx.fillStyle = PALETTE[theme.holiday ?? 11];
  ctx.fillRect(x + 10, y + 22, 12, 3);
  ctx.textAlign = 'left';
}

/**
 * Draw a collectible using the shared collectible data model.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x   Canvas X (centre)
 * @param {number} y   Canvas Y (centre)
 * @param {number} size  Draw size (default TILE_SIZE * 0.7)
 * @param {number} variantIndex  Which collectible image to use
 */
export function drawCollectible(ctx, x, y, id = 'cat-food', size = TILE_SIZE * 0.9,
  theme = {}, time = 0, variantIndex = 0) {
  const collectible = COLLECTIBLES[id] ?? COLLECTIBLES['cat-food'];
  if (!COLLECTIBLE_SHEET_IMAGE) throw new Error('Collectible sprites must load before drawing.');
  const frame = COLLECTIBLE_SPRITE_FRAMES[
    ((Math.trunc(variantIndex) % COLLECTIBLE_SPRITE_FRAMES.length) +
      COLLECTIBLE_SPRITE_FRAMES.length) % COLLECTIBLE_SPRITE_FRAMES.length
  ];
  const padding = COLLECTIBLE_SPRITE_PADDING;
  const sourceX = Math.max(0, frame.x - padding);
  const sourceY = Math.max(0, frame.y - padding);
  const sourceWidth = frame.width + frame.x - sourceX + padding;
  const sourceHeight = frame.height + frame.y - sourceY + padding;
  const scale = size / Math.max(frame.width, frame.height);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  ctx.drawImage(COLLECTIBLE_SHEET_IMAGE,
    sourceX, sourceY, sourceWidth, sourceHeight,
    Math.round(x - width / 2), Math.round(y - height / 2), width, height);
  if (theme.variety === 4 && id === 'big-cat-photo' && Math.sin(time * 8) > 0) {
    ctx.fillStyle = PALETTE[theme.sign ?? 10];
    ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), 3, 3);
  }
}

function drawPowerupPickup(ctx, image, x, y, size, time) {
  if (!image) throw new Error('Power-up sprite was used before loading.');
  const width = size * image.naturalWidth / image.naturalHeight;
  ctx.save();
  if (Math.sin(time * 9) > 0) ctx.globalAlpha = 0.72;
  ctx.drawImage(image,
    Math.round(x - width / 2), Math.round(y - size / 2), width, size);
  ctx.restore();
}

export function drawFolkBeer(ctx, x, y, size = TILE_SIZE * 0.8, time = 0) {
  drawPowerupPickup(ctx, BEER_POWERUP_IMAGE, x, y, size, time);
}

export function drawCigarettePickup(ctx, x, y, size = TILE_SIZE * 0.8, time = 0) {
  drawPowerupPickup(ctx, CIGARETTE_PICKUP_IMAGE, x, y, size, time);
}

function drawShape(ctx, colour, points, outline = DETAIL.outline) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

const MARGIT_POSES = {
  idle: [{ bodyY: 0, lean: 0, leftArm: [0, 0], rightArm: [0, 0], leftFoot: [0, 0], rightFoot: [0, 0] }],
  run: [
    { bodyY: 0, lean: 0.04, leftArm: [-2, -1], rightArm: [2, -2], leftFoot: [-3, -1], rightFoot: [3, -2] },
    { bodyY: -2, lean: 0.07, leftArm: [-4, -3], rightArm: [3, -4], leftFoot: [-4, -2], rightFoot: [4, -3] },
    { bodyY: -4, lean: 0.06, leftArm: [-3, -4], rightArm: [4, -2], leftFoot: [-3, -3], rightFoot: [4, -4] },
    { bodyY: -2, lean: 0.02, leftArm: [-1, -3], rightArm: [3, -4], leftFoot: [0, -4], rightFoot: [2, -1] },
    { bodyY: 0, lean: -0.04, leftArm: [2, -2], rightArm: [-2, -1], leftFoot: [3, -2], rightFoot: [-3, -1] },
    { bodyY: -2, lean: -0.07, leftArm: [4, -4], rightArm: [-3, -3], leftFoot: [4, -3], rightFoot: [-4, -2] },
    { bodyY: -4, lean: -0.06, leftArm: [3, -2], rightArm: [-4, -4], leftFoot: [4, -4], rightFoot: [-3, -3] },
    { bodyY: -2, lean: -0.02, leftArm: [3, -4], rightArm: [-1, -3], leftFoot: [2, -1], rightFoot: [0, -4] }
  ],
  jump: [
    { bodyY: 0, lean: 0, leftArm: [0, 0], rightArm: [0, 0], leftFoot: [0, 0], rightFoot: [0, 0] },
    { bodyY: 2, lean: -0.05, leftArm: [-2, -2], rightArm: [2, -2], leftFoot: [-1, 1], rightFoot: [1, 1] },
    { bodyY: -1, lean: -0.04, leftArm: [-4, -4], rightArm: [4, -4], leftFoot: [-3, -2], rightFoot: [3, -2] },
    { bodyY: -4, lean: 0, leftArm: [-5, -5], rightArm: [5, -5], leftFoot: [-4, -3], rightFoot: [4, -3] },
    { bodyY: -6, lean: 0.03, leftArm: [-4, -5], rightArm: [4, -5], leftFoot: [-4, -4], rightFoot: [4, -2] },
    { bodyY: -5, lean: 0.05, leftArm: [-2, -4], rightArm: [2, -4], leftFoot: [-2, -3], rightFoot: [2, -1] },
    { bodyY: -2, lean: 0.03, leftArm: [-1, -2], rightArm: [1, -2], leftFoot: [-1, -1], rightFoot: [1, 0] },
    { bodyY: 2, lean: -0.04, leftArm: [-1, 0], rightArm: [1, 0], leftFoot: [-1, 0], rightFoot: [1, 0] }
  ],
  hurt: [
    { bodyY: -1, lean: -0.12, leftArm: [-4, -4], rightArm: [4, -4], leftFoot: [-1, 0], rightFoot: [1, 0] },
    { bodyY: -3, lean: 0.14, leftArm: [-5, -5], rightArm: [5, -2], leftFoot: [-2, 0], rightFoot: [2, -1] },
    { bodyY: -1, lean: -0.18, leftArm: [-6, -3], rightArm: [5, -4], leftFoot: [-3, -1], rightFoot: [3, 0] },
    { bodyY: 0, lean: 0.16, leftArm: [-4, -4], rightArm: [6, -3], leftFoot: [-3, 0], rightFoot: [3, -1] },
    { bodyY: 3, lean: -0.1, leftArm: [-4, -1], rightArm: [4, -1], leftFoot: [-3, -3], rightFoot: [3, -3] },
    { bodyY: 4, lean: 0.07, leftArm: [-3, 0], rightArm: [3, 0], leftFoot: [-3, -2], rightFoot: [3, 0] },
    { bodyY: 3, lean: -0.04, leftArm: [-2, 0], rightArm: [2, 0], leftFoot: [-2, 0], rightFoot: [2, 0] },
    { bodyY: 2, lean: 0, leftArm: [-1, 0], rightArm: [1, 0], leftFoot: [-1, 0], rightFoot: [1, 0] }
  ]
};

function drawShapeOffset(ctx, colour, points, offset, outline) {
  ctx.save();
  ctx.translate(offset[0], offset[1]);
  drawShape(ctx, colour, points, outline);
  ctx.restore();
}

function drawDetailedMargit(ctx, x, y, w, h, facingLeft, frame, powerupMode, animationState) {
  const pose = MARGIT_POSES[animationState]?.[frame] ?? MARGIT_POSES.idle[0];
  const scale = h * 1.38 / 48;
  const bodyWidth = 36;
  const bodyHeight = 48;
  const left = x + w / 2 - bodyWidth * scale / 2;
  const top = y + h - bodyHeight * scale + pose.bodyY * scale;

  ctx.save();
  ctx.translate(facingLeft ? left + bodyWidth * scale : left, top);
  ctx.scale(facingLeft ? -scale : scale, scale);
  ctx.translate(18, 24);
  ctx.rotate(pose.lean);
  ctx.translate(-18, -24);
  ctx.lineJoin = 'round';

  ctx.fillStyle = 'rgba(27,18,23,0.3)';
  ctx.beginPath();
  ctx.ellipse(18, 47.5, 12, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = DETAIL.skinShadow;
  ctx.fillRect(13, 18, 11, 8);
  ctx.fillStyle = DETAIL.skin;
  ctx.fillRect(14, 18, 9, 7);
  ctx.fillStyle = DETAIL.skinLight;
  ctx.fillRect(15, 19, 6, 2);

  drawShape(ctx, DETAIL.robeShadow, [
    [12, 21], [15, 20], [21, 20], [24, 22], [26, 26], [25, 32],
    [27, 36], [29, 44], [26, 47], [9, 47], [7, 44], [10, 35],
    [11, 31], [10, 26]
  ]);
  drawShape(ctx, DETAIL.robe, [
    [13, 22], [15, 21], [21, 21], [24, 23], [25, 27], [24, 32],
    [26, 36], [27, 44], [25, 46], [10, 46], [8, 44], [10, 35],
    [11, 31], [10, 27]
  ], null);

  drawShapeOffset(ctx, DETAIL.robeDark, [[8, 23], [12, 22], [15, 25], [13, 31], [9, 34], [5, 30], [6, 27]], pose.leftArm);
  drawShapeOffset(ctx, DETAIL.robeLight, [[8, 24], [11, 23], [13, 26], [11, 30], [8, 31], [6, 29]], pose.leftArm);
  drawShapeOffset(ctx, DETAIL.robeDark, [[23, 22], [27, 24], [30, 28], [28, 32], [24, 30], [22, 26]], pose.rightArm);
  drawShapeOffset(ctx, DETAIL.robeLight, [[24, 23], [27, 25], [29, 28], [27, 30], [25, 29], [23, 26]], pose.rightArm);

  ctx.fillStyle = DETAIL.skinShadow;
  ctx.fillRect(9 + pose.leftArm[0], 30 + pose.leftArm[1], 4, 3);
  ctx.fillRect(29 + pose.rightArm[0], 28 + pose.rightArm[1], 4, 3);
  ctx.fillStyle = DETAIL.skin;
  ctx.fillRect(9 + pose.leftArm[0], 30 + pose.leftArm[1], 3, 2);
  ctx.fillRect(29 + pose.rightArm[0], 28 + pose.rightArm[1], 3, 2);
  ctx.fillStyle = DETAIL.skinLight;
  ctx.fillRect(10 + pose.leftArm[0], 30 + pose.leftArm[1], 2, 1);
  ctx.fillRect(30 + pose.rightArm[0], 28 + pose.rightArm[1], 2, 1);

  drawShape(ctx, DETAIL.cream, [[13, 21], [17, 22], [19, 26], [15, 25]]);
  drawShape(ctx, DETAIL.cream, [[23, 21], [20, 22], [18, 26], [22, 25]]);
  ctx.strokeStyle = DETAIL.robeBright;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(14, 24); ctx.lineTo(17, 28); ctx.lineTo(18, 34);
  ctx.moveTo(22, 24); ctx.lineTo(19, 28); ctx.lineTo(18, 34);
  ctx.stroke();

  ctx.fillStyle = DETAIL.robeDark;
  ctx.fillRect(9, 32, 18, 2);
  ctx.fillStyle = DETAIL.robeBright;
  ctx.fillRect(10, 32, 16, 1);
  ctx.fillStyle = DETAIL.gold;
  ctx.fillRect(17, 31, 3, 4);
  ctx.fillStyle = DETAIL.robeShadow;
  ctx.fillRect(17, 35, 2, 8);
  ctx.fillRect(20, 35, 2, 6);

  ctx.fillStyle = DETAIL.robeDark;
  ctx.fillRect(10, 36, 7, 6);
  ctx.fillStyle = DETAIL.robeLight;
  ctx.fillRect(11, 36, 6, 5);
  ctx.fillStyle = DETAIL.robeBright;
  ctx.fillRect(11, 37, 4, 1);
  ctx.fillStyle = DETAIL.robeShadow;
  ctx.fillRect(12, 39, 3, 1);
  ctx.fillStyle = DETAIL.patch;
  ctx.fillRect(12, 38, 2, 2);

  ctx.fillStyle = DETAIL.robeShadow;
  ctx.fillRect(8, 43, 19, 2);
  ctx.fillStyle = DETAIL.robeBright;
  ctx.fillRect(9, 44, 5, 1);
  ctx.fillRect(19, 44, 6, 1);
  ctx.fillStyle = DETAIL.patch;
  ctx.fillRect(22, 38, 3, 3);
  ctx.fillStyle = DETAIL.robeDark;
  ctx.fillRect(23, 37, 1, 5);
  ctx.fillRect(21, 39, 5, 1);

  ctx.fillStyle = DETAIL.skinShadow;
  ctx.fillRect(12 + pose.leftFoot[0], 43 + pose.leftFoot[1], 4, 3);
  ctx.fillRect(21 + pose.rightFoot[0], 43 + pose.rightFoot[1], 4, 3);
  ctx.fillStyle = DETAIL.skinLight;
  ctx.fillRect(13 + pose.leftFoot[0], 43 + pose.leftFoot[1], 2, 2);
  ctx.fillRect(22 + pose.rightFoot[0], 43 + pose.rightFoot[1], 2, 2);

  ctx.fillStyle = DETAIL.slipper;
  ctx.fillRect(9 + pose.leftFoot[0], 45 + pose.leftFoot[1], 8, 3);
  ctx.fillRect(20 + pose.rightFoot[0], 45 + pose.rightFoot[1], 8, 3);
  ctx.fillStyle = DETAIL.slipperLight;
  ctx.fillRect(10 + pose.leftFoot[0], 45 + pose.leftFoot[1], 6, 1);
  ctx.fillRect(21 + pose.rightFoot[0], 45 + pose.rightFoot[1], 6, 1);
  ctx.fillStyle = DETAIL.outline;
  ctx.fillRect(8 + pose.leftFoot[0], 47 + pose.leftFoot[1], 10, 1);
  ctx.fillRect(19 + pose.rightFoot[0], 47 + pose.rightFoot[1], 10, 1);
  ctx.fillStyle = DETAIL.robeBright;
  ctx.fillRect(11 + pose.leftFoot[0], 46 + pose.leftFoot[1], 2, 1);
  ctx.fillRect(23 + pose.rightFoot[0], 46 + pose.rightFoot[1], 2, 1);

  drawShape(ctx, DETAIL.hairShadow, [
    [9, 4], [12, 1], [16, 2], [19, 0], [23, 2], [27, 2], [30, 6],
    [29, 10], [32, 13], [29, 17], [30, 21], [26, 25], [10, 25],
    [6, 21], [5, 17], [3, 14], [6, 10], [5, 6]
  ]);
  ctx.fillStyle = DETAIL.hair;
  ctx.fillRect(8, 5, 21, 13);
  ctx.fillRect(6, 9, 5, 10);
  ctx.fillRect(26, 7, 4, 13);
  ctx.fillStyle = DETAIL.hairLight;
  ctx.fillRect(10, 4, 4, 4);
  ctx.fillRect(16, 3, 3, 4);
  ctx.fillRect(22, 4, 4, 3);
  ctx.fillRect(5, 11, 4, 4);
  ctx.fillRect(28, 12, 3, 5);
  ctx.fillStyle = DETAIL.hairBright;
  ctx.fillRect(12, 3, 2, 3);
  ctx.fillRect(18, 2, 2, 3);
  ctx.fillRect(24, 5, 2, 3);
  ctx.fillRect(7, 8, 2, 3);
  ctx.fillRect(29, 9, 2, 3);
  ctx.fillStyle = DETAIL.hairShadow;
  ctx.fillRect(8, 16, 3, 7);
  ctx.fillRect(26, 17, 4, 5);

  ctx.strokeStyle = DETAIL.hairBright;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(8, 8); ctx.lineTo(11, 5); ctx.lineTo(13, 6);
  ctx.moveTo(15, 5); ctx.lineTo(17, 3); ctx.lineTo(19, 5);
  ctx.moveTo(21, 5); ctx.lineTo(24, 4); ctx.lineTo(27, 7);
  ctx.moveTo(6, 13); ctx.lineTo(9, 10); ctx.moveTo(28, 13); ctx.lineTo(31, 11);
  ctx.stroke();

  ctx.fillStyle = DETAIL.skinShadow;
  ctx.fillRect(10, 9, 17, 13);
  ctx.fillRect(12, 7, 13, 17);
  ctx.fillStyle = DETAIL.skin;
  ctx.fillRect(11, 9, 15, 12);
  ctx.fillRect(13, 8, 11, 15);
  ctx.fillStyle = DETAIL.skinLight;
  ctx.fillRect(14, 9, 8, 2);
  ctx.fillRect(12, 12, 2, 5);
  ctx.fillRect(23, 12, 2, 5);
  ctx.fillStyle = DETAIL.skinShadow;
  ctx.fillRect(13, 18, 11, 3);
  ctx.fillStyle = DETAIL.skin;
  ctx.fillRect(14, 18, 9, 2);

  ctx.fillStyle = DETAIL.gold;
  ctx.fillRect(9, 16, 2, 4);
  ctx.fillRect(26, 16, 2, 4);
  ctx.fillStyle = DETAIL.outline;
  ctx.fillRect(10, 11, 6, 1);
  ctx.fillRect(20, 11, 6, 1);
  ctx.fillStyle = DETAIL.cream;
  ctx.fillRect(11, 12, 4, 2);
  ctx.fillRect(21, 12, 4, 2);
  ctx.fillStyle = DETAIL.outline;
  ctx.fillRect(12, 12, 2, 2);
  ctx.fillRect(22, 12, 2, 2);
  ctx.strokeStyle = DETAIL.outline;
  ctx.lineWidth = 1;
  ctx.strokeRect(10, 11, 6, 4);
  ctx.strokeRect(20, 11, 6, 4);
  ctx.beginPath();
  ctx.moveTo(16, 12); ctx.lineTo(20, 12);
  ctx.moveTo(11, 10); ctx.lineTo(15, 9);
  ctx.moveTo(21, 9); ctx.lineTo(25, 10);
  ctx.stroke();

  ctx.strokeStyle = DETAIL.skinShadow;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(11, 16); ctx.lineTo(14, 17);
  ctx.moveTo(21, 17); ctx.lineTo(25, 16);
  ctx.moveTo(15, 17); ctx.lineTo(14, 19);
  ctx.moveTo(19, 17); ctx.lineTo(20, 19);
  ctx.moveTo(15, 21); ctx.lineTo(20, 21);
  ctx.stroke();
  ctx.fillStyle = DETAIL.robeDark;
  ctx.fillRect(15, 22, 6, 1);
  ctx.fillStyle = DETAIL.skinLight;
  ctx.fillRect(13, 15, 2, 1);
  ctx.fillRect(22, 15, 2, 1);

  ctx.fillStyle = DETAIL.hair;
  ctx.fillRect(10, 7, 5, 2);
  ctx.fillRect(16, 6, 5, 2);
  ctx.fillRect(22, 7, 5, 2);
  ctx.fillStyle = DETAIL.hairBright;
  ctx.fillRect(11, 7, 3, 1);
  ctx.fillRect(17, 6, 3, 1);
  ctx.fillRect(23, 7, 3, 1);

  ctx.fillStyle = DETAIL.cream;
  ctx.fillRect(23, 21, 7, 1);
  ctx.fillStyle = DETAIL.outline;
  ctx.fillRect(29, 20, 3, 1);
  ctx.fillStyle = '#F2E9D7';
  ctx.fillRect(29, 19, 6, 1);
  ctx.fillStyle = '#E48442';
  ctx.fillRect(34, 19, 1, 1);
  ctx.strokeStyle = 'rgba(231,228,221,0.8)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(33, 17); ctx.lineTo(34, 14); ctx.lineTo(33, 12);
  ctx.moveTo(35, 16); ctx.lineTo(36, 13);
  ctx.stroke();

  if (animationState === 'hurt' && frame < 4) {
    ctx.fillStyle = '#F2D45C';
    const spark = frame % 2;
    ctx.fillRect(2, 2 + spark, 2, 1);
    ctx.fillRect(32, 4 - spark, 2, 1);
    ctx.fillRect(4, 7 - spark, 1, 2);
  }
  if (powerupMode) {
    ctx.fillStyle = DETAIL.gold;
    ctx.fillRect(3, 24, 2, 2);
    ctx.fillRect(31, 24, 2, 2);
    ctx.fillRect(7, 19, 1, 2);
  }

  ctx.restore();
}

/**
 * Draw the player.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x          Canvas X of left edge
 * @param {number} y          Canvas Y of top edge
 * @param {number} w          Draw width
 * @param {number} h          Draw height
 * @param {boolean} powerupMode
 * @param {boolean} facingLeft
 * @param {number} frame Animation frame
 */
export function drawPlayer(ctx, x, y, w, h, powerupMode, facingLeft, frame,
                           animationState = 'idle', transformBaseHeight = h) {
  if (animationState === 'megaTransform' || animationState === 'megaIdle' ||
      animationState === 'megaWalk' || animationState === 'megaJog' ||
      animationState === 'megaRun' || animationState === 'megaThrow') {
    const transforming = animationState === 'megaTransform';
    const throwing = animationState === 'megaThrow';
    const frames = transforming
      ? MEGA_TRANSFORM_FRAMES
      : throwing ? MEGA_THROW_FRAMES
        : animationState === 'megaWalk' ? MEGA_WALK_FRAMES
          : animationState === 'megaJog' ? MEGA_JOG_FRAMES
            : animationState === 'megaRun' ? MEGA_RUN_FRAMES : MEGA_IDLE_FRAMES;
    const spriteFrame = frames[frame % frames.length];
    if (!spriteFrame) throw new Error('Monster sprites must load before drawing Margit.');
    const transformGrowth = transforming ? megaTransformGrowth(frame) : 1;
    const baseHeight = transforming ? transformBaseHeight : h;
    const drawHeight = transforming
      ? baseHeight * transformGrowth
      : h * 1.38 * 1.36;
    const scale = drawHeight / spriteFrame.sourceHeight * spriteFrame.displayScale;
    const drawWidth = spriteFrame.sourceWidth * scale;
    const left = x + w / 2 - drawWidth / 2;
    const destinationX = spriteFrame.x * scale;
    const destinationY = y + h - (spriteFrame.contentBottom - spriteFrame.y) * scale;

    ctx.save();
    if (facingLeft) {
      ctx.translate(left + drawWidth, 0);
      ctx.scale(-1, 1);
    } else {
      ctx.translate(left, 0);
    }
    ctx.drawImage(
      spriteFrame.image,
      destinationX, destinationY,
      spriteFrame.width * scale, spriteFrame.height * scale
    );
    ctx.restore();
    return;
  }

  const specialSheet = MARGIT_SPECIAL_SHEETS[animationState];
  const spriteScale = animationState === 'projectile' ? 1.12 : 1;
  const drawHeight = h * 1.38 * spriteScale;
  const drawWidth = drawHeight * MARGIT_FRAME_WIDTH / MARGIT_FRAME_HEIGHT;
  const left = x + w / 2 - drawWidth / 2;
  const bottomAlignment = animationState === 'projectile' ? 221 / MARGIT_FRAME_HEIGHT : 1;
  const top = y + h - drawHeight * bottomAlignment;
  const sourceFrame = specialSheet ? specialSheet.firstFrame + frame : animationState === 'idle' ? 0 : frame;
  const sourceX = (sourceFrame % 8) * MARGIT_FRAME_WIDTH;
  const sourceY = specialSheet
    ? Math.floor(sourceFrame / 8) * MARGIT_FRAME_HEIGHT
    : MARGIT_ROWS[animationState] ?? MARGIT_ROWS.idle;
  const image = specialSheet ? margitSpecialSheet : margitSheet;

  ctx.save();
  if (facingLeft) {
    ctx.translate(left + drawWidth, top);
    ctx.scale(-1, 1);
  } else {
    ctx.translate(left, top);
  }
  ctx.drawImage(
    image,
    sourceX, sourceY, MARGIT_FRAME_WIDTH, MARGIT_FRAME_HEIGHT,
    0, 0, drawWidth, drawHeight
  );
  if (powerupMode) {
    ctx.fillStyle = DETAIL.gold;
    ctx.fillRect(drawWidth * 0.1, drawHeight * 0.5, 2, 2);
    ctx.fillRect(drawWidth * 0.85, drawHeight * 0.5, 2, 2);
  }
  ctx.restore();
}

/**
 * Draw a ground patrol enemy.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} walkFrame 0 or 1
 * @param {boolean} facingLeft
 * @param {number} appearance Row in the walking spritesheet
 */
export function drawEnemyGround(ctx, x, y, w, h, walkFrame, facingLeft, appearance) {
  const sourceY = ENEMY_WALK_ROWS[appearance];
  const sourceHeight = ENEMY_WALK_ROWS[appearance + 1] - sourceY;
  const scale = h * 1.35 / 128;
  const drawWidth = 144 * scale;
  const drawHeight = sourceHeight * scale;
  const column = (facingLeft ? 2 : 4) + walkFrame;
  ctx.drawImage(
    enemyWalkSheet, column * 144, sourceY, 144, sourceHeight,
    x + (w - drawWidth) / 2, y + h - drawHeight, drawWidth, drawHeight
  );
}

/**
 * Draw a jumping enemy.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} frame Jump animation frame
 */
export function drawEnemyJump(ctx, x, y, w, h, frame) {
  const sourceWidth = 140;
  const sourceHeight = 210;
  const drawHeight = h * 1.5;
  const drawWidth = drawHeight * sourceWidth / sourceHeight;
  ctx.drawImage(
    enemyJumpSheet, frame * 192 + ENEMY_JUMP_CENTERS[frame] - sourceWidth / 2, 0,
    sourceWidth, sourceHeight,
    x + (w - drawWidth) / 2, y + h - drawHeight, drawWidth, drawHeight
  );
}
