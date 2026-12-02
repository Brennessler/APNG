const LEVEL1_PLATFORM_FRAMES = {
  left: { x: 26, y: 453, width: 275, height: 149 },
  middleA: { x: 342, y: 453, width: 264, height: 149 },
  middleB: { x: 646, y: 453, width: 263, height: 149 },
  right: { x: 950, y: 453, width: 276, height: 149 },
  single: { x: 1268, y: 453, width: 245, height: 149 }
};

const LEVEL2_PLATFORM_FRAMES = {
  left: { x: 32, y: 460, width: 285, height: 132 },
  middleA: { x: 330, y: 463, width: 290, height: 129 },
  middleB: { x: 620, y: 463, width: 280, height: 129 },
  right: { x: 900, y: 460, width: 269, height: 133 },
  single: { x: 1204, y: 460, width: 304, height: 132 }
};

const LEVEL5_PLATFORM_FRAMES = {
  left: { x: 21, y: 417, width: 299, height: 222 },
  middleA: { x: 320, y: 419, width: 300, height: 220 },
  middleB: { x: 620, y: 419, width: 300, height: 220 },
  right: { x: 920, y: 417, width: 300, height: 222 },
  single: { x: 1220, y: 417, width: 296, height: 222 }
};

const LEVEL2_CRATE_FRAMES = {
  crate_single: { x: 41, y: 371, width: 303, height: 280 },
  crate_stack_bottom: { x: 425, y: 390, width: 303, height: 261 },
  crate_stack_middle: { x: 809, y: 391, width: 303, height: 253 },
  crate_stack_top: { x: 1193, y: 375, width: 303, height: 268 }
};

const LEVEL5_CRATE_FRAMES = {
  crate_single: { x: 42, y: 339, width: 320, height: 313 },
  crate_stack_bottom: { x: 420, y: 370, width: 316, height: 282 },
  crate_stack_middle: { x: 802, y: 370, width: 313, height: 281 },
  crate_stack_top: { x: 1177, y: 340, width: 319, height: 311 }
};

export const LEVEL5_DEBRIS_SHEET = {
  path: 'envir/Level1&2&5/level5/destruction/des-debree.webp',
  cellWidth: 192,
  cellHeight: 128,
  columns: 8,
  rows: 8,
  materials: {
    masonry: { frames: [24, 25, 26, 27, 28, 29, 30, 31], impact: 62 },
    shelf: { frames: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], impact: 61 },
    glass: { frames: [32, 33, 34, 35, 36, 37, 38, 39], impact: 63 },
    metal: { frames: [8, 9, 10, 11, 12, 13, 14, 15], impact: 60 }
  }
};

const level2Assets = {
  meatCounter: { frame: { x: 75, y: 115, width: 415, height: 185 } },
  fishCounter: { frame: { x: 596, y: 78, width: 350, height: 189 } },
  deliCabinet: { frame: { x: 1097, y: 0, width: 321, height: 267 } },
  kasslerDisplay: { frame: { x: 115, y: 299, width: 348, height: 256 } },
  shrimpDisplay: { frame: { x: 588, y: 396, width: 370, height: 189 } },
  grillkorvDisplay: { frame: { x: 1166, y: 260, width: 240, height: 294 } },
  meatSign: { frame: { x: 105, y: 600, width: 360, height: 112 } },
  fishSign: { frame: { x: 620, y: 550, width: 261, height: 165 } },
  deliSign: { frame: { x: 1046, y: 550, width: 397, height: 190 } },
  packingStation: { frame: { x: 98, y: 792, width: 388, height: 217 } },
  fishPrep: { frame: { x: 587, y: 776, width: 370, height: 233 } },
  coldStorage: { frame: { x: 1080, y: 700, width: 347, height: 310 } }
};

