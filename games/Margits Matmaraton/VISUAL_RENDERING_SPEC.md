# Margits Matmaraton — Visual and Rendering Specification

This document describes what the current game renders. It is a read-only
reference for artwork/mockup work: do not infer new objects from the design
asset bundles, and do not change game logic, tile data, coordinates, hitboxes,
or camera behavior as part of a reskin.

The runtime sources of truth are `src/game.js`, `src/level.js`,
`src/sprites.js`, `src/player.js`, `src/enemy.js`, `src/camera.js`,
`src/constants.js`, `src/levelData.js`, and the imported level design modules
`src/level1Design.js` through `src/level5Design.js`. The corresponding
`Design/Leveldata/*.json` files are the saved design data; runtime levels 1–5
are assembled as described in the level sections below.

Coordinates in this document use tile `(column,row)` with a zero-based origin
at the top-left. Tile size is 32 × 32 logical canvas pixels. World pixel
coordinates are `(column × 32, row × 32)`. Position pairs in the data tables
are tile coordinates unless explicitly called world pixels.

## 1. Game viewport and camera

| Property | Current implementation |
|---|---|
| Canvas backing resolution | 640 × 400 pixels (`CANVAS_W`, `CANVAS_H`) |
| Internal render resolution | 640 × 400; the canvas width/height are assigned directly in `src/main.js` |
| CSS/display area | Responsive 8:5 container: width is `min(100vw, 100vh × 1.6)`, height is `min(100vh, 100vw ÷ 1.6)`; canvas fills it |
| Pixel filtering | Canvas `imageSmoothingEnabled = false`; CSS `image-rendering: pixelated` |
| Device pixel ratio | No DPR multiplier or high-DPI backing-store adjustment |
| Tile/grid | 32 × 32 pixels; view is 20 tiles wide and 12.5 tiles high |
| World origin | Top-left; positive X right, positive Y down |
| Camera transform | Integer-rounded translation by `(-camera.x,-camera.y)` |
| Horizontal follow | Smoothly centers the player's center X, then clamps to level edges |
| Vertical follow | 35%–65% dead zone: camera moves only when player center leaves that screen band |
| Smoothing | `8 × dt` interpolation toward desired camera position |
| Camera bounds | `[0, worldWidth - 640] × [0, worldHeight - 400]`, clamped to zero for levels smaller than the viewport |
| Zoom | No world/camera zoom. Only sprite/image-specific scaling is applied |

For levels 1, 2, and 5 (12 rows = 384 world pixels high), the vertical camera
stays at Y=0 and the full tilemap height is visible. The 43-pixel HUD covers
the top of the rendered scene. For levels 3 and 4, the camera scrolls vertically
as well as horizontally. At an edge it shows the level edge rather than keeping
Margit centered. The HUD is fixed in screen space and is drawn after the camera
transform is restored.

The neutral background used by levels 1, 2, and 5 is screen-space, not
camera-world geometry. Its horizontal pattern moves at 18% of camera X; it does
not vertically parallax. Level 1's approved scenery and the supplied Level 2
and Level 5 artwork are placed in world pixels and follow the gameplay camera
at 100%; none has a separate midground parallax. Level 3 uses four supplied
far-background textures; Level 4 uses the supplied factory-wall texture.
Level 3 and 4 also use their supplied midground and tile art, with a separate
0.55 camera parallax for the midground.

## 2. Render layers

Normal gameplay is drawn back-to-front in this order (`Game.draw()`):

1. **Far background** — levels 1, 2, and 5 repeat the neutral environment
   image at `camera.x × 0.18`; level 3 uses four zoned textures with
   `camera.x × 0.18` and `camera.y × 0.18` parallax; level 4 tiles its supplied
   factory-wall texture with the same two-axis parallax.
2. **Environment art** — Level 1's manually placed scenery, configured Level
   2/5 world-space artwork, or the Level 3/4 world-space midground at 0.55
   camera parallax. Vertical tile art draws in front of this midground.
3. **Gameplay world** — tile geometry, hazards, collectibles, enemies, and
   Margit at normal `camera.x × 1.00` movement. Tile geometry covers scenery.
4. **Level 5 destruction visuals** — broken midground replacements, damaged
   floor modules, and temporary debris from the supplied destruction sheets.
5. **Entrance and exit props** — image-only artwork anchored to the floor,
   boundaries, or level end; it does not affect collision or progression.
6. **Tile debris** — short-lived sprite fragments from `des-debree.webp`
   (Level 5 while Mega Margit is active).
7. **Sequence-gate graphics** — dashed ellipses and a moving marker when gate
   data exists. The current level data does not define active gates.
8. **Auto-sequence labels** — small translucent labels above configured zones;
   the level renderer does not hide these in normal gameplay.
9. **Auto-sequence props** — currently the 14 rotating Bana 4 spinners.
10. **Separate goal overlay** — when configured; Bana 4's flag at `(259,318)`.
11. **Collectibles** — bobbing pixel-matrix icons.
12. **Power-ups and ability pickups** — pulsing beer can and the small “S”
    snus-tin icon.
13. **Debug route** — the saved route, if there are at least two points, only
    in the Bana 4 debug editor. The current Bana 4 route array is empty.
14. **Checkpoints** — pole and “CP” flag.
15. **Enemies** — alive ground and jump enemies.
16. **Falling ceiling blocks** — captured 32 × 32 tile images while falling
    (level 5 Mega sequence only).
17. **Player** — normal Margit or Mega Margit.
18. **Thrown Mega projectile** — captured tile/enemy image.
19. **Blood-splash effects**, then **fire GIF effects**.
20. **Cigarette projectile**.
21. **Debug-only overlays** — grid, debug labels, selection/grab hit frames,
    launch preview and projectile details.
22. **HUD** — score, deaths, department, timer, remaining cat treasures,
    double-jump/autopilot messages, and temporary toast text.
23. **State overlays** — pause, death, level complete, or game-over screens.

Intro, Mega transformation/cutscene, and ending states bypass the world render
stack and draw full-canvas images/text instead. The title image, start button,
and final HTML dialog are DOM overlays positioned over the canvas. No separate
foreground-decoration layer is currently rendered in normal gameplay.

### Background and procedural rendering

Levels 1, 2, and 5 use the horizontal environment assets. Level 3 uses the
following far-background zones; level 4 retains the procedural store
rendering:

| World Y range | Zone | Background |
|---|---|---|
| 0–760 | 4 | `Design/envir/level3/background/bg-l3-04.webp` |
| 760–1520 | 3 | `Design/envir/level3/background/bg-l3-03.webp` |
| 1520–2280 | 2 | `Design/envir/level3/background/bg-l3-02.webp` |
| 2280–3040 | 1 | `Design/envir/level3/background/bg-l3-01.webp` |

Level 3 selects zones and blends by world Y, using 128-pixel transitions
centered on each boundary. Each texture preserves its aspect ratio, tiles in
both screen directions, and scrolls at 18% of camera X and Y. Level 4 uses
`Design/envir/level4/background/background.webp`, displayed at an
aspect-preserving 640-pixel width and tiled in both screen directions. It also
scrolls at 18% of camera X and Y; the procedural background remains unchanged
for other levels.

### Vertical-level midground and tile art

- Level 3 uses measured frames from `Design/envir/level3/midground/l3-spritesheet.webp`;
  15 props are placed in world pixels across its four vertical zones. The
  PANT entrance-like atlas frame is reference-only; the separate end marker is
  used instead. Level 4 uses measured frames from
  `Design/envir/level4/midground/l4-spritesheet.webp` on a deterministic 12 × 12
  placement grid. Both midgrounds move at 0.55 of camera X and Y and are drawn
  behind gameplay tiles, with no fade, tint, or collision.
- Level 3 crates, Level 4 solid blocks, both platform sheets, and both slide
  sheets are cropped using `VERTICAL_LEVEL_VISUALS` in
  `src/environmentData.js`. Mapped solid and slide sprites fill their
  unchanged 32 × 32 tile bounds; platform modules are 32 px wide and
  top-aligned. The existing final floor row remains on the shared floor
  rendering path.
  Slide-sheet rows are selected by existing slide direction, with a stable
  per-tile frame variant. No tile positions, collision bounds, or level data
  are changed.
