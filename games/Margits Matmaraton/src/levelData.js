import {
  TILE_EMPTY, TILE_SOLID, TILE_PLATFORM, TILE_SPIKE, TILE_GOAL
} from './constants.js';
import level1Design from './level1Design.js';
import level1Scenery from './level1Scenery.js';
import level2Design from './level2Design.js';
import level3Design from './level3Design.js';
import level4Design from './level4Design.js';
import level5Design from './level5Design.js';

const LEVEL_NAMES = [
  '1. Entré och nybakt',
  '2. Kött & fisk',
  '3. Konservhyllorna',
  '4. Pantmaskinen',
  '5. Systembolaget'
];

const DEPARTMENTS = [
  {
    name: LEVEL_NAMES[0],
    sign: 'ENTRANCE  •  BAKERY  •  FRESH BREAD',
    theme: { wall: 9, ceiling: 7, shelf: 8, floor: 9, accent: 12, sign: 10, holiday: 11, cold: 4, variety: 0, signText: 'BAKERY', shortSign: 'FRESH BREAD' },
    columns: 160,
    timeLimit: 200,
    // Entrance, bread displays, first customer, bakery aisle, and exit.
    platforms: [[11, 17, 9], [28, 34, 9], [48, 53, 9], [74, 81, 9], [102, 107, 8], [126, 133, 9], [146, 147, 8], [155, 157, 8]],
    crates: [25, 64, 94, 121, 141],
    stacks: [[145, 8], [154, 8]],
    hazards: [42, 88, 134],
    gaps: [[20, 22], [55, 57], [82, 84]],
    collectibles: [
      ['cat-ears', 4, 10], ['yarn', 12, 8], ['cat-mug', 16, 8],
      ['bag-bags', 30, 8], ['coupon', 33, 8], ['cat-photo', 39, 7],
      ['cat-food', 50, 8], ['yarn', 53, 8], ['catnip', 65, 8],
      ['cat-gift', 76, 8], ['cat-photo', 80, 8], ['open-cat-food', 91, 10],
      ['toy-mouse', 104, 7], ['cat-ears', 107, 7], ['coupon', 116, 10],
      ['bag-bags', 128, 8], ['cat-mug', 133, 8], ['cat-gift', 151, 10]
    ],
    powerUps: [],
    enemies: [
      { type: 'ground', x: 37, y: 10, speed: 45, variant: 'cart', patrol: [36, 39] },
      { type: 'ground', x: 69, y: 10, speed: 50, variant: 'cart', patrol: [68, 71] },
      { type: 'ground', x: 113, y: 10, speed: 54, variant: 'cart', patrol: [112, 115] }
    ]
  },
  {
    name: LEVEL_NAMES[1],
    sign: 'MEAT  •  SEAFOOD  •  DELI',
    theme: { wall: 3, ceiling: 6, shelf: 2, floor: 4, accent: 11, sign: 7, holiday: 11, cold: 5, variety: 1, signText: 'SEAFOOD', shortSign: 'MEAT & FISH' },
    columns: 172,
    timeLimit: 220,
    // Coolers, spills, customer traffic, alternate displays, and the deli exit.
    platforms: [[10, 14, 9], [24, 30, 9], [43, 47, 8], [58, 63, 9], [76, 80, 8], [91, 97, 9], [112, 117, 8], [136, 142, 9], [153, 159, 8]],
    crates: [39, 71, 104, 129, 149],
    stacks: [[43, 6], [76, 6], [112, 6], [149, 6]],
    hazards: [12, 24, 34, 35, 54, 67, 84, 108, 124, 145, 163],
    gaps: [[18, 21], [98, 101], [132, 135]],
    collectibles: [
      ['cat-food', 4, 10], ['open-cat-food', 11, 8], ['porcelain-cat', 14, 8],
      ['cat-photo', 26, 8], ['litter', 30, 8], ['catnip', 34, 7],
      ['cat-gift', 45, 7], ['slipper', 53, 8], ['bag-bags', 60, 8],
      ['cat-mug', 68, 8], ['toy-mouse', 78, 7], ['yarn', 85, 7],
      ['cat-food', 94, 8], ['coupon', 106, 8], ['cat-photo', 114, 7],
      ['litter', 125, 7], ['cat-gift', 139, 8], ['catnip', 146, 7],
      ['toy-mouse', 156, 7], ['yarn', 166, 10]
    ],
    powerUps: [],
    enemies: [
      { type: 'ground', x: 50, y: 10, speed: 60, variant: 'cooler', patrol: [49, 51] },
      { type: 'ground', x: 61, y: 10, speed: 62, variant: 'cooler', patrol: [59, 63] },
      { type: 'ground', x: 88, y: 10, speed: 64, variant: 'cooler', patrol: [87, 89] },
      { type: 'ground', x: 120, y: 10, speed: 66, variant: 'cooler', patrol: [119, 121] },
      { type: 'ground', x: 154, y: 10, speed: 68, variant: 'cooler', patrol: [152, 155] }
    ]
  },
  {
    name: LEVEL_NAMES[2],
    sign: 'CANNED GOODS  •  MEGA SAVINGS',
    theme: { wall: 2, ceiling: 7, shelf: 8, floor: 3, accent: 10, sign: 11, holiday: 13, cold: 4, variety: 2, signText: 'CANNED GOODS', shortSign: 'MEGA SAVINGS' },
    columns: 188,
    timeLimit: 180,
    // Review, first open gap, shelves, two displays and a gap, then bonus shelves.
    platforms: [[10, 15, 9], [18, 22, 8], [43, 46, 9], [57, 62, 8], [64, 69, 6], [71, 74, 4], [93, 95, 8], [119, 121, 8], [119, 123, 9], [134, 138, 4], [141, 143, 8], [144, 147, 9], [161, 165, 8], [176, 180, 9]],
    crates: [24, 153, 172],
    stacks: [[70, 4], [92, 6], [118, 6], [140, 6]],
    hazards: [26, 48, 154, 169],
    gaps: [[34, 35], [100, 101], [133, 134], [150, 151]],
    checkpoints: [{ x: 52 }, { x: 122 }],
    collectibles: [
      ['cat-food', 4, 10], ['catnip', 12, 8], ['toy-mouse', 19, 7],
      ['coupon', 32, 8], ['slipper', 36, 8], ['yarn', 48, 8],
      ['open-cat-food', 59, 7], ['cat-photo', 66, 5], ['cat-gift', 71, 3],
      ['cat-mug', 75, 6], ['porcelain-cat', 86, 8], ['yarn', 91, 6],
      ['cat-ears', 92, 5], ['cat-gift', 94, 7], ['bag-bags', 99, 8],
      ['litter', 102, 8], ['cat-ears', 118, 5], ['cat-food', 120, 7],
      ['catnip', 123, 8], ['yarn', 132, 8], ['coupon', 134, 6],
      ['cat-photo', 136, 3], ['cat-gift', 148, 8], ['slipper', 163, 7],
      ['toy-mouse', 179, 8], ['cat-mug', 184, 10]
    ],
    powerUps: [],
    enemies: [
      { type: 'ground', x: 17, y: 10, speed: 58, variant: 'can', patrol: [16, 19] },
      { type: 'ground', x: 162, y: 10, speed: 75, variant: 'can', patrol: [160, 163] }
    ]
  },
  {
    name: LEVEL_NAMES[3],
    sign: 'DRINKS  •  SODA  •  FOLKÖL',
    theme: { wall: 1, ceiling: 6, shelf: 2, floor: 3, accent: 14, sign: 10, holiday: 12, cold: 4, variety: 3, signText: 'DRINKS', shortSign: 'FOLKÖL' },
    columns: 200,
    timeLimit: 270,
    // Displays, open gaps, customer timing between high pallets, and a high detour.
    platforms: [[8, 12, 9], [17, 21, 8], [25, 28, 7], [40, 44, 9], [49, 53, 8], [55, 58, 6], [60, 62, 4], [85, 86, 8], [101, 103, 8], [100, 105, 9], [110, 115, 7], [134, 139, 9], [151, 154, 8], [155, 157, 6], [159, 162, 6], [178, 183, 8], [189, 193, 9]],
    crates: [15, 32, 47, 70, 120, 144, 166, 185],
    stacks: [[32, 9], [59, 4], [70, 9], [84, 6], [100, 6], [144, 9], [158, 4]],
    hazards: [23, 55, 72, 117, 146, 167, 187],
    gaps: [[36, 37], [63, 65], [91, 92], [130, 131], [170, 172]],
    checkpoints: [{ x: 28 }, { x: 78 }, { x: 150 }],
    collectibles: [
      ['cat-pillow', 4, 10], ['cat-mug', 10, 8], ['cat-photo', 19, 7],
      ['cat-gift', 27, 6], ['yarn', 34, 8], ['cat-ears', 38, 8],
      ['toy-mouse', 42, 8], ['cat-gift', 51, 7], ['porcelain-cat', 59, 3],
      ['cat-pillow', 64, 8], ['cat-mug', 82, 8], ['cat-photo', 83, 6],
      ['catnip', 84, 5], ['coupon', 86, 7], ['slipper', 90, 8],
      ['litter', 93, 8], ['cat-photo', 100, 5], ['cat-gift', 103, 8], ['cat-pillow', 113, 6],
      ['cat-photo', 128, 8], ['cat-mug', 132, 8], ['catnip', 137, 8],
      ['yarn', 152, 7], ['porcelain-cat', 158, 3], ['coupon', 171, 8],
      ['slipper', 181, 7], ['cat-ears', 191, 8]
    ],
    powerUps: [],
    enemies: [
      { type: 'ground', x: 11, y: 10, speed: 65, variant: 'cart', patrol: [9, 12] },
      { type: 'ground', x: 43, y: 10, speed: 68, variant: 'cart', patrol: [41, 44] },
      { type: 'ground', x: 74, y: 10, speed: 72, variant: 'cart', patrol: [73, 75] },
      { type: 'ground', x: 88, y: 10, speed: 70, variant: 'cart', patrol: [87, 88] },
      { type: 'ground', x: 109, y: 10, speed: 76, variant: 'cart', patrol: [107, 110] },
      { type: 'ground', x: 125, y: 10, speed: 78, variant: 'cart', patrol: [124, 126] },
      { type: 'jump', x: 182, y: 5, variant: 'bottle' },
      { type: 'ground', x: 191, y: 10, speed: 80, variant: 'cart', patrol: [190, 193] }
    ]
  },
  {
    name: LEVEL_NAMES[4],
    sign: 'CHRISTMAS  •  CHECKOUT  •  EXIT',
    theme: { wall: 8, ceiling: 7, shelf: 13, floor: 9, accent: 11, sign: 10, holiday: 13, cold: 5, variety: 4, signText: 'CHRISTMAS', shortSign: 'CHECKOUT' },
    columns: 232,
    timeLimit: 320,
    // Customer rush, Christmas displays, store chaos, and checkout sprint.
    platforms: [[7, 13, 9], [21, 25, 9], [34, 39, 8], [51, 59, 8], [61, 65, 6], [68, 70, 4], [85, 86, 8], [99, 101, 8], [102, 105, 9], [111, 116, 7], [139, 143, 9], [140, 144, 6], [146, 148, 6], [149, 151, 8], [160, 164, 9], [181, 184, 9], [184, 188, 4], [201, 206, 9], [220, 224, 8]],
    crates: [17, 31, 47, 59, 72, 118, 147, 168, 208, 219],
    stacks: [[47, 9], [67, 4], [72, 9], [84, 6], [98, 6], [118, 9], [145, 4], [168, 9]],
    hazards: [27, 43, 57, 70, 123, 149, 166, 172, 210, 224],
    gaps: [[91, 92], [130, 131], [136, 137], [154, 156], [186, 187], [194, 195]],
    checkpoints: [{ x: 29 }, { x: 77 }, { x: 108 }, { x: 179 }],
    collectibles: [
      ['cat-gift', 4, 10], ['porcelain-cat', 10, 8], ['cat-ears', 23, 8],
      ['cat-mug', 28, 7], ['toy-mouse', 36, 7], ['slipper', 44, 7],
      ['cat-food', 54, 7], ['coupon', 64, 5], ['bag-bags', 82, 8],
      ['catnip', 83, 6], ['cat-gift', 84, 5], ['cat-mug', 86, 7],
      ['porcelain-cat', 90, 8], ['open-cat-food', 93, 8], ['yarn', 96, 7],
      ['cat-photo', 98, 5], ['cat-gift', 104, 8], ['cat-ears', 114, 6],
      ['cat-food', 128, 8], ['coupon', 133, 8], ['cat-mug', 138, 8],
      ['litter', 145, 3], ['catnip', 152, 7], ['toy-mouse', 156, 8],
      ['cat-gift', 162, 8], ['yarn', 182, 8], ['cat-photo', 184, 6],
      ['big-cat-photo', 187, 3], ['bag-bags', 196, 8],
      ['porcelain-cat', 204, 8], ['cat-ears', 216, 7], ['cat-mug', 222, 7]
    ],
    powerUps: [],
    enemies: [
      { type: 'ground', x: 11, y: 10, speed: 65, variant: 'cart', patrol: [9, 13] },
      { type: 'ground', x: 23, y: 10, speed: 70, variant: 'cart', patrol: [21, 24] },
      { type: 'ground', x: 37, y: 10, speed: 75, variant: 'can', patrol: [35, 39] },
      { type: 'ground', x: 53, y: 10, speed: 76, variant: 'cart', patrol: [51, 54] },
      { type: 'ground', x: 88, y: 10, speed: 72, variant: 'cart', patrol: [87, 89] },
      { type: 'ground', x: 126, y: 10, speed: 80, variant: 'cart', patrol: [125, 127] },
      { type: 'jump', x: 162, y: 5, variant: 'bottle' },
      { type: 'ground', x: 214, y: 10, speed: 88, variant: 'cart', patrol: [213, 216] }
    ]
  }
];