const level5Assets = {
  wineShelf: {
    frame: { x: 88, y: 36, width: 398, height: 255 },
    destructionFrame: true
  },
  emptyBeerShelf: {
    frame: { x: 584, y: 10, width: 368, height: 283 },
    destructionFrame: true
  },
  spiritsCabinet: {
    frame: { x: 1069, y: 6, width: 327, height: 294 },
    destructionFrame: true
  },
  emptyJulolDisplay: {
    frame: { x: 93, y: 290, width: 387, height: 333 },
    destructionFrame: true
  },
  bagInBox: {
    frame: { x: 577, y: 290, width: 382, height: 330 },
    destructionFrame: true
  },
  alcoholFree: {
    frame: { x: 1090, y: 285, width: 300, height: 337 },
    destructionFrame: true
  },
  beerSign: {
    frame: { x: 104, y: 620, width: 363, height: 145 },
    destructionFrame: true
  },
  wineSign: {
    frame: { x: 601, y: 637, width: 334, height: 124 },
    destructionFrame: true
  },
  spiritsSign: {
    frame: { x: 1054, y: 620, width: 366, height: 160 },
    destructionFrame: true
  },
  informationCounter: {
    frame: { x: 81, y: 808, width: 412, height: 205 },
    destructionFrame: true
  },
  basketStorage: {
    frame: { x: 631, y: 761, width: 276, height: 252 },
    destructionFrame: true
  },
  premiumCabinet: {
    frame: { x: 1063, y: 746, width: 342, height: 271 },
    destructionFrame: true
  },
};

const level2Placements = [
  { id: 'l2-meat-counter-1', assetId: 'meatCounter', x: 150, width: 300, anchor: 'floor' },
  { id: 'l2-meat-sign-1', assetId: 'meatSign', x: 205, y: 42, width: 200, anchor: 'wall-center' },
  { id: 'l2-kassler-1', assetId: 'kasslerDisplay', x: 650, width: 240, anchor: 'floor' },
  { id: 'l2-fish-counter-1', assetId: 'fishCounter', x: 1080, width: 300, anchor: 'floor' },
  { id: 'l2-fish-sign-1', assetId: 'fishSign', x: 1140, y: 36, width: 160, anchor: 'wall-center' },
  { id: 'l2-shrimp-1', assetId: 'shrimpDisplay', x: 1640, width: 300, anchor: 'floor' },
  { id: 'l2-deli-cabinet-1', assetId: 'deliCabinet', x: 2130, width: 220, anchor: 'floor' },
  { id: 'l2-grillkorv-1', assetId: 'grillkorvDisplay', x: 2550, width: 160, anchor: 'floor' },
  { id: 'l2-packing-1', assetId: 'packingStation', x: 3000, width: 280, anchor: 'floor' },
  { id: 'l2-fish-prep-1', assetId: 'fishPrep', x: 3500, width: 280, anchor: 'floor' },
  { id: 'l2-cold-storage-1', assetId: 'coldStorage', x: 3980, width: 220, anchor: 'floor' },
  { id: 'l2-deli-sign-1', assetId: 'deliSign', x: 4420, y: 44, width: 240, anchor: 'wall-center' },
  { id: 'l2-meat-counter-2', assetId: 'meatCounter', x: 4800, width: 300, anchor: 'floor' },
  { id: 'l2-fish-counter-2', assetId: 'fishCounter', x: 5300, width: 300, anchor: 'floor' },
  { id: 'l2-shrimp-2', assetId: 'shrimpDisplay', x: 5800, width: 300, anchor: 'floor' },
  { id: 'l2-kassler-2', assetId: 'kasslerDisplay', x: 6300, width: 240, anchor: 'floor' },
  { id: 'l2-grillkorv-2', assetId: 'grillkorvDisplay', x: 6800, width: 160, anchor: 'floor' },
  { id: 'l2-packing-2', assetId: 'packingStation', x: 7300, width: 280, anchor: 'floor' },
  { id: 'l2-fish-prep-2', assetId: 'fishPrep', x: 7800, width: 280, anchor: 'floor' },
  { id: 'l2-cold-storage-2', assetId: 'coldStorage', x: 8300, width: 220, anchor: 'floor' },
  { id: 'l2-meat-sign-2', assetId: 'meatSign', x: 8750, y: 42, width: 200, anchor: 'wall-center' },
  { id: 'l2-fish-sign-2', assetId: 'fishSign', x: 9200, y: 36, width: 160, anchor: 'wall-center' },
  { id: 'l2-deli-sign-2', assetId: 'deliSign', x: 9600, y: 44, width: 240, anchor: 'wall-center' },
  { id: 'l2-meat-counter-3', assetId: 'meatCounter', x: 10000, width: 300, anchor: 'floor' },
  { id: 'l2-fish-counter-3', assetId: 'fishCounter', x: 10450, width: 300, anchor: 'floor' }
];

