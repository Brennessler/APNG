# Level 1 solid blocks - implementation

## Scope

Use these assets only when rendering Level 1 solid collision blocks. Do not change the level data, collision map, physics, tile size, camera, entity positions, or gameplay logic.

The visual tile is selected from the existing solid block and its neighboring solid blocks. The actual collision remains the original full tile.

## Asset files

| File | Use |
|---|---|
| `crate_single.webp` | Isolated solid block directly above the floor, with no solid block above, left, or right. |
| `crate_stack_bottom.webp` | Bottom of a vertical crate stack. Solid block above, no crate-stack block below. |
| `crate_stack_middle.webp` | Middle of a vertical crate stack. Solid blocks above and below. |
| `crate_stack_top.webp` | Top of a vertical crate stack. Solid block below, no solid block above. |
| `pillar_bottom.webp` | Bottom of a tall floor-supported pillar. |
| `pillar_middle.webp` | Repeating middle tile of a tall pillar. |
| `pillar_top.webp` | Top of a tall floor-supported pillar. |
| `solid_fallback.webp` | Safe fallback for solid configurations not covered by another rule. |
| `vent_ceiling_mount.webp` | First tile of a vertical structure attached to the ceiling. |
| `vent_middle.webp` | Repeating middle tile of a ceiling-hanging ventilation structure. |
| `vent_bottom.webp` | Bottom terminal tile of a ceiling-hanging ventilation structure. |
| `junction_right_down.webp` | Full solid junction connecting visually to the right and downward. |
| `beam_left.webp` | Closed left end of a horizontal solid beam. |
| `beam_middle.webp` | Repeating middle tile of a horizontal solid beam. |
| `beam_right.webp` | Closed right end of a horizontal solid beam. |
| `junction_left_down.webp` | Full solid junction connecting visually to the left and downward. |

## Global floor rule

The existing global floor asset takes priority for solid blocks on the lowest playable row.

```text
if solidTile.row == lowestPlayableRow:
    render global floor asset
    stop solid-kit selection for this tile
```

Do not use the Level 1 crate, pillar, beam, or ventilation assets for that lowest row.

## Required preprocessing

Before rendering, group orthogonally connected solid tiles into components. For every tile, calculate:

```text
up    = solid at (column, row - 1)
down  = solid at (column, row + 1)
left  = solid at (column - 1, row)
right = solid at (column + 1, row)
```

Also determine:

- whether the component touches the lowest-row floor;
- whether the component touches the ceiling/top boundary;
- component width and height in tiles;
- whether the tile belongs mainly to a vertical run or horizontal run.

Do not classify every black tile independently without component context.

## Classification priority

Apply rules in this order.

### 1. Global floor

Any solid tile on the lowest playable row uses the global floor asset.

### 2. Small floor-supported crate formations

Use crates only for compact formations resting immediately on the floor:

- isolated one-tile object: `crate_single.webp`;
- vertical stack height 2-3 tiles: bottom/middle/top crate assets;
- avoid crates for very tall columns, ceiling attachments, long beams, or structural L-shapes.

Suggested rule:

```text
component touches floor
AND component height <= 3
AND component width <= 3
AND component is not a long horizontal beam
```

For wider compact crate piles, use the same vertical stack logic per column, but vary repeated columns where possible.

### 3. Ceiling-hanging structures

For a narrow vertical component attached to the ceiling/top boundary:

```text
first/top tile    -> vent_ceiling_mount.webp
interior tiles    -> vent_middle.webp
last/bottom tile  -> vent_bottom.webp
```

Do not render hanging structures as crates.

### 4. Tall floor-supported pillars

For a narrow vertical component resting on the floor and taller than three tiles:

```text
lowest visible non-floor tile -> pillar_bottom.webp
interior tiles                -> pillar_middle.webp
highest tile                  -> pillar_top.webp
```

### 5. Horizontal beams

For a horizontal run of three or more solid tiles above the floor:

```text
left end       -> beam_left.webp
middle tiles   -> beam_middle.webp
right end      -> beam_right.webp
```

If the run turns downward at an end, use the matching junction instead of the normal beam end:

```text
beam continues right and turns down -> junction_right_down.webp
beam continues left and turns down  -> junction_left_down.webp
```

The junction sprites are still full square solid tiles. Never change collision to an L-shaped mask.

### 6. Fallback

Use `solid_fallback.webp` when a tile cannot be classified safely. Rendering a fallback panel is preferable to changing geometry or leaving a black debug block visible.

## Joining and sizing

- Render every asset inside the existing solid tile destination rectangle.
- Preserve the current logical tile size, expected to be 32 x 32 px.
- Scale images to the tile rectangle only at draw time.
- Set `ctx.imageSmoothingEnabled = false`.
- Neighboring beam, pillar, crate, and ventilation tiles must meet exactly on tile boundaries.
- Do not add spacing between solid tiles.
- Do not move or enlarge collision rectangles to match visible trim.

## Render order

Recommended order:

1. neutral background;
2. Level 1 midground decorations;
3. global floor and Level 1 solid blocks;
4. one-way platforms;
5. hazards, enemies, pickups, and effects;
6. Margit;
7. foreground and HUD.

Keep the current project order where gameplay requires it, but solids must remain visually in front of decorative midground objects.

## Debug validation

Add a temporary debug option that overlays the original solid collision rectangles at partial opacity. Verify that:

- every solid collision tile has exactly one visual tile;
- floor gaps remain gaps;
- no decorative sprite creates collision;
- junctions retain full-square collision;
- no ceiling structure is accidentally rendered as a crate;
- no long pillar is accidentally rendered as a crate stack;
- platform assets are not used for solid blocks.

Remove or disable the debug overlay for production.
