/**
 * Strictly data-driven entity, prop, foliage, fence-run, and interactable manifest
 * for Island 1 — "Sunmeadow Haven".
 *
 * Cleaned layout:
 * - Zero stray isolated diagonal fence pieces! Only clean connected horizontal
 *   wooden fence runs framing the cottage garden & NW cliff overlook rim.
 * - Solid base colliders on cottage, tree trunks, campfire, boulders, fence runs,
 *   ore veins, bushes, and lantern posts so the hero never walks over trunks/walls.
 * - Wide unobstructed sightlines and walkways around cottage, campfire,
 *   Sun-Copper ore veins, signpost, bridge, and southern beach/dock path.
 */

import { TILE_SIZE, LANDMARKS } from './island1_map.js';

const T = TILE_SIZE;

/** World structures (terracotta cottage, wooden dock, bobbing starter boat, footbridge). */
export const STRUCTURES = [
  {
    id: 'terracotta_cottage',
    kind: 'cottage',
    sheet: 'props_buildings',
    region: 'terracotta_cottage',
    x: LANDMARKS.cottageCenter.x,
    y: LANDMARKS.cottageCenter.y,
    targetWidth: 278,
    sortOffsetY: 0,
    shadowScale: 1.0,
    chimneyOffset: { x: 61, y: -270 },
  },
  {
    id: 'wooden_dock',
    kind: 'dock',
    sheet: 'props_buildings',
    region: 'wooden_dock',
    x: 26.0 * T,
    y: 22.15 * T,
    targetHeight: 332,
    layer: 'ground',
    // Exact piling waterline positions matching renderVerticalWoodenDock
    pilingAnchors: [
      { x: 25.06 * T, y: 21.4 * T },
      { x: 26.94 * T, y: 21.4 * T },
      { x: 25.06 * T, y: 22.95 * T },
      { x: 26.94 * T, y: 22.95 * T },
      { x: 25.06 * T, y: 24.4 * T },
      { x: 26.94 * T, y: 24.4 * T },
    ],
  },
  {
    id: 'starter_boat',
    kind: 'boat',
    sheet: 'camp_boat_anim',
    row: 1,
    x: LANDMARKS.starterBoat.x,
    y: LANDMARKS.starterBoat.y,
    targetWidth: 118,
    bobAmplitude: 4,
    bobSpeed: 1.6,
    phaseOffset: 0.4,
    fps: 4.5,
  },
  {
    id: 'footbridge',
    kind: 'footbridge',
    sheet: 'camp_boat_anim',
    row: 2,
    x: LANDMARKS.footbridge.x,
    y: LANDMARKS.footbridge.y,
    targetWidth: 184,
    layer: 'ground',
  },
];

/** Warm crackling campfire (4-frame loop, soft warm firelight centered strictly on flame, solid collider). */
export const CAMPFIRES = [
  {
    id: 'meadow_campfire',
    kind: 'campfire',
    sheet: 'camp_boat_anim',
    row: 0,
    x: LANDMARKS.campfire.x,
    y: LANDMARKS.campfire.y,
    targetWidth: 68,
    fps: 7.0,
    colliderRadius: 26,
    lightRadius: 150,
  },
];

/** Coastal lantern posts — glow VFX anchors strictly to each post's exact bulb coordinates. */
export const LANTERN_POSTS = [
  { id: 'lantern_cottage', x: 20.9 * T, y: 12.85 * T, targetHeight: 74, colliderRadius: 12 },
  { id: 'lantern_campfire', x: 26.35 * T, y: 15.1 * T, targetHeight: 74, colliderRadius: 12 },
  { id: 'lantern_dock', x: 24.9 * T, y: 19.75 * T, targetHeight: 74, colliderRadius: 12 },
  { id: 'lantern_plateau', x: LANDMARKS.plateauLantern.x, y: LANDMARKS.plateauLantern.y, targetHeight: 74, colliderRadius: 12 },
];

/** Mossy boulders framing cliffs, ore ridge, meadow edges, and sandy coves. */
export const BOULDERS = [
  { id: 'boulder_plateau_w', x: 11.75 * T, y: 9.7 * T, variant: 0, targetWidth: 74, colliderRadius: 30 },
  { id: 'boulder_plateau_n', x: 16.5 * T, y: 9.2 * T, variant: 1, targetWidth: 68, colliderRadius: 27 },
  { id: 'boulder_east_n', x: 31.35 * T, y: 12.4 * T, variant: 0, targetWidth: 70, colliderRadius: 28 },
  { id: 'boulder_east_s', x: 33.7 * T, y: 16.1 * T, variant: 1, targetWidth: 62, colliderRadius: 24 },
  { id: 'boulder_west_beach', x: 12.4 * T, y: 18.4 * T, variant: 0, targetWidth: 66, colliderRadius: 27 },
  { id: 'boulder_north_shore', x: 27.6 * T, y: 10.1 * T, variant: 1, targetWidth: 58, colliderRadius: 23 },
];