- Level 3 start/end markers and Level 4 start/end boundaries are decorative
  only. The Level 4 spinner draws its separate central gear, rigid arm, and
  impact head using the existing angle, arm length, and ball radius; no
  collider or spinner data is changed.
- `tests/vertical-level3-level4-art.html` is an explicit developer preview
  and asset/geometry/background check. It is not loaded by the game.

- The procedural background uses each level's theme indices for wall, ceiling,
  shelf, floor, accent, sign, holiday, cold, and variety; levels 1, 2, and 5
  instead use `Design/envir/Level1&2&5/horistonal-neutral-base.webp`.
- The neutral image repeats at its aspect-preserving 640-pixel display width,
  with fixed vertical position and the 0.18 parallax factor.
- Background shelf bays repeat every 170 screen/world-parallax pixels; store
  signs repeat every 210 pixels. Floor seams repeat on a 32-pixel grid.
- World-space shelving repeats every 18 columns (576 world pixels), starting
  at world Y=96. A fixture is approximately 170 × 116 pixels; selected themes
  add a 42 × 94 cooler. Every 36 columns add a small display.
- Level 1's approved placements are stored separately in
  `Design/Leveldata/margit-scenografi.json` and mirrored for runtime in
  `src/level1Scenery.js`. Levels 2 and 5 use measured sprite-sheet frames and
  world-pixel placements from `src/environmentData.js`. All these placements
  add no collision and follow the camera at 100%.
- Level 5's destructible fixtures switch to their corresponding frames in
  `des-midground-spritesheet.webp` when an overlapping tile is destroyed.
  Mega Margit's footsteps switch floor modules to `dest-floors.webp`; destroyed
  airborne blocks disappear, and falling ceiling blocks ignite and break on
  impact using `des-debree.webp`. The end wall remains intact.
- The fixture set has a Bakery entrance element only in theme variety 0.
- Palette indices and hex colors are defined in `src/constants.js`; they are
  original project colors, not image textures.
- The tile renderer culls to the camera-visible row/column range plus one tile
  margin. Empty cells in the final row are painted near-black below the floor.
- The game uses alpha, clipping/culling, text, and Canvas vector/pixel shapes;
  levels 1, 2, and 5 use only the 0.18 background image parallax.
- Mega footfalls briefly shake the scene: a decaying sinusoidal translation
  up to 6 px horizontally and 4 px vertically for 0.5 s. This transform affects
  background/world rendering, not the HUD.

## 3. Visual component inventory

“Visual dimensions” below mean destination draw bounds or nominal rendered
bounds. “Collision/logical dimensions” are separate game-space bounds; the
image alpha is not sampled for collision.

| Component | Purpose / source | Current visual and dimensions | Collision / anchor / animation / layer |
|---|---|---|---|
| Store background | `drawLevel1Background()` for levels 1, 2, and 5; `drawLevel3Background()` and `drawLevel4Background()` for levels 3/4 | Horizontal levels repeat the neutral image at an aspect-preserving 640-pixel width with 0.18 horizontal parallax; Level 3 uses four zoned textures; Level 4 tiles its factory-wall image at an aspect-preserving 640-pixel width. Both vertical backgrounds parallax at 0.18 on X/Y | No collision. Backmost |
| Environment scenery | `drawLevel1Scenery()` for Level 1; `drawHorizontalLevelMidground()` for levels 2/5; `drawVerticalLevelMidground()` for levels 3/4 | Approved or measured frame crops; Level 3 has 15 fixed props and Level 4 uses a deterministic 12 × 12 grid. Vertical midgrounds use 0.55 camera parallax. Tile geometry draws in front | No collision; 100% camera movement for horizontal levels, 55% for vertical midgrounds |
| Solid/crate tile (ID 1) | `drawTileSolid()`, horizontal connected-component selection, or vertical component selection | 32 × 32 destination. Levels 1/2/5 use their configured art; Level 3 uses crate frames; Level 4 uses machine, pillar, beam, service-trunk, and junction frames | Full 32 × 32 solid tile. Tile origin top-left |
| Shared floor tile (ID 1 on last row) | `drawShopFloorTile()` in `src/environment.js` | 32 × 32 crop from the eight-module `Design/envir/floors.webp` strip; Level 5 switches to the matching `dest-floors.webp` module after Mega Margit walks over it | Same full-tile solid collision; only existing solid cells are rendered |
| One-way platform (ID 2) | `drawTilePlatform()` or level-specific run selection | Levels 1/2/5 and 3/4 use their own left, alternating middle, right, and standalone frames; modules are top-aligned and rendered at 32 px wide | Original one-way 32 × 32 tile collision and platform lengths are unchanged |
| Slide left/right (IDs 5/6) | `drawTileSlide()` or vertical slide-sheet selection | Horizontal levels retain their existing drawing; vertical levels use one of three stable sprite variants with the matching upslope orientation | Existing one-tile slide collision and orientation are unchanged |
| Spill / danger tile (ID 3) | `drawTileSpike()` with `Design/dangers-spritesheet.webp` | 32 × 32 animated sprite; sheet rows select platform, floor/block, ceiling/underside, or wall mounting, with six animation frames at 8 fps | Hazard is identified by the unchanged tile cell, not image alpha. Treat the full 32 × 32 cell as the logical hazard region |
| Goal tile / flag (ID 4) | `drawTileFlag()` outside levels 1, 2, and 5 | Horizontal and vertical environments suppress the old flag visual and use their supplied end art instead | Goal trigger remains tied to the original tile/overlay; end art has no collision |
| Level 4 spinner | `drawLevel4Spinner()` | Separate gear, arm, and impact-head crops; arm length and head radius follow existing prop values, and all components rotate at the existing angle | Visual only; spinner pivot and colliders are unchanged |
| Level 5 destruction art | `drawHorizontalLevelMidground()`, `drawLevel5DestructionEffects()`, and `drawLevel5Debris()` | Damaged fixtures use matching crops from `des-midground-spritesheet.webp`; broken floor uses `dest-floors.webp`; material-matched fragments and impact bursts use `des-debree.webp`. Broken airborne tiles disappear | Tiles are removed by existing Mega Margit gameplay logic; damaged floors retain solid collision |
| Collectible | `drawCollectible()`; `COLLECTIBLES` | 8 × 8 pixel matrix scaled to 28.8 × 28.8, centered on its tile with sinusoidal bob (amplitude up to 4 × per-item animation speed) | Collection AABB is 22.4 × 22.4 at tile offset 4.8,4.8; visual bob does not move collision. Drawn over tiles |
| Folköl / beer2 pickup | `drawFolkBeer()` | 8 × 8 beer-can matrix; nominal size 32 × 32 with 0.85–1.0 pulse and alpha blink; visible width is 42% of size | 32 × 32 tile AABB. Beer2 is only activated in level 5 at the configured support tile |
| Snus ability pickup | `Level.draw()` | Dark 16 × 14 tile, pale inner panel, “S” text; bobs slightly | 32 × 32 tile AABB |
| Checkpoint | `Game._drawCheckpoints()` | Pole 4 × 58, flag 22 × 16, “CP” label; flag gold until activated, then mint | No solid geometry; trigger is player overlap with configured tile cell |
| Ground enemy | `GroundEnemy` and `drawEnemyGround()` | AABB 37 × 33; sprite drawn bottom-aligned at roughly 1.35× hitbox height and centered; two walk frames | Ground enemy uses 32 × 32-tile coordinates and patrol range. Walk frame toggles every >0.2 s (~5 fps). Appearance selects one of six sprite-sheet row bands |
| Jump enemy | `JumpEnemy` and `drawEnemyJump()` | AABB 33 × 31; sprite is bottom-aligned, 1.5× hitbox height; six poses selected by jump state/vertical speed | No image-alpha collision. Same sprite family for its data variants |
| Scared enemy | `drawEnemyScared()` | Standalone 220 × 180 frames rendered at 1.35× enemy AABB height, centered and bottom-aligned; 4 facing frames per direction | Same enemy AABB; 12 fps; only while scared |
| Bana 4 spinner | `Level._drawAutoSequenceProps()` | Pivot and 5-pixel arm, radius-7 pivot, rotating gray ball with outline/highlight; 96-pixel arm; ball radii 24 or 40 | Collision is a circle at the rotating ball center with radius `ballRadius`; the arm/pivot are visual only |
| Auto-sequence zone label | `Level.draw()` | Dark translucent label, 16 px high, width `max(50, labelLength×8+12)`; 9 px monospace | Trigger is zone rectangle from tile coordinates/width/height; label is not the trigger shape |
| Falling ceiling block | `Game._drawFallingCeilingBlocks()` | Captured rendered tile, 32 × 32; brief ±3 px shake before falling; disappears on impact as the fire and debris effects begin | Tile is removed from level data when picked up. Falling block is drawn as a visual entity; no separate player collision is rendered |
| Tile debris | `Level.draw()` / `drawLevel5Debris()` | Material-matched rotating fragments cropped from the 8 × 8 `des-debree.webp` sheet; visible for 0.85 s | No collision; fades out |
| Fire | `drawFireEffect()` | Animated 32 × 48 GIF rendered 34.13 × 51.2 at scale 1, centered horizontally and bottom-anchored | No collision; fire effect lasts 0.8 s |
| Blood splash | `drawBloodSplash()` | 188 × 179 frames at 0.42× = 78.96 × 75.18, anchored near enemy center | No collision; six frames at 18 fps (about 0.333 s) |
| Normal player | `Player.draw()` / `drawPlayer()` | Collision AABB begins 29 × 44; 192 × 256 sheet cell is drawn about 45.5 × 60.7, horizontally centered and bottom-aligned; temporary invulnerability blinks the sprite | Collision remains the player AABB; source image proportions/padding affect visual feet alignment but not physics |
| Mega Margit | `drawPlayer()` Mega states | Trimmed transparent frames; base draw height is 1.8768× current hitbox height, centered and bottom-aligned; hitbox grows to 3× base during transformation | Normal collision box is enlarged by transformation. Gait switches to jog at column 60 and run at column 100; speed tiers at columns 40/60/80/100/130/150 |
| Mega thrown object | `Game._launchMegaProjectile()` | Captured tile (32 × 32) or enemy image; drawn at its captured size after Margit | Visual is a copied Canvas image. Tile/enemy interaction is game logic, not alpha collision |
| Cigarette projectile | `Cigarette.draw()` | Procedural 6 × 3 pixel rectangle with paper and ember colors | Same 6 × 3 AABB; no raster asset |
| HUD | `Game._drawHUD()` | 640 × 43 translucent near-black strip, 2 px theme accent rule and monospace text | Screen-space; fixed to viewport; overlays the top of the playfield |
| Start/end screens | `index.html`, `style.css`, `Game` sequence renderers | Title art and final dialog are DOM overlays; intro, Mega sequence, and ending art use full-canvas Canvas drawing | Screen-space only; world hidden while sequences draw |

