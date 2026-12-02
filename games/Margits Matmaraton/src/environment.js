import {
  CANVAS_W, CANVAS_H, TILE_SIZE, TILE_SOLID, TILE_PLATFORM,
  TILE_SLIDE_LEFT, TILE_SLIDE_RIGHT
} from './constants.js';
import {
  HORIZONTAL_LEVEL_VISUALS, LEVEL3_BACKGROUND_ZONES,
  LEVEL3_BACKGROUND_TRANSITION_PX, LEVEL5_DEBRIS_SHEET,
  VERTICAL_LEVEL_VISUALS
} from './environmentData.js';
import { SCENERY_ASSETS, measureVisibleBounds } from '../Design/Leveldata/scenografi-data.js';

const TILE_KEY = (col, row, cols) => row * cols + col;
const FLOOR_LEVELS = new Set([0, 1, 4]);
export const BACKGROUND_PARALLAX = 0.18;
export const MIDGROUND_PARALLAX = 1;
const VERTICAL_MIDGROUND_PARALLAX = 0.55;
const FLOOR_FRAME = { width: 192, height: 144, y: 452, count: 8 };
const END_PROP_OFFSET_TILES = 2;
const DESTINATION_SIZES = {
  backgroundWidth: CANVAS_W,
  floor: { width: TILE_SIZE, height: TILE_SIZE },
  solid: { width: TILE_SIZE, height: TILE_SIZE },
  platformWidth: TILE_SIZE,
};
const SOLID_ASSET_NAMES = [
  'beam_left', 'beam_middle', 'beam_right', 'crate_single',
  'crate_stack_bottom', 'crate_stack_middle', 'crate_stack_top',
  'junction_left_down', 'junction_right_down', 'pillar_bottom',
  'pillar_middle', 'pillar_top', 'solid_fallback', 'vent_bottom',
  'vent_ceiling_mount', 'vent_middle'
];
const ENVIRONMENT_DEBUG = typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('environmentDebug');

const ASSET_PATHS = {
  background: 'envir/Level1&2&5/horistonal-neutral-base.webp',
  floor: 'envir/floors.webp'
};
for (const [levelIndex, config] of Object.entries(HORIZONTAL_LEVEL_VISUALS)) {
  ASSET_PATHS[`platforms:${levelIndex}`] = config.platforms.path;
  ASSET_PATHS[`start:${levelIndex}`] = config.start.path;
  ASSET_PATHS[`end:${levelIndex}`] = config.end.path;
  if (config.crates) ASSET_PATHS[`crates:${levelIndex}`] = config.crates.path;
  if (config.midground) ASSET_PATHS[`midground:${levelIndex}`] = config.midground.path;
  if (config.midground?.destructionPath) {
    ASSET_PATHS[`midground-destruction:${levelIndex}`] = config.midground.destructionPath;
  }
}
for (const zone of LEVEL3_BACKGROUND_ZONES) {
  ASSET_PATHS[`level3-background:${zone.zone}`] = zone.path;
}
for (const [levelIndex, config] of Object.entries(VERTICAL_LEVEL_VISUALS)) {
  for (const assetType of [
    'background', 'midground', 'platforms', 'crates', 'solids', 'slides',
    'spinner', 'start', 'end'
  ]) {
    if (config[assetType]) {
      ASSET_PATHS[`vertical:${levelIndex}:${assetType}`] = config[assetType].path;
    }
  }
}
ASSET_PATHS['floor-destruction:5'] =
  'envir/Level1&2&5/level5/destruction/dest-floors.webp';
ASSET_PATHS['debris:5'] = LEVEL5_DEBRIS_SHEET.path;
for (const name of SOLID_ASSET_NAMES) {
  ASSET_PATHS[`solid:${name}`] =
    `envir/Level1&2&5/Level1/blocks/assets/${name}.webp`;
}

const images = new Map();
const sceneryAssets = new Map();
const level3BackgroundLayers = new Map();
const sceneryCatalogUrl = new URL('../Design/Leveldata/scenografi-data.js', import.meta.url);
let loadPromise = null;
const UNTRIMMED_ASSETS = new Set([
  'background', 'floor', 'floor-destruction:5', 'debris:5',
  'midground-destruction:4',
  ...LEVEL3_BACKGROUND_ZONES.map(zone => `level3-background:${zone.zone}`),
  ...Object.keys(VERTICAL_LEVEL_VISUALS).flatMap(levelIndex =>
    Object.keys(VERTICAL_LEVEL_VISUALS[levelIndex]).map(assetType =>
      `vertical:${levelIndex}:${assetType}`)),
  ...Object.keys(HORIZONTAL_LEVEL_VISUALS).flatMap(levelIndex => [
    `platforms:${levelIndex}`, `crates:${levelIndex}`, `midground:${levelIndex}`
  ])
]);

function imageTrim(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not inspect an environment image.');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width;
  let top = canvas.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (data[(y * canvas.width + x) * 4 + 3] <= 8) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) {
    throw new Error('An environment image contains no visible pixels.');
  }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

function loadImage(key, path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try {
        const trim = UNTRIMMED_ASSETS.has(key) ? null : imageTrim(image);
        resolve([key, { image, trim }]);
      } catch (error) {
        reject(new Error(`Could not inspect environment asset "${path}": ${error.message}`));
      }
    };
    image.onerror = () => reject(new Error(`Could not load environment asset "${path}".`));
    image.src = new URL(`../Design/${path}`, import.meta.url).href;
  });
}

function loadSceneryImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve([source, image]);
    image.onerror = () => reject(new Error(`Could not load scenery asset "${source}".`));
    image.src = new URL(source, sceneryCatalogUrl).href;
  });
}

function validateFrame(image, frame, label) {
  if (!frame || ![frame.x, frame.y, frame.width, frame.height].every(Number.isFinite) ||
      frame.x < 0 || frame.y < 0 || frame.width <= 0 || frame.height <= 0 ||
      frame.x + frame.width > image.naturalWidth ||
      frame.y + frame.height > image.naturalHeight) {
    throw new Error(`Sprite frame "${label}" is outside its source image.`);
  }
}