/** Swaying pine & oak trees (solid trunk-base colliders so hero never walks through trunks!). */
export const TREES = [
  // NW elevated plateau pine grove
  { id: 'pine_plat_1', species: 'pine', x: 12.1 * T, y: 11.6 * T, targetHeight: 158, colliderRadius: 24, phase: 0.2 },
  { id: 'pine_plat_2', species: 'pine', x: 14.4 * T, y: 9.25 * T, targetHeight: 164, colliderRadius: 24, phase: 1.4 },
  { id: 'pine_plat_3', species: 'pine', x: 17.1 * T, y: 11.35 * T, targetHeight: 154, colliderRadius: 24, phase: 2.3 },

  // North meadow backdrop behind cottage (clear lane behind roof for Y-sort demo)
  { id: 'oak_north_1', species: 'oak', x: 19.6 * T, y: 10.0 * T, targetHeight: 154, colliderRadius: 26, phase: 0.8 },
  { id: 'pine_north_1', species: 'pine', x: 26.2 * T, y: 9.95 * T, targetHeight: 160, colliderRadius: 24, phase: 1.9 },
  { id: 'oak_north_2', species: 'oak', x: 27.6 * T, y: 12.0 * T, targetHeight: 146, colliderRadius: 25, phase: 3.1 },

  // West meadow & beach framing
  { id: 'oak_west_1', species: 'oak', x: 13.0 * T, y: 15.6 * T, targetHeight: 154, colliderRadius: 26, phase: 0.5 },
  { id: 'pine_west_1', species: 'pine', x: 11.8 * T, y: 17.0 * T, targetHeight: 154, colliderRadius: 24, phase: 2.7 },
  { id: 'oak_west_2', species: 'oak', x: 16.5 * T, y: 17.7 * T, targetHeight: 150, colliderRadius: 26, phase: 1.1 },

  // Central sunny meadow accents (clear sightlines around campfire & cottage!)
  { id: 'oak_mid_e', species: 'oak', x: 27.2 * T, y: 13.95 * T, targetHeight: 146, colliderRadius: 25, phase: 2.0 },
  { id: 'pine_south_w', species: 'pine', x: 19.6 * T, y: 18.0 * T, targetHeight: 150, colliderRadius: 24, phase: 0.9 },

  // East ore ridge framing (oak nudged clear east so Sun-Copper vein sparkles unobstructed!)
  { id: 'pine_east_1', species: 'pine', x: 33.2 * T, y: 12.1 * T, targetHeight: 158, colliderRadius: 24, phase: 1.6 },
  { id: 'oak_east_1', species: 'oak', x: 34.4 * T, y: 14.4 * T, targetHeight: 144, colliderRadius: 25, phase: 2.8 },
  { id: 'pine_east_2', species: 'pine', x: 31.7 * T, y: 17.6 * T, targetHeight: 148, colliderRadius: 24, phase: 0.3 },
];

/**
 * Clean connected horizontal wooden fence runs framing ONLY the cottage garden
 * and the NW cliff overlook rim — zero stray diagonal fence fragments!
 */
export const FENCE_RUNS = [
  // Cottage front-west garden fence (connects smoothly up to lantern_cottage)
  { id: 'fence_cottage_west', x0: 19.15 * T, x1: 20.6 * T, y: 12.75 * T, style: 'garden' },
  // Cottage east garden short trim (leaves wide east lawn & rear walkway!)
  { id: 'fence_cottage_east', x0: 25.05 * T, x1: 26.25 * T, y: 12.75 * T, style: 'garden' },
  // NW cliff plateau overlook rail — west & east flanks of stone stairs (stairs wide open!)
  { id: 'fence_cliff_west', x0: 11.75 * T, x1: 13.55 * T, y: 12.55 * T, style: 'cliff' },
  { id: 'fence_cliff_east', x0: 15.8 * T, x1: 17.55 * T, y: 12.55 * T, style: 'cliff' },
];

