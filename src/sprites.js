/**
 * Sunmeadow Isle RPG — Sprite Loading, Slicing, Trimming & Nearest-Neighbor Renderer
 *
 * Pure ES module (no bundler, no dependencies).
 * Features:
 * - Concurrent PNG loading with progress callback `onProgress(loaded, total, id)`.
 * - Universal grid slicer supporting custom column/row cuts (essential for `hero_8dir_walk.png`).
 * - Single-pass alpha scanning using one reusable scratch canvas (saves ~160MB GPU RAM on mobile).
 * - Tight non-transparent bounding-box trimming with configurable alpha threshold (> 16).
 * - Stable anchor pivots: 'bottom-center', 'center', or custom { x, y }, plus `baselineMode`:
 *   - 'frame'      : anchor computed on each trimmed frame's own bbox.
 *   - 'row-bottom' : shared bottom baseline per row (prevents vertical jitter & keeps roll lift).
 *   - 'cell'       : anchor locked to the original grid cell center/bottom (ideal for iso tiles).
 * - Per-frame watermark exclusion for bottom-right corner watermarks without duplicating full sheets.
 * - Strict nearest-neighbor rendering + canvas/dataURL helpers for crisp pixel UI controls.
 */

import { ASSET_MANIFEST, ALPHA_TRIM_THRESHOLD, DIRECTIONS, DIR_INDEX } from './data/assets.js';

const HERO_STATE_TO_SHEET = Object.freeze({
  idle: 'hero_idle',
  walk: 'hero_walk',
  run: 'hero_run',
  roll: 'hero_roll',
  hero_idle: 'hero_idle',
  hero_walk: 'hero_walk',
  hero_run: 'hero_run',
  hero_roll: 'hero_roll',
});

const _dataUrlCache = new WeakMap();

// Single reusable offscreen canvas for one-time pixel reads during sheet slicing.
let _scratchCanvas = null;
let _scratchCtx = null;

function getScratchContext(width, height) {
  if (!_scratchCanvas) {
    _scratchCanvas = document.createElement('canvas');
    _scratchCtx = _scratchCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (_scratchCanvas.width !== width || _scratchCanvas.height !== height) {
    _scratchCanvas.width = width;
    _scratchCanvas.height = height;
  } else {
    _scratchCtx.clearRect(0, 0, width, height);
  }
  disableSmoothing(_scratchCtx);
  return _scratchCtx;
}

function releaseScratchCanvas() {
  if (_scratchCanvas) {
    _scratchCanvas.width = 0;
    _scratchCanvas.height = 0;
  }
}

/**
 * Forces strict nearest-neighbor rendering on a 2D canvas context.
 */
export function disableSmoothing(ctx) {
  if (!ctx) return ctx;
  ctx.imageSmoothingEnabled = false;
  if ('webkitImageSmoothingEnabled' in ctx) ctx.webkitImageSmoothingEnabled = false;
  if ('mozImageSmoothingEnabled' in ctx) ctx.mozImageSmoothingEnabled = false;
  if ('msImageSmoothingEnabled' in ctx) ctx.msImageSmoothingEnabled = false;
  return ctx;
}

function readSheetPixels(image) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const ctx = getScratchContext(width, height);
  ctx.drawImage(image, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  return { data, width, height };
}

function scaleRect(rect, sx, sy) {
  if (!rect) return null;
  return {
    x: Math.round(rect.x * sx),
    y: Math.round(rect.y * sy),
    w: Math.round(rect.w * sx),
    h: Math.round(rect.h * sy),
  };
}

function rectsIntersect(ax, ay, aw, ah, b) {
  if (!b) return false;
  return ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y;
}

function insideRect(x, y, r) {
  return r !== null && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/**
 * Creates a small cleaned offscreen canvas ONLY for a single trimmed frame whose
 * bounding box overlaps `watermarkRect`. Avoids duplicating entire 2048x2048 sheets.
 */
function stripWatermarkFromFrame(frame, watermarkRect, neutralOnly = false) {
  if (!frame || !watermarkRect) return frame;
  if (!rectsIntersect(frame.sx, frame.sy, frame.sw, frame.sh, watermarkRect)) {
    return frame;
  }

  const canvas = document.createElement('canvas');
  canvas.width = frame.sw;
  canvas.height = frame.sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  disableSmoothing(ctx);
  ctx.drawImage(frame.image, frame.sx, frame.sy, frame.sw, frame.sh, 0, 0, frame.sw, frame.sh);

  const ix0 = Math.max(0, watermarkRect.x - frame.sx);
  const iy0 = Math.max(0, watermarkRect.y - frame.sy);
  const ix1 = Math.min(frame.sw, watermarkRect.x + watermarkRect.w - frame.sx);
  const iy1 = Math.min(frame.sh, watermarkRect.y + watermarkRect.h - frame.sy);

  if (ix1 > ix0 && iy1 > iy0) {
    const iw = ix1 - ix0;
    const ih = iy1 - iy0;
    const imgData = ctx.getImageData(ix0, iy0, iw, ih);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      if (neutralOnly) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        if (Math.abs(r - g) < 15 && Math.abs(g - b) < 15 && r > 130) {
          d[i + 3] = 0;
        }
      } else {
        d[i + 3] = 0;
      }
    }
    ctx.putImageData(imgData, ix0, iy0);
  }

  return {
    ...frame,
    image: canvas,
    sx: 0,
    sy: 0,
  };
}