export function loadEnvironmentSprites() {
  if (loadPromise) return loadPromise;
  const scenerySources = [...new Set(SCENERY_ASSETS.map(asset => asset.source))];
  loadPromise = Promise.all([
    Promise.all(Object.entries(ASSET_PATHS).map(([key, path]) =>
      loadImage(key, path)
    )),
    Promise.all(scenerySources.map(loadSceneryImage))
  ]).then(([loaded, sceneryLoaded]) => {
    for (const [key, asset] of loaded) images.set(key, asset);
    for (const [levelIndex, config] of Object.entries(HORIZONTAL_LEVEL_VISUALS)) {
      const platformImage = getAsset(`platforms:${levelIndex}`).image;
      for (const [variant, frame] of Object.entries(config.platforms.frames)) {
        validateFrame(platformImage, frame, `level ${levelIndex + 1} platform ${variant}`);
      }
      if (config.crates) {
        const crateImage = getAsset(`crates:${levelIndex}`).image;
        for (const [variant, frame] of Object.entries(config.crates.frames)) {
          validateFrame(crateImage, frame, `level ${levelIndex + 1} ${variant}`);
        }
      }
      for (const [levelIndex, config] of Object.entries(VERTICAL_LEVEL_VISUALS)) {
        for (const assetType of [
          'midground', 'platforms', 'crates', 'solids', 'slides', 'spinner'
        ]) {
          const sheet = config[assetType];
          if (!sheet) continue;
          const image = getAsset(`vertical:${levelIndex}:${assetType}`).image;
          const frames = assetType === 'midground'
            ? Object.fromEntries(Object.entries(sheet.assets)
              .map(([assetId, asset]) => [assetId, asset.frame]))
            : assetType === 'spinner'
              ? Object.fromEntries(Object.entries(sheet.frames)
                .map(([frameId, entry]) => [frameId, entry.frame]))
              : sheet.frames;
          for (const [frameId, frame] of Object.entries(frames)) {
            validateFrame(image, frame,
              `level ${Number(levelIndex) + 1} ${assetType} ${frameId}`);
          }
        }
        for (const assetType of ['start', 'end']) {
          const image = getAsset(`vertical:${levelIndex}:${assetType}`).image;
          validateFrame(image, config[assetType].frame,
            `level ${Number(levelIndex) + 1} ${assetType}`);
        }
      }
      if (config.midground) {
        const midgroundImage = getAsset(`midground:${levelIndex}`).image;
        for (const [assetId, asset] of Object.entries(config.midground.assets)) {
          validateFrame(midgroundImage, asset.frame, `level ${levelIndex + 1} ${assetId}`);
        }
        if (config.midground.destructionPath) {
          const destructionImage = getAsset(`midground-destruction:${levelIndex}`).image;
          for (const [assetId, asset] of Object.entries(config.midground.assets)) {
            validateFrame(destructionImage, asset.frame,
              `level ${levelIndex + 1} destroyed ${assetId}`);
          }
        }
      }
    }
    const destroyedFloorImage = getAsset('floor-destruction:5').image;
    for (let index = 0; index < FLOOR_FRAME.count; index++) {
      validateFrame(destroyedFloorImage, {
        x: index * FLOOR_FRAME.width,
        y: FLOOR_FRAME.y,
        width: FLOOR_FRAME.width,
        height: FLOOR_FRAME.height
      }, `Level 5 destroyed floor ${index}`);
    }
    const debrisImage = getAsset('debris:5').image;
    for (let index = 0; index < LEVEL5_DEBRIS_SHEET.columns * LEVEL5_DEBRIS_SHEET.rows;
      index++) {
      validateFrame(debrisImage, debrisSourceFrame(index), `Level 5 debris ${index}`);
    }
    const sourceImages = new Map(sceneryLoaded);
    for (const asset of SCENERY_ASSETS) {
      try {
        sceneryAssets.set(asset.id, {
          image: sourceImages.get(asset.source),
          bounds: measureVisibleBounds(sourceImages.get(asset.source), asset.region)
        });
      } catch (error) {
        throw new Error(`Could not inspect scenery asset "${asset.id}": ${error.message}`);
      }
    }
  }).catch(error => {
    loadPromise = null;
    images.clear();
    sceneryAssets.clear();
    throw error;
  });
  return loadPromise;
}

function getAsset(key) {
  const asset = images.get(key);
  if (!asset) throw new Error(`Environment asset "${key}" was used before loading.`);
  return asset;
}

function isGlobalFloorLevel(levelIndex) {
  return FLOOR_LEVELS.has(levelIndex);
}

function horizontalSolidComponents(level) {
  const visited = new Uint8Array(level.rows * level.cols);
  const components = [];
  for (let row = 0; row < level.rows - 1; row++) {
    for (let col = 0; col < level.cols; col++) {
      const start = TILE_KEY(col, row, level.cols);
      if (visited[start] || !level.isSolid(col, row)) continue;
      const queue = [[col, row]];
      const tiles = [];
      visited[start] = 1;
      for (let index = 0; index < queue.length; index++) {
        const [currentCol, currentRow] = queue[index];
        tiles.push({ col: currentCol, row: currentRow });
        for (const [nextCol, nextRow] of [
          [currentCol, currentRow - 1], [currentCol, currentRow + 1],
          [currentCol - 1, currentRow], [currentCol + 1, currentRow]
        ]) {
          if (nextRow >= level.rows - 1 || !level.isSolid(nextCol, nextRow)) continue;
          const next = TILE_KEY(nextCol, nextRow, level.cols);
          if (visited[next]) continue;
          visited[next] = 1;
          queue.push([nextCol, nextRow]);
        }
      }
      const minCol = Math.min(...tiles.map(tile => tile.col));
      const maxCol = Math.max(...tiles.map(tile => tile.col));
      const minRow = Math.min(...tiles.map(tile => tile.row));
      const maxRow = Math.max(...tiles.map(tile => tile.row));
      components.push({
        id: components.length,
        tiles,
        minCol,
        maxCol,
        minRow,
        maxRow,
        width: maxCol - minCol + 1,
        height: maxRow - minRow + 1,
        touchesFloor: tiles.some(tile => level.isSolid(tile.col, tile.row + 1)),
        touchesCeiling: minRow === 0
      });
    }
  }
  return components;
}