### Player animation timing

- Normal Margit uses 192 × 256 cells from `Margit-spritesheet.webp`. Sheet rows:
  idle Y=0, run Y=256, jump Y=512, hurt Y=768. Each row has eight 192-pixel
  frames. Normal run uses 0.075 s per frame; jump samples an airborne frame
  every 0.08 s; hurt uses 0.07 s; slide 0.075 s; double jump 0.07 s; projectile
  animation 0.05 s. Idle uses one frame.
- Slide, double-jump, and projectile poses use `margit-2nd-sprite.webp` starting
  at cell indices 0, 8, and 20 respectively.
- Mega transformation is 16 frames × 0.2 s = 3.2 s. Idle uses eight frames at
  0.18 s per frame. Mega walk/jog/run use the footstep-timed frame sequence.
  The walk sheet has four frames per foot-step group, with two groups.
- Mega speed multipliers are 1.5× at column 40, 2× at 60, 5× at 80, 6× at
  100, 8× at 130, and 12× at 150. Walk remains below column 60; jog is used
  from column 60 through 99; run from column 100 onward.
- Ground-enemy walk uses two frames, toggled about every 0.2 s. Jump-enemy
  frames are pose/state based rather than a fixed-FPS loop.

### HUD and sequence screens

- The HUD is a 43 px fixed strip. It shows `SCORE`, `DEATHS`, `DEPT n/5`,
  right-aligned `TIME`, and `CAT TREASURES`; time text changes to red below
  30 seconds. When muted, a small `M` appears. `DOUBLE JUMP`, active
  auto-sequence instructions, and temporary toast text are conditional.
- Pause, death, level-complete, and game-over screens dim the world with a
  translucent black full-canvas overlay and centered monospace text. Their
  labels are `PAUSED`, `YOU DIED!`, `DEPARTMENT CLEARED!`, and either
  `MARGIT KLARADE JULHANDELN!` or `GAME OVER`.
- The title DOM overlay displays `titelkort (2).webp` and the “Starta spelet”
  button. The 11 intro images cover-scale to canvas; they fade in, zoom by up
  to 8%, and crossfade into the next image near the end of each audio-derived
  segment. After the intro audio, the images fade away with the music over
  3 seconds, then the canvas is black before level 1 begins.
- The Mega cutscene cover-scales its six `Seq2` images. Image 1 zooms for
  4.6 seconds and crossfades over 0.6 seconds to image 2; image 2 zooms for
  another 4.6 seconds and crossfades over 0.8 seconds to image 3. The angry
  portion selects images 2–6 by the `angry1` track timeline at 1.14×.
- On the final exit, the canvas is black for 2 seconds, then `end.webp` fades
  in over 2 seconds. The DOM dialog then overlays the full image with the
  message “Nu är det färdighandlat, blir julmust och hembränt istället!” and
  `Deaths: … · Totalpoäng: … · Speltid: mm:ss`. Its `OK` button downloads
  `win.webp` as `Win.webp` and returns to the title screen.

## 4. Asset inventory

Paths are relative to `games/Margits Matmaraton`. The project has many bundled
design-pack images, but only the assets below are loaded/referenced by current
game rendering. Procedural scenery and icon matrices are described separately;
they are not image files.

