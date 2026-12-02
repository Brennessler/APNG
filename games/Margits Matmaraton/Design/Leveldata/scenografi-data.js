export const SCENERY_FORMAT = 'margits-matmaraton-scenography';
export const SCENERY_VERSION = 1;
export const SCENERY_TILE_SIZE = 32;

const midground = '../envir/Level1&2&5/Level1/midground/';

export const SCENERY_ASSETS = [
  {
    id: 'baking-counter', label: 'Bakery counter', category: 'Bakery',
    source: `${midground}baking-l1.webp`, region: { x: 0, y: 0, width: 400, height: 205 },
    anchor: 'floor'
  },
  {
    id: 'baking-shelf', label: 'Bakery shelf', category: 'Bakery',
    source: `${midground}baking-l1.webp`, region: { x: 400, y: 0, width: 450, height: 205 },
    anchor: 'floor'
  },
  {
    id: 'baking-case', label: 'Bakery case', category: 'Bakery',
    source: `${midground}baking-l1.webp`, region: { x: 850, y: 0, width: 395, height: 205 },
    anchor: 'floor'
  },
  {
    id: 'bread-low', label: 'Bread low', category: 'Bakery',
    source: `${midground}bread-low.webp`, anchor: 'floor'
  },
  {
    id: 'bread-mid', label: 'Bread mid', category: 'Bakery',
    source: `${midground}bread-mid.webp`, anchor: 'floor'
  },
  {
    id: 'bread-tall', label: 'Bread tall', category: 'Bakery',
    source: `${midground}bread-tall.webp`, anchor: 'floor'
  },
  {
    id: 'fika-low', label: 'Fika low', category: 'Bakery',
    source: `${midground}fika-low.webp`, anchor: 'floor'
  },
  {
    id: 'fika-midminus', label: 'Fika mid-minus', category: 'Bakery',
    source: `${midground}fika-midminus.webp`, anchor: 'floor'
  },
  {
    id: 'fika-midplus', label: 'Fika mid-plus', category: 'Bakery',
    source: `${midground}fika-midplus.webp`, anchor: 'floor'
  },
  {
    id: 'sign-nybakat', label: 'Sign: Nybakat', category: 'Signs',
    source: `${midground}signs-l1.webp`, region: { x: 0, y: 0, width: 450, height: 142 },
    anchor: 'wall-center'
  },
  {
    id: 'sign-bageri', label: 'Sign: Bageri', category: 'Signs',
    source: `${midground}signs-l1.webp`, region: { x: 450, y: 0, width: 450, height: 142 },
    anchor: 'wall-center'
  },
  {
    id: 'sign-brod-fika', label: 'Sign: Bröd & Fika', category: 'Signs',
    source: `${midground}signs-l1.webp`, region: { x: 900, y: 0, width: 337, height: 142 },
    anchor: 'wall-center'
  },
  {
    id: 'wreath', label: 'Wreath', category: 'Decor',
    source: `${midground}decore.webp`, region: { x: 0, y: 0, width: 200, height: 122 },
    anchor: 'wall-center'
  },
  {
    id: 'garland', label: 'Garland', category: 'Decor',
    source: `${midground}decore.webp`, region: { x: 200, y: 0, width: 500, height: 122 },
    anchor: 'wall-upper'
  },
  {
    id: 'hanging-stars', label: 'Hanging stars', category: 'Decor',
    source: `${midground}decore.webp`, region: { x: 700, y: 0, width: 345, height: 122 },
    anchor: 'ceiling'
  }
];

export const SCENERY_ANCHORS = [
  'floor', 'lower-wall', 'wall-center', 'wall-upper', 'ceiling', 'free'
];

export function measureVisibleBounds(image, region = null) {
  const source = region ?? {
    x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight
  };
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not inspect a scenery asset.');
  context.drawImage(image, source.x, source.y, source.width, source.height,
    0, 0, source.width, source.height);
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
    throw new Error('A scenery asset crop contains no visible pixels.');
  }
  return {
    x: source.x + left,
    y: source.y + top,
    width: right - left + 1,
    height: bottom - top + 1
  };
}

export function createSceneryDesign(levels, objectsByLevel) {
  return {
    format: SCENERY_FORMAT,
    version: SCENERY_VERSION,
    coordinateSpace: 'world-pixels',
    tileSize: SCENERY_TILE_SIZE,
    description: 'Scenery-only layout. Contains no gameplay geometry or logic.',
    levels: levels.map((level, index) => ({
      levelIndex: level.levelIndex ?? index,
      name: level.name,
      columns: level.columns,
      rows: level.rows,
      objects: JSON.parse(JSON.stringify(objectsByLevel[index] ?? []))
    }))
  };
}

export function validateSceneryDesign(data, levels) {
  if (!data || data.format !== SCENERY_FORMAT || data.version !== SCENERY_VERSION ||
      data.coordinateSpace !== 'world-pixels' || data.tileSize !== SCENERY_TILE_SIZE ||
      !Array.isArray(data.levels) || data.levels.length !== levels.length) {
    throw new Error('This is not a compatible scenery design file.');
  }
  const assetIds = new Set(SCENERY_ASSETS.map(asset => asset.id));
  const seenLevels = new Set();
  for (const entry of data.levels) {
    if (!entry || !Number.isInteger(entry.levelIndex) || entry.levelIndex < 0 ||
        entry.levelIndex >= levels.length) {
      throw new Error('The scenery file has missing or incompatible level data.');
    }
    const level = levels[entry.levelIndex];
    if (!level || seenLevels.has(entry.levelIndex) || entry.name !== level.name ||
        entry.columns !== level.columns || entry.rows !== level.rows ||
        !Array.isArray(entry.objects)) {
      throw new Error('The scenery file has missing or incompatible level data.');
    }
    seenLevels.add(entry.levelIndex);
    const seenObjects = new Set();
    for (const object of entry.objects) {
      if (!object || typeof object.id !== 'string' || !object.id ||
          seenObjects.has(object.id) || !assetIds.has(object.assetId) ||
          ![object.x, object.y, object.width, object.height].every(Number.isFinite) ||
          object.x < 0 || object.y < 0 || object.width <= 0 || object.height <= 0 ||
          object.x + object.width > level.columns * SCENERY_TILE_SIZE ||
          object.y + object.height > level.rows * SCENERY_TILE_SIZE ||
          !SCENERY_ANCHORS.includes(object.anchor)) {
        throw new Error(`Scenery object in ${entry.name} is invalid or outside the level.`);
      }
      seenObjects.add(object.id);
    }
  }
  if (seenLevels.size !== levels.length) {
    throw new Error('The scenery file must include each current level exactly once.');
  }
  return true;
}
