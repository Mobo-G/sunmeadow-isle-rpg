/**
 * Island 1 ("Sunmeadow Haven") organic landmass renderer, unified Y-sort drawable
 * registry, ground contact shadows, VFX anchors, surface lookup, and solid colliders.
 *
 * Key architecture upgrades:
 * - Pre-bakes the entire smooth rounded island (curved wet sand -> warm beach sand
 *   #E8C99B -> sunlit meadow grass #7FB069 -> NW mossy cliff plateau -> curving
 *   sparkling brook -> spline-curved dirt footpaths) with subtle 4x4 Bayer pixel-art
 *   dithering onto a single crisp offscreen canvas (`1408 x 1024`, 2px pixel grain).
 *   Zero razor-straight 64px stair-step squares!
 * - Renders clean connected horizontal cedar fence runs (with solid box colliders)
 *   instead of isolated floating diagonal fence fragments.
 * - Solid base colliders for cottage walls, tree trunks, campfire, boulders, fence runs,
 *   ore veins, bushes, lantern posts, and curved shoreline boundary.
 * - Strictly anchors warm radial firelight to campfire center and soft glow to actual
 *   placed lantern post bulbs (zero stray floating orbs).
 */

const DECAL_CELLS = {
  pebbles: [7, 0],
  gravel: [7, 1],
  rocks: [7, 2],
  flowersYellow: [7, 3],
  flowersPurple: [7, 4],
  grassTufts: [7, 5],
  mushrooms: [7, 6],
};

const CAMP_PROP_CELLS = {
  campfireRow: 0,
  boatRow: 1,
  signpost: [3, 0],
  barrel: [3, 1],
  crate: [3, 2],
  coiled_rope: [3, 3],
};

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

function bayerThreshold(px, py) {
  return (BAYER_4X4[(py & 3) * 4 + (px & 3)] + 0.5) / 16.0;
}