| Asset(s) | Project-relative path | Source dimensions / layout | Use and scaling |
|---|---|---|---|
| `titelkort (2).webp` | `Design/titelkort (2).webp` | 1536 × 1024 | Start-screen image; CSS `object-fit: contain` within the 8:5 container (nominal 600 × 400, centered) |
| `Margit-spritesheet.webp` | `Design/Margit-spritesheet.webp` | 1536 × 1024; 8 columns × 4 rows, 192 × 256 cells | Normal idle/run/jump/hurt; cell cropped and scaled to player visual dimensions |
| `Margit-run-spritesheet.webp` | `Design/Margit-run-spritesheet.webp` | 1152 × 768 | Loaded and dimension-validated, but not referenced by the current draw path; changing it does not change current player rendering |
| `margit-2nd-sprite.webp` | `Design/margit-2nd-sprite.webp` | 1536 × 1024; 8 × 4 cells, 192 × 256 | Slide, double-jump, and projectile pose cells; same player anchor/scaling path |
| `Enemy-walk-spritesheet.webp` | `Design/Enemy-walk-spritesheet.webp` | 1152 × 768; 8 × 144 px columns; row boundaries `[0,127,257,384,507,635,768]` | Ground-enemy walk; 6 row bands × 2 used columns per facing/step selection; drawn at 1.35× enemy hitbox height |
| `Enemy-jump-spritesheet.webp` | `Design/Enemy-jump-spritesheet.webp` | 1152 × 768; six 192 px horizontal frame regions; renderer crops 140 × 210 from the top strip using per-frame center offsets | Jump-enemy poses; scaled to 1.5× enemy hitbox height |
| `enemy_scared_02_01.webp` … `enemy_scared_07_08.webp` | `Design/scared/__Ladda ner enemy-scared-frames.zip__/frames/` | 48 standalone PNGs; each 220 × 180; six variants × eight frames | Six loaded variants (02–07); four frames for each direction; 12 fps; scaled to enemy draw height |
| `idle_01.webp` … `idle_08.webp` | `Design/mega-margit/idle/` | Eight standalone 192 × 512 PNGs | Mega idle; transparent crop and bottom-center anchor; 0.18 s/frame |
| `walk-spritesheet.webp` | `Design/mega-margit/walk-spritesheet.webp` | 1152 × 768; 4 × 2 cells, each 288 × 384 | Eight Mega walk frames; crop processing; display scale 0.58 |
| `jog_01.webp` … `jog_08.webp` | `Design/mega-margit/jog/` | Eight standalone PNGs; normally 220 × 440; `jog_06.webp` is 219 × 439 | Mega jog; white-edge removal, alpha crop, components under 200 px removed; display scale 0.8 |
| `run_01.webp` … `run_08.webp` | `Design/mega-margit/run/` | Eight standalone PNGs; normally 220 × 440; `run_03.webp` is 216 × 432 | Mega run; same processing and display scale as jog |
| `throw.webp` | `Design/mega-margit/throw.webp` | 1024 × 1024; 14 connected poses arranged 5/4/5 across three rows | Each pose is isolated from the irregular sheet layout; white-edge removal and transparent crop; display scale 0.57; 0.07 s/frame |
| `transform_01.webp` … `transform_16.webp` | `Design/mega-margit/transform/` | 16 PNGs; first 15 are 384 × 256, last is 380 × 256 | Mega transformation; fixed size validation, transparency crop; 0.2 s/frame |
| `seq1-pic1.webp` … `seq1-pic11.webp` | `Design/Seq1/` | 11 PNGs, each 1536 × 1024 | Intro; cover-scaled to canvas (640 × 426.67 before crop), centered; zoom/crossfade |
| `seq2-pic1.webp` … `seq2-pic6.webp` | `Design/Seq2/` | 6 PNGs, each 1536 × 1024 | Mega cutscene; same cover scaling and centered crop |
| `end.webp` | `Design/end.webp` | 1536 × 1024 | Ending image; same cover scaling; fades in over 2 s after a 2 s black interval |
| `Group 4 - 1.gif` | `Design/Pixel fire asset pack v1.2/Pixel fire asset pack v1.2/Pixel Fire Asset Pack Colored/fire asset yellow/Group 4 - 1/Group 4 - 1.gif` | 32 × 48; 8 frames at 100 ms each | Fire effects; drawn about 34.13 × 51.2; browser animates GIF frames |
| `blood-splash-00.webp` … `blood-splash-05.webp` | `Design/blood-splash/` | 6 PNGs, each 188 × 179 | Blood-splash effect; 0.42×; six frames selected at 18 fps |
| `win.webp` | `Design/win.webp` | 1536 × 1024 | Downloaded as `Win.webp` from the final OK button; not rendered in the game canvas |

All 1536 × 1024 sequence/title/end images have a 3:2 source ratio while the
game canvas is 8:5. Canvas sequence images use “cover” scaling, so the rendered
height is about 426.67 px and about 13.33 px is cropped off the top and bottom.
The title HTML image uses “contain” instead, leaving horizontal side margins.

### Procedural visual assets (not external images)

`src/sprites.js` contains 8 × 8 pixel matrices for crates, spills, beer,
packages, cart, cat-food tin, yarn, and mouse, plus the 8 × 12 normal-player
fallback and small pixel enemy definitions. The current main player/enemy
renderers use loaded spritesheets, not the legacy fallback player/enemy
matrices. Collectibles are generated from 8 × 8 matrices and drawn at 28.8 px.
The currently used collectible IDs in runtime level data are `cat-food`,
`cat-gift`, `cat-mug`, `catnip`, `cat-photo`, `bag-bags`, `yarn`, and
`toy-mouse`. Other entries in the renderer's `COLLECTIBLES` table are not
placed in the current five runtime maps.

The spinner, store, tile, HUD, checkpoint, cigarette, and debris artwork is
Canvas-drawn. No external image file provides collision masks.

## 5. Level-by-level visual specification

All five levels use the same procedural store environment; their theme values
change its palette/sign text. Tile/object coordinates below are the runtime
data, not estimates. The complete tile grid is encoded in the Tile RLE appendix
and is also stored in the source files named for each level.

Theme notation is `(wall, ceiling, shelf, floor, accent, sign, holiday, cold;
variety; signText / shortSign)`, where numbers index the 16-color palette in
`src/constants.js`.

### 1. Entré och nybakt

- **World:** 320 × 12 tiles = 10,240 × 384 px; 400 s time limit.
- **Spawn:** `(1,9)`, top-left world pixel `(32,288)`.
- **Exit:** goal tile `(318,9)`; 32 × 32 flag visual and tile collision.
  Decorative end artwork is positioned two tiles farther right.
- **Theme:** `(9,7,8,9,12,10,11,4; variety 0; BAKERY / FRESH BREAD)`.
- **Source:** runtime snapshot `src/level1Design.js`; theme from `src/levelData.js`.
- **Camera:** horizontal scrolling; vertical Y clamped at 0.
- **Geometry:** 321 solid cells, 124 one-way platform cells, 18 hazard cells,
  one goal cell. Exact non-empty tile positions are in the L1 RLE table.
  The seven unwanted solid cells at columns 1–7, row 2 have been removed.
- **Environment:** neutral background repeats horizontally with 0.18 parallax;
  the last tile row uses the shared floor strip only at existing solid cells.
  Other solids are classified once by connected formation, and contiguous
  one-way platform runs are mapped to the platform sheet's five visible frames.
  Manually placed bakery fixtures, signs, and decorations from
  `Design/Leveldata/margit-scenografi.json` are drawn in world space behind the
  tile geometry. Their dimensions and positions remain independent of collision.
  The editor provides cropped choices from the existing PNG sheets without
  modifying them.
  The entrance artwork is unchanged; the decorative end artwork is shifted
  two tiles (64 px) right, while the goal tile and trigger remain at `(318,9)`.
- **Environment debug:** append `?environmentDebug` to the game URL to show
  tile collision outlines, selected sprites, component/run bounds, floor cells,
  and prop anchors. It is off by default.
- **Atlas frames** (source rectangles are `x, y, width, height`): platforms
  `left (26,453,275,149)`, `middleA (342,453,264,149)`,
  `middleB (646,453,263,149)`, `right (950,453,276,149)`,
  `single (1268,453,245,149)`. Sign and decoration crops are cataloged in the
  scenery editor; their displayed sizes are user-controlled.
- **Enemies:** ground/cart at tile positions (spawn; patrol range in columns):
  `(13,10)[4–15]`, `(37,10)[36–41]`, `(51,10)[43–53]`,
  `(69,10)[68–78]`, `(113,10)[105–120]`, `(167,10)[166–179]`,
  `(174,10)[166–176]`, `(178,10)[166–179]`, `(212,10)[210–216]`,
  `(256,10)[253–261]`, `(259,10)[254–267]`, `(261,10)[255–268]`,
  `(263,10)[263–264]`, `(266,10)[261–269]`; an additional ground/cart
  entry at `(13,10)[13–14]`.
  Jump/package at `(106,4)`, `(175,7)`, `(192,7)`, `(183,10)`,
  `(221,10)`, `(222,10)`, `(223,10)`, `(224,10)`, `(225,10)`,
  `(233,7)`, `(247,10)`.
- **Collectibles (id at tile):** `cat-mug (16,8)`, `cat-photo (39,7)`,
  `cat-food (50,8)`, `catnip (65,8)`, `cat-photo (80,8)`,
  `bag-bags (111,1)`, `bag-bags (146,10)`, `bag-bags (177,7)`,
  `cat-photo (259,7)`, `cat-gift (306,7)`.
- **Other objects:** checkpoint at column 160 (default row 10); folköl
  double-jump pickup at `(161,10)`; the runtime additionally creates a snus
  ability pickup at `(4,10)`.
- **Progression:** long entrance/bakery run; repeated raised platforms and
  crate/spill clusters; checkpoint and beer pickup around columns 160–161;
  denser late obstacle/enemy field around columns 220–276; checkout at 318.

### 2. Kött & fisk