function classifyHorizontalSolids(level, components) {
  const sprites = new Map();
  const componentIds = new Map();
  const add = (tile, sprite, component) => {
    const key = TILE_KEY(tile.col, tile.row, level.cols);
    sprites.set(key, sprite);
    componentIds.set(key, component.id);
  };
  for (const component of components) {
    const tileAt = (col, row) => level.isSolid(col, row);
    const rowWidths = new Map();
    for (const tile of component.tiles) {
      rowWidths.set(tile.row, (rowWidths.get(tile.row) ?? 0) + 1);
    }
    const maxRowWidth = Math.max(...rowWidths.values());
    const verticalRunTile = tile => {
      const up = tileAt(tile.col, tile.row - 1);
      const down = tile.row < level.rows - 2 && tileAt(tile.col, tile.row + 1);
      if (up && down) return 'crate_stack_middle';
      if (down) return 'crate_stack_top';
      if (up) return 'crate_stack_bottom';
      return null;
    };

    if (component.touchesFloor && component.height <= 3 && component.width <= 3 &&
        maxRowWidth < 3) {
      if (component.tiles.length === 1) {
        add(component.tiles[0], 'crate_single', component);
      } else {
        for (const tile of component.tiles) {
          add(tile, verticalRunTile(tile) ?? 'solid_fallback', component);
        }
      }
      continue;
    }

    if (component.touchesFloor && component.width === 1 && component.height > 3) {
      for (const tile of component.tiles) {
        const sprite = tile.row === component.minRow ? 'pillar_top'
          : tile.row === component.maxRow ? 'pillar_bottom'
            : 'pillar_middle';
        add(tile, sprite, component);
      }
      continue;
    }

    if (component.touchesCeiling && !component.touchesFloor &&
        component.width === 1 && component.height > 1) {
      for (const tile of component.tiles) {
        const sprite = tile.row === component.minRow ? 'vent_ceiling_mount'
          : tile.row === component.maxRow ? 'vent_bottom'
            : 'vent_middle';
        add(tile, sprite, component);
      }
      continue;
    }

    const componentTiles = new Set(component.tiles.map(tile =>
      TILE_KEY(tile.col, tile.row, level.cols)));
    let classifiedBeam = false;
    for (let row = component.minRow; row <= component.maxRow; row++) {
      const runs = [];
      let runStart = null;
      for (let col = component.minCol; col <= component.maxCol + 1; col++) {
        const key = TILE_KEY(col, row, level.cols);
        const present = col <= component.maxCol && componentTiles.has(key);
        if (present && runStart === null) runStart = col;
        if (!present && runStart !== null) {
          if (col - runStart >= 3) runs.push([runStart, col - 1]);
          runStart = null;
        }
      }
      for (const [startCol, endCol] of runs) {
        for (let col = startCol; col <= endCol; col++) {
          const tile = { col, row };
          const down = row < level.rows - 2 && tileAt(col, row + 1);
          const sprite = col === startCol && down ? 'junction_right_down'
            : col === endCol && down ? 'junction_left_down'
              : col === startCol ? 'beam_left'
                : col === endCol ? 'beam_right' : 'beam_middle';
          add(tile, sprite, component);
          classifiedBeam = true;
        }
      }
    }
    if (!classifiedBeam) {
      for (const tile of component.tiles) add(tile, 'solid_fallback', component);
    } else {
      for (const tile of component.tiles) {
        const key = TILE_KEY(tile.col, tile.row, level.cols);
        if (!sprites.has(key)) add(tile, 'solid_fallback', component);
      }
    }
  }
  return { sprites, componentIds };
}

function horizontalPlatformRuns(level) {
  const sprites = new Map();
  const runs = [];
  for (let row = 0; row < level.rows; row++) {
    let col = 0;
    while (col < level.cols) {
      if (!level.isPlatform(col, row)) {
        col++;
        continue;
      }
      const startCol = col;
      while (col < level.cols && level.isPlatform(col, row)) col++;
      const length = col - startCol;
      const variants = length === 1 ? ['single']
        : length === 2 ? ['left', 'right']
          : Array.from({ length }, (_, index) =>
            index === 0 ? 'left'
              : index === length - 1 ? 'right'
                : (startCol + index) % 2 === 0 ? 'middleA' : 'middleB');
      for (let index = 0; index < length; index++) {
        sprites.set(TILE_KEY(startCol + index, row, level.cols), variants[index]);
      }
      runs.push({
        startCol,
        endCol: col - 1,
        row,
        length,
        x: startCol * TILE_SIZE,
        y: row * TILE_SIZE,
        width: length * TILE_SIZE,
        height: TILE_SIZE
      });
    }
  }
  return { sprites, runs };
}

function createTileVisuals(level) {
  const components = horizontalSolidComponents(level);
  const { sprites: solidSprites, componentIds } =
    classifyHorizontalSolids(level, components);
  const { sprites: platformSprites, runs: platformRuns } = horizontalPlatformRuns(level);
  return {
    solidSprites,
    componentIds,
    components,
    platformSprites,
    platformRuns,
    floorRow: level.rows - 1,
    anchors: {
      start: { x: 0, y: (level.rows - 1) * TILE_SIZE },
      end: {
        x: level.cols * TILE_SIZE - 180 + END_PROP_OFFSET_TILES * TILE_SIZE,
        y: (level.rows - 1) * TILE_SIZE
      }
    }
  };
}

export function createLevel1Visuals(level) {
  return createTileVisuals(level);
}

