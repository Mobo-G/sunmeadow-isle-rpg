import { HERO_CONFIG } from './data/hero.js';
import { drawSpriteFrame } from './sprites.js';

const DEFAULT_DIRECTIONS = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];

/**
 * Maps screen-space velocity (Y-down: S=+Y, E=+X, N=-Y, W=-X) to hero sprite row index:
 *   S=0, SW=1, W=2, NW=3, N=4, NE=5, E=6, SE=7
 */
export function vectorToDirectionIndex(vx, vy) {
  const raw = Math.atan2(vy, vx) - Math.PI / 2;
  const octant = Math.round(raw / (Math.PI / 4));
  return ((octant % 8) + 8) % 8;
}

function clampRow(dirIndex) {
  const n = Number.isFinite(dirIndex) ? Math.round(dirIndex) : 0;
  return Math.max(0, Math.min(7, n));
}

function clampCol(frameIndex) {
  const n = Number.isFinite(frameIndex) ? Math.floor(frameIndex) : 0;
  return Math.max(0, Math.min(3, n));
}

function resolveHeroFrame(sprites, animState, dirIndex, frameIndex) {
  if (!sprites) return null;
  const row = clampRow(dirIndex);
  const col = clampCol(frameIndex);

  const candidates = animState === 'roll'
    ? ['roll', 'run', 'walk', 'idle']
    : animState === 'run'
      ? ['run', 'walk', 'idle']
      : animState === 'walk'
        ? ['walk', 'idle']
        : ['idle'];

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (typeof sprites.getHeroFrame === 'function') {
      const f = sprites.getHeroFrame(candidate, row, col);
      if (f && f.image && f.sw > 0 && f.sh > 0) return { frame: f, resolvedState: candidate };
    }
    if (typeof sprites.getGridFrame === 'function') {
      const f = sprites.getGridFrame(`hero_${candidate}`, row, col);
      if (f && f.image && f.sw > 0 && f.sh > 0) return { frame: f, resolvedState: candidate };
    }
  }

  // Last-resort valid idle frame so the hero never disappears
  if (typeof sprites.getGridFrame === 'function') {
    const fallback = sprites.getGridFrame('hero_idle', row, 0) || sprites.getGridFrame('hero_idle', 0, 0);
    if (fallback && fallback.image && fallback.sw > 0 && fallback.sh > 0) {
      return { frame: fallback, resolvedState: 'idle' };
    }
  }
  return null;
}

function drawHeroFallback(ctx, x, y) {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.save();
  ctx.fillStyle = '#5f3b26';
  ctx.fillRect(px - 8, py - 10, 6, 10);
  ctx.fillRect(px + 2, py - 10, 6, 10);
  ctx.fillStyle = '#3d7d52';
  ctx.fillRect(px - 10, py - 28, 20, 20);
  ctx.fillStyle = '#c4523b';
  ctx.fillRect(px - 13, py - 48, 26, 22);
  ctx.fillStyle = '#f2cfa3';
  ctx.fillRect(px - 8, py - 40, 16, 12);
  ctx.fillStyle = '#2d1b12';
  ctx.fillRect(px - 5, py - 35, 3, 4);
  ctx.fillRect(px + 2, py - 35, 3, 4);
  ctx.restore();
}

/**
 * Creates the playable hero controller with 8-directional locomotion, sprint,
 * dodge roll, smooth wall/shoreline sliding collision, contextual footsteps,
 * Y-sortable draw descriptor, ground shadow info, and interactable detection.
 */