const level5Placements = [
  { id: 'l5-info-counter', assetId: 'informationCounter', x: 180, width: 250, anchor: 'floor' },
  { id: 'l5-wine-shelf-1', assetId: 'wineShelf', x: 600, width: 280, anchor: 'floor' },
  { id: 'l5-wine-sign-1', assetId: 'wineSign', x: 640, y: 40, width: 190, anchor: 'wall-center' },
  { id: 'l5-empty-beer-1', assetId: 'emptyBeerShelf', x: 1000, width: 260, anchor: 'floor' },
  { id: 'l5-beer-sign-1', assetId: 'beerSign', x: 1040, y: 22, width: 180, anchor: 'wall-center' },
  { id: 'l5-spirits-1', assetId: 'spiritsCabinet', x: 1460, width: 220, anchor: 'floor' },
  { id: 'l5-spirits-sign-1', assetId: 'spiritsSign', x: 1475, y: 30, width: 190, anchor: 'wall-center' },
  { id: 'l5-julol-empty', assetId: 'emptyJulolDisplay', x: 1920, width: 240, anchor: 'floor' },
  { id: 'l5-bag-in-box', assetId: 'bagInBox', x: 2320, width: 255, anchor: 'floor' },
  { id: 'l5-alcohol-free', assetId: 'alcoholFree', x: 2740, width: 195, anchor: 'floor' },
  { id: 'l5-baskets', assetId: 'basketStorage', x: 3140, width: 205, anchor: 'floor' },
  { id: 'l5-wine-shelf-2', assetId: 'wineShelf', x: 3520, width: 280, anchor: 'floor' },
  { id: 'l5-wine-sign-2', assetId: 'wineSign', x: 3565, y: 40, width: 190, anchor: 'wall-center' },
  { id: 'l5-empty-beer-2', assetId: 'emptyBeerShelf', x: 3980, width: 260, anchor: 'floor' },
  { id: 'l5-beer-sign-2', assetId: 'beerSign', x: 4020, y: 22, width: 180, anchor: 'wall-center' },
  { id: 'l5-premium-cabinet', assetId: 'premiumCabinet', x: 4450, width: 250, anchor: 'floor' }
];

export const HORIZONTAL_LEVEL_VISUALS = {
  0: {
    platforms: {
      path: 'envir/Level1&2&5/Level1/platforms/platforms.webp',
      frames: LEVEL1_PLATFORM_FRAMES
    },
    crates: null,
    midground: null,
    start: {
      path: 'envir/Level1&2&5/Level1/Start and end/start.webp',
      width: 58
    },
    end: {
      path: 'envir/Level1&2&5/Level1/Start and end/end.webp',
      width: 84
    }
  },
  1: {
    platforms: {
      path: 'envir/Level1&2&5/level2/platforms/platforms-l2.webp',
      frames: LEVEL2_PLATFORM_FRAMES
    },
    crates: {
      path: 'envir/Level1&2&5/level2/blocks/blocks.webp',
      frames: LEVEL2_CRATE_FRAMES
    },
    midground: {
      path: 'envir/Level1&2&5/level2/midground/l2-assetsheet.webp',
      assets: level2Assets,
      placements: level2Placements
    },
    start: {
      path: 'envir/Level1&2&5/level2/start&end/start-l2.webp',
      width: 136
    },
    end: {
      path: 'envir/Level1&2&5/level2/start&end/end-l2.webp',
      width: 108
    }
  },
  4: {
    platforms: {
      path: 'envir/Level1&2&5/level5/platform/platform.webp',
      frames: LEVEL5_PLATFORM_FRAMES
    },
    crates: {
      path: 'envir/Level1&2&5/level5/blocks/blocks.webp',
      frames: LEVEL5_CRATE_FRAMES
    },
    midground: {
      path: 'envir/Level1&2&5/level5/midground/spritesheet-l5.webp',
      destructionPath: 'envir/Level1&2&5/level5/destruction/des-midground-spritesheet.webp',
      assets: level5Assets,
      placements: level5Placements
    },
    start: {
      path: 'envir/Level1&2&5/level5/start&end/start.webp',
      width: 108
    },
    end: {
      path: 'envir/Level1&2&5/level5/start&end/end.webp',
      fullHeight: true
    }
  }
};

