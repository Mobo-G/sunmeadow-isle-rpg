/**
 * Sunmeadow Isle RPG — Phase 1 Sprite Asset Manifest
 *
 * Pure data manifest describing all 15 sprite sheets in `./assets/sprites/`.
 * Verified dimensions, cell alignments, tight bounding-box regions, anchor pivots,
 * isometric tile metrics, and watermark-exclusion rects were measured directly
 * from the actual PNGs.
 *
 * Asset facts discovered during inspection:
 * - Hero sheets (4 PNGs) are 1728x2304 (8 rows x 4 cols, rows = S, SW, W, NW, N, NE, E, SE).
 *   Columns are NOT evenly spaced at width/4 (especially `hero_8dir_walk.png`, whose
 *   col 0 straddles x=432). Explicit `xCuts` prevent slicing characters in half.
 * - All other 11 sheets are 2048x2048.
 * - `island1_terrain_tileset.png` (8x8) and `ocean_seamless_tiles.png` (4x4) contain
 *   2.5D ISOMETRIC diamond-block tiles (approx 1.85:1 diamond ratio with side cliff/slab).
 * - All 15 PNGs have a neutral-gray 96x96 4-point star watermark in the bottom-right corner
 *   (1568,2144 on hero sheets; 1888,1888 on 2048x2048 sheets).
 */

export const DIRECTIONS = Object.freeze(['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']);

export const DIR_INDEX = Object.freeze({
  S: 0,
  SW: 1,
  W: 2,
  NW: 3,
  N: 4,
  NE: 5,
  E: 6,
  SE: 7,
});

export const ALPHA_TRIM_THRESHOLD = 16;

