import { RULES } from '../../data/schemas/index.js';
import type { Entity, UnitEntity, UnitKey } from '../../engine/types.js';

/**
 * Projection shared by the 3D scene and the 2D overlay.
 *
 * The 3D camera is an orthographic camera tilted CAMERA_TILT_RAD away from straight-down, with its
 * vertical extent stretched by 1/cos(tilt). The result is that the ground plane maps to the screen
 * exactly like the classic top-down renderer does - screen = (world - camera) * zoom - so mouse
 * picking, camera bounds, the minimap and every gameplay system stay untouched. Height only shows up
 * as an upward screen offset of `height * HEIGHT_TO_SCREEN * zoom` pixels.
 *
 * This file must not import three.js: the 2D overlay uses it even before the 3D chunk has loaded.
 */
export const CAMERA_TILT_RAD = (40 * Math.PI) / 180;
export const HEIGHT_TO_SCREEN = Math.tan(CAMERA_TILT_RAD);

/** Flying height of aircraft. Kept low enough that the visual lift stays inside the click radius. */
export const AIR_ALTITUDE = 26;

/** Height of the landing pad deck on the Air-Force Command, where docked harriers sit. */
export const AIRBASE_PAD_HEIGHT = 3;

/** Parking slots on the Air-Force Command, relative to the building centre (shared with the 2D renderer). */
export const AIRBASE_SLOT_OFFSETS: readonly { readonly x: number; readonly y: number }[] = [
    { x: -30, y: -20 }, { x: 0, y: -20 }, { x: 30, y: -20 },
    { x: -30, y: 10 }, { x: 0, y: 10 }, { x: 30, y: 10 },
];

/** Visual model heights (world units) - used for HP bar placement and the models themselves. */
const MODEL_HEIGHTS: Record<string, number> = {
    // Buildings
    conyard: 33,
    power: 38,
    refinery: 34,
    barracks: 26,
    factory: 34,
    turret: 23,
    sam_site: 18,
    pillbox: 17,
    obelisk: 57,
    tech: 32,
    airforce_command: 40,
    service_depot: 24,
    induction_rig_deployed: 41,
    // Vehicles
    harvester: 21,
    jeep: 15,
    apc: 19,
    light: 14,
    heavy: 20,
    flame_tank: 16,
    stealth: 20,
    artillery: 32,
    mlrs: 24,
    mammoth: 23,
    mcv: 19,
    induction_rig: 19,
    demo_truck: 16,
    hijacker: 28,
    grenadier: 23,
    engineer: 28,
    rocket: 24,
    sniper: 19,
    // Tidebound crews and skimmers, including sails and elevated equipment
    skipper: 25,
    needle: 30,
    censer: 23,
    tuner: 27,
    lancer: 27,
    dredger: 19,
    skipjack: 14,
    manta: 12,
    veil: 14,
    breaker: 19,
    chime: 27,
    // Aircraft (model height, excluding altitude)
    heli: 16,
    harrier: 15,
    petrel: 9,
};

const INFANTRY_HEIGHT = 23;

// Maximum projected reach beyond the model-height lift, rounded up in world units.
// Only needed where a model can overhang its radius. Verified against the vertices
// in three-view.test.ts so the overlay doesn't have to measure geometry during play.
const UNIT_OVERHANG: Partial<Record<UnitKey, number>> = {
    rifle: 15, rocket: 16, engineer: 15, sniper: 23, flamer: 9, grenadier: 12, commando: 14, harvester: 18,
    jeep: 18, apc: 15, light: 24, heavy: 23, flame_tank: 16, artillery: 28, mammoth: 22, heli: 28,
    harrier: 16, induction_rig: 22, skipper: 10, needle: 16, censer: 12, tuner: 20, lancer: 22,
    dredger: 17, skipjack: 16, manta: 22, breaker: 23, petrel: 20,
};

export function unitBarExtent(unit: UnitEntity): number {
    return Math.max(unit.radius, UNIT_OVERHANG[unit.key] ?? 0);
}

/** True for units that should be drawn in the air. */
export function isFlyingKey(key: string): boolean {
    return RULES.units[key]?.fly === true;
}

export function getModelHeight(entity: Entity): number {
    if (entity.type === 'ROCK') return entity.radius * 0.9;
    if (entity.type === 'RESOURCE') return 8;
    if (entity.type === 'WELL') return 4;
    const height = MODEL_HEIGHTS[entity.key];
    if (height !== undefined) return height;
    if (entity.type === 'UNIT' && RULES.units[entity.key]?.type === 'infantry') return INFANTRY_HEIGHT;
    return 16;
}

export function getAltitude(entity: Entity): number {
    return entity.type === 'UNIT' && isFlyingKey(entity.key) ? AIR_ALTITUDE : 0;
}

/** Screen-space pixels a point `height` world units above the ground is drawn above its ground position. */
export function heightToScreenLift(height: number, zoom: number): number {
    return height * HEIGHT_TO_SCREEN * zoom;
}