export function createHorizontalLevelVisuals(level) {
  const visuals = createTileVisuals(level);
  if (level.levelIndex === 0) return visuals;

  const config = HORIZONTAL_LEVEL_VISUALS[level.levelIndex];
  if (!config) throw new Error(`No horizontal environment is configured for level ${level.levelIndex + 1}.`);
  const floorY = (level.rows - 1) * TILE_SIZE;
  const endX = level.cols * TILE_SIZE - 180 + END_PROP_OFFSET_TILES * TILE_SIZE;
  const midground = config.midground.placements.map(placement => {
    const asset = config.midground.assets[placement.assetId];
    if (!asset) {
      throw new Error(`Unknown or unloaded Level ${level.levelIndex + 1} midground asset "${placement.assetId}".`);
    }
    const height = placement.width * asset.frame.height / asset.frame.width;
    return {
      ...placement,
      frame: asset.frame,
      destructionFrame: asset.destructionFrame,
      height,
      y: placement.anchor === 'floor' ? floorY - height : placement.y
    };
  });
  visuals.midground = midground;
  visuals.anchors = {
    start: { x: 0, y: floorY },
    end: { x: endX, y: floorY }
  };
  return visuals;
}

function level4MidgroundPlacements(level, config) {
  const { columns, rows, stepX, stepY } = config.placementGrid;
  const assetIds = Object.keys(config.assets);
  const placements = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const assetIndex = (row * 5 + col * 7) % assetIds.length;
      const assetId = assetIds[assetIndex];
      const asset = config.assets[assetId];
      placements.push({
        id: `l4-machine-${row}-${col}`,
        assetId,
        x: col * stepX + 55 + (row * 97 + col * 41) % 300,
        y: row * stepY + 70 + (col * 83 + row * 59) % 430,
        width: asset.width,
        anchor: asset.anchor
      });
    }
  }
  const worldWidth = level.cols * TILE_SIZE;
  const worldHeight = level.rows * TILE_SIZE;
  return placements.filter(placement =>
    placement.x < worldWidth && placement.y < worldHeight);
}

export function createVerticalLevelVisuals(level) {
  const config = VERTICAL_LEVEL_VISUALS[level.levelIndex];
  if (!config) {
    throw new Error(`No vertical environment is configured for level ${level.levelIndex + 1}.`);
  }
  const visuals = createTileVisuals(level);
  const placements = config.midground.placements ??
    level4MidgroundPlacements(level, config.midground);
  visuals.midground = placements.map(placement => {
    const asset = config.midground.assets[placement.assetId];
    if (!asset || asset.referenceOnly) {
      throw new Error(`Unknown or non-placeable Level ${level.levelIndex + 1} midground asset "${placement.assetId}".`);
    }
    const width = placement.width ?? asset.width;
    const height = width * asset.frame.height / asset.frame.width;
    const anchor = placement.anchor ?? asset.anchor;
    const x = placement.x * VERTICAL_MIDGROUND_PARALLAX;
    const anchorY = placement.y * VERTICAL_MIDGROUND_PARALLAX;
    const y = anchor === 'bottom'
      ? anchorY - height
      : anchor === 'center'
        ? anchorY - height / 2
        : anchorY;
    return { ...placement, anchor, x, width, height, y, frame: asset.frame };
  });
  visuals.slideSprites = new Map();
  for (let row = 0; row < level.rows; row++) {
    for (let col = 0; col < level.cols; col++) {
      const tile = level.tileAt(col, row);
      if (tile !== TILE_SLIDE_LEFT && tile !== TILE_SLIDE_RIGHT) continue;
      const variant = positiveModulo(col * 17 + row * 31, 3);
      const orientation = tile === TILE_SLIDE_LEFT ? 'upRight' : 'upLeft';
      visuals.slideSprites.set(TILE_KEY(col, row, level.cols),
        `${orientation}${String.fromCharCode(65 + variant)}`);
    }
  }
  const goal = level.goalOverlay ?? level.tiles.reduce((found, row, y) => {
    if (found) return found;
    const x = row.indexOf(4);
    return x < 0 ? null : { x, y };
  }, null);
  visuals.anchors = {
    start: {
      x: level.playerStart.x * TILE_SIZE,
      y: (level.rows - 1) * TILE_SIZE
    },
    end: goal ? {
      x: goal.x * TILE_SIZE + TILE_SIZE / 2,
      y: (goal.y + 1) * TILE_SIZE
    } : null
  };
  return visuals;
}

export function positiveModulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

export function drawLevel1Background(ctx, cameraX) {
  const { image } = getAsset('background');
  const width = DESTINATION_SIZES.backgroundWidth;
  const height = image.naturalHeight * width / image.naturalWidth;
  const offsetX = -Math.round(positiveModulo(cameraX * BACKGROUND_PARALLAX, width));
  ctx.imageSmoothingEnabled = false;
  for (let x = offsetX - width; x < CANVAS_W + width; x += width) {
    ctx.drawImage(image, x, 0, width, height);
  }
}

function level3ZoneAlpha(zone, worldY) {
  const halfTransition = LEVEL3_BACKGROUND_TRANSITION_PX / 2;
  const clamp = value => Math.max(0, Math.min(1, value));
  let alpha = 1;
  if (zone.top > 0) {
    alpha = Math.min(alpha,
      clamp((worldY - zone.top + halfTransition) / LEVEL3_BACKGROUND_TRANSITION_PX));
  }
  const worldBottom = LEVEL3_BACKGROUND_ZONES[LEVEL3_BACKGROUND_ZONES.length - 1].bottom;
  if (zone.bottom < worldBottom) {
    alpha = Math.min(alpha,
      clamp((zone.bottom + halfTransition - worldY) / LEVEL3_BACKGROUND_TRANSITION_PX));
  }
  return alpha;
}

export function getLevel3BackgroundBlend(worldY) {
  if (!Number.isFinite(worldY)) {
    throw new TypeError('Level 3 background world Y must be a finite number.');
  }
  return LEVEL3_BACKGROUND_ZONES
    .map(zone => ({ zone: zone.zone, alpha: level3ZoneAlpha(zone, worldY) }))
    .filter(layer => layer.alpha > 0);
}

export function getLevel3BackgroundTileOffset(cameraX, cameraY, tileWidth, tileHeight) {
  return {
    x: -Math.round(positiveModulo(cameraX * BACKGROUND_PARALLAX, tileWidth)),
    y: -Math.round(positiveModulo(cameraY * BACKGROUND_PARALLAX, tileHeight))
  };
}

