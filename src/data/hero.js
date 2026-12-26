/**
 * Pure configuration data for the Sunmeadow Haven hero.
 * Tuned for crisp nearest-neighbor 2.5D pixel-art movement and proportions.
 */
export const HERO_CONFIG = {
  directionOrder: ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'],

  // Movement tuning (world pixels / second)
  walkSpeed: 155,
  runSpeed: 245,
  rollSpeed: 390,
  accel: 18,
  decel: 22,

  // Dodge roll tuning (seconds)
  rollDuration: 0.34,
  rollCooldown: 0.42,

  // Collision & visual footprint (world pixels)
  collisionRadius: 15,
  // Measured trimmed hero height ~239px -> ~65px tall in world next to 74px lantern & 278px cottage
  renderScale: 0.27,

  // Animation frame rates (frames / second)
  fps: {
    idle: 4,
    walk: 8,
    run: 12,
    roll: 12,
  },

  // Footstep / ambient VFX cadence (seconds)
  dustInterval: 0.24,
  runDustInterval: 0.14,
  splashInterval: 0.18,
  pollenSpawnRate: 4.5,

  // World interaction reach (world pixels)
  interactRange: 72,

  // Ground contact shadow tuning
  shadow: {
    scale: 1.0,
    alpha: 0.36,
  },

  // Phase 2 schema placeholders (unused in Phase 1)
  stats: {
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
  },
  equipment: null,
};
