import { HERO_CONFIG } from './data/hero.js';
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

/**
 * Contextual hero & sunlit coastal VFX manager using `hero_vfx` (4x4):
 *   Row 0 ('dust', bottom-center): footstep dust puffs
 *   Row 1 ('roll_swoosh', center): dodge-roll wind swooshes
 *   Row 2 ('water_splash', center): shallow-water splash rings
 *   Row 3 ('pollen_sparkle', center): sunlit pollen sparkles
 */
export function createVfx(sprites) {
  const behindParticles = [];
  const frontParticles = [];
  let pollenTimer = 0;

  const MAX_BEHIND = 96;
  const MAX_FRONT = 128;

  function pushLimited(list, item, max) {
    if (list.length >= max) list.shift();
    list.push(item);
  }

  function spawnDust(x, y, scaleBoost = 1) {
    const jitterX = (Math.random() - 0.5) * 10;
    const jitterY = (Math.random() - 0.5) * 4;
    pushLimited(
      behindParticles,
      {
        kind: 'dust',
        rowName: 'dust',
        row: 0,
        x: x + jitterX,
        y: y + jitterY,
        vx: (Math.random() - 0.5) * 18,
        vy: -10 - Math.random() * 14,
        age: 0,
        life: 0.34 + Math.random() * 0.14,
        frames: 4,
        scale: (0.09 + Math.random() * 0.025) * scaleBoost,
        alpha: 0.8,
        rotation: 0,
        flipX: Math.random() < 0.5,
      },
      MAX_BEHIND
    );
  }

  function spawnRollSwoosh(x, y, dirX = 1, dirY = 0) {
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;
    const angle = Math.atan2(ny, nx);

    pushLimited(
      frontParticles,
      {
        kind: 'swoosh',
        rowName: 'roll_swoosh',
        row: 1,
        x: x - nx * 6,
        y: y - ny * 4 - 16,
        vx: -nx * 26,
        vy: -ny * 18,
        age: 0,
        life: 0.3,
        frames: 4,
        scale: 0.15,
        alpha: 0.92,
        rotation: angle,
        flipX: false,
      },
      MAX_FRONT
    );
  }

  function spawnWaterSplash(x, y) {
    const jitterX = (Math.random() - 0.5) * 8;
    const jitterY = (Math.random() - 0.5) * 3;
    pushLimited(
      behindParticles,
      {
        kind: 'splash',
        rowName: 'water_splash',
        row: 2,
        x: x + jitterX,
        y: y + jitterY,
        vx: (Math.random() - 0.5) * 8,
        vy: -4 - Math.random() * 6,
        age: 0,
        life: 0.42 + Math.random() * 0.12,
        frames: 4,
        scale: 0.115 + Math.random() * 0.025,
        alpha: 0.86,
        rotation: 0,
        flipX: Math.random() < 0.5,
      },
      MAX_BEHIND
    );
  }

  function spawnPollen(x, y) {
    const speed = 10 + Math.random() * 14;
    pushLimited(
      frontParticles,
      {
        kind: 'pollen',
        rowName: 'pollen_sparkle',
        row: 3,
        x,
        y,
        vx: speed * (0.65 + Math.random() * 0.45),
        vy: 5 + Math.random() * 10,
        age: 0,
        life: 3.4 + Math.random() * 2.8,
        frames: 4,
        frameOffset: Math.floor(Math.random() * 4),
        scale: 0.042 + Math.random() * 0.028,
        alpha: 0.45 + Math.random() * 0.35,
        rotation: 0,
        flipX: false,
        swayPhase: Math.random() * Math.PI * 2,
        swayFreq: 1.4 + Math.random() * 1.4,
      },
      MAX_FRONT
    );
  }

  function updateList(list, dt, time) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) {
        list.splice(i, 1);
        continue;
      }

      if (p.kind === 'pollen') {
        p.x += (p.vx + Math.sin(time * p.swayFreq + p.swayPhase) * 14) * dt;
        p.y += (p.vy + Math.cos(time * p.swayFreq * 0.8 + p.swayPhase) * 8) * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-6 * dt);
        p.vy *= Math.exp(-6 * dt);
      }
    }
  }

  function update(dt, time, camera, viewW, viewH) {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    updateList(behindParticles, safeDt, time);
    updateList(frontParticles, safeDt, time);

    const rate = HERO_CONFIG.pollenSpawnRate || 4.5;
    pollenTimer += safeDt * rate;
    if (camera && viewW > 0 && viewH > 0) {
      const vw = camera.viewWorldW || viewW / (camera.zoom || 1);
      const vh = camera.viewWorldH || viewH / (camera.zoom || 1);
      while (pollenTimer >= 1) {
        pollenTimer -= 1;
        const px = camera.x + Math.random() * vw;
        const py = camera.y + Math.random() * vh;
        spawnPollen(px, py);
      }
    }
  }

  function renderList(ctx, list, time) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const t = Math.max(0, Math.min(1, p.age / p.life));
      let col;
      let alpha = p.alpha;

      if (p.kind === 'pollen') {
        col = (Math.floor(time * 3.5) + (p.frameOffset || 0)) % p.frames;
        const env = t < 0.2 ? t / 0.2 : t > 0.75 ? (1 - t) / 0.25 : 1;
        alpha *= env;
      } else {
        col = Math.min(p.frames - 1, Math.floor(t * p.frames));
        if (t > 0.65) alpha *= (1 - t) / 0.35;
      }

      const frame = getVfxFrameSafe(sprites, 'hero_vfx', p.rowName, p.row, col);
      if (frame) {
        drawSpriteFrame(ctx, frame, p.x, p.y, {
          scale: p.scale,
          alpha,
          rotation: p.rotation,
          flipX: p.flipX,
          snap: true,
        });
      }
    }
  }

  function renderBehind(ctx, time) {
    renderList(ctx, behindParticles, time);
  }

  function renderFront(ctx, time) {
    renderList(ctx, frontParticles, time);
  }

  return {
    spawnDust,
    spawnRollSwoosh,
    spawnWaterSplash,
    spawnPollen,
    update,
    renderBehind,
    renderFront,
  };
}