- **World:** 344 × 12 tiles = 11,008 × 384 px; 440 s time limit.
- **Spawn:** `(1,9)`, world pixel `(32,288)`.
- **Exit:** goal tile `(342,9)`.
- **Theme:** `(3,6,2,4,11,7,11,5; variety 1; SEAFOOD / MEAT & FISH)`.
- **Source:** runtime snapshot `src/level2Design.js`; theme from `src/levelData.js`.
- **Camera:** horizontal scrolling; vertical Y clamped at 0.
- **Geometry:** 296 solid cells, 93 one-way platforms, 58 hazards, one goal.
- **Enemies:** ground cooler at `(50,10)[46–52]`, `(61,10)[58–64]`,
  `(88,10)[87–89]`, `(154,10)[150–155]`, `(201,10)[200–202]`,
  `(262,10)[259–263]`, `(297,10)[296–298]`; ground/cart at
  `(110,4)[106–114]`, `(113,4)[106–114]`, `(183,10)[181–184]`,
  `(210,10)[209–213]`, `(211,10)[209–213]`, `(212,10)[209–213]`,
  `(252,7)[250–254]`.
  Jump/package at `(47,10)`, `(98,10)`, `(101,10)`, `(107,7)`,
  `(175,10)`, `(189,8)`, `(218,6)`, `(246,9)`, `(248,6)`,
  `(279,6)`, `(318,10)`, `(319,10)`, `(321,10)`, `(324,8)`, `(327,5)`.
- **Collectibles:** `yarn (85,7)`, `cat-food (94,8)`,
  `toy-mouse (279,7)`, `bag-bags (61,5)`, `bag-bags (300,10)`.
- **Other objects:** checkpoints at columns 44, 120, 159, 172, 206, 258, 296.
  No power-up or ability pickup is configured.
- **Progression:** early raised ledges and ground spills; cooler/enemy traffic
  from columns 46–64; upper platform runs and a hazard at column 163; denser
  platform/hazard field around 177–254; final enemy cluster and exit at 342.

### 3. Konservhyllorna

- **World:** 80 × 95 tiles = 2,560 × 3,040 px; 120 s time limit.
- **Spawn:** `(0,92)`.
- **Exit:** goal tile `(79,7)`.
- **Theme:** `(2,7,8,3,10,11,13,4; variety 2; VERTIKAL / HOPPA UPP)`.
- **Source:** `src/level3Design.js`, used by `createVerticalLevel()` in
  `src/levelData.js`.
- **Camera:** scrolls in both axes; vertical dead-zone follow. The final row
  94 is solid across all columns.
- **Geometry:** 1,313 solid cells, 104 platforms, 81 hazards, 28 left-slide
  cells, 20 right-slide cells, one goal. Exact rows are in the L3 RLE table.
- **Enemies:** ground/cart at `(54,2)[54–55]`, `(16,7)[16–19]`,
  `(17,7)[17–18]`, `(18,7)[16–19]`, `(19,7)[16–19]`,
  `(16,17)[16–17]`, `(40,20)[38–42]`, `(16,26)[16–21]`,
  `(37,47)[36–40]`, `(21,68)[21–34]`, `(36,68)[31–43]`,
  `(42,73)[40–44]`.
  Jump/package at `(36,5)`, `(37,5)`, `(20,19)`, `(21,19)`, `(22,19)`,
  `(29,19)`, `(30,19)`, `(52,18)`, `(54,18)`, `(56,18)`, `(58,18)`,
  `(46,30)`, `(52,30)`, `(55,30)`, `(19,73)`.
- **Collectibles:** all `bag-bags`: `(0,26)`, `(1,26)`, `(1,25)`,
  `(0,25)`, `(0,24)`, `(1,24)`, `(2,25)`, `(2,26)`, `(0,23)`,
  `(3,26)`, `(51,39)`, `(74,74)`, `(75,74)`, `(76,74)`, `(77,74)`,
  `(78,74)`, `(79,74)`, `(79,73)`, `(78,73)`, `(77,73)`, `(76,73)`,
  `(75,73)`, `(74,73)`, `(74,72)`, `(75,72)`, `(76,72)`, `(77,72)`,
  `(78,72)`.
- **Other objects:** checkpoints `(4,29)`, `(10,15)`, `(18,63)`,
  `(44,73)`, `(69,16)`. No configured power-up.
- **Progression:** climb from the bottom-left spawn through isolated platforms,
  solids, hazards, and slide blocks; the main upper route traverses rightward
  across rows around 64–89, then reaches the goal near the upper-right at
  `(79,7)`. The exact non-empty cell arrangement is given in the L3 RLE table.
- **Environment art:** 15 midground placements use the four-zone asset order
  in `src/environmentData.js` at 0.55 camera parallax. The start marker sits
  beside the bottom-left spawn; the separate PANT end art anchors at the
  existing goal. Crates, platforms, and slides use their Level 3 sprite sheets.
  The original 80 × 95 tile map and all collision remain unchanged.

### 4. Pantmaskinen

- **World:** 260 × 320 tiles = 8,320 × 10,240 px; 60 s initial time limit.
- **Spawn:** `(1,1)`.
- **Exit:** separate goal overlay at `(259,318)`; no tile ID 4 is present.
- **Theme:** `(1,6,2,3,14,10,12,4; variety 3; BANA 4 / GRUNDBANA)`.
- **Source:** `src/level4Design.js`, used by `createSlideLevel()` in
  `src/levelData.js`; saved design is `Design/Leveldata/margit-bana-4.json`.
- **Camera:** scrolls both axes. The current saved data has no static route
  points (`route: []`), so the yellow debug route is not drawn either.
- **Geometry:** 74 solid cells, 19 platforms, 97 hazards, 21 left-slide cells,
  101 right-slide cells; no goal tile. Exact non-empty positions are in L4 RLE.
- **Enemies/pickups/checkpoints:** none in the saved design.
- **Spinner props (all rotate at 2.4 rad/s, arm length 96 px):**
  pivot tile positions `(1.5,5.5)`, `(40.5,6.5)`, `(37.5,40.5)`,
  `(34.5,92.5)`, `(81.5,112.5)`, `(60.5,125.5)`, `(62.5,93.5)`,
  `(49.5,114.5)`, `(63.5,116.5)`, `(43.5,140.5)`, `(173.5,280.5)`
  have 24 px balls. `(186.5,260.5)`, `(195.5,250.5)`,
  `(200.5,259.5)` have 40 px balls. Each pivot coordinate is in tile units;
  rendered pivot/ball coordinates are multiplied by 32.
- **Auto-sequence zones (tile position; labels render above each zone):**
  launch `(21,7)`, boost `(15,35)`, launch `(22,41)`, boost `(32,81)`;
  three timed launches `(46,105)`, `(51,99)`, `(56,92)` at 8 s;
  launch `(158,234)` at 2.4 s; launch `(200,305)` at 4.4 s;
  launches `(198,313)`, `(230,312)`, `(229,312)` at 4 s.
  The two boost zones and all launch rectangles are 1 tile wide; launch
  rectangles are 1.15 tiles high. Their labels and exact launch vectors are
  in `Design/Leveldata/margit-bana-4.json`.
- **Autopilot:** enabled at level start, auto-run speed 800 px/s, with a
  41-second stop at the 1 × 1-tile area `(248,318)`. The HUD shows the
  configured auto-sequence instruction during active play.
- **Progression:** tall obstacle course beginning at the upper-left; early
  hazard/slide clusters around columns 1–35 and rows 1–42; further hazards
  and ramps across rows 44–81; isolated platforms and solid stepping points
  through rows 91–135; long descending/rightward slide structures around rows
  179–269; bottom structures around columns 198–259 and the exit flag at
  `(259,318)`. Exact cell runs are in the L4 RLE table.
- **Environment art:** the supplied midground frames use a deterministic sparse
  placement grid at 0.55 camera parallax. Solid blocks, platforms, and slides
  use the Level 4 sheets; start/end boundaries frame the existing course.
  Spinner components use the existing rotating prop position and dimensions;
  all tile geometry, progression, and collision remain unchanged.

### 5. Systembolaget

