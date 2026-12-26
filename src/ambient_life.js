import { drawSpriteFrame } from './sprites.js';

function getVfxFrameSafe(sprites, sheetId, rowName, rowIndex, col) {
  if (!sprites) return null;
  if (typeof sprites.getVfxFrame === 'function') {
    const f = sprites.getVfxFrame(sheetId, rowName, col);
    if (f) return f;
  }
  if (typeof sprites.getGridFrame === 'function') {
    return sprites.getGridFrame(sheetId, rowIndex, col);
  }
  return null;
}

function getRegionSafe(sprites, sheetId, regionName) {
  if (!sprites || typeof sprites.getRegion !== 'function') return null;
  return sprites.getRegion(sheetId, regionName) || null;
}

function readAnchors(island) {
  if (!island) return {};
  if (typeof island.getVfxAnchors === 'function') {
    return island.getVfxAnchors() || {};
  }
  return island.vfxAnchors || {};
}

function normalizeList(val) {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

/**
 * Living island & ocean ambient wildlife + atmosphere VFX:
 *   - `ocean_life`: 'seagull' (R0, faces right), 'jumping_fish' (R1), 'cloud_shadow' (R2)
 *   - `building_vfx`: 'chimney_smoke' (R0, bottom-center), 'lantern_glow' (R1, center),
 *                     'dock_piling_ripple' (R2, bottom-center), 'butterfly' (R3, center)
 *   - `foliage_anim`: 'falling_leaves' (R3, center)
 *   - `ui_kit`: region 'interact_bubble' (bottom-center)
 */
export function createAmbientLife(sprites, island) {
  const worldW = island?.worldWidth ?? 2400;
  const worldH = island?.worldHeight ?? 1700;

  const anchors = readAnchors(island);
  const chimneyAnchors = normalizeList(anchors.chimneys || anchors.chimney);
  const lanternAnchors = normalizeList(anchors.lanterns || anchors.lantern);
  const campfireAnchors = normalizeList(anchors.campfires || anchors.campfire);
  const dockRippleAnchors = normalizeList(anchors.dockPilings || anchors.dockRipples || anchors.pilings);
  const treeCanopyAnchors = normalizeList(anchors.treeCanopies || anchors.trees || anchors.leafEmitters);
  const butterflyAnchors = normalizeList(anchors.butterflyZones || anchors.butterflies || anchors.meadow);
  const fishZones = normalizeList(anchors.fishZones || anchors.fishSpawns || anchors.shallowWater);

  // Coastal seagulls gliding across the sky/coast (sprite faces RIGHT)
  const seagulls = Array.from({ length: 5 }, (_, i) => {
    const dir = i % 2 === 0 ? 1 : -1;
    return {
      x: Math.random() * worldW,
      y: worldH * (0.14 + Math.random() * 0.72),
      vx: dir * (36 + Math.random() * 28),
      vy: (Math.random() - 0.5) * 10,
      scale: 0.13 + Math.random() * 0.04,
      phase: Math.random() * Math.PI * 2,
      flapFps: 4.5 + Math.random() * 2.2,
    };
  });

  // Slow drifting cloud shadows across island & sea
  const clouds = Array.from({ length: 6 }, (_, i) => ({
    x: (i / 6) * worldW + Math.random() * 220,
    y: worldH * (0.08 + (i % 3) * 0.3 + Math.random() * 0.14),
    vx: 11 + Math.random() * 8,
    vy: 2 + Math.random() * 3,
    col: i % 4,
    scale: 0.85 + Math.random() * 0.55,
    alpha: 0.11 + Math.random() * 0.045,
  }));

  // Fluttering meadow butterflies
  const butterflies = Array.from({ length: 7 }, (_, i) => {
    const zone =
      butterflyAnchors.length > 0
        ? butterflyAnchors[i % butterflyAnchors.length]
        : {
            x: worldW * (0.32 + Math.random() * 0.36),
            y: worldH * (0.30 + Math.random() * 0.36),
            radius: 90,
          };
    const r = zone.radius ? zone.radius * 0.55 : 65;
    return {
      homeX: zone.x,
      homeY: zone.y,
      roamRadius: zone.radius ? Math.max(70, zone.radius) : 95,
      x: zone.x + (Math.random() - 0.5) * r,
      y: zone.y + (Math.random() - 0.5) * r,
      angle: Math.random() * Math.PI * 2,
      speed: 19 + Math.random() * 14,
      scale: 0.062 + Math.random() * 0.02,
      phase: Math.random() * Math.PI * 2,
    };
  });

  // Tiny 2px warm ember sparks rising strictly from the campfire center (zero floating yellow orbs!)
  const campfireSparks = [];
  for (let i = 0; i < campfireAnchors.length; i++) {
    const cf = campfireAnchors[i];
    for (let j = 0; j < 5; j++) {
      campfireSparks.push({
        homeX: cf.x,
        homeY: cf.y + 4,
        phase: (j / 5) + Math.random() * 0.2,
        speed: 0.48 + Math.random() * 0.35,
        drift: (Math.random() - 0.5) * 14,
      });
    }
  }

  // Rising chimney smoke puffs
  const smokePuffs = [];
  let smokeTimer = 0.1;

  // Drifting falling leaves from pine/oak trees
  const leaves = [];
  let leafTimer = 0.25;

  // Occasional leaping shallow-water fish
  const activeFish = [];
  let fishTimer = 1.2;

  function spawnChimneySmoke(anchor) {
    smokePuffs.push({
      x: anchor.x + (Math.random() - 0.5) * 6,
      y: anchor.y,
      vx: 10 + Math.random() * 8,
      vy: -20 - Math.random() * 10,
      age: 0,
      life: 2.3 + Math.random() * 0.9,
      scale: 0.095 + Math.random() * 0.03,
      alpha: 0.68,
      flipX: Math.random() < 0.5,
    });
  }

  function spawnLeaf(anchor) {
    const spread = anchor.radius ? anchor.radius * 0.9 : 44;
    leaves.push({
      x: anchor.x + (Math.random() - 0.5) * spread,
      y: anchor.y + (Math.random() - 0.5) * 20,
      vx: 12 + Math.random() * 16,
      vy: 18 + Math.random() * 12,
      age: 0,
      life: 2.8 + Math.random() * 1.4,
      scale: 0.062 + Math.random() * 0.02,
      phase: Math.random() * Math.PI * 2,
      colOffset: Math.floor(Math.random() * 4),
    });
  }

  function spawnFish() {
    let sx;
    let sy;
    if (fishZones.length > 0) {
      const z = fishZones[Math.floor(Math.random() * fishZones.length)];
      const spread = z.radius || 52;
      sx = z.x + (Math.random() - 0.5) * spread;
      sy = z.y + (Math.random() - 0.5) * (spread * 0.6);
    } else if (dockRippleAnchors.length > 0) {
      const d = dockRippleAnchors[Math.floor(Math.random() * dockRippleAnchors.length)];
      sx = d.x + (Math.random() < 0.5 ? -1 : 1) * (50 + Math.random() * 90);
      sy = d.y + 18 + Math.random() * 64;
    } else {
      sx = worldW * (0.2 + Math.random() * 0.6);
      sy = worldH * (0.72 + Math.random() * 0.16);
    }

    activeFish.push({
      x: sx,
      y: sy,
      age: 0,
      life: 0.95,
      scale: 0.11 + Math.random() * 0.03,
      flipX: Math.random() < 0.5,
    });
  }

  function update(dt, time) {
    const safeDt = Math.max(0, Math.min(0.05, dt));
    if (safeDt === 0) return;

    // Seagulls
    for (let i = 0; i < seagulls.length; i++) {
      const g = seagulls[i];
      g.x += g.vx * safeDt;
      g.y += (g.vy + Math.sin(time * 0.9 + g.phase) * 8) * safeDt;
      if (g.x > worldW + 180) {
        g.x = -160;
        g.y = worldH * (0.12 + Math.random() * 0.72);
      } else if (g.x < -180) {
        g.x = worldW + 160;
        g.y = worldH * (0.12 + Math.random() * 0.72);
      }
      if (g.y < 60) g.vy = Math.abs(g.vy);
      if (g.y > worldH - 60) g.vy = -Math.abs(g.vy);
    }

    // Cloud shadows
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.x += c.vx * safeDt;
      c.y += c.vy * safeDt;
      if (c.x > worldW + 320) c.x = -320;
      if (c.y > worldH + 220) c.y = -220;
    }

    // Butterflies
    for (let i = 0; i < butterflies.length; i++) {
      const b = butterflies[i];
      b.angle += Math.sin(time * 1.3 + b.phase) * 1.6 * safeDt;
      const dx = b.homeX - b.x;
      const dy = b.homeY - b.y;
      if (Math.hypot(dx, dy) > b.roamRadius) {
        const pullAngle = Math.atan2(dy, dx);
        b.angle += Math.sin(pullAngle - b.angle) * 2.5 * safeDt;
      }
      b.x += Math.cos(b.angle) * b.speed * safeDt;
      b.y += Math.sin(b.angle) * b.speed * safeDt;
    }

    // Chimney smoke
    if (chimneyAnchors.length > 0) {
      smokeTimer -= safeDt;
      if (smokeTimer <= 0) {
        smokeTimer = 0.56;
        for (let i = 0; i < chimneyAnchors.length; i++) {
          spawnChimneySmoke(chimneyAnchors[i]);
        }
      }
    }
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const s = smokePuffs[i];
      s.age += safeDt;
      if (s.age >= s.life) {
        smokePuffs.splice(i, 1);
        continue;
      }
      s.x += (s.vx + Math.sin(time * 1.4 + i) * 6) * safeDt;
      s.y += s.vy * safeDt;
    }

    // Falling leaves
    if (treeCanopyAnchors.length > 0) {
      leafTimer -= safeDt;
      if (leafTimer <= 0) {
        leafTimer = 0.72;
        const a = treeCanopyAnchors[Math.floor(Math.random() * treeCanopyAnchors.length)];
        spawnLeaf(a);
      }
    }
    for (let i = leaves.length - 1; i >= 0; i--) {
      const l = leaves[i];
      l.age += safeDt;
      if (l.age >= l.life) {
        leaves.splice(i, 1);
        continue;
      }
      l.x += (l.vx + Math.sin(time * 2.4 + l.phase) * 18) * safeDt;
      l.y += (l.vy + Math.cos(time * 1.7 + l.phase) * 4) * safeDt;
    }

    // Leaping shallow-water fish
    fishTimer -= safeDt;
    if (fishTimer <= 0) {
      fishTimer = 2.4 + Math.random() * 2.6;
      if (activeFish.length < 3) {
        spawnFish();
      }
    }
    for (let i = activeFish.length - 1; i >= 0; i--) {
      activeFish[i].age += safeDt;
      if (activeFish[i].age >= activeFish[i].life) {
        activeFish.splice(i, 1);
      }
    }
  }

  function renderGroundShadows(ctx) {
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const frame = getVfxFrameSafe(sprites, 'ocean_life', 'cloud_shadow', 2, c.col);
      if (frame) {
        drawSpriteFrame(ctx, frame, c.x, c.y, {
          scale: c.scale,
          alpha: c.alpha,
          snap: true,
        });
      }
    }
  }

  // Cached ripple-only frames derived once from building_vfx.dock_piling_ripple
  // so the baked wooden piling stump never doubles over ocean_world's cedar dock posts.
  const dockRippleFrames = [null, null, null, null];

  function getDockRippleFrame(col) {
    if (dockRippleFrames[col]) return dockRippleFrames[col];
    const src = getVfxFrameSafe(sprites, 'building_vfx', 'dock_piling_ripple', 2, col);
    if (!src || !src.image || typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = src.sw;
    canvas.height = src.sh;
    const cctx = canvas.getContext('2d', { willReadFrequently: true });
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(src.image, src.sx, src.sy, src.sw, src.sh, 0, 0, src.sw, src.sh);

    const imgData = cctx.getImageData(0, 0, src.sw, src.sh);
    const d = imgData.data;
    const trimX = src.trimX || 0;
    const trimY = src.trimY || 0;
    const cellW = src.cellW || 512;
    const cellH = src.cellH || 512;
    const scaleX = 512 / cellW;
    const scaleY = 512 / cellH;

    for (let ly = 0; ly < src.sh; ly++) {
      const cy = (trimY + ly) * scaleY;
      for (let lx = 0; lx < src.sw; lx++) {
        const idx = (ly * src.sw + lx) * 4;
        const a = d[idx + 3];
        if (a <= 16) continue;

        const cx = (trimX + lx) * scaleX;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];

        // Remove the baked piling stump and its dark gray shaded side while keeping foam/aqua rings
        if (cx >= 198 && cx <= 314 && cy < 240) {
          d[idx + 3] = 0;
        } else if (cx >= 200 && cx <= 312 && cy < 328) {
          const isWater = (b >= r + 14 && g >= r + 8 && g >= 115) || (r > 190 && g > 210 && b > 215);
          if (!isWater) d[idx + 3] = 0;
        } else if (cx >= 210 && cx <= 302 && cy >= 328 && cy < 388 && r < 145 && b - r < 28) {
          d[idx + 3] = 0;
        }
      }
    }

    cctx.putImageData(imgData, 0, 0);

    const masked = {
      ...src,
      image: canvas,
      sx: 0,
      sy: 0,
      // Center ripples symmetrically around the piling waterline rather than the bottom arc
      anchorX: Math.round(cellW * 0.5 - trimX),
      anchorY: Math.round(306 / scaleY - trimY),
    };
    dockRippleFrames[col] = masked;
    return masked;
  }

  function renderWaterLife(ctx, time) {
    // Dock piling water ripples (waterline-only rings masked from building_vfx.dock_piling_ripple)
    for (let i = 0; i < dockRippleAnchors.length; i++) {
      const p = dockRippleAnchors[i];
      const col = (Math.floor(time * 3.8) + i) % 4;
      const frame = getDockRippleFrame(col);
      if (frame) {
        drawSpriteFrame(ctx, frame, p.x, p.y, {
          scale: 0.14,
          alpha: 0.72,
          snap: true,
        });
      }
    }

    // Leaping shallow-water fish (ocean_life 'jumping_fish', center)
    for (let i = 0; i < activeFish.length; i++) {
      const f = activeFish[i];
      const t = Math.max(0, Math.min(1, f.age / f.life));
      const col = Math.min(3, Math.floor(t * 4));
      const frame = getVfxFrameSafe(sprites, 'ocean_life', 'jumping_fish', 1, col);
      if (frame) {
        const arcY = -Math.sin(t * Math.PI) * 18;
        const alpha = t > 0.8 ? (1 - t) / 0.2 : 0.92;
        drawSpriteFrame(ctx, frame, f.x, f.y + arcY, {
          scale: f.scale,
          alpha,
          flipX: f.flipX,
          snap: true,
        });
      }
    }
  }

  // Extract pure soft radial bulb glow strictly from building_vfx.lantern_glow cols 0..2
  // (strips any stray floating firefly/bee sprites around the halo edge!)
  const lanternBulbFrames = [null, null, null];
  function getCleanLanternBulbFrame(col) {
    const idx = Math.max(0, Math.min(2, col % 3));
    if (lanternBulbFrames[idx]) return lanternBulbFrames[idx];
    const src = getVfxFrameSafe(sprites, 'building_vfx', 'lantern_glow', 1, idx);
    if (!src || !src.image || typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = src.sw;
    canvas.height = src.sh;
    const cctx = canvas.getContext('2d', { willReadFrequently: true });
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(src.image, src.sx, src.sy, src.sw, src.sh, 0, 0, src.sw, src.sh);

    const imgData = cctx.getImageData(0, 0, src.sw, src.sh);
    const d = imgData.data;
    const cx = src.sw * 0.5;
    const cy = src.sh * 0.5;
    const maxR = Math.min(src.sw, src.sh) * 0.36;

    for (let y = 0; y < src.sh; y++) {
      for (let x = 0; x < src.sw; x++) {
        const off = (y * src.sw + x) * 4;
        const dist = Math.hypot(x - cx, y - cy);
        if (dist > maxR) {
          // Strip stray bees/specks outside the lantern bulb halo!
          d[off + 3] = 0;
        } else if (dist > maxR * 0.72) {
          const fade = 1 - (dist - maxR * 0.72) / (maxR * 0.28);
          d[off + 3] = Math.round(d[off + 3] * fade);
        }
      }
    }
    cctx.putImageData(imgData, 0, 0);
    const cleaned = { ...src, image: canvas, sx: 0, sy: 0, anchorX: src.sw * 0.5, anchorY: src.sh * 0.5 };
    lanternBulbFrames[idx] = cleaned;
    return cleaned;
  }

  function renderWorldVfx(ctx, time) {
    // Soft lantern glow anchored STRICTLY to the exact bulb position of placed lantern posts
    if (lanternAnchors.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < lanternAnchors.length; i++) {
        const a = lanternAnchors[i];
        const pulse = 1 + Math.sin(time * 3.6 + i * 1.7) * 0.05;
        const col = (Math.floor(time * 2.8) + i) % 3;
        const frame = getCleanLanternBulbFrame(col);
        if (frame) {
          drawSpriteFrame(ctx, frame, a.x, a.y, {
            scale: 0.145 * pulse,
            alpha: 0.42,
            snap: true,
          });
        }
      }
      ctx.restore();
    }

    // Tiny delicate 2px warm ember sparks rising straight above the campfire center
    if (campfireSparks.length > 0) {
      ctx.save();
      for (let i = 0; i < campfireSparks.length; i++) {
        const sp = campfireSparks[i];
        const p = (time * sp.speed + sp.phase) % 1;
        const sx = Math.round(sp.homeX + sp.drift * p + Math.sin(time * 5 + i) * 3);
        const sy = Math.round(sp.homeY - p * 34);
        const a = p < 0.2 ? p / 0.2 : 1 - p;
        ctx.fillStyle = p < 0.4 ? `rgba(255, 224, 122, ${(a * 0.85).toFixed(2)})` : `rgba(255, 148, 62, ${(a * 0.72).toFixed(2)})`;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.restore();
    }

    // Chimney smoke puffs (building_vfx 'chimney_smoke', bottom-center)
    for (let i = 0; i < smokePuffs.length; i++) {
      const s = smokePuffs[i];
      const t = Math.max(0, Math.min(1, s.age / s.life));
      const col = Math.min(3, Math.floor(t * 4));
      const frame = getVfxFrameSafe(sprites, 'building_vfx', 'chimney_smoke', 0, col);
      if (frame) {
        const grow = 1 + t * 0.65;
        const alpha = s.alpha * (t < 0.15 ? t / 0.15 : 1 - t);
        drawSpriteFrame(ctx, frame, s.x, s.y, {
          scale: s.scale * grow,
          alpha,
          flipX: s.flipX,
          snap: true,
        });
      }
    }

    // Drifting falling leaves (foliage_anim 'falling_leaves', center)
    for (let i = 0; i < leaves.length; i++) {
      const l = leaves[i];
      const t = Math.max(0, Math.min(1, l.age / l.life));
      const col = (Math.floor(time * 2.5) + l.colOffset) % 4;
      const frame = getVfxFrameSafe(sprites, 'foliage_anim', 'falling_leaves', 3, col);
      if (frame) {
        const alpha = t > 0.75 ? (1 - t) / 0.25 : 0.88;
        drawSpriteFrame(ctx, frame, l.x, l.y, {
          scale: l.scale,
          alpha,
          rotation: Math.sin(time * 3 + l.phase) * 0.45,
          snap: true,
        });
      }
    }

    // Fluttering meadow butterflies (building_vfx 'butterfly', center)
    for (let i = 0; i < butterflies.length; i++) {
      const b = butterflies[i];
      const col = (Math.floor(time * 9.5) + i) % 4;
      const frame = getVfxFrameSafe(sprites, 'building_vfx', 'butterfly', 3, col);
      if (frame) {
        const bobY = Math.sin(time * 5.2 + b.phase) * 4;
        const flipX = Math.cos(b.angle) < 0;
        drawSpriteFrame(ctx, frame, b.x, b.y + bobY, {
          scale: b.scale,
          alpha: 0.95,
          flipX,
          snap: true,
        });
      }
    }
  }

  function renderSkyLife(ctx, time) {
    for (let i = 0; i < seagulls.length; i++) {
      const g = seagulls[i];
      const col = Math.floor(time * g.flapFps + g.phase) % 4;
      const frame = getVfxFrameSafe(sprites, 'ocean_life', 'seagull', 0, col);
      if (frame) {
        drawSpriteFrame(ctx, frame, g.x, g.y, {
          scale: g.scale,
          alpha: 0.92,
          flipX: g.vx < 0,
          snap: true,
        });
      }
    }
  }

  function renderInteractBubble(ctx, interactable, time) {
    if (!interactable) return;
    const bubble = getRegionSafe(sprites, 'ui_kit', 'interact_bubble');

    const offsetY = interactable.promptOffsetY ?? -54;
    const bob = Math.sin(time * 4.2) * 4;
    const bx = Math.round(interactable.x);
    const by = Math.round(interactable.y + offsetY + bob);

    if (bubble) {
      drawSpriteFrame(ctx, bubble, bx, by, {
        destW: 44,
        alpha: 0.98,
        snap: true,
      });
      return;
    }

    // Minimal fallback pill if sprites missing
    ctx.save();
    ctx.fillStyle = 'rgba(255, 248, 224, 0.95)';
    ctx.strokeStyle = '#6c4828';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx - 13, by - 26, 26, 26, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4a2e16';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('E', bx, by - 12);
    ctx.restore();
  }

  return {
    update,
    renderGroundShadows,
    renderWaterLife,
    renderWorldVfx,
    renderSkyLife,
    renderInteractBubble,
  };
}