// Coordinates in each extension are relative to the end of the original department.
const EXTENSIONS = [
  {
    platforms: [[10, 17, 9], [30, 34, 9], [44, 46, 9], [48, 53, 8], [71, 77, 9], [96, 101, 8], [123, 127, 9], [146, 147, 8], [155, 157, 8]],
    crates: [26, 88, 133], stacks: [[60, 8], [110, 6], [145, 6], [154, 6]],
    hazards: [38, 67, 92, 138], gaps: [[20, 22], [41, 47], [81, 83], [119, 121]],
    checkpoints: [],
    collectibles: [['cat-food', 12, 8], ['yarn', 51, 7], ['cat-photo', 99, 7], ['cat-gift', 146, 7]],
    powerUps: [{ x: 104, y: 10, id: 'folk-beer' }],
    enemies: [
      { type: 'ground', x: 14, y: 10, speed: 55, variant: 'cart', patrol: [13, 16] },
      { type: 'jump', x: 32, y: 7, variant: 'package' },
      { type: 'ground', x: 52, y: 10, speed: 60, variant: 'cart', patrol: [50, 53] },
      { type: 'jump', x: 73, y: 7, variant: 'package' },
      { type: 'ground', x: 99, y: 10, speed: 62, variant: 'cart', patrol: [97, 100] },
      { type: 'ground', x: 7, y: 10, speed: 64, variant: 'cart', patrol: [6, 8] }
    ]
  },
  {
    platforms: [[8, 14, 9], [27, 31, 8], [44, 49, 8], [57, 61, 9], [69, 71, 9], [78, 82, 8], [105, 109, 8], [122, 127, 9], [143, 147, 8], [160, 165, 9]],
    crates: [33, 60, 92, 129], stacks: [[42, 6], [75, 6], [111, 6], [149, 6]],
    hazards: [24, 36, 55, 83, 115, 133, 156], gaps: [[18, 21], [65, 74], [97, 100], [137, 140]],
    checkpoints: [{ x: 86 }],
    collectibles: [['cat-food', 10, 8], ['cat-mug', 29, 7], ['toy-mouse', 107, 7], ['cat-gift', 145, 7]],
    enemies: [
      { type: 'jump', x: 11, y: 6, variant: 'package' },
      { type: 'ground', x: 29, y: 10, speed: 65, variant: 'cooler', patrol: [28, 30] },
      { type: 'jump', x: 46, y: 6, variant: 'package' },
      { type: 'ground', x: 58, y: 10, speed: 68, variant: 'cooler', patrol: [57, 59] },
      { type: 'jump', x: 80, y: 6, variant: 'package' },
      { type: 'ground', x: 90, y: 10, speed: 70, variant: 'cooler', patrol: [89, 91] },
      { type: 'jump', x: 107, y: 6, variant: 'package' },
      { type: 'ground', x: 125, y: 10, speed: 72, variant: 'cooler', patrol: [124, 126] },
      { type: 'jump', x: 145, y: 6, variant: 'package' },
      { type: 'ground', x: 162, y: 10, speed: 74, variant: 'cooler', patrol: [161, 163] }
    ]
  },
  {
    platforms: [[9, 14, 9], [26, 30, 4], [32, 33, 9], [40, 47, 8], [57, 62, 8], [64, 69, 6], [71, 74, 4], [93, 97, 8], [103, 107, 8], [124, 128, 9], [143, 147, 8], [158, 163, 8], [176, 180, 9]],
    crates: [110, 170], stacks: [[34, 2], [70, 4], [100, 6], [142, 6]],
    hazards: [54, 112, 147, 172], gaps: [[31, 33], [82, 85], [118, 121], [150, 153]],
    checkpoints: [{ x: 27 }, { x: 60 }, { x: 130 }],
    collectibles: [['catnip', 12, 8], ['cat-photo', 66, 5], ['cat-ears', 105, 7], ['cat-gift', 160, 7]],
    enemies: [
      { type: 'ground', x: 18, y: 10, speed: 70, variant: 'can', patrol: [17, 19] },
      { type: 'jump', x: 45, y: 6, variant: 'package' },
      { type: 'ground', x: 95, y: 10, speed: 76, variant: 'can', patrol: [94, 96] },
      { type: 'jump', x: 160, y: 5, variant: 'package' }
    ]
  },
  {
    platforms: [[8, 14, 9], [31, 35, 4], [37, 38, 9], [42, 46, 8], [56, 61, 9], [70, 74, 8], [84, 88, 9], [104, 108, 8], [121, 125, 9], [136, 140, 8], [149, 153, 9], [162, 165, 6], [167, 170, 4], [177, 181, 8], [190, 195, 9]],
    crates: [76, 130, 188], stacks: [[39, 2], [47, 6], [101, 6], [145, 6], [166, 4]],
    hazards: [26, 63, 90, 128, 154, 183], gaps: [[36, 38], [66, 69], [96, 99], [132, 134], [172, 175]],
    checkpoints: [{ x: 28 }, { x: 115 }, { x: 170 }],
    collectibles: [['cat-mug', 11, 8], ['cat-photo', 58, 8], ['cat-pillow', 138, 7], ['porcelain-cat', 168, 3]],
    enemies: [
      { type: 'jump', x: 10, y: 6, variant: 'bottle' },
      { type: 'ground', x: 20, y: 10, speed: 76, variant: 'cart', patrol: [19, 21] },
      { type: 'ground', x: 125, y: 10, speed: 78, variant: 'cart', patrol: [124, 126] },
      { type: 'jump', x: 44, y: 5, variant: 'bottle' },
      { type: 'ground', x: 55, y: 10, speed: 80, variant: 'cart', patrol: [54, 56] },
      { type: 'jump', x: 71, y: 6, variant: 'bottle' },
      { type: 'ground', x: 80, y: 10, speed: 82, variant: 'cart', patrol: [79, 81] },
      { type: 'jump', x: 93, y: 6, variant: 'bottle' },
      { type: 'ground', x: 107, y: 10, speed: 84, variant: 'cart', patrol: [106, 108] },
      { type: 'jump', x: 120, y: 6, variant: 'bottle' },
      { type: 'ground', x: 138, y: 10, speed: 86, variant: 'cart', patrol: [137, 139] },
      { type: 'jump', x: 150, y: 6, variant: 'bottle' },
      { type: 'ground', x: 160, y: 10, speed: 88, variant: 'cart', patrol: [159, 161] },
      { type: 'jump', x: 178, y: 5, variant: 'bottle' },
      { type: 'ground', x: 186, y: 10, speed: 90, variant: 'cart', patrol: [185, 187] },
      { type: 'jump', x: 194, y: 6, variant: 'bottle' }
    ]
  },
  {
    platforms: [[8, 14, 8], [32, 36, 4], [38, 39, 9], [42, 46, 7], [56, 61, 8], [70, 74, 7], [84, 88, 8], [104, 108, 7], [121, 125, 8], [136, 140, 7], [149, 153, 8], [162, 165, 6], [167, 170, 4], [177, 181, 7], [190, 195, 8], [206, 211, 7], [219, 224, 8]],
    crates: [76, 130, 201], stacks: [[40, 2], [47, 6], [101, 6], [145, 6], [166, 4], [202, 6]],
    hazards: [26, 63, 90, 128, 154, 183, 214], gaps: [[37, 39], [66, 69], [96, 99], [132, 134], [172, 175], [196, 198]],
    checkpoints: [{ x: 28 }, { x: 115 }, { x: 170 }, { x: 210 }],
    collectibles: [['cat-gift', 11, 7], ['cat-photo', 58, 7], ['catnip', 138, 6], ['porcelain-cat', 168, 3]],
    enemies: [
      { type: 'jump', x: 10, y: 6, variant: 'bottle' },
      { type: 'ground', x: 20, y: 10, speed: 82, variant: 'cart', patrol: [19, 21] },
      { type: 'ground', x: 125, y: 10, speed: 84, variant: 'can', patrol: [124, 126] },
      { type: 'jump', x: 44, y: 5, variant: 'bottle' },
      { type: 'ground', x: 55, y: 10, speed: 86, variant: 'cart', patrol: [54, 56] },
      { type: 'jump', x: 71, y: 6, variant: 'bottle' },
      { type: 'ground', x: 80, y: 10, speed: 88, variant: 'cart', patrol: [79, 81] },
      { type: 'jump', x: 93, y: 6, variant: 'bottle' },
      { type: 'ground', x: 107, y: 10, speed: 90, variant: 'can', patrol: [106, 108] },
      { type: 'jump', x: 120, y: 6, variant: 'bottle' },
      { type: 'ground', x: 138, y: 10, speed: 92, variant: 'cart', patrol: [137, 139] },
      { type: 'jump', x: 150, y: 6, variant: 'bottle' },
      { type: 'ground', x: 160, y: 10, speed: 94, variant: 'can', patrol: [159, 161] },
      { type: 'jump', x: 178, y: 5, variant: 'bottle' },
      { type: 'ground', x: 190, y: 10, speed: 96, variant: 'cart', patrol: [189, 191] },
      { type: 'jump', x: 218, y: 6, variant: 'bottle' }
    ]
  }
];