function getLevel3BackgroundLayer(zoneId) {
  let layer = level3BackgroundLayers.get(zoneId);
  if (layer) return layer;
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create a Level 3 background layer.');
  layer = { canvas, context };
  level3BackgroundLayers.set(zoneId, layer);
  return layer;
}

function drawLevel3ZoneMask(context, zone, cameraY, worldBottom) {
  const halfTransition = LEVEL3_BACKGROUND_TRANSITION_PX / 2;
  let gradient = null;
  if (zone.top > 0 &&
      cameraY < zone.top + halfTransition &&
      cameraY + CANVAS_H > zone.top - halfTransition) {
    gradient = context.createLinearGradient(
      0, zone.top - halfTransition - cameraY,
      0, zone.top + halfTransition - cameraY
    );
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(1, 'rgba(255,255,255,1)');
  } else if (zone.bottom < worldBottom &&
      cameraY < zone.bottom + halfTransition &&
      cameraY + CANVAS_H > zone.bottom - halfTransition) {
    gradient = context.createLinearGradient(
      0, zone.bottom - halfTransition - cameraY,
      0, zone.bottom + halfTransition - cameraY
    );
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
  }

  context.globalCompositeOperation = 'destination-in';
  context.fillStyle = gradient ?? '#fff';
  context.fillRect(0, 0, CANVAS_W, CANVAS_H);
  context.globalCompositeOperation = 'source-over';
}

export function drawLevel3Background(ctx, cameraX, cameraY) {
  const worldBottom = LEVEL3_BACKGROUND_ZONES[LEVEL3_BACKGROUND_ZONES.length - 1].bottom;
  const halfTransition = LEVEL3_BACKGROUND_TRANSITION_PX / 2;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  for (const zone of LEVEL3_BACKGROUND_ZONES) {
    const visibleTop = zone.top === 0 ? zone.top : zone.top - halfTransition;
    const visibleBottom = zone.bottom === worldBottom
      ? zone.bottom : zone.bottom + halfTransition;
    if (cameraY >= visibleBottom || cameraY + CANVAS_H <= visibleTop) continue;

    const { image } = getAsset(`level3-background:${zone.zone}`);
    const tileWidth = CANVAS_W;
    const tileHeight = image.naturalHeight * tileWidth / image.naturalWidth;
    const offset = getLevel3BackgroundTileOffset(
      cameraX, cameraY, tileWidth, tileHeight
    );
    const layer = getLevel3BackgroundLayer(zone.zone);
    const layerContext = layer.context;
    layerContext.save();
    layerContext.globalCompositeOperation = 'source-over';
    layerContext.clearRect(0, 0, CANVAS_W, CANVAS_H);
    for (let y = offset.y - tileHeight; y < CANVAS_H + tileHeight; y += tileHeight) {
      for (let x = offset.x - tileWidth; x < CANVAS_W + tileWidth; x += tileWidth) {
        layerContext.drawImage(image, x, y, tileWidth, tileHeight);
      }
    }
    drawLevel3ZoneMask(layerContext, zone, cameraY, worldBottom);
    layerContext.restore();
    ctx.drawImage(layer.canvas, 0, 0);
  }

  ctx.restore();
}

export function drawLevel4Background(ctx, cameraX, cameraY) {
  const { image } = getAsset('vertical:3:background');
  const tileWidth = CANVAS_W;
  const tileHeight = image.naturalHeight * tileWidth / image.naturalWidth;
  const offset = getLevel3BackgroundTileOffset(
    cameraX, cameraY, tileWidth, tileHeight
  );
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let y = offset.y - tileHeight; y < CANVAS_H + tileHeight; y += tileHeight) {
    for (let x = offset.x - tileWidth; x < CANVAS_W + tileWidth; x += tileWidth) {
      ctx.drawImage(image, x, y, tileWidth, tileHeight);
    }
  }
  ctx.restore();
}

export function drawLevel1Scenery(ctx, placements, camera) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const placement of placements) {
    const asset = sceneryAssets.get(placement.assetId);
    if (!asset) throw new Error(`Unknown or unloaded Level 1 scenery asset "${placement.assetId}".`);
    if (placement.x + placement.width < camera.x ||
        placement.x > camera.x + CANVAS_W ||
        placement.y + placement.height < camera.y ||
        placement.y > camera.y + CANVAS_H) continue;
    const bounds = asset.bounds;
    ctx.drawImage(asset.image, bounds.x, bounds.y, bounds.width, bounds.height,
      placement.x, placement.y, placement.width, placement.height);
  }
  ctx.restore();
}

export function drawShopFloorTile(ctx, tileColumn, x, y, destroyed = false) {
  const { image } = getAsset(destroyed ? 'floor-destruction:5' : 'floor');
  const moduleIndex = positiveModulo(tileColumn, FLOOR_FRAME.count);
  const sourceX = moduleIndex * FLOOR_FRAME.width;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, sourceX, FLOOR_FRAME.y, FLOOR_FRAME.width, FLOOR_FRAME.height,
    x, y, DESTINATION_SIZES.floor.width, DESTINATION_SIZES.floor.height);
}

export function drawLevel1Solid(ctx, x, y, spriteName, levelIndex = 0) {
  const config = HORIZONTAL_LEVEL_VISUALS[levelIndex];
  const frame = config.crates?.frames[spriteName];
  ctx.imageSmoothingEnabled = false;
  if (frame) {
    const { image } = getAsset(`crates:${levelIndex}`);
    ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
      x, y, DESTINATION_SIZES.solid.width, DESTINATION_SIZES.solid.height);
  } else {
    const { image, trim } = getAsset(`solid:${spriteName}`);
    ctx.drawImage(image, trim.x, trim.y, trim.width, trim.height,
      x, y, DESTINATION_SIZES.solid.width, DESTINATION_SIZES.solid.height);
  }
}

