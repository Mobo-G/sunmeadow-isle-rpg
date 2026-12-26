/**
 * Pure data & organic geometry definition for Island 1 — "Sunmeadow Haven".
 *
 * World dimensions: 2816 x 2048 px (44 x 32 logical tiles at 64 px).
 * Instead of razor-straight 64px square blocks, Island 1 defines a single smooth
 * organic coastline SDF, curved meadow/sand/cliff contours, a curving brook, and
 * spline-connected dirt footpath segments.
 *
 * Rendering (`ocean.js`, `island1.js`), shoreline surf foam, surface lookups,
 * and hero collision ALL share this exact same organic geometry!
 */

export const TILE_SIZE = 64;
export const MAP_COLS = 44;
export const MAP_ROWS = 32;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE;
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE;

const T = TILE_SIZE;

/** Smooth minimum (polynomial) for organic rounded blob unions. */
function smin(a, b, k = 96) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Distance from point (px, py) to an axis-aligned ellipse approximation. */
function sdEllipse(px, py, cx, cy, rx, ry) {
  const nx = (px - cx) / rx;
  const ny = (py - cy) / ry;
  const d = Math.hypot(nx, ny);
  return (d - 1.0) * Math.min(rx, ry);
}

/** Distance from point (px, py) to a rounded box. */
function sdRoundedBox(px, py, cx, cy, hx, hy, r = 24) {
  const qx = Math.abs(px - cx) - (hx - r);
  const qy = Math.abs(py - cy) - (hy - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r;
}

/** Distance from point (px, py) to line segment (ax, ay) -> (bx, by). */
export function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

/**
 * Signed distance to the organic island shoreline (water's edge):
 *   d < 0  => land (sand / grass / plateau)
 *   d = 0  => waterline
 *   d > 0  => ocean (shallow turquoise -> mid blue -> deep ocean)
 */
export function sampleShorelineSDF(x, y) {
  // Primary warm coastal haven body (smooth rounded oval lobes)
  const main = sdEllipse(x, y, 22.0 * T, 14.3 * T, 11.4 * T, 6.2 * T);
  const westLobe = sdEllipse(x, y, 14.2 * T, 14.6 * T, 5.2 * T, 4.9 * T);
  const eastLobe = sdEllipse(x, y, 30.8 * T, 14.7 * T, 4.5 * T, 4.4 * T);
  const southBeach = sdEllipse(x, y, 21.8 * T, 18.8 * T, 7.6 * T, 2.3 * T);
  const northBluff = sdEllipse(x, y, 18.8 * T, 9.6 * T, 6.8 * T, 2.6 * T);

  let d = smin(main, westLobe, 150);
  d = smin(d, eastLobe, 140);
  d = smin(d, southBeach, 110);
  d = smin(d, northBluff, 110);

  // Carve gentle sheltered cove east of the southern dock for the starter boat
  const dockCove = sdEllipse(x, y, 28.9 * T, 21.9 * T, 3.0 * T, 2.1 * T);
  d = Math.max(d, -dockCove);

  // Subtle organic coastal wobble (smooth low-frequency waves, zero jitter)
  const ang = Math.atan2(y - 14.2 * T, x - 22.0 * T);
  const wobble =
    Math.sin(ang * 3.0 + 0.6) * 18 +
    Math.cos(ang * 5.0 - 0.9) * 11 +
    Math.sin(x * 0.008 + y * 0.006) * 9;
  return d + wobble;
}

/**
 * Signed distance to the lush meadow grass boundary (inside the sandy beach).
 *   d < 0 => grass meadow
 *   d > 0 => golden sand / ocean
 */
export function sampleMeadowSDF(x, y) {
  const shore = sampleShorelineSDF(x, y);
  // Wide sunny golden beach along the south shoreline, narrower sandy rim elsewhere
  const southBias = Math.max(0, Math.min(1, (y - 15.8 * T) / (4.5 * T)));
  const beachWidth = 68 + southBias * 88 + Math.sin(x * 0.011 + 0.5) * 16 + Math.cos(y * 0.013) * 10;
  return shore + beachWidth;
}

/**
 * Signed distance to the elevated NW mossy-cliff plateau top.
 *   d < 0 => elevated plateau grass (G)
 */
export function samplePlateauSDF(x, y) {
  const base = sdRoundedBox(x, y, 14.6 * T, 10.65 * T, 3.55 * T, 2.05 * T, 64);
  const wobble = Math.sin(x * 0.02 + y * 0.015) * 8;
  return base + wobble;
}

/** Horizontal center X of the sparkling eastern meadow brook at world Y. */
export function getBrookCenterX(y) {
  return 29.3 * T + Math.sin((y - 11.0 * T) * 0.009) * 28 + Math.cos((y - 13.0 * T) * 0.015) * 12;
}

/** Distance from (x, y) to the brook centerline; returns large number outside brook span. */
export function sampleBrookDist(x, y) {
  const yStart = 9.0 * T;
  const yEnd = 21.6 * T;
  if (y < yStart - 40) return Math.hypot(x - getBrookCenterX(yStart), y - yStart);
  if (y > yEnd + 40) return Math.hypot(x - getBrookCenterX(yEnd), y - yEnd);
  return Math.abs(x - getBrookCenterX(y));
}

/** Brook half-width (widen slightly where it meets the turquoise cove). */
export function getBrookHalfWidth(y) {
  const mouthT = Math.max(0, Math.min(1, (y - 17.5 * T) / (4.0 * T)));
  return 24 + mouthT * 18 + Math.sin(y * 0.03) * 3;
}

/**
 * Organic curving dirt footpath polylines connecting every landmark smoothly.
 * Each segment is rendered as a smooth capsule ribbon with soft Bayer edges.
 */
export const FOOTPATH_PATHS = Object.freeze([
  // Cottage door south to central junction
  {
    width: 44,
    points: [
      { x: 22.9 * T, y: 12.15 * T },
      { x: 22.9 * T, y: 13.6 * T },
      { x: 22.8 * T, y: 14.9 * T },
    ],
  },
  // Central junction west to stone stairs
  {
    width: 38,
    points: [
      { x: 22.8 * T, y: 14.9 * T },
      { x: 20.5 * T, y: 14.8 * T },
      { x: 18.0 * T, y: 14.5 * T },
      { x: 15.8 * T, y: 14.2 * T },
      { x: 14.65 * T, y: 13.4 * T },
    ],
  },
  // Central junction east around campfire clearing & over footbridge to Sun-Copper ridge
  {
    width: 42,
    points: [
      { x: 22.8 * T, y: 14.9 * T },
      { x: 24.4 * T, y: 15.6 * T },
      { x: 26.2 * T, y: 16.0 * T },
      { x: 27.9 * T, y: 16.3 * T },
      { x: 29.4 * T, y: 16.35 * T },
      { x: 31.1 * T, y: 16.0 * T },
      { x: 32.15 * T, y: 15.0 * T },
      { x: 32.25 * T, y: 14.25 * T },
    ],
  },
  // Central junction curving south onto the golden beach & wooden boat dock
  {
    width: 40,
    points: [
      { x: 22.8 * T, y: 14.9 * T },
      { x: 23.8 * T, y: 16.6 * T },
      { x: 24.8 * T, y: 18.1 * T },
      { x: 25.6 * T, y: 19.3 * T },
      { x: 26.0 * T, y: 20.15 * T },
    ],
  },
]);

/** Cozy rounded dirt clearings (cottage front stoop & campfire ring). */
export const FOOTPATH_CLEARINGS = Object.freeze([
  { x: 25.0 * T, y: 15.65 * T, rx: 94, ry: 68 }, // Campfire gathering clearing
  { x: 22.8 * T, y: 14.85 * T, rx: 66, ry: 50 }, // Main path fork junction
  { x: 22.9 * T, y: 12.6 * T, rx: 56, ry: 34 },  // Cottage doorway stoop
]);

/** Shortest distance from (x, y) to the dirt footpath network (negative inside path). */
export function samplePathSDF(x, y) {
  let minD = Infinity;
  for (let p = 0; p < FOOTPATH_PATHS.length; p++) {
    const path = FOOTPATH_PATHS[p];
    const pts = path.points;
    const hw = path.width;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const d = distToSegment(x, y, a.x, a.y, b.x, b.y) - hw;
      if (d < minD) minD = d;
    }
  }
  for (let i = 0; i < FOOTPATH_CLEARINGS.length; i++) {
    const cl = FOOTPATH_CLEARINGS[i];
    const d = sdEllipse(x, y, cl.x, cl.y, cl.rx, cl.ry);
    if (d < minD) minD = d;
  }
  // Soft hand-worn path edge wobble
  return minD + Math.sin(x * 0.03 + y * 0.025) * 5;
}