/**
 * Computes anchor coordinates (relative to trimmed frame top-left) from pivot spec.
 */
function computeAnchor(pivot, trimX, trimY, w, h, cellW, cellH, baselineMode, rowBaselineY) {
  if (pivot && typeof pivot === 'object') {
    const px = pivot.nx !== undefined ? w * pivot.nx : (pivot.x ?? w * 0.5);
    const py = pivot.ny !== undefined ? h * pivot.ny : (pivot.y ?? h);
    return { anchorX: px, anchorY: py };
  }

  if (pivot === 'center') {
    if (baselineMode === 'cell') {
      return {
        anchorX: cellW * 0.5 - trimX,
        anchorY: cellH * 0.5 - trimY,
      };
    }
    return {
      anchorX: w * 0.5,
      anchorY: h * 0.5,
    };
  }

  // Default: 'bottom-center'
  if (baselineMode === 'cell') {
    return {
      anchorX: cellW * 0.5 - trimX,
      anchorY: cellH - trimY,
    };
  }
  if (baselineMode === 'row-bottom' && Number.isFinite(rowBaselineY)) {
    return {
      anchorX: w * 0.5,
      anchorY: rowBaselineY - trimY,
    };
  }
  return {
    anchorX: w * 0.5,
    anchorY: h,
  };
}

/**
 * Tight-trims a rectangular cell/region of `image` by scanning alpha > `alphaThreshold`.
 * Optionally accepts pre-read `preloadedPixels` ({ data, width, height }) so large
 * sprite sheets are read into CPU memory at most once.
 */