export function drawLevel1Platform(ctx, x, y, variant, levelIndex = 0) {
  const config = HORIZONTAL_LEVEL_VISUALS[levelIndex];
  const { image } = getAsset(`platforms:${levelIndex}`);
  const frame = config?.platforms.frames[variant];
  if (!frame) throw new Error(`Unknown Level ${levelIndex + 1} platform frame "${variant}".`);
  const destinationHeight = DESTINATION_SIZES.platformWidth * frame.height / frame.width;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
    x, y, DESTINATION_SIZES.platformWidth, destinationHeight);
}

function drawTrimmed(ctx, key, x, y, width) {
  const { image, trim } = getAsset(key);
  const height = width * trim.height / trim.width;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, trim.x, trim.y, trim.width, trim.height,
    x, y, width, height);
  return { width, height };
}

export function drawLevel1Props(ctx, visuals, level) {
  const start = visuals.anchors.start;
  const startMetrics = getAsset('start:0').trim;
  const startWidth = HORIZONTAL_LEVEL_VISUALS[0].start.width;
  const startHeight = startWidth * startMetrics.height / startMetrics.width;
  drawTrimmed(ctx, 'start:0', start.x, start.y - startHeight, startWidth);

  const end = visuals.anchors.end;
  const endWidth = HORIZONTAL_LEVEL_VISUALS[0].end.width;
  const endMetrics = getAsset('end:0').trim;
  const endHeight = endWidth * endMetrics.height / endMetrics.width;
  drawTrimmed(ctx, 'end:0', end.x, end.y - endHeight, endWidth);
}

export function drawHorizontalLevelMidground(ctx, visuals, level, destroyedFixtures, camera) {
  if (!visuals?.midground) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const placement of visuals.midground) {
    const isDestroyed = level.levelIndex === 4 &&
      destroyedFixtures?.has(placement.id) && placement.destructionFrame;
    const frame = placement.frame;
    const image = isDestroyed
      ? getAsset('midground-destruction:4').image
      : getAsset(`midground:${level.levelIndex}`).image;
    const width = placement.width;
    const height = width * frame.height / frame.width;
    const y = placement.anchor === 'floor'
      ? (level.rows - 1) * TILE_SIZE - height
      : placement.y;
    if (!visibleInView(placement.x, y, width, height, camera)) continue;
    ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
      placement.x, y, width, height);
  }
  ctx.restore();
}

export function drawHorizontalLevelProps(ctx, visuals, level) {
  if (level.levelIndex === 0) {
    drawLevel1Props(ctx, visuals, level);
    return;
  }
  const config = HORIZONTAL_LEVEL_VISUALS[level.levelIndex];
  const floorY = (level.rows - 1) * TILE_SIZE;
  const startMetrics = getAsset(`start:${level.levelIndex}`).trim;
  const startHeight = config.start.width * startMetrics.height / startMetrics.width;
  drawTrimmed(ctx, `start:${level.levelIndex}`, visuals.anchors.start.x,
    floorY - startHeight, config.start.width);

  if (config.end.fullHeight) {
    const endMetrics = getAsset(`end:${level.levelIndex}`).trim;
    const endHeight = level.rows * TILE_SIZE;
    const endWidth = endHeight * endMetrics.width / endMetrics.height;
    drawTrimmed(ctx, `end:${level.levelIndex}`,
      level.cols * TILE_SIZE - endWidth, 0, endWidth);
    return;
  }
  const endMetrics = getAsset(`end:${level.levelIndex}`).trim;
  const endHeight = config.end.width * endMetrics.height / endMetrics.width;
  drawTrimmed(ctx, `end:${level.levelIndex}`, visuals.anchors.end.x,
    floorY - endHeight, config.end.width);
}

export function drawVerticalLevelMidground(ctx, visuals, level, camera) {
  const config = VERTICAL_LEVEL_VISUALS[level.levelIndex];
  if (!config || !visuals?.midground) return;
  const image = getAsset(`vertical:${level.levelIndex}:midground`).image;
  const parallaxCamera = {
    x: camera.x * VERTICAL_MIDGROUND_PARALLAX,
    y: camera.y * VERTICAL_MIDGROUND_PARALLAX
  };
  ctx.save();
  ctx.translate(camera.x * (1 - VERTICAL_MIDGROUND_PARALLAX),
    camera.y * (1 - VERTICAL_MIDGROUND_PARALLAX));
  ctx.imageSmoothingEnabled = false;
  for (const placement of visuals.midground) {
    if (!visibleInView(placement.x, placement.y, placement.width,
        placement.height, parallaxCamera)) continue;
    ctx.drawImage(image, placement.frame.x, placement.frame.y,
      placement.frame.width, placement.frame.height,
      placement.x, placement.y, placement.width, placement.height);
  }
  ctx.restore();
}

function drawVerticalMarker(ctx, levelIndex, assetType, anchorX, anchorY) {
  const config = VERTICAL_LEVEL_VISUALS[levelIndex][assetType];
  const { image } = getAsset(`vertical:${levelIndex}:${assetType}`);
  const width = config.width;
  const height = width * config.frame.height / config.frame.width;
  const x = anchorX - (config.anchor?.x ?? 0) * width;
  const y = anchorY - (config.anchor?.y ?? 0) * height;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, config.frame.x, config.frame.y,
    config.frame.width, config.frame.height, x, y, width, height);
}

export function drawVerticalLevelProps(ctx, visuals, level) {
  if (!visuals?.anchors) return;
  if (level.levelIndex === 2) {
    drawVerticalMarker(ctx, level.levelIndex, 'start',
      visuals.anchors.start.x + TILE_SIZE, visuals.anchors.start.y);
    if (visuals.anchors.end) {
      drawVerticalMarker(ctx, level.levelIndex, 'end',
        visuals.anchors.end.x, visuals.anchors.end.y);
    }
    return;
  }

  const config = VERTICAL_LEVEL_VISUALS[level.levelIndex];
  const start = config.start;
  const end = config.end;
  const { image: startImage } = getAsset(`vertical:${level.levelIndex}:start`);
  const { image: endImage } = getAsset(`vertical:${level.levelIndex}:end`);
  const startHeight = start.width * start.frame.height / start.frame.width;
  const endHeight = end.width * end.frame.height / end.frame.width;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(startImage, start.frame.x, start.frame.y,
    start.frame.width, start.frame.height, 0, 0, start.width, startHeight);
  ctx.drawImage(endImage, end.frame.x, end.frame.y,
    end.frame.width, end.frame.height,
    level.cols * TILE_SIZE - end.width,
    level.rows * TILE_SIZE - endHeight, end.width, endHeight);
}

