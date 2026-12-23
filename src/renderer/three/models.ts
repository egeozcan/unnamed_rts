import { RULES } from '../../data/schemas/index.js';
import type { FactionId } from '../../engine/types.js';
import { harbour } from './harbour.js';
import { infantry } from './infantry.js';
import { hash2 } from './noise.js';
import { C } from './palette.js';
import { part, slab, tracks } from './parts.js';
import { isFlyingKey } from './projection.js';
import { Shape } from './shape.js';
import { defences, structures } from './structures.js';
import { tideboundCrew, tideboundVehicles } from './tidebound.js';
import { vanguardCrew, vanguardVehicles } from './vanguard.js';

/**
 * How a model part is posed each frame:
 * - body:   follows the entity (position + hull rotation)
 * - turret: rotates around `pivot` to the entity's turret angle
 * - spin:   rotates around `pivot` continuously (rotors, radar dishes, holograms)
 */
export type PartMode = 'body' | 'turret' | 'spin';

/** lit = shaded and shadow casting; glow = unlit. Steady lights belong in the lit mesh (Surface.Lamp). */
export type PartMaterial = 'lit' | 'glow';

export interface ModelPart {
    readonly shape: Shape;
    readonly material: PartMaterial;
    readonly mode: PartMode;
    readonly pivot?: readonly [number, number, number];
    /** Radians per game tick, for `spin` parts. */
    readonly spinSpeed?: number;
    /** Axis a `spin` part turns around (default y; x for propellers, z for tail rotors). */
    readonly spinAxis?: 'x' | 'y' | 'z';
    /** Distance (world units) the part kicks back along its own -X when the weapon fires. */
    readonly recoil?: number;
    /** Only drawn while this ammo slot is loaded (missiles on rails, rockets in tubes). */
    readonly ammoSlot?: number;
    /** Blink period in ticks: drawn for the first half of each period (warning lights, beacons). */
    readonly blink?: number;
}

/** Where shots leave the model. */
export interface Muzzle {
    /** Model-space position with the turret at rest (facing +X). */
    readonly pos: readonly [number, number, number];
    /** 'turret' muzzles turn with the first turret part (around its pivot); 'body' ones are fixed to the hull. */
    readonly frame: 'turret' | 'body';
    /** The ammo slot this muzzle fires (that part disappears when it fires, until reloaded). */
    readonly ammoSlot?: number;
}

/** Ambient particle source (chimney smoke, cooling-tower steam, engine exhaust). Body frame. */
export interface Emitter {
    readonly pos: readonly [number, number, number];
    readonly kind: 'smoke' | 'steam' | 'exhaust';
}

export interface ModelDef {
    readonly parts: readonly ModelPart[];
    /** Shots cycle through these in order (alternating barrels, launch rails). */
    readonly muzzles?: readonly Muzzle[];
    /** Number of ammo slots used by `ammoSlot` parts. */
    readonly ammoSlots?: number;
    readonly emitters?: readonly Emitter[];
}

// ---------------------------------------------------------------------------------------------
// Neutral world objects (authored at unit radius; instances scale them by entity radius)
// ---------------------------------------------------------------------------------------------

function ore(variant: number): ModelDef {
    const s = new Shape();
    const roll = (n: number) => hash2(variant * 5.3 + n, variant * 2.1 + n * 3.7);
    // Square prisms bursting out of a knuckle of dark rock, the tallest near the middle
    s.gem(0, 0.6, 0, 4.6, C.rockDark, [1.25, 0.5, 1.1], variant);
    for (let i = 0; i < 8; i++) {
        const yaw = i * 2.4 + variant * 1.3, out = i === 0 ? 0 : 1.6 + roll(i) * 1.8;
        const length = i === 0 ? 8.6 : 7.4 - i * 0.55 + roll(i + 9) * 1.6, r = i === 0 ? 2.3 : 1.9 - i * 0.12;
        const pitch = i === 0 ? 1.4 : 1.15 - roll(i + 20) * 0.55 - i * 0.03;
        const x = Math.cos(yaw) * out, z = Math.sin(yaw) * out;
        const paint = [C.gold, C.goldDark, C.goldLight][i % 3];
        s.rod(x, 0, z, r * 0.8, length, paint, { pitch, yaw, segments: 4, endRadius: r });
        s.rod(x + Math.cos(yaw) * Math.cos(pitch) * length, Math.sin(pitch) * length, z + Math.sin(yaw) * Math.cos(pitch) * length, r, r * 1.5, paint, { pitch, yaw, segments: 4, endRadius: 0.1 });
    }
    return { parts: [part(s)] };
}