export function trimFrame(
  image,
  sx,
  sy,
  sw,
  sh,
  alphaThreshold = ALPHA_TRIM_THRESHOLD,
  preloadedPixels = null,
  ignoreRect = null
) {
  const imgW = image.naturalWidth || image.width;
  const imgH = image.naturalHeight || image.height;
  const x0 = Math.max(0, Math.floor(sx));
  const y0 = Math.max(0, Math.floor(sy));
  const x1 = Math.min(imgW, Math.ceil(sx + sw));
  const y1 = Math.min(imgH, Math.ceil(sy + sh));
  const cellW = x1 - x0;
  const cellH = y1 - y0;

  if (cellW <= 0 || cellH <= 0) return null;

  const pixels = preloadedPixels || readSheetPixels(image);
  const data = pixels.data;
  const stride = pixels.width * 4;

  let minX = cellW;
  let minY = cellH;
  let maxX = -1;
  let maxY = -1;

  for (let ly = 0; ly < cellH; ly++) {
    const wy = y0 + ly;
    const rowOffset = wy * stride;
    for (let lx = 0; lx < cellW; lx++) {
      const wx = x0 + lx;
      if (ignoreRect && insideRect(wx, wy, ignoreRect)) continue;
      const alpha = data[rowOffset + wx * 4 + 3];
      if (alpha > alphaThreshold) {
        if (lx < minX) minX = lx;
        if (lx > maxX) maxX = lx;
        if (ly < minY) minY = ly;
        if (ly > maxY) maxY = ly;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;

  return {
    image,
    sx: x0 + minX,
    sy: y0 + minY,
    sw: w,
    sh: h,
    w,
    h,
    trimX: minX,
    trimY: minY,
    cellX: x0,
    cellY: y0,
    cellW,
    cellH,
  };
}

/**
 * Slices a grid sprite sheet into `rows x cols` trimmed frame objects.
 * Supports non-uniform `xCuts`/`yCuts`, per-row pivots/baselineModes, and watermark masking.
 */
export function sliceGrid(image, rows, cols, options = {}) {
  const {
    alphaThreshold = ALPHA_TRIM_THRESHOLD,
    pivot = 'bottom-center',
    rowPivots = null,
    baselineMode = 'frame',
    rowBaselineModes = null,
    trim = true,
    xCuts = null,
    yCuts = null,
    expectedWidth = null,
    expectedHeight = null,
    watermarkClearRect = null,
    cleanWatermarkFrames = false,
    watermarkNeutralOnly = false,
    preloadedPixels = null,
  } = options;

  const imgW = image.naturalWidth || image.width;
  const imgH = image.naturalHeight || image.height;
  const scaleX = expectedWidth ? imgW / expectedWidth : 1;
  const scaleY = expectedHeight ? imgH / expectedHeight : 1;

  const wmRect = scaleRect(watermarkClearRect, scaleX, scaleY);

  const colEdges = xCuts && xCuts.length === cols + 1
    ? xCuts.map((x) => Math.round(x * scaleX))
    : Array.from({ length: cols + 1 }, (_, i) => Math.round((i * imgW) / cols));

  const rowEdges = yCuts && yCuts.length === rows + 1
    ? yCuts.map((y) => Math.round(y * scaleY))
    : Array.from({ length: rows + 1 }, (_, i) => Math.round((i * imgH) / rows));

  const pixels = trim ? (preloadedPixels || readSheetPixels(image)) : null;

  const grid = [];
  for (let r = 0; r < rows; r++) {
    const sy = rowEdges[r];
    const sh = rowEdges[r + 1] - sy;
    const rowPivot = rowPivots?.[r] ?? pivot;
    const rowBaseline = rowBaselineModes?.[r] ?? baselineMode;
    const rowFrames = [];

    let rowMaxBottom = -1;
    let rowMaxH = 0;

    for (let c = 0; c < cols; c++) {
      const sx = colEdges[c];
      const sw = colEdges[c + 1] - sx;

      let frame;
      if (trim) {
        frame = trimFrame(image, sx, sy, sw, sh, alphaThreshold, pixels, wmRect);
      } else {
        frame = {
          image,
          sx,
          sy,
          sw,
          sh,
          w: sw,
          h: sh,
          trimX: 0,
          trimY: 0,
          cellX: sx,
          cellY: sy,
          cellW: sw,
          cellH: sh,
        };
      }

      if (frame) {
        frame.row = r;
        frame.col = c;
        rowMaxBottom = Math.max(rowMaxBottom, frame.trimY + frame.h);
        rowMaxH = Math.max(rowMaxH, frame.h);
      }
      rowFrames.push(frame);
    }

    // Apply shared anchors (crucial for stable hero walk/run/roll & swaying trees)
    for (let c = 0; c < cols; c++) {
      const frame = rowFrames[c];
      if (!frame) continue;
      const { anchorX, anchorY } = computeAnchor(
        rowPivot,
        frame.trimX,
        frame.trimY,
        frame.w,
        frame.h,
        frame.cellW,
        frame.cellH,
        rowBaseline,
        rowMaxBottom >= 0 ? rowMaxBottom : null
      );
      frame.anchorX = anchorX;
      frame.anchorY = anchorY;
      frame.pivot = rowPivot;
      frame.baselineMode = rowBaseline;
      frame.rowMaxH = rowMaxH;
      frame.rowBaselineY = rowMaxBottom >= 0 ? rowMaxBottom : frame.cellH;

      if (cleanWatermarkFrames && wmRect) {
        rowFrames[c] = stripWatermarkFromFrame(frame, wmRect, watermarkNeutralOnly);
      }
    }

    grid.push(rowFrames);
  }

  return grid;
}

/**
 * Extracts a single named sub-rectangle from an irregular atlas sheet and tight-trims it.
 */
export function extractRegion(image, rect, pivot = 'bottom-center', options = {}) {
  const {
    alphaThreshold = ALPHA_TRIM_THRESHOLD,
    trim = true,
    expectedWidth = null,
    expectedHeight = null,
    watermarkClearRect = null,
    cleanWatermarkFrames = false,
    watermarkNeutralOnly = false,
    preloadedPixels = null,
  } = options;

  const imgW = image.naturalWidth || image.width;
  const imgH = image.naturalHeight || image.height;
  const scaleX = expectedWidth ? imgW / expectedWidth : 1;
  const scaleY = expectedHeight ? imgH / expectedHeight : 1;

  const sx = Math.round(rect.x * scaleX);
  const sy = Math.round(rect.y * scaleY);
  const sw = Math.round(rect.w * scaleX);
  const sh = Math.round(rect.h * scaleY);
  const wmRect = scaleRect(watermarkClearRect, scaleX, scaleY);

  let frame;
  if (trim) {
    frame = trimFrame(image, sx, sy, sw, sh, alphaThreshold, preloadedPixels, wmRect);
  } else {
    frame = {
      image,
      sx,
      sy,
      sw,
      sh,
      w: sw,
      h: sh,
      trimX: 0,
      trimY: 0,
      cellX: sx,
      cellY: sy,
      cellW: sw,
      cellH: sh,
    };
  }

  if (!frame) return null;

  const resolvedPivot = rect.pivot ?? pivot;
  const { anchorX, anchorY } = computeAnchor(
    resolvedPivot,
    frame.trimX,
    frame.trimY,
    frame.w,
    frame.h,
    frame.cellW,
    frame.cellH,
    'frame',
    null
  );

  frame.anchorX = anchorX;
  frame.anchorY = anchorY;
  frame.pivot = resolvedPivot;

  // Remap normalized sub-anchors (e.g., cottage chimney/door, lantern flame) to trimmed frame
  if (rect.anchors) {
    frame.anchors = {};
    for (const [key, a] of Object.entries(rect.anchors)) {
      const origX = a.nx * frame.cellW;
      const origY = a.ny * frame.cellH;
      const relX = origX - frame.trimX;
      const relY = origY - frame.trimY;
      frame.anchors[key] = {
        x: relX,
        y: relY,
        offsetX: relX - frame.anchorX,
        offsetY: relY - frame.anchorY,
        nx: relX / frame.w,
        ny: relY / frame.h,
      };
    }
  }

  if (cleanWatermarkFrames && wmRect) {
    frame = stripWatermarkFromFrame(frame, wmRect, watermarkNeutralOnly);
  }

  return frame;
}

/**
 * Draws a cached sprite frame onto a 2D context with strict nearest-neighbor scaling.
 */
export function drawSpriteFrame(ctx, frame, x, y, options = {}) {
  if (!ctx || !frame || !frame.image) return;

  const {
    scale = 1,
    scaleX = scale,
    scaleY = scale,
    destW = null,
    destH = null,
    flipX = false,
    flipY = false,
    alpha = 1,
    rotation = 0,
    anchorX = frame.anchorX,
    anchorY = frame.anchorY,
    snap = true,
  } = options;

  let drawW;
  let drawH;
  if (destW !== null && destH !== null) {
    drawW = destW;
    drawH = destH;
  } else if (destW !== null) {
    drawW = destW;
    drawH = (frame.h / frame.w) * destW;
  } else if (destH !== null) {
    drawH = destH;
    drawW = (frame.w / frame.h) * destH;
  } else {
    drawW = frame.w * scaleX;
    drawH = frame.h * scaleY;
  }

  const sX = drawW / frame.w;
  const sY = drawH / frame.h;
  const ax = anchorX * sX;
  const ay = anchorY * sY;

  const needsTransform = rotation !== 0 || flipX || flipY;
  const prevAlpha = ctx.globalAlpha;

  disableSmoothing(ctx);
  if (alpha !== 1) {
    ctx.globalAlpha = prevAlpha * alpha;
  }

  if (needsTransform) {
    ctx.save();
    const tx = snap ? Math.round(x) : x;
    const ty = snap ? Math.round(y) : y;
    ctx.translate(tx, ty);
    if (rotation !== 0) ctx.rotate(rotation);
    if (flipX || flipY) ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    ctx.drawImage(
      frame.image,
      frame.sx,
      frame.sy,
      frame.sw,
      frame.sh,
      snap ? Math.round(-ax) : -ax,
      snap ? Math.round(-ay) : -ay,
      snap ? Math.round(drawW) : drawW,
      snap ? Math.round(drawH) : drawH
    );
    ctx.restore();
  } else {
    const dx = x - ax;
    const dy = y - ay;
    ctx.drawImage(
      frame.image,
      frame.sx,
      frame.sy,
      frame.sw,
      frame.sh,
      snap ? Math.round(dx) : dx,
      snap ? Math.round(dy) : dy,
      snap ? Math.round(drawW) : drawW,
      snap ? Math.round(drawH) : drawH
    );
  }

  if (alpha !== 1) {
    ctx.globalAlpha = prevAlpha;
  }
}

/**
 * Crisp nearest-neighbor render of a sprite frame into a standalone `<canvas>` element
 * (ideal for pixel-art touch buttons, compass, joystick ring/knob, and title plaque).
 */
export function drawFrameToCanvas(frame, targetCanvas, options = {}) {
  if (!frame || !targetCanvas) return targetCanvas;
  const {
    width = targetCanvas.width || frame.w,
    height = targetCanvas.height || frame.h,
    padding = 0,
    contain = true,
  } = options;

  if (targetCanvas.width !== width) targetCanvas.width = width;
  if (targetCanvas.height !== height) targetCanvas.height = height;

  const ctx = targetCanvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  disableSmoothing(ctx);

  const availW = Math.max(1, width - padding * 2);
  const availH = Math.max(1, height - padding * 2);

  let dw = availW;
  let dh = availH;
  if (contain) {
    const ratio = Math.min(availW / frame.w, availH / frame.h);
    dw = frame.w * ratio;
    dh = frame.h * ratio;
  }

  const dx = Math.round((width - dw) * 0.5);
  const dy = Math.round((height - dh) * 0.5);
  ctx.drawImage(
    frame.image,
    frame.sx,
    frame.sy,
    frame.sw,
    frame.sh,
    dx,
    dy,
    Math.round(dw),
    Math.round(dh)
  );
  return targetCanvas;
}

/**
 * Returns a cached PNG data URL for a trimmed sprite frame (useful for crisp `<img>` HUD icons).
 */
export function getFrameDataURL(frame, options = {}) {
  if (!frame) return '';
  const { maxSize = 0 } = options;
  const key = maxSize ? `s${maxSize}` : 'raw';
  let bucket = _dataUrlCache.get(frame);
  if (!bucket) {
    bucket = Object.create(null);
    _dataUrlCache.set(frame, bucket);
  }
  if (bucket[key]) return bucket[key];

  let w = frame.w;
  let h = frame.h;
  if (maxSize > 0 && Math.max(w, h) > maxSize) {
    const scale = maxSize / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }

  const canvas = document.createElement('canvas');
  drawFrameToCanvas(frame, canvas, { width: w, height: h, contain: true });
  const url = canvas.toDataURL('image/png');
  bucket[key] = url;
  return url;
}

/**
 * Container holding all loaded, sliced, and trimmed sprite sheets with convenient accessors.
 */
export class SpriteLibrary {
  constructor() {
    this.sheets = new Map();
    this.manifest = ASSET_MANIFEST;
  }

  registerSheet(entry, image, data) {
    this.sheets.set(entry.id, {
      id: entry.id,
      entry,
      image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      ...data,
    });
  }

  has(id) {
    return this.sheets.has(id);
  }

  listSheets() {
    return Array.from(this.sheets.keys());
  }

  getSheet(id) {
    return this.sheets.get(id) || null;
  }

  getGridFrame(id, row, col) {
    const sheet = this.sheets.get(id);
    if (!sheet || !sheet.frames) return null;
    const rows = sheet.frames.length;
    if (rows === 0) return null;
    const r = Math.max(0, Math.min(rows - 1, row | 0));
    const rowArr = sheet.frames[r];
    if (!rowArr || rowArr.length === 0) return null;
    const c = ((col | 0) % rowArr.length + rowArr.length) % rowArr.length;
    return rowArr[c] || null;
  }

  getRowFrames(id, rowOrName) {
    const sheet = this.sheets.get(id);
    if (!sheet || !sheet.frames) return [];
    const r = typeof rowOrName === 'string'
      ? sheet.entry.rows?.[rowOrName]
      : rowOrName;
    if (r === undefined || r < 0 || r >= sheet.frames.length) return [];
    return sheet.frames[r];
  }

  getCellFrame(id, cellName) {
    const sheet = this.sheets.get(id);
    if (!sheet || !sheet.entry.cells) return null;
    const coord = sheet.entry.cells[cellName];
    if (!coord) return null;
    return this.getGridFrame(id, coord[0], coord[1]);
  }

  getRegion(id, regionName) {
    const sheet = this.sheets.get(id);
    if (!sheet || !sheet.regions) return null;
    return sheet.regions[regionName] || null;
  }

  getTile(id, row, col) {
    return this.getGridFrame(id, row, col);
  }

  getTerrainTile(rowOrName, col) {
    if (typeof rowOrName === 'string') {
      const sheet = this.sheets.get('terrain_tiles');
      const coord = sheet?.entry.tiles?.[rowOrName];
      if (!coord) return null;
      return this.getGridFrame('terrain_tiles', coord[0], coord[1]);
    }
    return this.getGridFrame('terrain_tiles', rowOrName, col);
  }

  getHeroFrame(state, dirIndex, frameIndex = 0) {
    const requestedSheet = HERO_STATE_TO_SHEET[state] || 'hero_idle';
    let row = 0;
    if (typeof dirIndex === 'string') {
      const upper = dirIndex.toUpperCase();
      row = DIR_INDEX[upper] ?? DIRECTIONS.indexOf(upper);
      if (row < 0) row = 0;
    } else if (Number.isFinite(dirIndex)) {
      row = Math.round(dirIndex);
    }
    row = Math.max(0, Math.min(7, row));
    const col = Number.isFinite(frameIndex) ? Math.max(0, Math.min(3, Math.floor(frameIndex))) : 0;

    const fallbacks = [requestedSheet, 'hero_walk', 'hero_idle'];
    for (let i = 0; i < fallbacks.length; i++) {
      const frame = this.getGridFrame(fallbacks[i], row, col);
      if (frame) return frame;
    }
    return this.getGridFrame('hero_idle', row, 0) || this.getGridFrame('hero_idle', 0, 0);
  }

  getVfxFrame(sheetId, rowOrName, frameIndex = 0) {
    const frames = this.getRowFrames(sheetId, rowOrName);
    if (frames.length === 0) return null;
    const i = ((frameIndex | 0) % frames.length + frames.length) % frames.length;
    return frames[i] || null;
  }

  /**
   * Computes a world-space sub-anchor (e.g. cottage chimney or lantern flame)
   * given the sprite's draw position (x, y) and uniform scale.
   */
  getRegionAnchorWorldPos(id, regionName, anchorName, x, y, scale = 1) {
    const frame = this.getRegion(id, regionName);
    const a = frame?.anchors?.[anchorName];
    if (!a) return { x, y };
    return {
      x: x + a.offsetX * scale,
      y: y + a.offsetY * scale,
    };
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite sheet: ${src}`));
    img.src = src;
  });
}

/**
 * Loads all sprite sheets in `manifest` concurrently, slices/trims them once,
 * and resolves to a ready-to-render `SpriteLibrary`.
 */
export async function loadSpriteLibrary(manifest = ASSET_MANIFEST, onProgress = null) {
  const lib = new SpriteLibrary();
  lib.manifest = manifest;

  const total = manifest.length;
  let loaded = 0;

  await Promise.all(
    manifest.map(async (entry) => {
      const img = await loadImage(entry.path);
      const pixels = readSheetPixels(img);

      if (entry.type === 'atlas') {
        const regions = {};
        for (const [regionName, rect] of Object.entries(entry.regions || {})) {
          regions[regionName] = extractRegion(img, rect, rect.pivot ?? entry.pivot, {
            alphaThreshold: entry.alphaThreshold ?? ALPHA_TRIM_THRESHOLD,
            trim: entry.trim !== false,
            expectedWidth: entry.expectedWidth,
            expectedHeight: entry.expectedHeight,
            watermarkClearRect: entry.watermarkClearRect,
            cleanWatermarkFrames: Boolean(entry.cleanWatermarkFrames),
            watermarkNeutralOnly: Boolean(entry.watermarkNeutralOnly),
            preloadedPixels: pixels,
          });
        }
        lib.registerSheet(entry, img, { regions });
      } else {
        const { rows, cols, xCuts = null, yCuts = null } = entry.grid;
        const frames = sliceGrid(img, rows, cols, {
          alphaThreshold: entry.alphaThreshold ?? ALPHA_TRIM_THRESHOLD,
          pivot: entry.pivot ?? 'bottom-center',
          rowPivots: entry.rowPivots ?? null,
          baselineMode: entry.baselineMode ?? 'frame',
          rowBaselineModes: entry.rowBaselineModes ?? null,
          trim: entry.trim !== false,
          xCuts,
          yCuts,
          expectedWidth: entry.expectedWidth,
          expectedHeight: entry.expectedHeight,
          watermarkClearRect: entry.watermarkClearRect,
          cleanWatermarkFrames: Boolean(entry.cleanWatermarkFrames),
          watermarkNeutralOnly: Boolean(entry.watermarkNeutralOnly),
          preloadedPixels: pixels,
        });
        lib.registerSheet(entry, img, { frames, iso: entry.iso ?? null });
      }

      loaded += 1;
      if (typeof onProgress === 'function') {
        onProgress(loaded, total, entry.id);
      }
    })
  );

  // Free scratch canvas pixel buffer once all sheets are sliced
  releaseScratchCanvas();

  return lib;
}