function tileHash(a, b, seed = 0) {
  let h = Math.imul(a * 374761393 + b * 668265263 + seed * 1442695041, 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function getGridFrame(sprites, sheetId, row, col) {
  if (!sprites) return null;
  if (typeof sprites.getGridFrame === 'function') return sprites.getGridFrame(sheetId, row, col);
  if (typeof sprites.getTile === 'function') return sprites.getTile(sheetId, row, col);
  return null;
}

function getTerrainTile(sprites, row, col) {
  if (!sprites) return null;
  if (typeof sprites.getTerrainTile === 'function') return sprites.getTerrainTile(row, col);
  return getGridFrame(sprites, 'terrain_tiles', row, col);
}

function getRegionFrame(sprites, sheetId, regionName) {
  if (!sprites || !regionName) return null;
  if (typeof sprites.getRegion === 'function') return sprites.getRegion(sheetId, regionName);
  return null;
}

function drawScaledBottomCenter(ctx, frame, x, y, opts = {}) {
  if (!frame || !frame.image || frame.sw <= 0 || frame.sh <= 0) return null;
  const aspect = frame.sw / frame.sh;
  let dw;
  let dh;
  if (opts.targetWidth && opts.targetHeight) {
    dw = opts.targetWidth;
    dh = opts.targetHeight;
  } else if (opts.targetWidth) {
    dw = opts.targetWidth;
    dh = dw / aspect;
  } else if (opts.targetHeight) {
    dh = opts.targetHeight;
    dw = dh * aspect;
  } else {
    dw = frame.sw * (opts.scale || 1);
    dh = frame.sh * (opts.scale || 1);
  }
  const dx = Math.round(x - dw * 0.5 + (opts.offsetX || 0));
  const dy = Math.round(y - dh + (opts.offsetY || 0));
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
  return { dx, dy, dw, dh };
}

function drawScaledCenter(ctx, frame, x, y, dw, dh, alpha = 1) {
  if (!frame || !frame.image || frame.sw <= 0 || frame.sh <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    frame.image,
    frame.sx,
    frame.sy,
    frame.sw,
    frame.sh,
    Math.round(x - dw * 0.5),
    Math.round(y - dh * 0.5),
    Math.round(dw),
    Math.round(dh)
  );
  ctx.restore();
}

function circleHitsRect(cx, cy, r, rect) {
  const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy < r * r;
}

/**
 * Bake the smooth organic Island 1 landmass onto a crisp 2px-pixel-art canvas
 * (1408 x 1024 for 2816 x 2048 world) with Bayer-dithered organic transitions:
 *   wet sand -> warm golden sand (#E8C99B) -> sunlit meadow (#7FB069)
 *   + rounded NW mossy-cliff plateau + curved sparkling brook + spline footpaths.
 */
function buildOrganicIslandCanvas(mapData) {
  if (typeof document === 'undefined') return null;
  const scale = 2; // crisp 2px pixel-art texels matching sprites
  const cw = Math.ceil(mapData.width / scale);
  const ch = Math.ceil(mapData.height / scale);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.imageSmoothingEnabled = false;

  const img = g.createImageData(cw, ch);
  const d = img.data;

  const T = mapData.tileSize;
  const shoreSDF = mapData.sampleShorelineSDF;
  const meadowSDF = mapData.sampleMeadowSDF;
  const platSDF = mapData.samplePlateauSDF;
  const pathSDF = mapData.samplePathSDF;
  const brookDist = mapData.sampleBrookDist;
  const brookHW = mapData.getBrookHalfWidth;
  const stairs = mapData.stairsRect;

  // Cohesive sunlit pixel-art palette
  const C_WET_DARK = [184, 146, 94];
  const C_WET = [201, 164, 110];     // damp golden-amber tide line
  const C_SAND_DARK = [218, 185, 136];
  const C_SAND = [232, 201, 155];    // warm beach sand (#E8C99B)
  const C_SAND_LIGHT = [242, 217, 174];
  const C_GRASS_DARK = [108, 158, 86];
  const C_GRASS = [127, 176, 105];   // sunlit meadow grass (#7FB069)
  const C_GRASS_LIGHT = [148, 194, 122];
  const C_PLAT_GRASS = [136, 186, 108];
  const C_PLAT_LIGHT = [156, 202, 126];
  const C_DIRT_EDGE = [166, 126, 78];
  const C_DIRT = [194, 152, 102];
  const C_DIRT_LIGHT = [212, 174, 124];
  const C_CLIFF_DARK = [86, 82, 64];
  const C_CLIFF = [116, 112, 88];
  const C_CLIFF_LIGHT = [144, 139, 112];
  const C_CLIFF_MOSS = [106, 138, 68];
  const C_BROOK_BANK = [188, 162, 112];
  const C_BROOK_SHALLOW = [98, 194, 186];
  const C_BROOK_DEEP = [64, 156, 162];

  const writePixel = (px, py, col, alpha = 255) => {
    const off = (py * cw + px) * 4;
    d[off] = col[0];
    d[off + 1] = col[1];
    d[off + 2] = col[2];
    d[off + 3] = alpha;
  };

  for (let py = 0; py < ch; py++) {
    const wy = (py + 0.5) * scale;
    for (let px = 0; px < cw; px++) {
      const wx = (px + 0.5) * scale;
      const sd = shoreSDF(wx, wy);
      if (sd > 6) continue; // ocean drawn live behind island!

      const bt = bayerThreshold(px, py);
      const grain = (tileHash(px, py, 17) - 0.5);

      // Soft shoreline alpha feather (rounded pixel-art edge)
      if (sd > -2) {
        if (sd / 8.0 > bt) continue;
      }

      // Check organic curving inland brook
      const inBrookSpan = wy >= 9.0 * T && wy <= 21.8 * T;
      if (inBrookSpan) {
        const bd = brookDist(wx, wy);
        const hw = brookHW(wy);
        if (bd < hw) {
          const innerT = bd / hw;
          if (innerT > 0.78 && (innerT - 0.78) / 0.22 > bt) {
            writePixel(px, py, C_BROOK_SHALLOW, 240);
          } else {
            const wWave = Math.sin(wy * 0.08 + Math.sin(wx * 0.06) * 1.4);
            writePixel(px, py, innerT < 0.55 && wWave < 0.35 ? C_BROOK_DEEP : C_BROOK_SHALLOW, 245);
          }
          continue;
        }
        if (bd < hw + 11) {
          const bankT = (bd - hw) / 11;
          if (bankT < 0.55 || bankT < bt + 0.25) {
            writePixel(px, py, bankT < 0.35 ? C_BROOK_BANK : C_GRASS_DARK);
            continue;
          }
        }
      }

      // Wet sand tide band hugging the curved shoreline
      if (sd > -36) {
        const wetT = Math.max(0, Math.min(1, (-sd) / 36));
        if (wetT < 0.35) {
          writePixel(px, py, wetT < bt * 0.4 ? C_WET_DARK : C_WET);
        } else if (wetT > 0.65 && (wetT - 0.65) / 0.35 > bt) {
          writePixel(px, py, C_SAND);
        } else {
          writePixel(px, py, grain > 0.28 ? C_SAND_DARK : C_WET);
        }
        continue;
      }

      // Elevated NW mossy-cliff plateau & stone rim
      const pd = platSDF(wx, wy);
      const onStairs =
        wx >= stairs.x && wx <= stairs.x + stairs.w &&
        wy >= stairs.y && wy <= stairs.y + stairs.h;

      if (pd < 0 && !onStairs) {
        const dap = Math.sin(wx * 0.02 + wy * 0.015) * 0.5 + grain * 0.7;
        let col = C_PLAT_GRASS;
        if (dap > 0.42) col = C_PLAT_LIGHT;
        else if (dap < -0.45) col = C_GRASS;
        // Subtle sunlit rim along top/south lip of plateau
        if (pd > -10 && wy > 11.2 * T) col = C_PLAT_LIGHT;
        writePixel(px, py, col);
        continue;
      }

      if (pd >= 0 && pd < 46 && !onStairs) {
        // Layered rocky mossy cliff face around plateau drop-off
        const strata = Math.sin(wy * 0.16 + Math.sin(wx * 0.04) * 1.1);
        let col = C_CLIFF;
        if (pd < 10) col = C_CLIFF_MOSS;
        else if (pd > 36 && (pd - 36) / 10 > bt) col = [74, 108, 60]; // soft cast shadow at cliff foot
        else if (strata > 0.45) col = C_CLIFF_LIGHT;
        else if (strata < -0.45) col = C_CLIFF_DARK;
        writePixel(px, py, col);
        continue;
      }

      // Organic meadow vs golden sandy beach transition with 4x4 Bayer dithering
      const md = meadowSDF(wx, wy);
      let isGrass = false;
      if (md < -14) {
        isGrass = true;
      } else if (md < 14) {
        const t = (md + 14) / 28; // 0 = grass, 1 = sand
        isGrass = t < bt;
      }

      if (!isGrass) {
        const ripple = Math.sin(wy * 0.07 + Math.sin(wx * 0.02) * 1.2) * 0.45 + grain * 0.6;
        let col = C_SAND;
        if (ripple > 0.36) col = C_SAND_LIGHT;
        else if (ripple < -0.38) col = C_SAND_DARK;
        writePixel(px, py, col);
        continue;
      }

      // Organic spline-curved dirt footpaths inside meadow
      const fd = pathSDF(wx, wy);
      if (fd < 12) {
        if (fd < -8) {
          const dirtN = Math.sin(wx * 0.04 - wy * 0.03) * 0.4 + grain * 0.65;
          let col = C_DIRT;
          if (dirtN > 0.36) col = C_DIRT_LIGHT;
          else if (dirtN < -0.38) col = C_DIRT_EDGE;
          writePixel(px, py, col);
          continue;
        }
        const edgeT = (fd + 8) / 20; // 0 = dirt, 1 = grass
        if (edgeT < bt) {
          writePixel(px, py, edgeT > 0.35 ? C_DIRT_EDGE : C_DIRT);
          continue;
        }
      }

      // Sunlit dappled meadow grass (#7FB069)
      const dap = Math.sin(wx * 0.015 + Math.cos(wy * 0.018) * 1.2) * 0.5 + grain * 0.55;
      let col = C_GRASS;
      if (dap > 0.38) col = C_GRASS_LIGHT;
      else if (dap < -0.4) col = C_GRASS_DARK;
      writePixel(px, py, col);
    }
  }

  g.putImageData(img, 0, 0);

  // Add subtle pixel grass-blade tufts scattered organically across meadow & plateau
  g.fillStyle = '#5e8d4d';
  for (let i = 0; i < 420; i++) {
    const px = Math.floor(tileHash(i, 3, 211) * cw);
    const py = Math.floor(tileHash(i, 5, 223) * ch);
    const wx = px * scale;
    const wy = py * scale;
    if (meadowSDF(wx, wy) < -24 && pathSDF(wx, wy) > 16 && !(wy >= 9 * T && wy <= 21 * T && brookDist(wx, wy) < brookHW(wy) + 18)) {
      const pd = platSDF(wx, wy);
      if (pd < -12 || pd > 54) {
        g.fillStyle = i % 3 === 0 ? '#97c97c' : '#639150';
        g.fillRect(px, py, 1, 2);
        if (i % 2 === 0) g.fillRect(px + 2, py + 1, 1, 1);
      }
    }
  }

  return canvas;
}

/** Crisp pixel-art mossy limestone stone stairs aligned precisely to STAIRS_RECT. */
function renderStoneStairs(ctx, r) {
  ctx.save();
  ctx.fillStyle = '#5e5b46';
  ctx.fillRect(Math.round(r.x - 4), Math.round(r.y - 2), Math.round(r.w + 8), Math.round(r.h + 4));

  const steps = 6;
  const sh = r.h / steps;
  for (let i = 0; i < steps; i++) {
    const sy = Math.round(r.y + i * sh);
    const h = Math.round(sh);
    ctx.fillStyle = i % 2 === 0 ? '#b2a88e' : '#a49a81';
    ctx.fillRect(Math.round(r.x + 2), sy + 1, Math.round(r.w - 4), h - 4);
    ctx.fillStyle = 'rgba(248, 240, 216, 0.36)';
    ctx.fillRect(Math.round(r.x + 4), sy + 1, Math.round(r.w - 8), 3);
    ctx.fillStyle = '#534f3f';
    ctx.fillRect(Math.round(r.x + 2), sy + h - 4, Math.round(r.w - 4), 4);
    // Tiny moss accents on outer corners
    if (i % 2 === 0) {
      ctx.fillStyle = '#6f9642';
      ctx.fillRect(Math.round(r.x + 2), sy + 2, 7, 4);
    } else {
      ctx.fillStyle = '#6f9642';
      ctx.fillRect(Math.round(r.x + r.w - 9), sy + 2, 7, 4);
    }
  }
  // Low stone cheek curbs
  ctx.fillStyle = '#736f58';
  ctx.fillRect(Math.round(r.x - 4), Math.round(r.y - 2), 6, Math.round(r.h + 4));
  ctx.fillRect(Math.round(r.x + r.w - 2), Math.round(r.y - 2), 6, Math.round(r.h + 4));
  ctx.restore();
}

/** Crisp pixel-art weathered cedar boat dock matching exact DOCK_RECT coordinates. */
function renderVerticalWoodenDock(ctx, r, time) {
  const x0 = Math.round(r.x);
  const y0 = Math.round(r.y);
  const w = Math.round(r.w);
  const h = Math.round(r.h);

  ctx.save();
  // Soft water drop shadow under dock deck
  ctx.fillStyle = 'rgba(18, 52, 64, 0.34)';
  ctx.fillRect(x0 + 6, y0 + 14, w, h - 2);

  // Side timber stringer beams
  ctx.fillStyle = '#483018';
  ctx.fillRect(x0, y0, 8, h);
  ctx.fillRect(x0 + w - 8, y0, 8, h);
  ctx.fillStyle = '#6a4b2d';
  ctx.fillRect(x0 + 2, y0, 4, h);
  ctx.fillRect(x0 + w - 6, y0, 4, h);

  // Horizontal weathered cedar planks
  const plankH = 16;
  const palette = ['#967647', '#a37e4c', '#8b6c3f', '#9c7847', '#83653b'];
  let idx = 0;
  for (let py = y0; py < y0 + h; py += plankH) {
    const ph = Math.min(plankH - 2, y0 + h - py);
    ctx.fillStyle = palette[(idx * 5 + 1) % palette.length];
    ctx.fillRect(x0 + 4, py, w - 8, ph);
    ctx.fillStyle = 'rgba(248, 226, 178, 0.25)';
    ctx.fillRect(x0 + 5, py, w - 10, 2);
    ctx.fillStyle = '#483018';
    ctx.fillRect(x0 + 4, py + ph, w - 8, 2);
    ctx.fillStyle = '#4e351e';
    ctx.fillRect(x0 + 12, py + 4, 3, 3);
    ctx.fillRect(x0 + w - 15, py + 4, 3, 3);
    idx++;
  }

  // Sturdy cedar dock bollards extending into shallow bay
  const postYs = [y0 + 16, y0 + 114, y0 + 214, y0 + h - 20];
  const waveShift = Math.sin(time * 2.1) * 1.4;
  for (const py of postYs) {
    for (const px of [x0 - 3, x0 + w - 11]) {
      if (py > y0 + 70) {
        ctx.strokeStyle = 'rgba(224, 250, 248, 0.48)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(px + 7, py + 14, 11 + waveShift * 0.6, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#483018';
      ctx.fillRect(px, py - 8, 14, 22);
      ctx.fillStyle = '#785a34';
      ctx.fillRect(px + 2, py - 6, 10, 14);
      ctx.fillStyle = '#b48c58';
      ctx.fillRect(px + 2, py - 8, 10, 5);
    }
  }

  // Iron mooring cleat facing the moored starter boat
  ctx.fillStyle = '#4d5258';
  ctx.fillRect(x0 + w - 18, y0 + h - 68, 8, 20);
  ctx.fillStyle = '#9aa1aa';
  ctx.fillRect(x0 + w - 16, y0 + h - 66, 4, 16);

  // Southern submerged skirt edge
  ctx.fillStyle = '#583d22';
  ctx.fillRect(x0, y0 + h, w, 10);
  ctx.fillStyle = '#3f2916';
  ctx.fillRect(x0 + 4, y0 + h + 10, w - 8, 6);
  ctx.restore();
}

/** Crisp pixel-art weathered cedar footbridge spanning the eastern brook. */
function renderHorizontalFootbridge(ctx, r) {
  const x0 = Math.round(r.x - 4);
  const y0 = Math.round(r.y - 2);
  const w = Math.round(r.w + 8);
  const h = Math.round(r.h + 4);

  ctx.save();
  ctx.fillStyle = 'rgba(20, 48, 56, 0.34)';
  ctx.fillRect(x0 + 18, y0 + h, w - 36, 10);

  ctx.fillStyle = '#483018';
  ctx.fillRect(x0, y0, w, 7);
  ctx.fillRect(x0, y0 + h - 7, w, 7);

  const plankW = 14;
  const palette = ['#967647', '#a37e4c', '#8b6c3f', '#9c7847'];
  let idx = 0;
  for (let px = x0; px < x0 + w; px += plankW) {
    const pw = Math.min(plankW - 2, x0 + w - px);
    ctx.fillStyle = palette[idx % palette.length];
    ctx.fillRect(px, y0 + 5, pw, h - 10);
    ctx.fillStyle = 'rgba(250, 226, 178, 0.25)';
    ctx.fillRect(px, y0 + 6, 2, h - 12);
    ctx.fillStyle = '#483018';
    ctx.fillRect(px + pw, y0 + 5, 2, h - 10);
    idx++;
  }

  // Handrail beams & sturdy posts
  ctx.fillStyle = '#785a34';
  ctx.fillRect(x0 + 6, y0 - 7, w - 12, 6);
  ctx.fillRect(x0 + 6, y0 + h - 4, w - 12, 6);
  ctx.fillStyle = '#b48c58';
  ctx.fillRect(x0 + 6, y0 - 7, w - 12, 2);
  ctx.fillRect(x0 + 6, y0 + h - 4, w - 12, 2);

  for (const px of [x0 + 4, x0 + Math.floor(w * 0.5) - 6, x0 + w - 16]) {
    for (const py of [y0 - 11, y0 + h - 7]) {
      ctx.fillStyle = '#483018';
      ctx.fillRect(px, py, 12, 16);
      ctx.fillStyle = '#8b683e';
      ctx.fillRect(px + 2, py + 2, 8, 10);
      ctx.fillStyle = '#c49b65';
      ctx.fillRect(px + 2, py + 1, 8, 4);
    }
  }
  ctx.restore();
}

/**
 * Draw a clean connected horizontal pixel-art cedar fence run (matching the warm
 * wood, rope-lashed joints, and mossy base stone palette of `camp_boat_anim`).
 */
function renderConnectedFenceRun(ctx, run) {
  const x0 = Math.round(run.x0);
  const x1 = Math.round(run.x1);
  const y = Math.round(run.y);
  const span = Math.max(24, x1 - x0);
  const postCount = Math.max(2, Math.round(span / 46) + 1);
  const step = span / (postCount - 1);

  ctx.save();
  // Horizontal top & bottom timber rails
  for (const ry of [y - 25, y - 13]) {
    ctx.fillStyle = '#452b16';
    ctx.fillRect(x0 - 2, ry - 1, span + 4, 8);
    ctx.fillStyle = '#92683d';
    ctx.fillRect(x0 - 1, ry, span + 2, 5);
    ctx.fillStyle = '#be9059';
    ctx.fillRect(x0 - 1, ry, span + 2, 2);
  }

  // Sturdy posts with rope lashings & tiny mossy pebbles
  for (let i = 0; i < postCount; i++) {
    const px = Math.round(x0 + i * step);
    ctx.fillStyle = '#452b16';
    ctx.fillRect(px - 6, y - 34, 12, 34);
    ctx.fillStyle = '#825b34';
    ctx.fillRect(px - 4, y - 31, 8, 29);
    ctx.fillStyle = '#bd915a';
    ctx.fillRect(px - 4, y - 32, 8, 4);
    // Twine rope lashings at rail joints
    ctx.fillStyle = '#d3b278';
    ctx.fillRect(px - 5, y - 24, 10, 2);
    ctx.fillRect(px - 5, y - 12, 10, 2);
    // Tiny grassy tufts / pebbles anchoring post base
    ctx.fillStyle = '#5c8446';
    ctx.fillRect(px - 7, y - 3, 4, 4);
    ctx.fillRect(px + 3, y - 2, 4, 3);
    ctx.fillStyle = '#8c8a78';
    ctx.fillRect(px - 3, y - 2, 5, 3);
  }
  ctx.restore();
}

export function createIsland(sprites, mapData, entitiesData) {
  const tileSize = mapData.tileSize;
  const worldWidth = mapData.width;
  const worldHeight = mapData.height;
  const spawnPoint = { x: mapData.spawnPoint.x, y: mapData.spawnPoint.y };
  const T = tileSize;

  let elapsed = 0;

  // Bake crisp organic landmass once at startup
  const islandCanvas = buildOrganicIslandCanvas(mapData);

  // Deterministic independent PRNG so ground decals scatter naturally with zero diagonal lines
  let decalRng = 0x51a9d37f;
  const nextRand = () => {
    decalRng = (decalRng + 0x6d2b79f5) | 0;
    let t = Math.imul(decalRng ^ (decalRng >>> 15), 1 | decalRng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Sparse ground decals from terrain_tiles R7 strictly inside organic meadow/sand/paths
  const groundDecals = [];
  for (let i = 0; i < 160; i++) {
    const x = 420 + nextRand() * (worldWidth - 840);
    const y = 320 + nextRand() * (worldHeight - 580);
    const surf = mapData.getOrganicSurfaceAt(x, y);
    if (surf === 'grass') {
      const pick = nextRand();
      if (pick < 0.28) groundDecals.push({ cell: DECAL_CELLS.flowersYellow, x, y, w: 30 });
      else if (pick < 0.50) groundDecals.push({ cell: DECAL_CELLS.flowersPurple, x, y, w: 30 });
      else if (pick < 0.85) groundDecals.push({ cell: DECAL_CELLS.grassTufts, x, y, w: 28 });
      else if (mapData.samplePlateauSDF(x, y) < 0) groundDecals.push({ cell: DECAL_CELLS.mushrooms, x, y, w: 26 });
    } else if (surf === 'dirt' && nextRand() < 0.35) {
      groundDecals.push({ cell: DECAL_CELLS.pebbles, x, y, w: 24 });
    } else if (surf === 'sand' && nextRand() < 0.24) {
      groundDecals.push({ cell: DECAL_CELLS.pebbles, x, y, w: 24 });
    }
  }

  // --- Compile solid ground colliders from map + entities ---
  const rectColliders = (mapData.structuralColliders || []).slice();
  const circleColliders = [];

  function pushCircle(id, x, y, radius) {
    if (radius > 0) circleColliders.push({ id, x, y, r: radius });
  }

  // Solid box colliders along every connected fence run!
  for (const run of entitiesData.fenceRuns || []) {
    rectColliders.push({
      id: run.id,
      kind: 'fence',
      x: run.x0 - 4,
      y: run.y - 12,
      w: (run.x1 - run.x0) + 8,
      h: 16,
    });
  }

  for (const c of entitiesData.campfires || []) pushCircle(c.id, c.x, c.y - 4, c.colliderRadius);
  for (const l of entitiesData.lanternPosts || []) pushCircle(l.id, l.x, l.y - 2, l.colliderRadius);
  for (const b of entitiesData.boulders || []) pushCircle(b.id, b.x, b.y - 6, b.colliderRadius);
  for (const tr of entitiesData.trees || []) pushCircle(tr.id, tr.x, tr.y - 6, tr.colliderRadius);
  for (const p of entitiesData.props || []) pushCircle(p.id, p.x, p.y - 4, p.colliderRadius);
  for (const sb of entitiesData.sunberryBushes || []) pushCircle(sb.id, sb.x, sb.y - 4, sb.colliderRadius);
  for (const ov of entitiesData.oreVeins || []) pushCircle(ov.id, ov.x, ov.y - 6, ov.colliderRadius);

  // --- Collect exact VFX anchors ---
  const cottageData = (entitiesData.structures || []).find((s) => s.kind === 'cottage');
  const dockData = (entitiesData.structures || []).find((s) => s.kind === 'dock');
  const boatData = (entitiesData.structures || []).find((s) => s.kind === 'boat');

  let chimneyAnchor = null;
  let doorAnchor = null;
  if (cottageData) {
    const cFrame = getRegionFrame(sprites, 'props_buildings', 'terracotta_cottage');
    const cScale = cFrame && cFrame.sw > 0 ? cottageData.targetWidth / cFrame.sw : 0.36;
    if (sprites && typeof sprites.getRegionAnchorWorldPos === 'function' && cFrame) {
      chimneyAnchor = sprites.getRegionAnchorWorldPos('props_buildings', 'terracotta_cottage', 'chimney', cottageData.x, cottageData.y, cScale);
      doorAnchor = sprites.getRegionAnchorWorldPos('props_buildings', 'terracotta_cottage', 'door', cottageData.x, cottageData.y, cScale);
    }
    if (!chimneyAnchor) {
      chimneyAnchor = { x: cottageData.x + 61, y: cottageData.y - 270 };
    }
  }

  const interactables = (entitiesData.interactables || []).map((item) => {
    if (item.kind === 'cottage_door' && doorAnchor) {
      return { ...item, x: doorAnchor.x, y: Math.max(item.y, cottageData.y + 8) };
    }
    return item;
  });

  // Exact lantern bulb anchors derived directly from lantern_post measured flame {nx:0.703, ny:0.448}
  const lanternAnchors = (entitiesData.lanternPosts || []).map((lp) => {
    const lFrame = getRegionFrame(sprites, 'props_buildings', 'lantern_post');
    const lScale = lFrame && lFrame.sh > 0 ? lp.targetHeight / lFrame.sh : 0.17;
    let flamePos = null;
    if (sprites && typeof sprites.getRegionAnchorWorldPos === 'function' && lFrame) {
      flamePos = sprites.getRegionAnchorWorldPos('props_buildings', 'lantern_post', 'flame', lp.x, lp.y, lScale);
    }
    return {
      id: lp.id,
      x: flamePos ? flamePos.x : lp.x + 6,
      y: flamePos ? flamePos.y : lp.y - 42,
      baseY: lp.y,
      radius: 92,
    };
  });

  const vfxAnchors = {
    chimney: chimneyAnchor,
    lanterns: lanternAnchors,
    campfires: (entitiesData.campfires || []).map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y - 18,
      baseY: c.y,
      radius: c.lightRadius || 148,
    })),
    dockPilings: dockData?.pilingAnchors ? dockData.pilingAnchors.slice() : [],
    treeCanopies: (entitiesData.trees || []).map((tr) => ({
      id: tr.id,
      species: tr.species,
      x: tr.x,
      y: tr.y - tr.targetHeight * 0.62,
      radius: tr.species === 'oak' ? 52 : 38,
    })),
    fishZones: mapData.fishZones ? mapData.fishZones.slice() : [],
    butterflyZones: [
      { x: 19.5 * T, y: 16.5 * T, radius: 170 },
      { x: 24.5 * T, y: 13.8 * T, radius: 150 },
      { x: 31.8 * T, y: 14.8 * T, radius: 110 },
      { x: 14.4 * T, y: 10.6 * T, radius: 120 },
    ],
  };

  // --- Unified Y-sortable renderables (bottom-center ground foot/trunk sortY) ---
  function buildRenderables() {
    const list = [];

    if (cottageData) {
      list.push({
        id: cottageData.id,
        kind: 'cottage',
        sortY: cottageData.y,
        draw(ctx) {
          const frame = getRegionFrame(sprites, 'props_buildings', 'terracotta_cottage');
          if (frame) {
            drawScaledBottomCenter(ctx, frame, cottageData.x, cottageData.y, { targetWidth: cottageData.targetWidth });
          } else {
            ctx.fillStyle = '#d9b99b';
            ctx.fillRect(cottageData.x - 100, cottageData.y - 120, 200, 120);
            ctx.fillStyle = '#c45b3e';
            ctx.fillRect(cottageData.x - 116, cottageData.y - 180, 232, 68);
          }
        },
      });
    }

    for (const run of entitiesData.fenceRuns || []) {
      list.push({
        id: run.id,
        kind: 'fence_run',
        sortY: run.y,
        draw(ctx) {
          renderConnectedFenceRun(ctx, run);
        },
      });
    }

    for (const cf of entitiesData.campfires || []) {
      list.push({
        id: cf.id,
        kind: 'campfire',
        sortY: cf.y,
        draw(ctx, time) {
          const t = typeof time === 'number' ? time : elapsed;
          const col = Math.floor(t * (cf.fps || 7)) % 4;
          const frame = getGridFrame(sprites, 'camp_boat_anim', CAMP_PROP_CELLS.campfireRow, col);
          if (frame) drawScaledBottomCenter(ctx, frame, cf.x, cf.y, { targetWidth: cf.targetWidth });
        },
      });
    }

    if (boatData) {
      list.push({
        id: boatData.id,
        kind: 'boat',
        sortY: boatData.y,
        draw(ctx, time) {
          const t = typeof time === 'number' ? time : elapsed;
          const col = Math.floor(t * (boatData.fps || 4.5)) % 4;
          const bob = Math.sin(t * (boatData.bobSpeed || 1.6) + (boatData.phaseOffset || 0)) * (boatData.bobAmplitude || 4);
          const frame = getGridFrame(sprites, 'camp_boat_anim', CAMP_PROP_CELLS.boatRow, col);

          // Mooring rope connecting dock cleat to starter boat bow
          const dr = mapData.dockRect;
          ctx.save();
          ctx.strokeStyle = '#c9a66b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(Math.round(dr.x + dr.w - 14), Math.round(dr.y + dr.h - 58));
          ctx.quadraticCurveTo(
            Math.round((dr.x + dr.w + boatData.x - 36) * 0.5),
            Math.round(boatData.y - 16 + bob * 0.5),
            Math.round(boatData.x - 36),
            Math.round(boatData.y - 26 + bob)
          );
          ctx.stroke();

          // Soft water wake ellipse around hull
          ctx.strokeStyle = 'rgba(232, 252, 252, 0.52)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(
            Math.round(boatData.x),
            Math.round(boatData.y - 8 + bob * 0.35),
            54 + Math.sin(t * 2.1) * 3,
            15 + Math.cos(t * 2.1) * 1.5,
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
          ctx.restore();

          if (frame) {
            drawScaledBottomCenter(ctx, frame, boatData.x, boatData.y + bob, { targetWidth: boatData.targetWidth });
          }
        },
      });
    }

    for (const lp of entitiesData.lanternPosts || []) {
      list.push({
        id: lp.id,
        kind: 'lantern_post',
        sortY: lp.y,
        draw(ctx) {
          const frame = getRegionFrame(sprites, 'props_buildings', 'lantern_post');
          if (frame) drawScaledBottomCenter(ctx, frame, lp.x, lp.y, { targetHeight: lp.targetHeight });
        },
      });
    }

    for (const b of entitiesData.boulders || []) {
      list.push({
        id: b.id,
        kind: 'boulder',
        sortY: b.y,
        draw(ctx) {
          const frame = getRegionFrame(sprites, 'props_buildings', 'mossy_boulder');
          if (frame) drawScaledBottomCenter(ctx, frame, b.x, b.y, { targetWidth: b.targetWidth });
        },
      });
    }

    for (const tr of entitiesData.trees || []) {
      const row = tr.species === 'oak' ? 1 : 0;
      list.push({
        id: tr.id,
        kind: `${tr.species}_tree`,
        sortY: tr.y,
        draw(ctx, time) {
          const t = typeof time === 'number' ? time : elapsed;
          const col = Math.floor(t * 2.6 + tr.phase * 1.3) % 4;
          const frame = getGridFrame(sprites, 'trees_anim', row, col);
          if (frame) drawScaledBottomCenter(ctx, frame, tr.x, tr.y, { targetHeight: tr.targetHeight });
        },
      });
    }

    for (const p of entitiesData.props || []) {
      const cell = CAMP_PROP_CELLS[p.kind];
      const isFlat = p.kind === 'coiled_rope';
      list.push({
        id: p.id,
        kind: p.kind,
        sortY: isFlat ? p.y - 24 : p.y,
        draw(ctx) {
          if (!cell) return;
          const frame = getGridFrame(sprites, 'camp_boat_anim', cell[0], cell[1]);
          if (frame) {
            drawScaledBottomCenter(ctx, frame, p.x, p.y, {
              targetWidth: p.targetWidth,
              targetHeight: p.targetHeight,
            });
          }
        },
      });
    }

    for (const sb of entitiesData.sunberryBushes || []) {
      list.push({
        id: sb.id,
        kind: 'sunberry_bush',
        sortY: sb.y,
        draw(ctx, time) {
          const t = typeof time === 'number' ? time : elapsed;
          const col = Math.floor(t * 2.4 + sb.phase * 2) % 4;
          const frame = getGridFrame(sprites, 'foliage_anim', 1, col);
          if (frame) drawScaledBottomCenter(ctx, frame, sb.x, sb.y, { targetWidth: sb.targetWidth });
        },
      });
    }

    for (const ov of entitiesData.oreVeins || []) {
      list.push({
        id: ov.id,
        kind: 'sun_copper_ore',
        sortY: ov.y,
        draw(ctx, time) {
          const t = typeof time === 'number' ? time : elapsed;
          const col = Math.floor(t * 3.0 + ov.phase * 2.5) % 4;
          const frame = getGridFrame(sprites, 'foliage_anim', 2, col);
          if (frame) drawScaledBottomCenter(ctx, frame, ov.x, ov.y, { targetWidth: ov.targetWidth });
        },
      });
    }

    for (let i = 0; i < (entitiesData.foliageTufts || []).length; i++) {
      const f = entitiesData.foliageTufts[i];
      list.push({
        id: `tuft_${i}`,
        kind: 'grass_tuft',
        sortY: f.y - 6,
        draw(ctx, time) {
          const t = typeof time === 'number' ? time : elapsed;
          const col = (f.variant + Math.floor(t * 1.9 + f.phase)) % 4;
          const frame = getGridFrame(sprites, 'foliage_anim', 0, col);
          if (frame) drawScaledBottomCenter(ctx, frame, f.x, f.y, { targetWidth: 38 });
        },
      });
    }

    return list;
  }

  const renderables = buildRenderables();

  // --- Organic terrain + solid prop collision ---
  function isWalkable(x, y, radius = 14) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

    const sample = radius * 0.7;
    const pts = [
      [x, y],
      [x - sample, y - sample * 0.55],
      [x + sample, y - sample * 0.55],
      [x - sample, y + sample * 0.55],
      [x + sample, y + sample * 0.55],
    ];
    for (let i = 0; i < pts.length; i++) {
      if (!mapData.isOrganicTerrainWalkable(pts[i][0], pts[i][1])) return false;
    }

    for (let i = 0; i < rectColliders.length; i++) {
      if (circleHitsRect(x, y, radius, rectColliders[i])) return false;
    }

    for (let i = 0; i < circleColliders.length; i++) {
      const c = circleColliders[i];
      const dx = x - c.x;
      const dy = y - c.y;
      const minDist = radius + c.r;
      if (dx * dx + dy * dy < minDist * minDist) return false;
    }

    return true;
  }

  function resolveCollision(x, y, radius, dx, dy) {
    let nx = x;
    let ny = y;

    if (dx !== 0) {
      if (isWalkable(nx + dx, ny, radius)) {
        nx += dx;
      } else {
        let lo = 0;
        let hi = dx;
        for (let i = 0; i < 5; i++) {
          const mid = (lo + hi) * 0.5;
          if (isWalkable(nx + mid, ny, radius)) lo = mid;
          else hi = mid;
        }
        nx += lo;
      }
    }

    if (dy !== 0) {
      if (isWalkable(nx, ny + dy, radius)) {
        ny += dy;
      } else {
        let lo = 0;
        let hi = dy;
        for (let i = 0; i < 5; i++) {
          const mid = (lo + hi) * 0.5;
          if (isWalkable(nx, ny + mid, radius)) lo = mid;
          else hi = mid;
        }
        ny += lo;
      }
    }

    return { x: nx, y: ny };
  }

  function getSurfaceAt(x, y) {
    return mapData.getOrganicSurfaceAt(x, y);
  }

  /** Animated shimmering highlights flowing gently south down the curved brook. */
  function renderBrookAnimation(ctx, time) {
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const frac = ((i / 16) + time * 0.045) % 1;
      const y = 9.3 * T + frac * (11.8 * T);
      const cx = mapData.getBrookCenterX(y);
      const hw = mapData.getBrookHalfWidth(y);
      const ox = Math.sin(i * 2.7 + time * 0.9) * (hw * 0.35);

      ctx.fillStyle = 'rgba(234, 254, 252, 0.44)';
      ctx.fillRect(Math.round(cx + ox - 8), Math.round(y), 16, 3);
      ctx.fillStyle = 'rgba(182, 240, 236, 0.3)';
      ctx.fillRect(Math.round(cx - ox * 0.8 - 5), Math.round(y + 12), 10, 2);
    }
    ctx.restore();
  }

  return {
    worldWidth,
    worldHeight,
    tileSize,
    spawnPoint,

    update(dt, time) {
      elapsed = typeof time === 'number' && Number.isFinite(time) ? time : elapsed + dt;
    },

    renderGround(ctx, camera, viewW, viewH, time) {
      const t = typeof time === 'number' ? time : elapsed;
      ctx.imageSmoothingEnabled = false;

      // 1. Pre-baked organic landmass (single fast GPU blit!)
      if (islandCanvas) {
        ctx.drawImage(islandCanvas, 0, 0, worldWidth, worldHeight);
      }

      // 2. Animated flow highlights inside curved eastern brook
      renderBrookAnimation(ctx, t);

      // 3. Sparse ground decals (wildflowers, tufts, pebbles, plateau mushrooms)
      const zoom = camera && camera.zoom ? camera.zoom : 1;
      const viewWorldW = camera && camera.viewWorldW ? camera.viewWorldW : viewW / zoom;
      const viewWorldH = camera && camera.viewWorldH ? camera.viewWorldH : viewH / zoom;
      const originX = camera ? (typeof camera.centerX === 'number' ? camera.x : camera.x - viewWorldW * 0.5) : 0;
      const originY = camera ? (typeof camera.centerY === 'number' ? camera.y : camera.y - viewWorldH * 0.5) : 0;
      const minX = originX - 48;
      const maxX = originX + viewWorldW + 48;
      const minY = originY - 48;
      const maxY = originY + viewWorldH + 48;

      for (let i = 0; i < groundDecals.length; i++) {
        const d = groundDecals[i];
        if (d.x < minX || d.x > maxX || d.y < minY || d.y > maxY) continue;
        const frame = getTerrainTile(sprites, d.cell[0], d.cell[1]);
        if (frame) drawScaledCenter(ctx, frame, d.x, d.y, d.w, d.w * 0.78, 0.78);
      }

      // 4. Mossy limestone stone stairs connecting cliff plateau & meadow
      renderStoneStairs(ctx, mapData.stairsRect);

      // 5. Horizontal weathered cedar footbridge over the curved brook
      renderHorizontalFootbridge(ctx, mapData.bridgeRect);

      // 6. Southern weathered cedar wooden dock extending into shallow bay
      renderVerticalWoodenDock(ctx, mapData.dockRect, t);
    },

    renderShadows(ctx, camera, viewW, viewH, heroShadowInfo) {
      ctx.imageSmoothingEnabled = false;
      const shProp = getGridFrame(sprites, 'ocean_life', 3, 0);
      const shHero = getGridFrame(sprites, 'ocean_life', 3, 1);
      const shTree = getGridFrame(sprites, 'ocean_life', 3, 2);
      const shCottage = getGridFrame(sprites, 'ocean_life', 3, 3);

      const drawShadow = (frame, x, y, w, h, alpha) => {
        if (frame && frame.image) {
          drawScaledCenter(ctx, frame, x, y, w, h, alpha);
        } else {
          ctx.save();
          ctx.fillStyle = `rgba(22, 32, 24, ${alpha})`;
          ctx.beginPath();
          ctx.ellipse(Math.round(x), Math.round(y), w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      };

      if (cottageData) drawShadow(shCottage, cottageData.x, cottageData.y - 6, 266, 86, 0.4);
      for (const tr of entitiesData.trees || []) {
        drawShadow(shTree, tr.x, tr.y - 4, tr.species === 'oak' ? 112 : 84, 38, 0.34);
      }
      for (const run of entitiesData.fenceRuns || []) {
        drawShadow(shProp, (run.x0 + run.x1) * 0.5, run.y + 1, run.x1 - run.x0 + 8, 12, 0.24);
      }
      for (const b of entitiesData.boulders || []) drawShadow(shProp, b.x, b.y - 2, b.targetWidth * 0.92, 24, 0.32);
      for (const ov of entitiesData.oreVeins || []) drawShadow(shProp, ov.x, ov.y - 2, ov.targetWidth * 0.9, 24, 0.32);
      for (const sb of entitiesData.sunberryBushes || []) drawShadow(shProp, sb.x, sb.y - 2, sb.targetWidth * 0.85, 22, 0.28);
      for (const lp of entitiesData.lanternPosts || []) drawShadow(shProp, lp.x, lp.y - 1, 28, 12, 0.3);
      for (const p of entitiesData.props || []) {
        if (p.kind === 'coiled_rope') continue;
        drawShadow(shProp, p.x, p.y - 1, 34, 14, 0.28);
      }
      for (const cf of entitiesData.campfires || []) drawShadow(shProp, cf.x, cf.y - 1, 62, 20, 0.3);
      if (heroShadowInfo) {
        const s = heroShadowInfo.scale ?? 1;
        const a = heroShadowInfo.alpha ?? 0.38;
        drawShadow(shHero, heroShadowInfo.x, heroShadowInfo.y + 1, 40 * s, 18 * s, a);
      }
    },

    renderLighting(ctx, camera, viewW, viewH, time) {
      const t = typeof time === 'number' ? time : elapsed;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Soft warm firelight anchored strictly to campfire center
      for (const cf of vfxAnchors.campfires) {
        const flicker = 0.94 + Math.sin(t * 9.5) * 0.06 + Math.sin(t * 17.3) * 0.03;
        const r = cf.radius * flicker;
        const grad = ctx.createRadialGradient(cf.x, cf.y, 4, cf.x, cf.y, r);
        grad.addColorStop(0, 'rgba(255, 198, 102, 0.22)');
        grad.addColorStop(0.45, 'rgba(255, 148, 56, 0.08)');
        grad.addColorStop(1, 'rgba(255, 120, 40, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cf.x, cf.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft warm bulb glow anchored strictly to each actual placed lantern post bulb
      for (const lp of vfxAnchors.lanterns) {
        const pulse = 0.95 + Math.sin(t * 2.6 + lp.x * 0.01) * 0.05;
        const r = lp.radius * pulse;
        const grad = ctx.createRadialGradient(lp.x, lp.y, 2, lp.x, lp.y, r);
        grad.addColorStop(0, 'rgba(255, 224, 138, 0.16)');
        grad.addColorStop(0.5, 'rgba(255, 190, 88, 0.05)');
        grad.addColorStop(1, 'rgba(255, 175, 68, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(lp.x, lp.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    },

    getRenderables() {
      return renderables;
    },

    getVfxAnchors() {
      return vfxAnchors;
    },

    getSurfaceAt,
    isWalkable,
    resolveCollision,

    getInteractables() {
      return interactables;
    },
  };
}

export default createIsland;