/** Small handcrafted props: signpost, barrels, crates, coiled dock rope. */
export const PROPS = [
  { id: 'signpost_junction', kind: 'signpost', x: LANDMARKS.signpost.x, y: LANDMARKS.signpost.y, targetHeight: 58, colliderRadius: 14 },
  { id: 'barrel_cottage', kind: 'barrel', x: 24.95 * T, y: 11.75 * T, targetHeight: 46, colliderRadius: 15 },
  { id: 'crate_cottage', kind: 'crate', x: 25.5 * T, y: 12.0 * T, targetHeight: 42, colliderRadius: 15 },
  { id: 'barrel_camp', kind: 'barrel', x: 23.95 * T, y: 15.2 * T, targetHeight: 42, colliderRadius: 14 },
  { id: 'crate_dock', kind: 'crate', x: 24.75 * T, y: 20.1 * T, targetHeight: 40, colliderRadius: 14 },
  { id: 'barrel_dock', x: 27.2 * T, y: 20.0 * T, kind: 'barrel', targetHeight: 40, colliderRadius: 14 },
  { id: 'rope_dock_1', kind: 'coiled_rope', x: 26.62 * T, y: 21.75 * T, targetWidth: 34, colliderRadius: 0 },
  { id: 'rope_dock_2', kind: 'coiled_rope', x: 25.38 * T, y: 23.5 * T, targetWidth: 34, colliderRadius: 0 },
];

/** Rustling Sunberry bushes. */
export const SUNBERRY_BUSHES = [
  { id: 'bush_1', x: 19.35 * T, y: 11.55 * T, targetWidth: 56, colliderRadius: 21, phase: 0.1 },
  { id: 'bush_2', x: 26.55 * T, y: 12.25 * T, targetWidth: 54, colliderRadius: 20, phase: 1.2 },
  { id: 'bush_3', x: 15.1 * T, y: 16.4 * T, targetWidth: 56, colliderRadius: 21, phase: 2.0 },
  { id: 'bush_4', x: 17.95 * T, y: 17.25 * T, targetWidth: 54, colliderRadius: 20, phase: 0.7 },
  { id: 'bush_5', x: 26.35 * T, y: 17.55 * T, targetWidth: 52, colliderRadius: 20, phase: 1.8 },
  { id: 'bush_6', x: 30.85 * T, y: 14.35 * T, targetWidth: 56, colliderRadius: 21, phase: 2.6 },
  { id: 'bush_7', x: 14.3 * T, y: 10.65 * T, targetWidth: 54, colliderRadius: 20, phase: 3.0 },
];

/** Glinting Sun-Copper ore veins. */
export const ORE_VEINS = [
  { id: 'sun_copper_east', kind: 'sun_copper_ore', x: LANDMARKS.eastOreVein.x, y: LANDMARKS.eastOreVein.y, targetWidth: 70, colliderRadius: 26, phase: 0.3 },
  { id: 'sun_copper_plateau', kind: 'sun_copper_ore', x: LANDMARKS.plateauOreVein.x, y: LANDMARKS.plateauOreVein.y, targetWidth: 66, colliderRadius: 25, phase: 1.5 },
];

/** Swaying meadow grass tufts & wildflowers (non-blocking decorative depth sprites). */
export const FOLIAGE_TUFTS = [
  { x: 20.6 * T, y: 10.6 * T, variant: 0, phase: 0.2 },
  { x: 24.7 * T, y: 10.4 * T, variant: 1, phase: 1.1 },
  { x: 21.3 * T, y: 13.4 * T, variant: 2, phase: 2.0 },
  { x: 24.3 * T, y: 13.5 * T, variant: 3, phase: 0.6 },
  { x: 23.6 * T, y: 14.2 * T, variant: 0, phase: 1.7 },
  { x: 19.3 * T, y: 13.6 * T, variant: 1, phase: 2.5 },
  { x: 17.2 * T, y: 13.5 * T, variant: 3, phase: 0.4 },
  { x: 16.5 * T, y: 15.6 * T, variant: 2, phase: 1.4 },
  { x: 13.9 * T, y: 15.2 * T, variant: 0, phase: 2.2 },
  { x: 14.2 * T, y: 17.1 * T, variant: 1, phase: 0.9 },
  { x: 15.8 * T, y: 17.8 * T, variant: 3, phase: 1.8 },
  { x: 18.8 * T, y: 16.6 * T, variant: 2, phase: 2.7 },
  { x: 20.8 * T, y: 16.9 * T, variant: 0, phase: 0.3 },
  { x: 21.2 * T, y: 17.9 * T, variant: 1, phase: 1.3 },
  { x: 25.7 * T, y: 17.0 * T, variant: 3, phase: 2.1 },
  { x: 27.1 * T, y: 17.6 * T, variant: 2, phase: 0.8 },
  { x: 27.3 * T, y: 14.9 * T, variant: 0, phase: 1.9 },
  { x: 25.7 * T, y: 14.1 * T, variant: 1, phase: 2.9 },
  { x: 31.1 * T, y: 13.2 * T, variant: 2, phase: 0.5 },
  { x: 32.1 * T, y: 13.1 * T, variant: 3, phase: 1.5 },
  { x: 31.4 * T, y: 15.4 * T, variant: 0, phase: 2.4 },
  { x: 33.4 * T, y: 13.6 * T, variant: 1, phase: 0.7 },
  { x: 12.6 * T, y: 10.4 * T, variant: 2, phase: 1.2 },
  { x: 15.2 * T, y: 10.3 * T, variant: 3, phase: 2.3 },
  { x: 16.4 * T, y: 10.5 * T, variant: 0, phase: 0.1 },
  { x: 13.4 * T, y: 11.7 * T, variant: 1, phase: 1.6 },
  { x: 16.3 * T, y: 12.0 * T, variant: 2, phase: 2.8 },
  { x: 21.4 * T, y: 9.4 * T, variant: 3, phase: 0.4 },
  { x: 23.6 * T, y: 9.4 * T, variant: 0, phase: 1.7 },
  { x: 24.9 * T, y: 9.5 * T, variant: 1, phase: 2.5 },
];

