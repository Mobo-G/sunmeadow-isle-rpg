/**
 * Multi-layer animated sunlit coastal ocean renderer for Island 1 ("Sunmeadow Haven").
 *
 * Completely eliminates blocky 64px square depth contours:
 * - Pre-bakes a continuous organic deep-blue (#1E5C8B) -> mid-blue -> translucent
 *   reef-turquoise (#3CAEA3) depth field around `mapData.sampleShorelineSDF(x, y)`
 *   with subtle 4x4 Bayer pixel-art dithering (drawn in one fast GPU blit per frame).
 * - Samples smooth shoreline contour points directly along the SDF waterline so
 *   animated curling white surf foam hugs the actual curved beach organically.
 * - Layers rolling wave crests (ocean_vfx R0), sunlit caustic pools (ocean_vfx R1),
 *   and sunlit water glints (ocean_vfx R3) with zero blocky isometric wave cutouts.
 */

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

function bayerThreshold(px, py) {
  return (BAYER_4X4[(py & 3) * 4 + (px & 3)] + 0.5) / 16.0;
}

function hash2D(x, y, seed = 0) {
  let h = Math.imul(x * 374761393 + y * 668265263 + seed * 1442695041, 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function getGridFrame(sprites, sheetId, row, col) {
  if (!sprites) return null;
  if (typeof sprites.getGridFrame === 'function') return sprites.getGridFrame(sheetId, row, col);
  if (typeof sprites.getTile === 'function') return sprites.getTile(sheetId, row, col);
  return null;
}

function blitFrameCentered(ctx, frame, x, y, w, h, alpha = 1) {
  if (!frame || !frame.image || frame.sw <= 0 || frame.sh <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    frame.image,
    frame.sx,
    frame.sy,
    frame.sw,
    frame.sh,
    Math.round(x - w * 0.5),
    Math.round(y - h * 0.5),
    Math.round(w),
    Math.round(h)
  );
  ctx.restore();
}

/**
 * Bake the smooth continuous ocean depth gradient (4px crisp pixel-art texels)
 * from deep blue (#1E5C8B) through mid-blue (#2980A3) to sunlit reef turquoise (#3CAEA3 -> #5BC7BB).
 */
function buildOceanDepthCanvas(mapData) {
  if (typeof document === 'undefined') return null;
  const scale = 4; // 704 x 512 offscreen canvas -> crisp retro ocean pixels, tiny RAM footprint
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

  // Cohesive coastal palette (deep -> mid-deep -> mid -> reef turquoise -> bright shallows)
  const stops = [
    [118, 214, 206], // 0: right under surf line
    [82, 192, 184],  // 1: sunlit shallows
    [60, 174, 163],  // 2: reef turquoise (#3CAEA3)
    [43, 134, 160],  // 3: coastal mid-teal-blue
    [35, 108, 149],  // 4: mid blue
    [30, 92, 139],   // 5: deep blue (#1E5C8B)
    [23, 74, 114],   // 6: deeper ocean rim
  ];

  const sdf = mapData.sampleShorelineSDF;
  for (let py = 0; py < ch; py++) {
    const wy = (py + 0.5) * scale;
    for (let px = 0; px < cw; px++) {
      const wx = (px + 0.5) * scale;
      const dist = sdf(wx, wy);

      // Gentle underwater sandbar ripple variation
      const wave =
        Math.sin(wx * 0.012 + wy * 0.008) * 14 +
        Math.cos(wx * 0.007 - wy * 0.015) * 10;

      // Map signed shoreline distance into smooth depth index 0..6
      let depthVal;
      if (dist <= 0) depthVal = 0;
      else if (dist < 28) depthVal = 0.0 + (dist / 28) * 1.0;
      else if (dist < 85) depthVal = 1.0 + ((dist - 28) / 57) * 1.0;
      else if (dist < 175) depthVal = 2.0 + ((dist - 85) / 90) * 1.0;
      else if (dist < 290) depthVal = 3.0 + ((dist - 175) / 115) * 1.0;
      else if (dist < 440) depthVal = 4.0 + ((dist - 290) / 150) * 1.0;
      else depthVal = 5.0 + Math.min(1, (dist - 440) / 260);

      // Apply subtle 4x4 Bayer pixel-art dithering at depth band transitions
      const jitter = (depthVal > 0 ? wave * 0.006 : 0);
      const val = Math.max(0, Math.min(stops.length - 1, depthVal + jitter));
      const baseIdx = Math.floor(val);
      const frac = val - baseIdx;
      const pick = baseIdx < stops.length - 1 && frac > bayerThreshold(px, py)
        ? baseIdx + 1
        : baseIdx;
      const col = stops[pick];

      const off = (py * cw + px) * 4;
      d[off] = col[0];
      d[off + 1] = col[1];
      d[off + 2] = col[2];
      d[off + 3] = 255;
    }
  }

  g.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Sample ordered shoreline contour points along `sampleShorelineSDF(x, y) === 0`
 * with outward normal vectors so animated white surf foam hugs the exact curved beach!
 */
function buildShorelineSurfPoints(mapData) {
  const pts = [];
  const sdf = mapData.sampleShorelineSDF;
  const cx = 22.0 * mapData.tileSize;
  const cy = 14.3 * mapData.tileSize;
  const samples = 210; // smooth organic ring around entire island

  for (let i = 0; i < samples; i++) {
    const theta = (i / samples) * Math.PI * 2;
    const dx = Math.cos(theta);
    const dy = Math.sin(theta);

    // Binary search outward from land interior to waterline (d == 0)
    let lo = 160;
    let hi = 1200;
    // Handle dock cove indentation by stepping outward first to locate first water crossing
    let found = false;
    for (let r = 200; r <= 1200; r += 24) {
      if (sdf(cx + dx * r, cy + dy * r) > 0) {
        lo = Math.max(120, r - 24);
        hi = r;
        found = true;
        break;
      }
    }
    if (!found) continue;

    for (let k = 0; k < 10; k++) {
      const mid = (lo + hi) * 0.5;
      if (sdf(cx + dx * mid, cy + dy * mid) > 0) hi = mid;
      else lo = mid;
    }
    const rFinal = (lo + hi) * 0.5;
    const x = cx + dx * rFinal;
    const y = cy + dy * rFinal;

    // Finite-difference outward normal pointing toward ocean
    const eps = 8;
    const gx = sdf(x + eps, y) - sdf(x - eps, y);
    const gy = sdf(x, y + eps) - sdf(x, y - eps);
    const gl = Math.hypot(gx, gy) || 1;
    pts.push({
      x,
      y,
      nx: gx / gl,
      ny: gy / gl,
      phase: i * 0.31 + hash2D(i, 7, 19) * 0.8,
      width: 26 + hash2D(i, 11, 23) * 14,
    });
  }
  return pts;
}

/** Generate subtle seamless horizontal coastal swell bands overlay (128x128). */
function buildSwellOverlay() {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.imageSmoothingEnabled = false;

  const tau = Math.PI * 2;
  for (let y = 0; y < size; y += 2) {
    const ny = (y / size) * tau;
    for (let x = 0; x < size; x += 2) {
      const nx = (x / size) * tau;
      // Soft wide horizontal wave bands (no diagonal dot grid!)
      const w = Math.sin(ny * 4 + Math.sin(nx * 1) * 0.65) * 0.72 + Math.sin(ny * 2 - Math.cos(nx * 2) * 0.4) * 0.28;
      if (w > 0.84) {
        g.fillStyle = 'rgba(224, 250, 252, 0.10)';
        g.fillRect(x, y, 2, 2);
      } else if (w < -0.84) {
        g.fillStyle = 'rgba(12, 42, 68, 0.08)';
        g.fillRect(x, y, 2, 2);
      }
    }
  }
  return canvas;
}

export function createOcean(sprites, mapData) {
  const worldW = mapData.width;
  const worldH = mapData.height;

  const depthCanvas = buildOceanDepthCanvas(mapData);
  const swellOverlay = buildSwellOverlay();
  const surfPoints = buildShorelineSurfPoints(mapData);

  // Independent deterministic PRNG so ocean caustics, crests, and glints never align diagonally
  let oceanRng = 0x2c4e8a13;
  const nextRand = () => {
    oceanRng = (oceanRng + 0x6d2b79f5) | 0;
    let t = Math.imul(oceanRng ^ (oceanRng >>> 15), 1 | oceanRng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Scatter sunlit caustic pools strictly in the shallow reef-turquoise band (dist 22..155)
  const causticPools = [];
  for (let i = 0; i < 64; i++) {
    const x = 160 + nextRand() * (worldW - 320);
    const y = 160 + nextRand() * (worldH - 320);
    const d = mapData.sampleShorelineSDF(x, y);
    if (d >= 20 && d <= 165) {
      causticPools.push({
        x,
        y,
        phase: nextRand() * Math.PI * 2,
        size: 76 + nextRand() * 32,
      });
    }
  }

  // Scatter gentle horizontal rolling deep/mid wave crests strictly outside the reef band
  const waveCrests = [];
  for (let i = 0; i < 110; i++) {
    const x = 80 + nextRand() * (worldW - 160);
    const y = 80 + nextRand() * (worldH - 160);
    const d = mapData.sampleShorelineSDF(x, y);
    if (d >= 110) {
      waveCrests.push({
        x,
        y,
        phase: nextRand() * Math.PI * 2,
        speed: 0.6 + nextRand() * 0.45,
        driftX: 12 + nextRand() * 14,
        len: 26 + Math.floor(nextRand() * 24),
      });
    }
  }

  // Scatter sparkling sunlit water glints across all ocean zones
  const glints = [];
  for (let i = 0; i < 210; i++) {
    const x = 80 + nextRand() * (worldW - 160);
    const y = 80 + nextRand() * (worldH - 160);
    const d = mapData.sampleShorelineSDF(x, y);
    if (d >= 16) {
      glints.push({
        x,
        y,
        phase: nextRand() * Math.PI * 2,
        speed: 1.0 + nextRand() * 1.15,
        size: d < 140 ? 28 : 22,
      });
    }
  }

  let elapsed = 0;

  return {
    update(dt, time) {
      elapsed = typeof time === 'number' && Number.isFinite(time) ? time : elapsed + dt;
    },

    render(ctx, camera, viewW, viewH, time) {
      const t = typeof time === 'number' ? time : elapsed;
      const zoom = camera && camera.zoom ? camera.zoom : 1;
      const viewWorldW = camera && camera.viewWorldW ? camera.viewWorldW : viewW / zoom;
      const viewWorldH = camera && camera.viewWorldH ? camera.viewWorldH : viewH / zoom;
      const originX = camera ? (typeof camera.centerX === 'number' ? camera.x : camera.x - viewWorldW * 0.5) : 0;
      const originY = camera ? (typeof camera.centerY === 'number' ? camera.y : camera.y - viewWorldH * 0.5) : 0;

      const minX = originX - 96;
      const maxX = originX + viewWorldW + 96;
      const minY = originY - 96;
      const maxY = originY + viewWorldH + 96;

      ctx.imageSmoothingEnabled = false;

      // 1. Deep ocean outer fallback (#1E5C8B)
      ctx.fillStyle = '#1E5C8B';
      ctx.fillRect(Math.floor(minX), Math.floor(minY), Math.ceil(maxX - minX), Math.ceil(maxY - minY));

      // 2. Smooth organic Bayer-dithered ocean depth field (single fast draw!)
      if (depthCanvas) {
        ctx.drawImage(depthCanvas, 0, 0, worldW, worldH);
      }

      // 3. Soft drifting swell shimmer across the whole sea
      if (swellOverlay) {
        const span = 256;
        const ox = ((t * 10) % span + span) % span;
        const oy = ((Math.sin(t * 0.35) * 14) % span + span) % span;
        const startX = Math.floor((minX - ox) / span) * span + ox;
        const startY = Math.floor((minY - oy) / span) * span + oy;
        for (let y = startY; y < maxY + span; y += span) {
          for (let x = startX; x < maxX + span; x += span) {
            ctx.drawImage(swellOverlay, Math.round(x), Math.round(y), span, span);
          }
        }
      }

      // 4. Translucent sunlit caustic pools in the reef-turquoise shallows (ocean_vfx R1)
      const causticAlpha = 0.24 + 0.08 * Math.sin(t * 1.3);
      for (let i = 0; i < causticPools.length; i++) {
        const p = causticPools[i];
        if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
        const col = Math.floor(t * 2.4 + p.phase) % 4;
        const frame = getGridFrame(sprites, 'ocean_vfx', 1, col);
        if (!frame) continue;
        const dx = Math.sin(t * 0.6 + p.phase) * 8;
        const dy = Math.cos(t * 0.45 + p.phase) * 5;
        blitFrameCentered(ctx, frame, p.x + dx, p.y + dy, p.size, p.size * 0.64, causticAlpha);
      }

      // 5. Gentle horizontal rolling pixel-art wave crests (zero diagonal isometric strips!)
      ctx.save();
      for (let i = 0; i < waveCrests.length; i++) {
        const w = waveCrests[i];
        if (w.x < minX || w.x > maxX || w.y < minY || w.y > maxY) continue;
        const cycle = (t * w.speed + w.phase) % (Math.PI * 2);
        const alpha = Math.max(0, Math.sin(cycle)) * 0.42;
        if (alpha < 0.05) continue;
        const wx = Math.round(w.x + Math.cos(t * 0.4 + w.phase) * w.driftX);
        const wy = Math.round(w.y + Math.sin(t * 0.35 + w.phase) * 3);
        const hl = Math.round(w.len * 0.5);
        ctx.fillStyle = `rgba(18, 66, 104, ${(alpha * 0.45).toFixed(2)})`;
        ctx.fillRect(wx - hl + 2, wy + 2, w.len - 4, 2);
        ctx.fillStyle = `rgba(218, 248, 252, ${alpha.toFixed(2)})`;
        ctx.fillRect(wx - hl, wy, w.len, 2);
        ctx.fillStyle = `rgba(248, 255, 255, ${(alpha * 0.85).toFixed(2)})`;
        ctx.fillRect(wx - Math.round(hl * 0.5), wy - 1, Math.round(w.len * 0.5), 2);
      }
      ctx.restore();

      // 6. Animated curling white shoreline surf foam hugging the EXACT curved beach contour
      if (surfPoints.length > 0) {
        ctx.save();
        for (let i = 0; i < surfPoints.length; i++) {
          const sp = surfPoints[i];
          if (sp.x < minX - 40 || sp.x > maxX + 40 || sp.y < minY - 40 || sp.y > maxY + 40) continue;

          // Primary inner surging foam line right along the wet-sand waterline
          const tide1 = Math.sin(t * 1.65 + sp.phase);
          const off1 = 5 + tide1 * 5.5;
          const a1 = 0.55 + tide1 * 0.25;
          const fx1 = Math.round(sp.x + sp.nx * off1);
          const fy1 = Math.round(sp.y + sp.ny * off1);

          // Soft translucent sea-foam wash behind crest
          ctx.fillStyle = `rgba(202, 244, 242, ${(a1 * 0.42).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(fx1, fy1, Math.round(sp.width * 0.58), 9, Math.atan2(sp.ny, sp.nx) + Math.PI * 0.5, 0, Math.PI * 2);
          ctx.fill();

          // Crisp curling white surf lip
          ctx.fillStyle = `rgba(246, 254, 253, ${Math.min(0.95, a1 + 0.12).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(
            Math.round(sp.x + sp.nx * (off1 - 2)),
            Math.round(sp.y + sp.ny * (off1 - 2)),
            Math.round(sp.width * 0.46),
            4.5,
            Math.atan2(sp.ny, sp.nx) + Math.PI * 0.5,
            0,
            Math.PI * 2
          );
          ctx.fill();

          // Secondary softer trailing wave ring further out in shallows
          const tide2 = Math.sin(t * 1.65 + sp.phase - 2.1);
          if (tide2 > -0.2) {
            const off2 = 22 + tide2 * 8;
            const a2 = Math.max(0, (tide2 + 0.2) * 0.34);
            ctx.fillStyle = `rgba(232, 252, 250, ${a2.toFixed(2)})`;
            ctx.beginPath();
            ctx.ellipse(
              Math.round(sp.x + sp.nx * off2),
              Math.round(sp.y + sp.ny * off2),
              Math.round(sp.width * 0.42),
              3.2,
              Math.atan2(sp.ny, sp.nx) + Math.PI * 0.5,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 7. Sunlit sparkling water glints (ocean_vfx R3)
      for (let i = 0; i < glints.length; i++) {
        const gl = glints[i];
        if (gl.x < minX || gl.x > maxX || gl.y < minY || gl.y > maxY) continue;
        const wave = Math.sin(t * gl.speed + gl.phase);
        if (wave < 0.28) continue;
        const intensity = (wave - 0.28) / 0.72;
        const col = Math.min(3, Math.floor(intensity * 4));
        const frame = getGridFrame(sprites, 'ocean_vfx', 3, col);
        if (!frame) continue;
        blitFrameCentered(ctx, frame, gl.x, gl.y, gl.size, gl.size * 0.68, intensity * 0.85);
      }
    },
  };
}

export default createOcean;