export const ASSET_MANIFEST = [
  // ---------------------------------------------------------------------------
  // Hero 8-Direction Sheets (1728x2304, 8 rows x 4 cols)
  // ---------------------------------------------------------------------------
  {
    id: 'hero_idle',
    path: './assets/sprites/hero_8dir_idle.png',
    expectedWidth: 1728,
    expectedHeight: 2304,
    type: 'grid',
    grid: {
      rows: 8,
      cols: 4,
      xCuts: [0, 485, 862, 1244, 1728],
    },
    pivot: 'bottom-center',
    baselineMode: 'row-bottom',
    directions: DIRECTIONS,
    watermarkClearRect: { x: 1568, y: 2144, w: 96, h: 96 },
  },
  {
    id: 'hero_walk',
    path: './assets/sprites/hero_8dir_walk.png',
    expectedWidth: 1728,
    expectedHeight: 2304,
    type: 'grid',
    grid: {
      rows: 8,
      cols: 4,
      // Measured alpha-gap valleys: cols are packed tightly & shifted right so col 0 straddles x=432.
      xCuts: [0, 570, 863, 1149, 1728],
    },
    pivot: 'bottom-center',
    baselineMode: 'row-bottom',
    directions: DIRECTIONS,
    watermarkClearRect: { x: 1568, y: 2144, w: 96, h: 96 },
    note: 'Walk sprites include a backpack/bedroll on the hero back.',
  },
  {
    id: 'hero_run',
    path: './assets/sprites/hero_8dir_run.png',
    expectedWidth: 1728,
    expectedHeight: 2304,
    type: 'grid',
    grid: {
      rows: 8,
      cols: 4,
      xCuts: [0, 485, 864, 1243, 1728],
    },
    pivot: 'bottom-center',
    baselineMode: 'row-bottom',
    directions: DIRECTIONS,
    watermarkClearRect: { x: 1568, y: 2144, w: 96, h: 96 },
  },
  {
    id: 'hero_roll',
    path: './assets/sprites/hero_8dir_roll.png',
    expectedWidth: 1728,
    expectedHeight: 2304,
    type: 'grid',
    grid: {
      rows: 8,
      cols: 4,
      xCuts: [0, 495, 854, 1244, 1728],
    },
    pivot: 'bottom-center',
    baselineMode: 'row-bottom',
    directions: DIRECTIONS,
    watermarkClearRect: { x: 1568, y: 2144, w: 96, h: 96 },
    note: 'row-bottom baseline preserves natural airborne lift on tucked mid-roll frames (cols 1 & 2).',
  },

  // ---------------------------------------------------------------------------
  // Hero VFX (2048x2048, 4x4)
  // ---------------------------------------------------------------------------
  {
    id: 'hero_vfx',
    path: './assets/sprites/hero_vfx.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 4, cols: 4 },
    pivot: 'center',
    rowPivots: ['bottom-center', 'center', 'center', 'center'],
    rows: {
      dust: 0,
      roll_swoosh: 1,
      water_splash: 2,
      pollen_sparkle: 3,
    },
    watermarkClearRect: { x: 1888, y: 1888, w: 96, h: 96 },
    cleanWatermarkFrames: true,
  },

  // ---------------------------------------------------------------------------
  // Ocean Tiles & Animated Ocean VFX (2048x2048, 4x4)
  // ---------------------------------------------------------------------------
  {
    id: 'ocean_tiles',
    path: './assets/sprites/ocean_seamless_tiles.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 4, cols: 4 },
    pivot: 'center',
    baselineMode: 'cell',
    rows: {
      deep_swell: 0,
      mid_wave: 1,
      shallow_caustic: 2,
      shoreline_foam: 3,
    },
    cells: {
      foam_nw: [3, 0],
      foam_ne: [3, 1],
      foam_se: [3, 2],
      foam_sw: [3, 3],
    },
    // Verified 2.5D isometric block geometry inside each 512x512 cell
    iso: {
      cellW: 512,
      cellH: 512,
      bboxW: 444,
      bboxH: 300,
      topX: 256,
      topY: 109,
      midY: 231,
      slabH: 54,
      botY: 408,
    },
    note: 'Isometric diamond blocks (not flat squares). Watermark overlaps bottom-right void near (3,3) foam_sw.',
  },
  {
    id: 'ocean_vfx',
    path: './assets/sprites/ocean_anim_vfx.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 4, cols: 4 },
    pivot: 'center',
    rows: {
      wave_crest: 0,
      caustic_pool: 1,
      surf_foam: 2,
      water_glint: 3,
    },
    watermarkClearRect: { x: 1888, y: 1888, w: 96, h: 96 },
    cleanWatermarkFrames: true,
    note: 'Row 2 surf_foam is angled in isometric perspective.',
  },

  // ---------------------------------------------------------------------------
  // Island 1 Ocean Life & Contact Shadows (2048x2048, 4x4)
  // ---------------------------------------------------------------------------
  {
    id: 'ocean_life',
    path: './assets/sprites/island1_ocean_life_vfx.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 4, cols: 4 },
    pivot: 'center',
    rows: {
      seagull: 0,
      jumping_fish: 1,
      cloud_shadow: 2,
      contact_shadow: 3,
    },
    cells: {
      shadow_prop: [3, 0],
      shadow_hero: [3, 1],
      shadow_tree: [3, 2],
      shadow_cottage: [3, 3],
    },
    watermarkClearRect: { x: 1888, y: 1888, w: 96, h: 96 },
    cleanWatermarkFrames: true,
    watermarkNeutralOnly: true,
    note: 'Row 0 seagull faces right; Row 3 contact_shadow (3,3) has faint watermark overlap on bottom-right edge (neutral-only filtered).',
  },

  // ---------------------------------------------------------------------------
  // Island 1 Modular 2.5D Isometric Terrain Tileset (2048x2048, 8x8)
  // ---------------------------------------------------------------------------
  {
    id: 'terrain_tiles',
    path: './assets/sprites/island1_terrain_tileset.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 8, cols: 8 },
    pivot: 'center',
    baselineMode: 'cell',
    iso: {
      cellW: 256,
      cellH: 256,
      bboxW: 215,
      bboxH: 172,
      topX: 128,
      topY: 63,
      midY: 120,
      slabH: 56,
      botY: 234,
      cliffLift: 38,
    },
    rows: {
      grass: 0,
      dirt_path: 1,
      sand_shore: 2,
      sand_shore_alt: 3,
      cliff_top_stone: 4,
      cliff_wall_stairs: 5,
      stairs_paving: 6,
      decals: 7,
    },
    tiles: {
      // Row 0: Grass & slopes
      grass_flat: [0, 0],
      grass_slope_sw: [0, 1],
      grass_mound: [0, 2],
      grass_terraced_top: [0, 3],
      grass_slope_se: [0, 4],
      grass_hollow: [0, 5],
      grass_worn_corner: [0, 6],
      grass_clover: [0, 7],

      // Row 1: Dirt & footpaths
      dirt_flat: [1, 0],
      path_straight_sw_ne: [1, 1],
      path_straight_nw_se: [1, 2],
      path_corner_n: [1, 3],
      path_junction_t_se: [1, 4],
      path_edge_nw: [1, 5],
      path_cross: [1, 6],
      path_clearing: [1, 7],

      // Row 2: Sand & shoreline (primary)
      sand_flat: [2, 0],
      sand_rippled: [2, 1],
      sand_wet_edge: [2, 2],
      sand_surf_shallow: [2, 3],
      sand_water_mid: [2, 4],
      sand_water_deep: [2, 5],
      sand_grass_corner: [2, 6],
      sand_grass_edge: [2, 7],

      // Row 3: Sand & shoreline (alternate variant)
      sand_flat_alt: [3, 0],
      sand_rippled_alt: [3, 1],
      sand_wet_edge_alt: [3, 2],
      sand_surf_shallow_alt: [3, 3],
      sand_water_mid_alt: [3, 4],
      sand_water_deep_alt: [3, 5],
      sand_grass_corner_alt: [3, 6],
      sand_grass_edge_alt: [3, 7],

      // Row 4: Mossy cliff plateau tops & flagstones
      cliff_grass_top: [4, 0],
      cliff_grass_edge: [4, 1],
      cliff_grass_dirt_patch: [4, 2],
      cliff_grass_top_alt: [4, 3],
      flagstone_mossy_heavy: [4, 4],
      flagstone_mossy_light: [4, 5],
      flagstone_edge_moss: [4, 6],
      flagstone_cracked: [4, 7],

      // Row 5: Tall cliff blocks & stone stairs
      cliff_block_grass_step: [5, 0],
      cliff_stairs_grass_se: [5, 1],
      cliff_block_flagstone: [5, 2],
      cliff_corner_concave: [5, 3],
      cliff_block_stone_full: [5, 4],
      cliff_stairs_corner_ne: [5, 5],
      cliff_stairs_stone_sw: [5, 6],
      cliff_ledge_step: [5, 7],

      // Row 6: Low stairs, mossy paving & rock wall steps
      cliff_grass_step_low: [6, 0],
      cliff_stairs_grass_low: [6, 1],
      stone_stairs_se: [6, 2],
      stone_stairs_sw: [6, 3],
      stone_slab_mossy: [6, 4],
      stone_slab_mossy_alt: [6, 5],
      stone_wall_step_sw: [6, 6],
      stone_wall_corner: [6, 7],

      // Row 7: Ground decals & flora
      decal_pebbles: [7, 0],
      decal_gravel: [7, 1],
      decal_rocks_small: [7, 2],
      decal_flowers_yellow_white: [7, 3],
      decal_flowers_purple_pink: [7, 4],
      decal_grass_tufts: [7, 5],
      decal_mushrooms: [7, 6],
      decal_mossy_rock_cluster: [7, 7],
    },
    note: '2.5D isometric diamond blocks (bbox ~215x172 inside 256x256 cell). Avoid (7,7) or mask right corner because watermark overlaps its rock.',
  },

  // ---------------------------------------------------------------------------
  // Island 1 Props & Buildings Atlas (2048x2048, irregular rects)
  // ---------------------------------------------------------------------------
  {
    id: 'props_buildings',
    path: './assets/sprites/island1_props_buildings.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'atlas',
    pivot: 'bottom-center',
    regions: {
      terracotta_cottage: {
        x: 139,
        y: 0,
        w: 765,
        h: 850,
        pivot: 'bottom-center',
        anchors: {
          // Normalized (0..1) inside the region rect
          chimney: { nx: 0.719, ny: 0.124 },
          door: { nx: 0.73, ny: 0.85 },
        },
        note: 'Includes faint wispy smoke baked above the chimney (y=0..95).',
      },
      wooden_dock: {
        x: 1107,
        y: 152,
        w: 835,
        h: 636,
        pivot: 'bottom-center',
        note: 'Angled isometric wooden boat dock with ladder, rope railing, and two cleats.',
      },
      pine_tree_1: {
        x: 80,
        y: 918,
        w: 358,
        h: 560,
        pivot: 'bottom-center',
      },
      pine_tree_2: {
        x: 586,
        y: 931,
        w: 355,
        h: 547,
        pivot: 'bottom-center',
      },
      oak_tree_1: {
        x: 1051,
        y: 951,
        w: 463,
        h: 531,
        pivot: 'bottom-center',
      },
      oak_tree_2: {
        x: 1554,
        y: 949,
        w: 458,
        h: 530,
        pivot: 'bottom-center',
      },
      lantern_post: {
        x: 119,
        y: 1566,
        w: 298,
        h: 432,
        pivot: 'bottom-center',
        anchors: {
          flame: { nx: 0.703, ny: 0.448 },
        },
      },
      sunberry_bush: {
        x: 547,
        y: 1650,
        w: 437,
        h: 314,
        pivot: 'bottom-center',
      },
      mossy_boulder: {
        x: 1066,
        y: 1649,
        w: 427,
        h: 321,
        pivot: 'bottom-center',
      },
      sun_copper_ore: {
        x: 1600,
        y: 1639,
        w: 384,
        h: 345,
        pivot: 'bottom-center',
        note: 'Watermark overlaps bottom-right crystal corner; prefer animated foliage_anim row 2 (sun_copper_ore) which is watermark-free.',
      },
    },
  },

  // ---------------------------------------------------------------------------
  // Island 1 Animated Trees (2048x2048, 2 rows x 4 cols)
  // ---------------------------------------------------------------------------
  {
    id: 'trees_anim',
    path: './assets/sprites/island1_trees_anim.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 2, cols: 4 },
    pivot: 'bottom-center',
    baselineMode: 'row-bottom',
    rows: {
      pine: 0,
      oak: 1,
    },
    watermarkClearRect: { x: 1888, y: 1888, w: 96, h: 96 },
    cleanWatermarkFrames: true,
    note: 'Cell size 512x1024; watermark sits well below oak (1,3) and is cleanly excluded.',
  },

  // ---------------------------------------------------------------------------
  // Island 1 Camp, Boat, Fences, Bridge & Dock Props (2048x2048, 4x4)
  // ---------------------------------------------------------------------------
  {
    id: 'camp_boat_anim',
    path: './assets/sprites/island1_camp_boat_anim.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 4, cols: 4 },
    pivot: 'bottom-center',
    rowBaselineModes: ['row-bottom', 'row-bottom', 'frame', 'frame'],
    rows: {
      campfire: 0,
      starter_boat: 1,
      fences_bridge: 2,
      dock_props: 3,
    },
    cells: {
      fence_post: [2, 0],
      fence_nw_se: [2, 1],
      fence_sw_ne: [2, 2],
      footbridge: [2, 3],
      signpost: [3, 0],
      barrel: [3, 1],
      crate: [3, 2],
      coiled_rope: [3, 3],
    },
    note: 'Watermark overlaps the frayed tip of coiled_rope (3,3).',
  },

  // ---------------------------------------------------------------------------
  // Island 1 Building & Ambient VFX (2048x2048, 4x4)
  // ---------------------------------------------------------------------------
  {
    id: 'building_vfx',
    path: './assets/sprites/island1_building_vfx.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 4, cols: 4 },
    pivot: 'center',
    rowPivots: ['bottom-center', 'center', 'bottom-center', 'center'],
    rows: {
      chimney_smoke: 0,
      lantern_glow: 1,
      dock_piling_ripple: 2,
      butterfly: 3,
    },
    watermarkClearRect: { x: 1888, y: 1888, w: 96, h: 96 },
    cleanWatermarkFrames: true,
    note: 'Row 2 dock_piling_ripple includes the wooden piling sprite inside the ripple ring.',
  },

  // ---------------------------------------------------------------------------
  // Island 1 Animated Foliage & Ore (2048x2048, 4x4)
  // ---------------------------------------------------------------------------
  {
    id: 'foliage_anim',
    path: './assets/sprites/island1_foliage_anim.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'grid',
    grid: { rows: 4, cols: 4 },
    pivot: 'bottom-center',
    rowPivots: ['bottom-center', 'bottom-center', 'bottom-center', 'center'],
    rowBaselineModes: ['row-bottom', 'row-bottom', 'row-bottom', 'frame'],
    rows: {
      meadow_flowers: 0,
      sunberry_bush: 1,
      sun_copper_ore: 2,
      falling_leaves: 3,
    },
    watermarkClearRect: { x: 1888, y: 1888, w: 96, h: 96 },
    cleanWatermarkFrames: true,
  },

  // ---------------------------------------------------------------------------
  // Phase 1 UI Pixel Kit Atlas (2048x2048, irregular rects)
  // ---------------------------------------------------------------------------
  {
    id: 'ui_kit',
    path: './assets/sprites/phase1_ui_pixel_kit.png',
    expectedWidth: 2048,
    expectedHeight: 2048,
    type: 'atlas',
    pivot: 'center',
    watermarkClearRect: { x: 1888, y: 1888, w: 96, h: 96 },
    cleanWatermarkFrames: true,
    watermarkNeutralOnly: true,
    regions: {
      joystick_ring: { x: 75, y: 89, w: 593, h: 593, pivot: 'center' },
      joystick_knob: { x: 776, y: 138, w: 495, h: 496, pivot: 'center' },
      compass_rose: { x: 1366, y: 72, w: 627, h: 627, pivot: 'center' },
      btn_sprint: { x: 99, y: 807, w: 540, h: 540, pivot: 'center' },
      btn_roll: { x: 754, y: 807, w: 540, h: 540, pivot: 'center' },
      btn_sound: { x: 1408, y: 807, w: 541, h: 540, pivot: 'center' },
      title_banner: { x: 105, y: 1471, w: 1197, h: 502, pivot: 'center' },
      interact_bubble: { x: 1463, y: 1530, w: 445, h: 416, pivot: 'bottom-center' },
    },
    note: 'compass_rose is top-right; joystick_knob is top-center. Bottom-right watermark is excluded.',
  },
];

export const ASSET_BY_ID = Object.freeze(
  Object.fromEntries(ASSET_MANIFEST.map((entry) => [entry.id, entry]))
);