/** Cozy Phase 1 interactables. */
export const INTERACTABLES = [
  {
    id: 'interact_cottage_door',
    kind: 'cottage_door',
    x: LANDMARKS.cottageDoor.x,
    y: LANDMARKS.cottageDoor.y,
    radius: 74,
    promptOffsetY: -66,
    label: 'Cottage Door',
    toast: 'Home sweet home — smells like baked figs and warm sea breeze.',
  },
  {
    id: 'interact_campfire',
    kind: 'campfire',
    x: LANDMARKS.campfire.x,
    y: LANDMARKS.campfire.y,
    radius: 74,
    promptOffsetY: -64,
    label: 'Campfire',
    toast: 'The driftwood fire crackles warmly. Resting here restores your spirit.',
  },
  {
    id: 'interact_signpost',
    kind: 'signpost',
    x: LANDMARKS.signpost.x,
    y: LANDMARKS.signpost.y,
    radius: 68,
    promptOffsetY: -76,
    label: 'Signpost',
    toast: '↑ Cottage · ← Cliff Overlook · → Sun-Copper Ridge · ↓ South Dock',
  },
  {
    id: 'interact_boat',
    kind: 'boat',
    x: 26.85 * T,
    y: 23.65 * T,
    radius: 86,
    promptOffsetY: -62,
    label: 'Starter Boat',
    toast: 'Your trusty skiff bobs eagerly on the tide. Wider seas await soon!',
  },
  {
    id: 'interact_east_ore',
    kind: 'sun_copper_ore',
    x: LANDMARKS.eastOreVein.x,
    y: LANDMARKS.eastOreVein.y,
    radius: 74,
    promptOffsetY: -64,
    label: 'Sun-Copper Vein',
    toast: 'Sun-Copper ore glints inside the mossy rock — ready for a pickaxe.',
  },
  {
    id: 'interact_plateau_ore',
    kind: 'sun_copper_ore',
    x: LANDMARKS.plateauOreVein.x,
    y: LANDMARKS.plateauOreVein.y,
    radius: 74,
    promptOffsetY: -64,
    label: 'Sun-Copper Vein',
    toast: 'A high-cliff seam of Sun-Copper sparkling under the morning sun.',
  },
];

export const ISLAND1_ENTITIES = {
  structures: STRUCTURES,
  campfires: CAMPFIRES,
  lanternPosts: LANTERN_POSTS,
  boulders: BOULDERS,
  trees: TREES,
  fenceRuns: FENCE_RUNS,
  props: PROPS,
  sunberryBushes: SUNBERRY_BUSHES,
  oreVeins: ORE_VEINS,
  foliageTufts: FOLIAGE_TUFTS,
  interactables: INTERACTABLES,

  // Phase 2 extension registries
  enemies: [],
  npcs: [],
  gatherables: {
    sunberryBushes: SUNBERRY_BUSHES.map((b) => b.id),
    oreVeins: ORE_VEINS.map((o) => o.id),
  },
  craftingStations: [],
  enchantingAltars: [],
};

export default ISLAND1_ENTITIES;