- **World:** 160 × 12 tiles = 5,120 × 384 px; 640 s time limit.
- **Spawn:** `(0,2)`.
- **Exit:** goal tile `(158,9)`.
- **Theme:** `(8,7,13,9,11,10,13,5; variety 4; CHRISTMAS / CHECKOUT)`.
- **Source:** `src/level5Design.js`, imported by `src/levelData.js`; saved
  design is `Design/Leveldata/margit-bana-5.json`.
- **Camera:** horizontal scrolling; vertical Y clamped at 0.
- **Geometry:** 229 solid cells, 47 platforms, 75 hazards, one goal.
- **Enemies:** one ground/cart at `(74,9)[74–75]`. The remaining ground/cart
  enemies are at row 10, speed 65; list entries are `spawnX[patrolMin–patrolMax]`:
  `15[15–16] 18[18–19] 19[19–20] 22[22–23] 24[24–25] 28[28–29]
  32[32–33] 34[34–35] 38[38–39] 42[42–43] 50[50–51] 52[52–53]
  55[55–56] 60[60–61] 62[62–63] 67[67–68] 70[70–71] 75[75–76]
  78[78–79] 80[80–81] 82[82–83] 84[84–85] 87[87–88] 90[90–91]
  92[92–93] 95[95–96] 97[97–98] 100[100–101] 103[103–104]
  107[107–108] 110[110–111] 114[114–115] 118[118–119]
  121[121–122] 123[123–124] 126[126–127] 130[130–131]
  133[133–134] 137[137–138] 141[141–142] 143[143–144]
  148[148–149] 151[151–152] 154[154–155] 156[156–157]
  125[125–126] 132[132–133] 139[139–140] 144[144–145]
  146[146–147] 152[152–153] 129[129–130] 54[54–55] 48[48–49]
  44[44–45] 16[16–17] 12[12–13] 10[10–11] 0[0–11] 2[2–11]
  4[4–5] 6[6–7] 8[1–9] 5[1–6] 3[3–11] 1[1–11]`.
  Jump/package positions: `(17,9)`, `(22,10)`, `(33,8)`, `(38,4)`,
  `(47,10)`, `(53,4)`, `(57,10)`, `(66,6)`, `(73,10)`, `(77,8)`,
  `(85,9)`, `(88,10)`, `(98,7)`, `(104,10)`, `(111,10)`, `(118,9)`,
  `(135,10)`, `(138,7)`, `(143,7)`, `(149,7)`, `(2,10)`, `(7,10)`.
- **Collectibles/checkpoints:** none in the runtime data.
- **Power-up:** `beer2` at `(12,2)`. It starts the Mega cutscene when collected
  while standing on its configured platform. Mega-specific tile breaking,
  scared-enemy art, thrown objects, ceiling blocks, debris, and fire effects
  are level-5-only runtime visuals.
- **Mega ceiling visuals:** when Mega Margit moves on the ground, row-2 blocks
  shake loose up to six columns ahead and row-1 blocks up to three columns
  ahead. They shake for 0.24 s, then fall; on landing, the block disappears,
  ignites, and emits material-matched debris. Walking over floor tiles switches
  them to their matching damaged module. Destroying row-10 tiles also spawns
  fire. Fire uses the existing GIF and falling blocks use captured tile art.
- **Progression:** start at the far-left upper portion; dense scattered
  platforms and spills across the 160-column shop floor, particularly row 10;
  final goal at column 158. The full row grid is in the L5 RLE table.

## 6. Exact tile-map RLE appendix

Encoding: `row-or-rows: tileID@column[-lastColumn]`. Unlisted cells are empty.
Adjacent identical non-empty tile IDs are run-length encoded. These are direct
summaries of each runtime tile grid; each cell is 32 × 32 px. Tile IDs:
`1` solid, `2` one-way platform, `3` hazard, `4` goal, `5` left slide,
`6` right slide. The complete raw arrays remain in the corresponding design
module/JSON source listed for each level.

### L1 (320 × 12)

```text
r0-1: 1@86 1@212
r2: 1@1-7 1@86 2@109-112 2@171-184 1@212 1@218-220
r3: 2@58-63 1@86 1@220
r4: 1@86 1@89-94 2@164-168 2@213-216 1@220
r5: 1@86 1@94 2@104-107 1@220
r6: 2@51-56 1@86 1@94 2@219 1@220 1@270 1@305 1@314
r7: 2@28-32 2@86-89 1@94 1@220 1@270 1@305 1@314
r8: 2@90-91 1@94 2@102-107 1@145 2@146-150 1@154 2@170-177 1@220 2@256-261 1@270 1@305 2@306-307 1@314 2@315-317
r9: 2@11-17 2@48-50 2@80-81 1@94 2@129-133 1@145 1@154 2@190-194 2@204-206 1@220 2@231-237 2@244-245 1@270 2@283-287 1@305 1@314 4@318
r10: 1@25 3@42 1@64 3@88 1@94 1@121 3@122-125 3@134-136 1@141 1@145 1@154 1@186 3@198 1@220 1@248 3@252 1@270 3@271-276 1@293 3@298 1@305 1@314
r11: 1@0-15 1@23-25 1@36-54 1@64-81 1@85-179 1@183-200 1@208-216 1@220-229 1@239-240 1@247-278 1@282-319
```

### L2 (344 × 12)

```text
r0-1: 3@163 1@332
r2: 1@149 3@163 2@328-329 1@332 1@336
r3: 1@149 3@163 1@332 1@336
r4: 2@144-146 1@149 3@163 1@332 1@336
r5: 2@106-114 1@149 3@163 2@325-326 1@332 1@336
r6: 1@43 1@76 1@149 3@163 1@214 1@247 1@283 1@332 2@335 1@336
r7: 1@43 1@76 1@149 3@163 1@214 1@247-248 1@283 3@332 1@336
r8: 1@43 2@44-47 1@76 2@77-80 1@107 1@149 2@153-159 3@180 2@187-191 2@199-203 1@214 2@216-221 1@247 2@250-254 2@277-281 1@283 2@315-319 2@322-323 1@336
r9: 1@43 1@76 2@91-97 1@148-149 2@177-180 1@189 1@214 2@229-233 2@241-243 1@247 1@283 2@294-299 1@336 4@342
r10: 3@10-12 3@24 3@28-29 3@34-35 1@39 1@43 3@54 3@67 1@71 1@76 3@84 2@103-105 3@124-128 1@129 3@143-145 1@149 3@163 3@196 1@205 3@208 1@214 3@225-236 1@246-247 3@255 1@264 1@283 3@287 1@301 3@305 3@313-316 3@323-329 1@336
r11: 1@0-17 1@22-76 1@84-89 1@98 1@101 1@115-129 1@139-142 1@149-175 1@181-184 1@194-214 1@225-236 1@247 1@255-268 1@273-308 1@313-321 1@330-337 1@341-343
```

### L3 (80 × 95)