function extendDepartment(department, extension) {
  const offset = department.columns;
  return {
    ...department,
    columns: offset * 2,
    timeLimit: department.timeLimit * 2,
    platforms: [...department.platforms, ...extension.platforms.map(([a, b, row]) => [a + offset, b + offset, row])],
    crates: [...department.crates, ...extension.crates.map(x => x + offset)],
    stacks: [...(department.stacks ?? []), ...extension.stacks.map(([x, row]) => [x + offset, row])],
    hazards: [...department.hazards, ...extension.hazards.map(x => x + offset)],
    gaps: [...(department.gaps ?? []), ...extension.gaps.map(([a, b]) => [a + offset, b + offset])],
    checkpoints: [...(department.checkpoints ?? []), { x: offset },
      ...extension.checkpoints.map(cp => ({ ...cp, x: cp.x + offset }))],
    collectibles: [...department.collectibles, ...extension.collectibles.map(([id, x, y]) => [id, x + offset, y])],
    powerUps: [...department.powerUps, ...(extension.powerUps ?? []).map(item => ({ ...item, x: item.x + offset }))],
    enemies: [...department.enemies, ...extension.enemies.map(enemy => ({
      ...enemy, x: enemy.x + offset,
      ...(enemy.patrol ? { patrol: enemy.patrol.map(x => x + offset) } : {})
    }))]
  };
}