export function drawVerticalLevelSolid(ctx, x, y, spriteName, levelIndex) {
  const config = VERTICAL_LEVEL_VISUALS[levelIndex];
  if (levelIndex === 2) {
    const frameName = {
      pillar_top: 'crate_stack_top',
      pillar_middle: 'crate_stack_middle',
      pillar_bottom: 'crate_stack_bottom',
      beam_left: 'crate_single',
      beam_middle: 'crate_single',
      beam_right: 'crate_single',
      junction_left_down: 'crate_single',
      junction_right_down: 'crate_single',
      solid_fallback: 'crate_single'
    }[spriteName] ?? spriteName;
    const frame = config.crates.frames[frameName];
    if (!frame) throw new Error(`Unknown Level 3 solid frame "${frameName}".`);
    const { image } = getAsset(`vertical:${levelIndex}:crates`);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
      x, y, TILE_SIZE, TILE_SIZE);
    return;
  }

  const frameName = {
    crate_single: 'machine_single',
    crate_stack_bottom: 'machine_stack_bottom',
    crate_stack_middle: 'machine_stack_middle',
    crate_stack_top: 'machine_stack_top',
    vent_ceiling_mount: 'service_trunk_top',
    vent_middle: 'service_trunk_middle',
    vent_bottom: 'service_trunk_bottom'
  }[spriteName] ?? spriteName;
  const frame = config.solids.frames[frameName];
  if (!frame) {
    throw new Error(`Unknown Level 4 solid frame "${frameName}".`);
  }
  const { image } = getAsset(`vertical:${levelIndex}:solids`);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
    x, y, TILE_SIZE, TILE_SIZE);
}

export function drawVerticalLevelPlatform(ctx, x, y, variant, levelIndex) {
  const config = VERTICAL_LEVEL_VISUALS[levelIndex];
  const frame = config.platforms.frames[variant];
  if (!frame) {
    throw new Error(`Unknown Level ${levelIndex + 1} platform frame "${variant}".`);
  }
  const { image } = getAsset(`vertical:${levelIndex}:platforms`);
  const height = TILE_SIZE * frame.height / frame.width;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
    x, y, TILE_SIZE, height);
}

export function drawVerticalLevelSlide(ctx, x, y, frameName, levelIndex) {
  const config = VERTICAL_LEVEL_VISUALS[levelIndex];
  const frame = config.slides.frames[frameName];
  if (!frame) {
    throw new Error(`Unknown Level ${levelIndex + 1} slide frame "${frameName}".`);
  }
  const { image } = getAsset(`vertical:${levelIndex}:slides`);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
    x, y, TILE_SIZE, TILE_SIZE);
}

export function drawLevel4Spinner(ctx, prop, position) {
  const config = VERTICAL_LEVEL_VISUALS[3].spinner;
  const { image } = getAsset('vertical:3:spinner');
  const { centralDriveGear, rigidArm, impactHead } = config.frames;
  const pivotX = prop.x * TILE_SIZE;
  const pivotY = prop.y * TILE_SIZE;
  const armLength = prop.armLength ?? 96;
  const ballRadius = prop.ballRadius ?? 24;
  const armScale = armLength / rigidArm.sourceLength;
  const armThicknessScale = 16 / rigidArm.frame.height;
  const gearScale = armScale;
  const headScale = ballRadius / impactHead.sourceRadius;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(pivotX, pivotY);
  ctx.rotate(position.angle);
  ctx.drawImage(image,
    centralDriveGear.frame.x, centralDriveGear.frame.y,
    centralDriveGear.frame.width, centralDriveGear.frame.height,
    -centralDriveGear.anchor.x * gearScale,
    -centralDriveGear.anchor.y * gearScale,
    centralDriveGear.frame.width * gearScale,
    centralDriveGear.frame.height * gearScale);
  ctx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(pivotX, pivotY);
  ctx.rotate(position.angle);
  ctx.drawImage(image,
    rigidArm.frame.x, rigidArm.frame.y,
    rigidArm.frame.width, rigidArm.frame.height,
    -rigidArm.pivot.x * armScale,
    -rigidArm.pivot.y * armThicknessScale,
    rigidArm.frame.width * armScale,
    rigidArm.frame.height * armThicknessScale);
  ctx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(position.x, position.y);
  ctx.rotate(position.angle);
  ctx.drawImage(image,
    impactHead.frame.x, impactHead.frame.y,
    impactHead.frame.width, impactHead.frame.height,
    -impactHead.anchor.x * headScale,
    -impactHead.anchor.y * headScale,
    impactHead.frame.width * headScale,
    impactHead.frame.height * headScale);
  ctx.restore();
}

export function drawLevel5Debris(ctx, pieces, camera) {
  if (!pieces?.length) return;
  const { image } = getAsset('debris:5');
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const piece of pieces) {
    const frame = debrisSourceFrame(piece.frameIndex);
    const width = piece.size;
    const height = width * LEVEL5_DEBRIS_SHEET.cellHeight /
      LEVEL5_DEBRIS_SHEET.cellWidth;
    if (!visibleInView(piece.x - width / 2, piece.y - height / 2,
        width, height, camera)) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, piece.life / 0.18);
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.angle);
    ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
      -width / 2, -height / 2, width, height);
    ctx.restore();
  }
  ctx.restore();
}