function rock(variant: number): ModelDef {
    const s = new Shape();
    const yaw = variant * 1.7;
    s.gem(0, 0.42, 0, 0.82, C.rock, [1.1 - variant * 0.08, 0.72 + variant * 0.06, 0.95], yaw);
    s.gem(Math.cos(yaw) * 0.6, 0.22, Math.sin(yaw) * 0.55, 0.42, C.rockDark, [1, 0.8, 1], yaw + 1);
    s.gem(-Math.sin(yaw) * 0.55, 0.18, Math.cos(yaw) * 0.5, 0.36, C.rock, [1.1, 0.7, 1], yaw + 2);
    return { parts: [part(s)] };
}

function well(active: boolean): ModelDef {
    const s = new Shape();
    for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        s.gem(Math.cos(a) * 0.98, 0.1, Math.sin(a) * 0.98, 0.2 + (i % 3) * 0.04, C.rockDark, [1.2, 0.8, 1], a);
    }
    s.cyl(0, 0, 0.88, 0.95, 0, 0.1, active ? C.goldDark : 0x505050, 18);
    const pool = new Shape();
    pool.cyl(0, 0, 0.74, 0.74, 0.1, 0.05, active ? C.gold : 0x8a8a8a, 18);
    pool.cyl(0, 0, 0.32, 0.32, 0.15, 0.03, active ? 0xfff0a0 : 0xa8a8a8, 12);
    return { parts: [part(s), part(pool, 'body', active ? 'glow' : 'lit')] };
}

// ---------------------------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------------------------

const BUILDERS: Record<string, () => ModelDef> = {
    ...Object.fromEntries(Object.entries(tideboundCrew).map(([key, style]) => [key, () => infantry(style)])),
    ...tideboundVehicles,
    ...vanguardVehicles,
    ...Object.fromEntries(Object.entries(vanguardCrew).map(([key, style]) => [key, () => infantry(style)])),
    // Buildings
    ...Object.fromEntries(Object.entries(structures).map(([key, build]) => [key, () => build(RULES.buildings[key].w, RULES.buildings[key].h)])),
    ...defences,

    // Neutral
    ore: () => ore(0),
    ore_1: () => ore(1),
    ore_2: () => ore(2),
    rock_0: () => rock(0),
    rock_1: () => rock(1),
    rock_2: () => rock(2),
    well_active: () => well(true),
    well_blocked: () => well(false),
};

export const ROCK_VARIANTS = 3;
export const ORE_VARIANTS = 3;

/** Fallback for keys without a hand-made model: a team-coloured block sized to the footprint. */
function genericModel(key: string): ModelDef {
    const s = new Shape();
    const unit = RULES.units[key];
    const building = RULES.buildings[key];
    if (building) {
        slab(s, building.w, building.h);
        s.box(0, 0, building.w * 0.7, building.h * 0.7, 2, 18, C.concrete);
        s.box(0, 0, building.w * 0.72, building.h * 0.72, 14, 2.5, 'team');
    } else if (unit?.type === 'infantry') {
        return getModelDef('rifle');
    } else {
        const w = unit?.w ?? 20;
        tracks(s, w * 0.95, w * 0.8, w * 0.2, w * 0.2);
        s.box(0, 0, w * 0.8, w * 0.5, w * 0.1, w * 0.25, 'team');
    }
    return { parts: [part(s)] };
}

const MODEL_CACHE = new Map<string, ModelDef>();

/** True when `key` has a hand-made model rather than the generic placeholder block. */
export function hasCustomModel(key: string): boolean {
    return key in BUILDERS;
}

/** `owner` is the owning player's faction: buildings follow their owner's architecture. */
export function getModelDef(key: string, owner?: FactionId): ModelDef {
    const own = owner === 'tidebound' && RULES.buildings[key] ? harbour[key] : undefined;
    const cacheKey = own ? `${key}:${owner}` : key;
    let def = MODEL_CACHE.get(cacheKey);
    if (!def) {
        def = own ? own(RULES.buildings[key].w, RULES.buildings[key].h) : BUILDERS[key]?.() ?? genericModel(key);
        if (isFlyingKey(key)) for (const { shape } of def.parts) shape.tumbling();
        MODEL_CACHE.set(cacheKey, def);
    }
    return def;
}