export const LEVEL3_BACKGROUND_ZONES = [
  {
    zone: 4,
    top: 0,
    bottom: 760,
    label: 'Bottle-return transition',
    path: 'envir/level3/background/bg-l3-04.webp'
  },
  {
    zone: 3,
    top: 760,
    bottom: 1520,
    label: 'Upper canned-goods area',
    path: 'envir/level3/background/bg-l3-03.webp'
  },
  {
    zone: 2,
    top: 1520,
    bottom: 2280,
    label: 'Middle canned-goods area',
    path: 'envir/level3/background/bg-l3-02.webp'
  },
  {
    zone: 1,
    top: 2280,
    bottom: 3040,
    label: 'Lower canned-goods area',
    path: 'envir/level3/background/bg-l3-01.webp'
  }
];

export const LEVEL3_BACKGROUND_TRANSITION_PX = 128;

export const VERTICAL_LEVEL_VISUALS = {
  2: {
    midground: {
      path: 'envir/level3/midground/l3-spritesheet.webp',
      assets: {
        cannedTallCabinet: {
          frame: { x: 87, y: 1, width: 236, height: 263 },
          width: 190,
          anchor: 'bottom',
          zone: 1
        },
        cannedLowDisplay: {
          frame: { x: 435, y: 101, width: 288, height: 163 },
          width: 220,
          anchor: 'bottom',
          zone: 1
        },
        cannedPromotion: {
          frame: { x: 815, y: 18, width: 241, height: 244 },
          width: 190,
          anchor: 'bottom',
          zone: 1
        },
        cannedSign: {
          frame: { x: 1122, y: 49, width: 381, height: 170 },
          width: 240,
          anchor: 'top',
          zone: 1
        },
        warehouseRack: {
          frame: { x: 95, y: 279, width: 253, height: 272 },
          width: 205,
          anchor: 'bottom',
          zone: 2
        },
        wholesaleCartons: {
          frame: { x: 453, y: 331, width: 264, height: 215 },
          width: 190,
          anchor: 'bottom',
          zone: 2
        },
        warehouseLadder: {
          frame: { x: 887, y: 277, width: 95, height: 270 },
          width: 94,
          anchor: 'top',
          zone: 2
        },
        rollingCage: {
          frame: { x: 1212, y: 288, width: 196, height: 259 },
          width: 170,
          anchor: 'bottom',
          zone: 2
        },
        ventilationDuct: {
          frame: { x: 20, y: 585, width: 394, height: 154 },
          width: 280,
          anchor: 'top',
          zone: 3
        },
        electricalCabinet: {
          frame: { x: 490, y: 566, width: 217, height: 218 },
          width: 160,
          anchor: 'top',
          zone: 3
        },
        pipeBundle: {
          frame: { x: 880, y: 564, width: 144, height: 205 },
          width: 145,
          anchor: 'top',
          zone: 3
        },
        motorFan: {
          frame: { x: 1168, y: 569, width: 287, height: 170 },
          width: 230,
          anchor: 'bottom',
          zone: 3
        },
        rollerConveyor: {
          frame: { x: 48, y: 869, width: 316, height: 136 },
          width: 260,
          anchor: 'bottom',
          zone: 4
        },
        sortingRollers: {
          frame: { x: 431, y: 830, width: 267, height: 174 },
          width: 190,
          anchor: 'bottom',
          zone: 4
        },
        pantDrive: {
          frame: { x: 779, y: 785, width: 261, height: 219 },
          width: 220,
          anchor: 'bottom',
          zone: 4
        },
        pantEntranceReference: {
          frame: { x: 1108, y: 769, width: 392, height: 241 },
          width: 190,
          anchor: 'bottom',
          zone: 4,
          referenceOnly: true
        }
      },
      placements: [
        { id: 'l3-canned-cabinet', assetId: 'cannedTallCabinet', x: 320, y: 3008 },
        { id: 'l3-canned-display', assetId: 'cannedLowDisplay', x: 980, y: 2984 },
        { id: 'l3-canned-promotion', assetId: 'cannedPromotion', x: 1640, y: 3008 },
        { id: 'l3-canned-sign', assetId: 'cannedSign', x: 2060, y: 2440 },
        { id: 'l3-warehouse-rack', assetId: 'warehouseRack', x: 150, y: 2240 },
        { id: 'l3-wholesale-cartons', assetId: 'wholesaleCartons', x: 780, y: 2218 },
        { id: 'l3-warehouse-ladder', assetId: 'warehouseLadder', x: 1380, y: 1660 },
        { id: 'l3-rolling-cage', assetId: 'rollingCage', x: 2100, y: 2210 },
        { id: 'l3-ventilation-duct', assetId: 'ventilationDuct', x: 130, y: 950 },
        { id: 'l3-electrical-cabinet', assetId: 'electricalCabinet', x: 730, y: 1110 },
        { id: 'l3-pipe-bundle', assetId: 'pipeBundle', x: 1450, y: 900 },
        { id: 'l3-motor-fan', assetId: 'motorFan', x: 2080, y: 1450 },
        { id: 'l3-roller-conveyor', assetId: 'rollerConveyor', x: 130, y: 700 },
        { id: 'l3-sorting-rollers', assetId: 'sortingRollers', x: 850, y: 710 },
        { id: 'l3-pant-drive', assetId: 'pantDrive', x: 1600, y: 700 }
      ]
    },
    platforms: {
      path: 'envir/level3/platforms/platform.webp',
      frames: {
        left: { x: 12, y: 429, width: 308, height: 204 },
        middleA: { x: 320, y: 429, width: 300, height: 204 },
        middleB: { x: 620, y: 429, width: 296, height: 204 },
        right: { x: 916, y: 429, width: 294, height: 204 },
        single: { x: 1210, y: 429, width: 314, height: 204 }
      }
    },
    crates: {
      path: 'envir/level3/blocks/blocks.webp',
      frames: {
        crate_single: { x: 24, y: 326, width: 347, height: 357 },
        crate_stack_bottom: { x: 408, y: 352, width: 346, height: 329 },
        crate_stack_middle: { x: 792, y: 352, width: 337, height: 317 },
        crate_stack_top: { x: 1166, y: 319, width: 349, height: 350 }
      }
    },
    slides: {
      path: 'envir/level3/blocks/slide.webp',
      frames: {
        upRightA: { x: 29, y: 29, width: 470, height: 461 },
        upRightB: { x: 533, y: 29, width: 471, height: 461 },
        upRightC: { x: 1037, y: 29, width: 470, height: 461 },
        upLeftA: { x: 29, y: 530, width: 470, height: 462 },
        upLeftB: { x: 533, y: 531, width: 470, height: 461 },
        upLeftC: { x: 1037, y: 530, width: 470, height: 462 }
      }
    },
    start: {
      path: 'envir/level3/start&end/start.webp',
      frame: { x: 84, y: 38, width: 1362, height: 959 },
      width: 220,
      anchor: { x: 0, y: 1 }
    },
    end: {
      path: 'envir/level3/start&end/end.webp',
      frame: { x: 2, y: 2, width: 641, height: 886 },
      width: 160,
      anchor: { x: 0.32, y: 1 }
    }
  },
  3: {
    background: {
      path: 'envir/level4/background/background.webp'
    },
    midground: {
      path: 'envir/level4/midground/l4-spritesheet.webp',
      assets: {
        rollerConveyor: {
          frame: { x: 8, y: 67, width: 441, height: 200 },
          width: 250,
          anchor: 'bottom'
        },
        sortingChute: {
          frame: { x: 484, y: 2, width: 192, height: 285 },
          width: 150,
          anchor: 'top'
        },
        motorGearbox: {
          frame: { x: 759, y: 47, width: 373, height: 219 },
          width: 230,
          anchor: 'bottom'
        },
        beltDrive: {
          frame: { x: 1204, y: 4, width: 297, height: 280 },
          width: 210,
          anchor: 'bottom'
        },
        cableBundle: {
          frame: { x: 101, y: 276, width: 180, height: 274 },
          width: 120,
          anchor: 'center'
        },
        sortingRollers: {
          frame: { x: 390, y: 330, width: 365, height: 196 },
          width: 190,
          anchor: 'bottom'
        },
        pneumaticAssembly: {
          frame: { x: 806, y: 326, width: 319, height: 187 },
          width: 190,
          anchor: 'center'
        },
        opticalScanner: {
          frame: { x: 1192, y: 316, width: 307, height: 202 },
          width: 200,
          anchor: 'center'
        },
        maintenanceHatch: {
          frame: { x: 33, y: 564, width: 337, height: 207 },
          width: 210,
          anchor: 'center'
        },
        sortingChannel: {
          frame: { x: 422, y: 549, width: 302, height: 220 },
          width: 190,
          anchor: 'center'
        },
        compactor: {
          frame: { x: 784, y: 538, width: 351, height: 239 },
          width: 230,
          anchor: 'bottom'
        },
        controlCabinet: {
          frame: { x: 1198, y: 542, width: 304, height: 247 },
          width: 190,
          anchor: 'center'
        },
        extractionFan: {
          frame: { x: 48, y: 774, width: 316, height: 246 },
          width: 180,
          anchor: 'center'
        },
        containerShaft: {
          frame: { x: 498, y: 773, width: 150, height: 249 },
          width: 110,
          anchor: 'top'
        },
        reductionGearbox: {
          frame: { x: 752, y: 793, width: 382, height: 226 },
          width: 220,
          anchor: 'bottom'
        },
        reservoirPump: {
          frame: { x: 1175, y: 795, width: 334, height: 224 },
          width: 210,
          anchor: 'bottom'
        }
      },
      placementGrid: { columns: 12, rows: 12, stepX: 680, stepY: 820 }
    },
    platforms: {
      path: 'envir/level4/platforms/platforms.webp',
      frames: {
        left: { x: 6, y: 425, width: 308, height: 206 },
        middleA: { x: 330, y: 432, width: 274, height: 194 },
        middleB: { x: 621, y: 432, width: 273, height: 194 },
        right: { x: 910, y: 425, width: 287, height: 206 },
        single: { x: 1202, y: 425, width: 332, height: 206 }
      }
    },
    solids: {
      path: 'envir/level4/blocks/blocks.webp',
      frames: {
        machine_single: { x: 185, y: 10, width: 263, height: 254 },
        machine_stack_bottom: { x: 491, y: 10, width: 257, height: 254 },
        machine_stack_middle: { x: 790, y: 11, width: 257, height: 253 },
        machine_stack_top: { x: 1089, y: 10, width: 263, height: 254 },
        pillar_bottom: { x: 184, y: 271, width: 264, height: 244 },
        pillar_middle: { x: 493, y: 272, width: 251, height: 242 },
        pillar_top: { x: 790, y: 271, width: 258, height: 243 },
        solid_fallback: { x: 1090, y: 272, width: 262, height: 243 },
        service_trunk_top: { x: 186, y: 523, width: 260, height: 244 },
        service_trunk_middle: { x: 493, y: 524, width: 251, height: 243 },
        service_trunk_bottom: { x: 791, y: 524, width: 256, height: 244 },
        junction_right_down: { x: 1090, y: 523, width: 261, height: 244 },
        beam_left: { x: 187, y: 778, width: 260, height: 234 },
        beam_middle: { x: 493, y: 784, width: 252, height: 217 },
        beam_right: { x: 792, y: 778, width: 259, height: 234 },
        junction_left_down: { x: 1091, y: 778, width: 260, height: 234 }
      }
    },
    slides: {
      path: 'envir/level4/blocks/slides.webp',
      frames: {
        upRightA: { x: 29, y: 20, width: 448, height: 476 },
        upRightB: { x: 540, y: 20, width: 450, height: 476 },
        upRightC: { x: 1052, y: 19, width: 450, height: 476 },
        upLeftA: { x: 32, y: 532, width: 448, height: 475 },
        upLeftB: { x: 544, y: 531, width: 451, height: 475 },
        upLeftC: { x: 1056, y: 531, width: 451, height: 476 }
      }
    },
    spinner: {
      path: 'envir/level4/blocks/spinner.webp',
      frames: {
        centralDriveGear: {
          frame: { x: 955, y: 11, width: 474, height: 474 },
          anchor: { x: 237, y: 237 }
        },
        rigidArm: {
          frame: { x: 866, y: 511, width: 642, height: 99 },
          pivot: { x: 46, y: 49 },
          endpoint: { x: 599, y: 49 },
          sourceLength: 553
        },
        impactHead: {
          frame: { x: 993, y: 626, width: 353, height: 360 },
          anchor: { x: 176.5, y: 180 },
          sourceRadius: 176
        },
        referenceAssembly: { frame: { x: 22, y: 43, width: 842, height: 940 } }
      }
    },
    start: {
      path: 'envir/level4/start&end/start.webp',
      frame: { x: 1, y: 2, width: 359, height: 977 },
      width: 64
    },
    end: {
      path: 'envir/level4/start&end/end.webp',
      frame: { x: 0, y: 4, width: 358, height: 984 },
      width: 64
    }
  }
};