function createTiles(config) {
  const rows = 12;
  const tiles = Array.from({ length: rows }, () => Array(config.columns).fill(TILE_EMPTY));

  for (let col = 0; col < config.columns; col++) tiles[rows - 1][col] = TILE_SOLID;
  for (const [start, end] of config.gaps ?? []) {
    for (let col = start; col <= end; col++) tiles[rows - 1][col] = TILE_EMPTY;
  }
  for (const [start, end, row] of config.platforms) {
    for (let col = start; col <= end; col++) tiles[row][col] = TILE_PLATFORM;
  }
  for (const col of config.crates) tiles[10][col] = TILE_SOLID;
  for (const [col, top] of config.stacks ?? []) {
    for (let row = top; row <= 10; row++) tiles[row][col] = TILE_SOLID;
  }
  for (const col of config.hazards) tiles[10][col] = TILE_SPIKE;
  tiles[9][config.columns - 2] = TILE_GOAL;
  return tiles;
}

function createVerticalLevel() {
  const level = level3Design.levels[0];
  return {
    name: level.name,
    sign: 'VERTIKAL • HOPPA UPPÅT',
    department: 'VERTIKAL • HOPPA UPPÅT',
    theme: { wall: 2, ceiling: 7, shelf: 8, floor: 3, accent: 10, sign: 11, holiday: 13, cold: 4, variety: 2, signText: 'VERTIKAL', shortSign: 'HOPPA UPP' },
    columns: level.columns,
    rows: level.rows,
    timeLimit: level.timeLimit,
    tiles: level.tiles,
    gems: level.collectibles,
    enemies: level.enemies,
    checkpoints: level.checkpoints,
    powerUps: level.powerUps,
    abilityPickups: [{
      id: 'snus-tin',
      x: Math.min(level.columns - 1, level.playerStart.x + 3),
      y: level.playerStart.y
    }],
    playerStart: level.playerStart,
    route: level.route,
    notes: level.notes,
    levelIndex: level.levelIndex
  };
}