export function drawLevel5DestructionEffects(ctx, effects, camera) {
  if (!effects?.length) return;
  const { image } = getAsset('debris:5');
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const effect of effects) {
    const frame = debrisSourceFrame(effect.frameIndex);
    const width = effect.width;
    const height = width * LEVEL5_DEBRIS_SHEET.cellHeight /
      LEVEL5_DEBRIS_SHEET.cellWidth;
    const x = effect.x - width / 2;
    const y = effect.y - height;
    if (!visibleInView(x, y, width, height, camera)) continue;
    ctx.globalAlpha = Math.min(1, effect.life / 0.2);
    ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height,
      x, y, width, height);
  }
  ctx.restore();
}

function debrisSourceFrame(frameIndex) {
  const { cellWidth, cellHeight, columns, rows } = LEVEL5_DEBRIS_SHEET;
  if (!Number.isInteger(frameIndex) || frameIndex < 0 ||
      frameIndex >= columns * rows) {
    throw new RangeError(`Unknown Level 5 debris frame "${frameIndex}".`);
  }
  return {
    x: (frameIndex % columns) * cellWidth,
    y: Math.floor(frameIndex / columns) * cellHeight,
    width: cellWidth,
    height: cellHeight
  };
}

function visibleInView(x, y, width, height, camera) {
  return x + width >= camera.x && x <= camera.x + CANVAS_W &&
    y + height >= camera.y && y <= camera.y + CANVAS_H;
}

export function drawEnvironmentDebug(ctx, level, visuals, camera) {
  if (!ENVIRONMENT_DEBUG) return;
  ctx.save();
  ctx.font = '8px monospace';
  ctx.lineWidth = 1;
  for (let row = 0; row < level.rows; row++) {
    for (let col = 0; col < level.cols; col++) {
      const tile = level.tileAt(col, row);
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;
      if (!visibleInView(x, y, TILE_SIZE, TILE_SIZE, camera)) continue;
      if (tile === TILE_SOLID) {
        ctx.fillStyle = row === level.rows - 1
          ? 'rgba(255,220,0,0.18)' : 'rgba(255,0,0,0.13)';
        ctx.strokeStyle = '#ff7777';
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        const sprite = visuals?.solidSprites.get(TILE_KEY(col, row, level.cols));
        if (sprite) {
          ctx.fillStyle = '#fff';
          ctx.fillText(sprite, x + 1, y + 8);
        }
      } else if (tile === TILE_PLATFORM) {
        ctx.strokeStyle = '#36f5ff';
        ctx.beginPath();
        ctx.moveTo(x, y + 0.5);
        ctx.lineTo(x + TILE_SIZE, y + 0.5);
        ctx.stroke();
        const frame = visuals?.platformSprites.get(TILE_KEY(col, row, level.cols));
        if (frame) {
          ctx.fillStyle = '#fff';
          ctx.fillText(frame, x + 1, y + 8);
        }
      }
    }
  }

  const scenery = visuals?.midground ?? level.scenery ?? [];
  for (const placement of scenery) {
    if (!visibleInView(placement.x, placement.y, placement.width, placement.height, camera)) continue;
    ctx.fillStyle = '#fff';
    ctx.fillText(`${placement.assetId} ${placement.anchor}`, placement.x + 1, placement.y + 8);
  }

  if (level.levelIndex === 4) {
    for (const destroyed of level._destroyedTiles.values()) {
      const x = destroyed.col * TILE_SIZE;
      const y = destroyed.row * TILE_SIZE;
      if (!visibleInView(x, y, TILE_SIZE, TILE_SIZE, camera)) continue;
      ctx.fillStyle = '#fff';
      ctx.fillText('DESTROYED', x + 1, y + 8);
    }
  }

  if (visuals) {
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#ffe05c';
    for (const component of visuals.components) {
      const x = component.minCol * TILE_SIZE;
      const y = component.minRow * TILE_SIZE;
      const width = (component.maxCol - component.minCol + 1) * TILE_SIZE;
      const height = (component.maxRow - component.minRow + 1) * TILE_SIZE;
      if (visibleInView(x, y, width, height, camera)) {
        ctx.strokeRect(x + 1, y + 1, width - 2, height - 2);
      }
    }
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = '#4eff9a';
    for (const run of visuals.platformRuns) {
      if (visibleInView(run.x, run.y, run.width, run.height, camera)) {
        ctx.strokeRect(run.x + 1, run.y + 1, run.width - 2, run.height - 2);
      }
    }
    ctx.setLineDash([]);
    for (const anchor of Object.values(visuals.anchors)) {
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(anchor.x - 6, anchor.y);
      ctx.lineTo(anchor.x + 6, anchor.y);
      ctx.moveTo(anchor.x, anchor.y - 6);
      ctx.lineTo(anchor.x, anchor.y + 6);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = '8px monospace';
  ctx.fillStyle = '#f9f2df';
  ctx.fillText(`LEVEL: ${level.levelIndex + 1} BG: ${BACKGROUND_PARALLAX.toFixed(2)} MID: ${MIDGROUND_PARALLAX.toFixed(2)} WORLD: 1.00`, 8, 112);
  if (level.levelIndex === 4) {
    ctx.fillText(`DESTRUCTION STATE: ${level._destroyedTiles.size} TILES / ${level._destroyedFixtures.size} FIXTURES`, 8, 122);
  } else if (level.levelIndex === 2) {
    const centerY = camera.y + CANVAS_H / 2;
    const zone = LEVEL3_BACKGROUND_ZONES.find(item =>
      centerY >= item.top && centerY < item.bottom
    ) ?? LEVEL3_BACKGROUND_ZONES[LEVEL3_BACKGROUND_ZONES.length - 1];
    const distanceToNext = zone.top === 0
      ? 'TOP'
      : `${Math.max(0, centerY - zone.top).toFixed(0)}px`;
    const file = zone.path.split('/').pop();
    ctx.fillText(`L3 BG Y:${camera.y.toFixed(1)} ZONE:${zone.zone} RANGE:${zone.top}-${zone.bottom} NEXT:${distanceToNext}`, 8, 122);
    ctx.fillText(`TEXTURE:${file} PARALLAX:X${BACKGROUND_PARALLAX.toFixed(2)} Y${BACKGROUND_PARALLAX.toFixed(2)}`, 8, 132);
  }
  ctx.restore();
}

export { isGlobalFloorLevel };