```text
r0-2,14,24-25: 1@73-79
r3: 1@38-39 1@43-45 1@49-60 6@61 1@73-79
r4: 1@61 6@62 1@73-79
r5: 6@41 1@62 6@63 1@73-79
r6: 1@36-37 1@41 6@42 1@63 6@64
r7: 1@3 2@32-34 1@42 6@43 1@64 6@65 4@79
r8: 1@3 3@4 2@10-12 1@16-19 2@24-27 1@43 6@44 1@65-79
r9: 1@3-5 3@6 1@44 6@45 1@73-79
r10: 1@5-7 1@45 6@46 1@73-79
r11: 2@0 1@6 1@46 6@47 1@73-79
r12: 1@47 6@48 1@73-79
r13: 2@2-3 1@73-79
r15: 1@0-1 1@73-79
r16: 2@5-7 1@9-12 3@13 1@31-37 1@73-79
r17: 1@12-14 3@15 1@31 1@37 5@48 1@53 1@55 1@57 1@59-69 2@70-72 1@73-79
r18: 1@14-19 2@23-27 1@31 1@37 5@47 1@48 1@69 1@73-79
r19: 1@19 1@31 1@37 5@46 1@47 1@52 1@54 1@56 1@58 1@69 2@70-72 1@73-79
r20: 1@19-22 3@23-28 1@29-31 1@37 5@45 1@46 1@69 1@73-79
r21: 1@37-45 1@69 2@70-72 1@73-79
r22: 1@69 1@73-79
r23: 1@69 2@70-72 1@73-79
r26: 1@7-15 1@22-31 1@65-71 1@73-79
r27: 1@0-6 1@15-22 1@31-34 1@63 3@66 1@73-79
r28: 1@34 1@61 3@65 5@72 1@73-79
r29: 1@34 2@35 1@59 3@64 5@71 1@72-79
r30: 2@0-1 1@2-5 6@6 1@34 1@57 3@63 5@70 1@71 1@73-79
r31: 1@5-6 6@7 1@34 1@43 1@46 1@49 1@52 1@55 3@62 5@69 1@70 1@73-79
r32: 1@5 1@7 6@8 1@34 1@42 3@61 5@68 1@69 1@73-79
r33: 2@0 1@5 1@8 6@9 1@33-35 1@41 3@45-60 5@67 1@68 1@73-79
r34: 1@5 1@9 6@10 1@33 1@40 5@66 1@67 1@73-79
r35: 1@5 1@10 6@11 1@33 1@39 5@65 1@66 1@73-79
r36: 2@4 1@5 1@11 6@12 1@33 1@38 5@64 1@65 1@73-79
r37: 1@5 1@12 1@34 1@37 1@46 5@63 1@64 1@73-79
r38: 1@5 1@12 1@34 1@46 5@62 1@63 1@73-79
r39: 2@0 1@5 1@12 2@17-19 1@34 1@46 5@61 1@62 1@73-79
r40: 1@5 1@12 1@34 1@46 2@49-54 5@60 1@61 1@73-79
r41: 1@5 1@12 1@34 1@46 5@59 1@60 1@73-79
r42: 2@3-4 1@12 1@34-42 1@46 5@58 1@59 1@73-79
r43: 1@12 3@13 2@25-27 1@46 5@57 1@58 1@73-79
r44: 1@12 3@13-14 1@46 5@56 1@57 1@73-79
r45: 2@0-1 1@13-14 3@15-16 1@46 5@55 1@56 1@73-79
r46: 1@14-16 3@17-19 2@31-33 1@34 1@45-46 5@54 1@55 1@73-79
r47: 1@16-18 3@19-23 3@26-32 1@33-34 1@43-45 5@53 1@54 1@73-79
r48: 2@2-7 1@19-22 3@23-27 1@28-32 1@34-42 5@52 1@53 1@73-79
r49: 1@22-28 5@51 1@52 1@73-79
r50: 5@50 1@51 1@73-79
r51: 2@9-12 5@49 1@50 1@73-79
r52: 1@49 3@50 1@73-79
r53: 2@5-6 3@50 1@73-79
r54-55,57-58,60-61: 3@50 1@73-79
r56: 2@1-3 3@50 1@73-79
r59: 2@4-6 3@50 1@73-79
r62: 2@9-11 3@50 1@73-79
r63: 2@14-15 3@50 1@73-79
r64: 1@17-42 2@43-46 1@47-50 1@73-79
r65,67-68,70-71: 1@17 1@50 1@73-79
r66: 1@17 2@44-45 1@50 1@73-79
r69: 1@17 2@18-20 1@21-50 1@73-79
r72-73: 1@17 1@45-47 1@50 1@73
r74: 1@17-29 2@30-32 1@33-47 1@50 1@73
r75-76: 1@17 1@45-47
r77: 1@17 1@45-47 1@74-79
r78: 1@17-41 1@45-79
r79-80,82,85-86,88: 1@17 1@45-50 1@73-79
r81: 1@17 2@43-44 1@45-50 1@73-79
r83: 1@17 3@25-26 3@30-32 3@37-38 3@41-44 1@45-50 1@73-79
r84: 1@17 1@23-50 1@73-79
r87: 1@17 2@18-20 1@23-27 1@30-34 2@37-42 1@45-50 1@73-79
r89,91-92: 1@45-50 1@73-79
r90: 1@44-50 1@73-79
r93: 3@14 1@45-50 1@73-79
r94: 1@0-79
```

### L4 (260 × 320)

```text
r1: 3@12-15
r2: 3@14-16
r3: 2@1 3@2-6 3@16
r4: 3@5-10
r5: 3@10-13
r6: 3@13-14
r8: 2@21
r21-23: 1@12
r24: 3@30-33
r25: 3@30
r26-29: 3@30 3@34
r30-31: 3@29 3@34
r32: 3@29
r33: 6@13 3@29 3@35
r34: 6@14 3@29 3@32 3@35
r35: 6@15 3@29 3@32 3@35
r36: 6@16 3@29 3@32 3@35
r37: 6@17 3@35
r38: 6@18
r39: 6@19
r40: 6@20
r41: 6@21
r42: 2@22
r44-52: 3@28 3@31
r53-59: 3@27 3@31
r60-64: 3@27 3@30
r66: 5@31
r67: 5@30
r68: 5@29
r69: 5@28
r70: 5@27
r71: 5@26
r73: 6@24
r74: 6@25
r75: 6@26
r76: 6@27
r77: 6@28
r78: 6@29
r79: 6@30
r80: 6@31
r81: 6@32
r91: 2@34
r93: 2@56
r100: 2@51
r106: 2@46
r122: 2@60 2@65
r126: 1@76
r127: 1@78
r128: 1@80
r130: 1@82
r132: 1@85
r134: 1@87
r135: 1@89
r179-187: 1@118
r189: 6@116
r190: 6@117
r191: 6@118
r192: 6@119
r193: 6@120
r194: 6@121
r195: 6@122
r196: 6@123
r197: 6@124
r198: 6@125
r199: 6@126
r200: 6@127
r201: 6@128
r202: 6@129 6@132
r203: 6@130 6@133
r204: 6@131 6@134
r205: 6@132 6@135
r206: 6@133 6@136
r207: 6@134 6@137
r208: 6@135 6@138
r209: 6@136 6@139
r210: 6@137 6@140
r211: 6@138 6@141
r212: 6@139 6@142
r213: 6@140 6@143
r214: 6@141 6@144
r215: 6@142 6@145
r216,220: 6@143
r217,221: 6@144
r218: 6@141 6@145
r219: 6@142
r222: 6@145
r223: 6@146
r224: 6@147
r225: 6@148
r226: 6@149
r227: 6@150
r228: 6@151
r229: 6@152
r230: 6@153
r231: 6@154
r232: 6@155
r233: 6@156
r234: 6@157
r235: 2@158 6@161
r236: 6@162
r237: 6@163
r238: 6@164
r239: 6@165
r240: 6@166
r241: 6@167
r242: 6@168
r243: 6@169
r245: 6@172
r246: 6@173
r247: 6@174
r248: 6@175
r249: 6@176
r250: 6@177
r251: 6@178
r252: 6@179
r253: 6@180
r254: 6@181
r255: 6@182 5@227
r256: 6@183 5@226
r257: 6@184 5@225
r258: 5@224
r259: 5@223
r260: 5@222
r261: 5@221
r262: 5@220
r263: 5@219
r264: 5@218
r265: 5@217
r266: 5@216
r267: 5@215
r268: 5@214
r269: 5@213
r288-291: 1@199
r292-305: 1@199 1@201
r306: 1@199 2@200 1@201
r307: 1@199-201
r313: 2@229-230
r314: 2@198
r318: 1@249
r319: 1@238-254 2@255-259
```

### L5 (160 × 12)