export function createHero(sprites, heroConfig = HERO_CONFIG, spawnPoint = { x: 0, y: 0 }) {
  const cfg = { ...HERO_CONFIG, ...(heroConfig || {}) };
  const directions = cfg.directionOrder || DEFAULT_DIRECTIONS;
  const safeSpawnX = Number.isFinite(spawnPoint?.x) ? spawnPoint.x : 0;
  const safeSpawnY = Number.isFinite(spawnPoint?.y) ? spawnPoint.y : 0;

  const state = {
    x: safeSpawnX,
    y: safeSpawnY,
    vx: 0,
    vy: 0,
    dirIndex: 0, // S
    dir: directions[0],
    state: 'idle', // 'idle' | 'walk' | 'run' | 'roll'
    frameIndex: 0,
    moving: false,
    onGround: true,
    surface: 'grass',
    isRolling: false,
    rollTimer: 0,
    rollCooldownTimer: 0,
    facingX: 0,
    facingY: 1,
  };

  let animTimer = 0;
  let stepTimer = 0;
  let rollDirX = 0;
  let rollDirY = 1;
  let activeInteractable = null;

  function setDirectionFromVector(dx, dy) {
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    const idx = clampRow(vectorToDirectionIndex(dx, dy));
    state.dirIndex = idx;
    state.dir = directions[idx] || 'S';
    state.facingX = dx / len;
    state.facingY = dy / len;
  }

  function updateActiveInteractable(island) {
    if (!island || typeof island.getInteractables !== 'function') {
      activeInteractable = null;
      return null;
    }
    const items = island.getInteractables();
    if (!Array.isArray(items) || items.length === 0) {
      activeInteractable = null;
      return null;
    }

    const baseRange = cfg.interactRange ?? 72;
    let best = null;
    let bestDist = Infinity;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || item.enabled === false) continue;
      const dist = Math.hypot(item.x - state.x, item.y - state.y);
      const effectiveRange = Math.max(baseRange, (item.radius || 0) + 34);
      if (dist <= effectiveRange && dist < bestDist) {
        best = item;
        bestDist = dist;
      }
    }

    activeInteractable = best;
    return best;
  }

  function emitFootstep(surface, isRunning, vfx, audio) {
    if (surface === 'shallow_water' || surface === 'wet_sand') {
      vfx?.spawnWaterSplash?.(state.x, state.y + 2);
    } else if (surface === 'dirt' || surface === 'sand' || surface === 'grass') {
      vfx?.spawnDust?.(state.x, state.y + 2, isRunning ? 1.15 : 0.9);
    }
    audio?.playFootstep?.(surface);
  }

  function update(dt, input, island, vfx, audio) {
    const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
    const inp = input || { moveX: 0, moveY: 0, sprint: false, rollPressed: false, interactPressed: false };

    let mx = Number.isFinite(inp.moveX) ? inp.moveX : 0;
    let my = Number.isFinite(inp.moveY) ? inp.moveY : 0;
    const rawMag = Math.hypot(mx, my);
    if (rawMag > 1) {
      mx /= rawMag;
      my /= rawMag;
    }
    const moveMag = Math.min(1, rawMag);
    const hasMove = moveMag > 0.08;

    if (state.rollCooldownTimer > 0) {
      state.rollCooldownTimer = Math.max(0, state.rollCooldownTimer - safeDt);
    }

    // Trigger dodge roll
    if (inp.rollPressed && !state.isRolling && state.rollCooldownTimer <= 0) {
      if (hasMove) {
        rollDirX = mx / moveMag;
        rollDirY = my / moveMag;
        setDirectionFromVector(rollDirX, rollDirY);
      } else {
        const flen = Math.hypot(state.facingX, state.facingY) || 1;
        rollDirX = state.facingX / flen;
        rollDirY = state.facingY / flen;
      }

      state.isRolling = true;
      state.rollTimer = cfg.rollDuration;
      state.rollCooldownTimer = cfg.rollDuration + cfg.rollCooldown;
      state.state = 'roll';
      state.frameIndex = 0;
      animTimer = 0;

      vfx?.spawnRollSwoosh?.(state.x, state.y, rollDirX, rollDirY);
      if (state.surface === 'shallow_water' || state.surface === 'wet_sand') {
        vfx?.spawnWaterSplash?.(state.x, state.y + 2);
      } else {
        vfx?.spawnDust?.(state.x, state.y + 2, 1.25);
      }
      audio?.playRoll?.();
    }

    // Compute desired velocity
    if (state.isRolling) {
      state.rollTimer -= safeDt;
      const progress = 1 - Math.max(0, state.rollTimer / cfg.rollDuration);
      // Snappy burst with slight taper on the landing beat
      const speedFactor = progress < 0.72 ? 1.0 : 1.0 - (progress - 0.72) * 1.4;
      state.vx = rollDirX * cfg.rollSpeed * Math.max(0.45, speedFactor);
      state.vy = rollDirY * cfg.rollSpeed * Math.max(0.45, speedFactor);
      state.moving = true;
      state.state = 'roll';

      if (state.rollTimer <= 0) {
        state.isRolling = false;
        state.rollTimer = 0;
        if (state.surface === 'shallow_water' || state.surface === 'wet_sand') {
          vfx?.spawnWaterSplash?.(state.x, state.y + 2);
        } else if (state.surface !== 'wood') {
          vfx?.spawnDust?.(state.x, state.y + 2, 1.0);
        }
        state.state = hasMove ? (inp.sprint ? 'run' : 'walk') : 'idle';
        animTimer = 0;
        state.frameIndex = 0;
      }
    } else {
      const targetSpeed = inp.sprint ? cfg.runSpeed : cfg.walkSpeed;
      const tvx = hasMove ? mx * targetSpeed : 0;
      const tvy = hasMove ? my * targetSpeed : 0;
      const blendRate = hasMove ? cfg.accel : cfg.decel;
      const alpha = 1 - Math.exp(-blendRate * safeDt);

      state.vx += (tvx - state.vx) * alpha;
      state.vy += (tvy - state.vy) * alpha;

      if (Math.hypot(state.vx, state.vy) < 4 && !hasMove) {
        state.vx = 0;
        state.vy = 0;
      }

      if (hasMove) {
        setDirectionFromVector(mx, my);
      }

      const speed = Math.hypot(state.vx, state.vy);
      state.moving = hasMove || speed > 12;
      const nextState = state.moving ? (inp.sprint ? 'run' : 'walk') : 'idle';
      if (nextState !== state.state) {
        state.state = nextState;
        animTimer = 0;
        state.frameIndex = 0;
      }
    }

    // Move & resolve smooth sliding collision
    const dx = state.vx * safeDt;
    const dy = state.vy * safeDt;
    if (island && typeof island.resolveCollision === 'function') {
      const resolved = island.resolveCollision(state.x, state.y, cfg.collisionRadius, dx, dy);
      if (resolved && Number.isFinite(resolved.x) && Number.isFinite(resolved.y)) {
        state.x = resolved.x;
        state.y = resolved.y;
      } else {
        state.x += dx;
        state.y += dy;
      }
    } else {
      state.x += dx;
      state.y += dy;
    }

    // Guard against ever leaving world bounds or becoming NaN
    if (!Number.isFinite(state.x) || !Number.isFinite(state.y)) {
      state.x = safeSpawnX;
      state.y = safeSpawnY;
      state.vx = 0;
      state.vy = 0;
      state.isRolling = false;
      state.rollTimer = 0;
      state.state = 'idle';
    }

    // Keep direction row & animation frame strictly within valid grid bounds
    state.dirIndex = clampRow(state.dirIndex);
    state.dir = directions[state.dirIndex] || 'S';

    // Sample current terrain surface
    if (island && typeof island.getSurfaceAt === 'function') {
      state.surface = island.getSurfaceAt(state.x, state.y) || 'grass';
    }

    // Advance animation frame
    if (state.state === 'roll') {
      const progress = 1 - Math.max(0, state.rollTimer / cfg.rollDuration);
      state.frameIndex = clampCol(Math.floor(progress * 4));
    } else {
      const fps = cfg.fps[state.state] || 4;
      animTimer += safeDt * fps;
      if (animTimer >= 1) {
        const steps = Math.floor(animTimer);
        animTimer -= steps;
        state.frameIndex = clampCol((state.frameIndex + steps) % 4);
      }
    }

    // Verify the active frame exists; if a roll/run frame is missing, reset immediately to idle/walk
    const resolvedFrame = resolveHeroFrame(sprites, state.state, state.dirIndex, state.frameIndex);
    if (resolvedFrame && resolvedFrame.resolvedState !== state.state) {
      state.isRolling = false;
      state.rollTimer = 0;
      state.state = hasMove ? 'walk' : 'idle';
      state.frameIndex = 0;
    }

    // Footstep dust / water splash rings & subtle audio
    if (state.moving && !state.isRolling) {
      stepTimer -= safeDt;
      if (stepTimer <= 0) {
        const isWater = state.surface === 'shallow_water' || state.surface === 'wet_sand';
        const isRun = state.state === 'run';
        stepTimer = isWater
          ? cfg.splashInterval
          : isRun
            ? cfg.runDustInterval
            : cfg.dustInterval;
        emitFootstep(state.surface, isRun, vfx, audio);
      }
    } else if (!state.moving) {
      stepTimer = 0.06;
    }

    // Nearest interactable
    updateActiveInteractable(island);
  }

  function getShadowInfo() {
    const rollStretch = state.isRolling ? 1.18 : 1.0;
    const baseScale = cfg.shadow?.scale ?? 1.0;
    const baseAlpha = cfg.shadow?.alpha ?? 0.36;
    return {
      x: state.x,
      y: state.y + 1,
      scale: baseScale * rollStretch,
      alpha: state.isRolling ? baseAlpha * 0.85 : baseAlpha,
    };
  }

  function draw(ctx) {
    const scale = cfg.renderScale ?? 0.27;
    // Slight wading depth sink in shallow water for grounded feel
    const wadeOffset = state.surface === 'shallow_water' && !state.isRolling ? 3 : 0;
    const resolved = resolveHeroFrame(sprites, state.state, state.dirIndex, state.frameIndex);

    if (resolved && resolved.frame) {
      drawSpriteFrame(ctx, resolved.frame, state.x, state.y + wadeOffset, {
        scale,
        alpha: 1,
        snap: true,
      });
      return;
    }

    drawHeroFallback(ctx, state.x, state.y + wadeOffset);
  }

  function getRenderable() {
    return {
      id: 'hero',
      kind: 'hero',
      sortY: state.y,
      draw,
    };
  }

  function getActiveInteractable() {
    return activeInteractable;
  }

  return {
    state,
    config: cfg,
    get activeInteractable() {
      return activeInteractable;
    },
    update,
    getRenderable,
    getShadowInfo,
    getActiveInteractable,
  };
}