function createSlideLevel() {
  const level = level4Design.levels[0];
  return {
    name: level.name,
    sign: 'BANA 4 • GRUNDBANA',
    department: 'BANA 4 • GRUNDBANA',
    theme: { wall: 1, ceiling: 6, shelf: 2, floor: 3, accent: 14, sign: 10, holiday: 12, cold: 4, variety: 3, signText: 'BANA 4', shortSign: 'GRUNDBANA' },
    columns: level.columns,
    rows: level.rows,
    timeLimit: level.timeLimit,
    tiles: level.tiles,
    gems: level.collectibles,
    enemies: level.enemies,
    checkpoints: level.checkpoints,
    powerUps: level.powerUps,
    playerStart: level.playerStart,
    goalOverlay: level.goalOverlay,
    route: level.route,
    notes: level.notes,
    slidePhysics: level.slidePhysics,
    precisionJumpGates: level.precisionJumpGates,
    autoSequence: level.autoSequence,
    levelIndex: level.levelIndex
  };
}

export const LEVEL_DATA = DEPARTMENTS.map((original, index) => {
  if (index === 2) return createVerticalLevel();
  if (index === 3) return createSlideLevel();
  if (index === 4) {
    const level = level5Design.levels[0];
    return {
      name: level.name,
      sign: original.sign,
      department: original.sign,
      theme: original.theme,
      columns: level.columns,
      rows: level.rows,
      timeLimit: level.timeLimit,
      tiles: level.tiles,
      gems: level.collectibles,
      enemies: level.enemies,
      checkpoints: level.checkpoints,
      powerUps: level.powerUps,
      playerStart: level.playerStart,
      goalOverlay: level.goalOverlay,
      route: level.route,
      notes: level.notes,
      slidePhysics: level.slidePhysics,
      precisionJumpGates: level.precisionJumpGates,
      autoSequence: level.autoSequence,
      levelIndex: level.levelIndex ?? index
    };
  }

  const department = extendDepartment(original, EXTENSIONS[index]);
  if (index === 0 || index === 1) {
    const level = (index === 0 ? level1Design : level2Design).levels[0];
    return {
      name: level.name,
      sign: department.sign,
      department: department.sign,
      theme: department.theme,
      columns: level.columns ?? level.tiles[0].length,
      rows: level.rows ?? level.tiles.length,
      settings: level.settings,
      timeLimit: level.timeLimit,
      tiles: level.tiles,
      gems: level.collectibles,
      enemies: level.enemies,
      checkpoints: level.checkpoints,
      powerUps: level.powerUps,
      playerStart: level.playerStart,
      ...(index === 0 ? { scenery: level1Scenery } : {}),
      hazards: level.tiles[10]?.flatMap((tile, x) => tile === TILE_SPIKE ? [x] : []) ?? [],
      levelIndex: index
    };
  }
  return {
    ...department,
    department: department.sign,
    tiles: createTiles(department),
    gems: department.collectibles.map(([id, x, y]) => ({ id, x, y })),
    levelIndex: index
  };
}).map((level, index) => ({
  ...level,
  name: LEVEL_NAMES[index] ?? level.name
}));