```text
r0: 1@8-14 1@18 3@21 1@29-30 1@48 1@70 1@77 1@87 1@99-102 1@115-116 1@124-125
r1: 1@14 1@17-18 1@30 1@48 1@76-77 1@87 1@115 1@123-124 1@134 1@146
r2: 1@14 2@26 3@34 2@41-42 1@76 1@87-88 3@97 1@115 1@122-123
r3: 2@0-2 2@12-13 1@14 2@55 2@62 1@75-76 2@80 1@88 1@108 1@121
r4: 1@14 3@15 3@26 3@41 3@60 3@69 2@72 1@75 3@82 1@109 3@136
r5: 1@14 3@18 3@34 2@38 3@44 3@52 1@53 2@84-85 3@115 2@127 2@144
r6: 1@14 3@21 2@31 1@54 3@57 3@87 3@92 2@97 2@102 3@105 1@132-133 1@145
r7: 1@14 2@24 3@30 3@38 3@41-42 2@46 1@54-55 3@57 2@59 2@66 3@84 1@93 3@100 2@109 3@125 1@133
r8: 2@8-13 1@14 3@15 2@50 3@70 3@79 3@81 2@89 3@98 2@117 2@121 2@129 2@138 3@143 3@149 2@152
r9: 1@14 3@21 3@26 2@33-35 3@45 3@58 3@64 3@74 2@77 2@94 3@107 2@113 2@133 2@147 4@158
r10: 3@13 1@14 1@17 3@23 3@27 3@31 3@33 1@36 3@37 3@42 3@45 3@51 3@59 1@64 3@65 3@68-70 3@77 3@82 3@85 3@89 3@91 3@95 3@100 2@105 3@110 3@116-117 3@120 3@122 3@124 3@128 3@130 3@137 3@141 3@149 3@154
r11: 1@0-159
```

## 7. Sprites that can safely be replaced

Classification is about replacing artwork while leaving rendering/data logic
unchanged. None of the current raster images are used as collision masks.

### A — safe visual replacement

- `Design/titelkort (2).webp`: CSS contains/scales the image; no gameplay
  geometry depends on it. Keep the 3:2 composition if the existing framing is
  desired, but its source dimensions are not loader-validated.
- `Design/win.webp`: download-only art, not rendered or collision-tested.
- Procedural colors, wall/floor textures, store shelves/signs, icon matrices,
  tile fill colors, checkpoint colors, HUD colors, and spinner styling can be
  visually redesigned if their drawing extents and their logical counterparts
  remain recognizable.

### B — visual replacement with dimension/layout/anchor constraints

- `Margit-spritesheet.webp`: keep 1536 × 1024, 192 × 256 cells, 8 columns,
  four row meanings, and consistent foot/bottom anchor.
- `margit-2nd-sprite.webp`: keep 1536 × 1024 and its 8 × 4 cell layout,
  including the code's slide/double-jump/projectile cell offsets.
- Enemy walk/jump sheets: keep their validated 1152 × 768 canvas dimensions,
  six ground row bands and the six jump-frame crop positions/centers.
- Mega idle/walk/jog/run/throw/transform frames: preserve the expected
  filenames/counts, transparent edge/crop behavior, frame order, bottom-center
  anchor and gait timing. The walk sheet must remain 4 × 2 at 288 × 384 cells;
  throw remains a 5 × 3 source grid with cell 9 unused; transform loader
  requires 15 × 384 × 256 and frame 16 × 380 × 256.
- Scared frames: keep all six loaded variants × eight ordered frames per
  variant at 220 × 180; right/left frame groups are distinct.
- Blood frames: six 188 × 179 images in order.
- Fire GIF: the source is expected to remain a usable animated image; current
  dimensions are 32 × 48 and its displayed anchor is bottom-center.
- Seq1, Seq2, and `end.webp`: loaders require 1536 × 1024; the 3:2 to 8:5
  cover crop is part of the current composition.
- Pixel-matrix icons/tiles: the renderer expects equal-row matrices and uses
  their current 8 × 8 logical shape; target sizes and anchors are fixed in
  draw code.

### C — coupled to game logic or layout assumptions

- Tile IDs, tile coordinates, level dimensions, entity coordinates, patrol
  ranges, launch-zone rectangles, spinner radii/arm lengths, checkpoints,
  power-up positions, and saved design files are not artwork. Changing them
  changes world layout/gameplay and is outside this reskin.
- Solid/platform/spill/goal/slide renderings are visually coupled to their
  tile types. Keep full-tile boundaries, platform top, hazard location, goal
  flag position, and left/right slope orientation aligned with the unchanged
  collision cells/surfaces.
- Player/enemy draw anchors and hitboxes are intentionally different sizes.
  Altering frame transparency/padding can change perceived ground contact,
  apparent reach, or overlap even though collision is unchanged; preserve
  bottom/center alignment and scale proportions.
- Bana 4 spinner collision uses only the rotating ball's center and radius;
  changing the visible ball radius without changing the configured collider
  would create a visible/physical mismatch.

## 8. Final visual-asset manifest

The entries below are the artwork present in or directly used by current
playable content. “Procedural” means the current renderer draws it rather than
loading a separate file.

### Global / shared

- [ ] Title card (`Design/titelkort (2).webp`)
- [ ] Themed store wall, ceiling strip, floor, parallax shelves, sale/sign
      panels, packages, seasonal accents (procedural; five palette variants)
- [ ] World-space aisle shelving and stocked products, optional cooler/freezer,
      36-column display, Bakery entrance shape (procedural)
- [ ] Tile set: solid crate/floor, one-way platform, left/right slide, spill
      hazard, checkout goal flag (procedural/pixel matrices)
- [ ] Normal Margit idle/run/jump/hurt (`Margit-spritesheet.webp`)
- [ ] Normal Margit slide/double-jump/projectile (`margit-2nd-sprite.webp`)
- [ ] Ground-enemy walk and jump-enemy spritesheets
- [ ] Six scared-enemy variants × eight frames, left/right poses
- [ ] Current cat treasure icons: cat food, cat gift, cat mug, catnip, cat
      photo, bags, yarn, toy mouse (procedural 8 × 8 matrices)
- [ ] Folköl/beer2 can and snus “S” ability pickup (procedural)
- [ ] Checkpoint pole/flag and HUD / text styling (procedural)
- [ ] Cigarette projectile and tile debris (procedural)
- [ ] Intro image sequence (11 files in `Design/Seq1/`)
- [ ] Mega transformation (16 files), idle (8), walk (8), jog (8), run (8),
      throw (14 extracted cells from sheet), and cutscene (6 files in
      `Design/Seq2/`)
- [ ] Scared/blood/fire effects; fire is the 8-frame GIF
- [ ] Ending image (`Design/end.webp`) and final win download (`Design/win.webp`)

### Level-specific variations

- **Level 1:** Bakery palette/sign; shared tiles, scenery, six current
  collectible types, folköl pickup, and snus pickup. No unique raster
  background.
- **Level 2:** Meat/seafood palette/sign and cooler/freezer fixtures; shared
  tile set, collectibles, and enemy art. No unique raster background.
- **Level 3:** Vertical-store palette/sign, dedicated midground, crate,
  platform, slide, start, and end art, plus shared enemy/collectible art. Its
  four far-background textures remain separate from this midground.
- **Level 4:** Bana 4 palette/sign, dedicated midground, solid, platform,
  slide, boundary, and component-based spinner art (24 px and 40 px ball
  sizes). Its far background uses `Design/envir/level4/background/background.webp`.
  No enemy or collectible is configured in the current saved design.
- **Level 5:** Christmas/check-out palette/sign, shared tiles/enemies, beer2
  pickup, Mega Margit sprites, falling tile blocks, and fire effect. No
  collectible/checkpoint is configured in its current runtime data.

## Implementation notes and discrepancies

- The debug panel help in `index.html` still says an orange line shows
  Margit's live debug-run path. The live red/orange trail was removed; there
  is no such rendered trail now. The saved Bana 4 `route` is empty, so the
  editor's dashed yellow route is also absent in the current design.
- The current source loads `Margit-run-spritesheet.webp`, but rendering uses
  the run row in `Margit-spritesheet.webp`; the separately named run sheet is
  currently unused.
- The level renderer draws auto-sequence zone labels and props regardless of
  debug mode. Thus Bana 4's launch/boost labels and spinner graphics are
  currently part of normal gameplay appearance.
- Mega mode, tile breaking, falling ceiling blocks, row-10 fire effects, and
  the beer2 pickup are gated to runtime level index 4 (the fifth playable
  level, Bana/Level 5), not the Bana 4 index 3 design.
- Numerous other images in `Design/` belong to bundled asset packs and are
  not referenced by the playable renderer. They are intentionally omitted
  from the replacement checklist.