/** Architectural rectangles matching dock, footbridge, stone stairs, and cottage walls. */
export const DOCK_RECT = Object.freeze({
  x: 25.02 * T,
  y: 19.6 * T,
  w: 1.96 * T,
  h: 5.15 * T,
});

export const BRIDGE_RECT = Object.freeze({
  x: 27.9 * T,
  y: 15.85 * T,
  w: 2.85 * T,
  h: 1.0 * T,
});

export const STAIRS_RECT = Object.freeze({
  x: 13.85 * T,
  y: 12.25 * T,
  w: 1.65 * T,
  h: 1.55 * T,
});

export function pointInRect(x, y, r, pad = 0) {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

/** Key named landmarks in world pixel coordinates. */
export const LANDMARKS = Object.freeze({
  spawnPoint: { x: 22.8 * T, y: 14.8 * T },
  cottageCenter: { x: 22.9 * T, y: 12.1 * T },
  cottageDoor: { x: 22.9 * T, y: 12.6 * T },
  campfire: { x: 25.0 * T, y: 15.65 * T },
  signpost: { x: 20.5 * T, y: 15.15 * T },
  footbridge: { x: BRIDGE_RECT.x + BRIDGE_RECT.w * 0.5, y: BRIDGE_RECT.y + BRIDGE_RECT.h * 0.5 },
  dockHead: { x: DOCK_RECT.x + DOCK_RECT.w * 0.5, y: DOCK_RECT.y + 18 },
  dockEnd: { x: DOCK_RECT.x + DOCK_RECT.w * 0.5, y: DOCK_RECT.y + DOCK_RECT.h - 24 },
  starterBoat: { x: 27.9 * T, y: 23.65 * T },
  eastOreVein: { x: 32.35 * T, y: 13.9 * T },
  plateauOreVein: { x: 13.1 * T, y: 9.85 * T },
  plateauLantern: { x: 16.0 * T, y: 11.45 * T },
});

/** Static rectangular architectural colliders. */
export const STRUCTURAL_COLLIDERS = Object.freeze([
  // Terracotta cottage solid wall base (front door step & rear lawn remain walkable for Y-sort!)
  { id: 'cottage_body', kind: 'rect', x: 21.12 * T, y: 10.65 * T, w: 3.56 * T, h: 1.42 * T },
]);

/** Shallow ocean zones suited for occasional leaping fish ambient life. */
export const FISH_ZONES = Object.freeze([
  { x: 20.6 * T, y: 23.4 * T, radius: 135 },
  { x: 30.2 * T, y: 22.4 * T, radius: 145 },
  { x: 35.4 * T, y: 18.8 * T, radius: 120 },
  { x: 12.6 * T, y: 21.8 * T, radius: 120 },
  { x: 9.0 * T, y: 15.2 * T, radius: 110 },
  { x: 23.8 * T, y: 6.4 * T, radius: 120 },
]);

/** Canonical surface type at world coordinates (x, y) derived directly from organic SDFs. */
export function getOrganicSurfaceAt(x, y) {
  if (pointInRect(x, y, DOCK_RECT, 2)) return 'wood';
  if (pointInRect(x, y, BRIDGE_RECT, 2)) return 'wood';
  if (pointInRect(x, y, STAIRS_RECT, 4)) return 'stone';

  const shore = sampleShorelineSDF(x, y);
  if (shore > 160) return 'deep_water';
  if (shore > 52) return 'mid_water';
  if (shore > 0) return 'shallow_water';

  // Inland sparkling brook (except bridge checked above)
  const meadow = sampleMeadowSDF(x, y);
  if (y >= 9.0 * T && y <= 21.8 * T && sampleBrookDist(x, y) < getBrookHalfWidth(y)) {
    return 'shallow_water';
  }

  // Wet sand tide band hugging the curved coastline
  if (shore > -34) return 'wet_sand';

  // Plateau rim / cliff vs elevated meadow
  const plat = samplePlateauSDF(x, y);
  if (plat < 0) return 'grass';
  if (plat < 46 && y >= 10.65 * T) return 'cliff';

  // Smooth curving dirt paths
  if (meadow < 18 && samplePathSDF(x, y) < 0) return 'dirt';

  // Lush sunlit meadow vs golden sandy beach
  if (meadow < 0) return 'grass';
  return 'sand';
}

/** Smooth walkability test derived from the EXACT same organic coastline, cliff, brook, and deck shapes. */
export function isOrganicTerrainWalkable(x, y) {
  if (x < 48 || y < 48 || x > WORLD_WIDTH - 48 || y > WORLD_HEIGHT - 48) return false;
  if (pointInRect(x, y, DOCK_RECT, -6)) return true;
  if (pointInRect(x, y, BRIDGE_RECT, -2)) return true;
  if (pointInRect(x, y, STAIRS_RECT, 6)) return true;

  // Allow walking on beach, wet sand, and ankle-deep shallow water up to ~28px past waterline
  const shore = sampleShorelineSDF(x, y);
  if (shore > 28) return false;

  // Prevent walking directly into the inland brook (must cross cedar footbridge!)
  if (y >= 9.2 * T && y <= 21.4 * T && sampleBrookDist(x, y) < getBrookHalfWidth(y) + 4) {
    return false;
  }

  // Plateau cliff rim wall (impassable except stone stairs checked above)
  const plat = samplePlateauSDF(x, y);
  if (plat >= -6 && plat <= 42) {
    return false;
  }

  return true;
}

/**
 * Sample legend character at logical tile (col, row) for compatibility with any
 * legacy grid consumers (ocean/ambient queries, Phase 2 helpers).
 */
export function getTileChar(col, row) {
  const x = (col + 0.5) * T;
  const y = (row + 0.5) * T;
  const s = getOrganicSurfaceAt(x, y);
  if (s === 'deep_water') return 'D';
  if (s === 'mid_water') return 'M';
  if (s === 'shallow_water') return 'W';
  if (s === 'wet_sand') return 't';
  if (s === 'sand') return 's';
  if (s === 'dirt') return 'p';
  if (s === 'cliff') return 'c';
  if (s === 'stone') return 'S';
  if (s === 'wood') return pointInRect(x, y, DOCK_RECT, 2) ? 'd' : 'b';
  return samplePlateauSDF(x, y) < 0 ? 'G' : 'g';
}

export const CHAR_TO_SURFACE = Object.freeze({
  D: 'deep_water',
  M: 'mid_water',
  W: 'shallow_water',
  B: 'shallow_water',
  t: 'wet_sand',
  s: 'sand',
  g: 'grass',
  G: 'grass',
  p: 'dirt',
  c: 'cliff',
  S: 'stone',
  b: 'wood',
  d: 'wood',
});

export function getElevationCode(ch) {
  if (ch === 'G') return 2;
  if (ch === 'c' || ch === 'S' || ch === 'g' || ch === 'p' || ch === 'b') return 1;
  return 0;
}

export function inBounds(col, row) {
  return col >= 0 && col < MAP_COLS && row >= 0 && row < MAP_ROWS;
}

export function tileToWorld(col, row) {
  return { x: (col + 0.5) * T, y: (row + 0.5) * T };
}

export function worldToTile(x, y) {
  return { col: Math.floor(x / T), row: Math.floor(y / T) };
}

export function getWorldBounds() {
  return {
    cols: MAP_COLS,
    rows: MAP_ROWS,
    tileSize: T,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
  };
}

// Lazy compatibility masks
const TILE_GRID = Array.from({ length: MAP_ROWS }, (_, r) =>
  Array.from({ length: MAP_COLS }, (_, c) => getTileChar(c, r))
);
const WALKABLE_MASK = Array.from({ length: MAP_ROWS }, (_, r) =>
  Uint8Array.from({ length: MAP_COLS }, (_, c) =>
    isOrganicTerrainWalkable((c + 0.5) * T, (r + 0.5) * T) ? 1 : 0
  )
);

export function getWalkableMask() {
  return WALKABLE_MASK;
}

export const ISLAND1_MAP = Object.freeze({
  id: 'island1_sunmeadow_haven',
  name: 'Sunmeadow Haven',
  cols: MAP_COLS,
  rows: MAP_ROWS,
  tileSize: T,
  width: WORLD_WIDTH,
  height: WORLD_HEIGHT,
  grid: TILE_GRID,
  walkableMask: WALKABLE_MASK,
  spawnPoint: LANDMARKS.spawnPoint,
  landmarks: LANDMARKS,
  dockRect: DOCK_RECT,
  bridgeRect: BRIDGE_RECT,
  stairsRect: STAIRS_RECT,
  footpaths: FOOTPATH_PATHS,
  clearings: FOOTPATH_CLEARINGS,
  structuralColliders: STRUCTURAL_COLLIDERS,
  fishZones: FISH_ZONES,
  sampleShorelineSDF,
  sampleMeadowSDF,
  samplePlateauSDF,
  sampleBrookDist,
  getBrookCenterX,
  getBrookHalfWidth,
  samplePathSDF,
  getOrganicSurfaceAt,
  isOrganicTerrainWalkable,
  getTileChar,
  getSurfaceChar(ch) {
    return CHAR_TO_SURFACE[ch] || 'deep_water';
  },
  getElevationCode,
  inBounds,
  tileToWorld,
  worldToTile,
  getWorldBounds,
  getWalkableMask,
});

export default ISLAND1_MAP;
