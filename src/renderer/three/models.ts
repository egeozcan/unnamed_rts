import { RULES } from '../../data/schemas/index.js';
import { AIRBASE_PAD_HEIGHT, AIRBASE_SLOT_OFFSETS } from './projection.js';
import { Shape, type Paint } from './shape.js';
import { tideboundCrew, tideboundVehicles } from './tidebound.js';

/**
 * How a model part is posed each frame:
 * - body:   follows the entity (position + hull rotation)
 * - turret: rotates around `pivot` to the entity's turret angle
 * - spin:   rotates around `pivot` continuously (rotors, radar dishes, holograms)
 */
export type PartMode = 'body' | 'turret' | 'spin';

/** lit = shaded and shadow casting; glow = unlit, full-bright (energy cores, crystals, exhaust). */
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

export const C = {
    track: 0x1d1e20,
    trackTop: 0x3b3c3f,
    steel: 0x8e939a,
    steelDark: 0x585c63,
    gunmetal: 0x2d3034,
    black: 0x121314,
    concrete: 0xb2ae9e,
    concreteDark: 0x878375,
    slab: 0x7d7a6e,
    tarmac: 0x3d4044,
    tarmacLight: 0x575b61,
    glass: 0x78b8dc,
    gold: 0xe8b02a,
    goldDark: 0xa7740f,
    goldLight: 0xffd75a,
    hazard: 0xf2c21d,
    white: 0xeeeeee,
    red: 0xc0392b,
    skin: 0xd9ad85,
    olive: 0x5d6436,
    pants: 0x3f4433,
    sand: 0xb8a172,
    dirt: 0x6e5c40,
    rock: 0x83725f,
    rockDark: 0x5f5244,
    obsidian: 0x25272d,
    energyGreen: 0x6dff8a,
    energyRed: 0xff3b2f,
    energyBlue: 0x6fd8ff,
    exhaust: 0xffa640,
    amber: 0xffb030,
    orange: 0xd9641c,
    fuel: 0xe0761c,
} as const;

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

type Vec3 = [number, number, number];
type PartExtras = Pick<ModelPart, 'spinAxis' | 'recoil' | 'ammoSlot' | 'blink'>;

function part(shape: Shape, mode: PartMode = 'body', material: PartMaterial = 'lit', pivot?: Vec3, spinSpeed?: number, extras: PartExtras = {}): ModelPart {
    return { shape, mode, material, pivot, spinSpeed, ...extras };
}

/** Model-space point at `local` relative to `pivot`. */
function at(pivot: Vec3, local: Vec3): Vec3 {
    return [pivot[0] + local[0], pivot[1] + local[1], pivot[2] + local[2]];
}

function exhaustAt(x: number, y: number, z: number): Emitter {
    return { pos: [x, y, z], kind: 'exhaust' };
}

/** Clipped ends and a run of inset road wheels. One continuous belt or two independent bogies per side. */
function tracks(s: Shape, length: number, width: number, trackWidth: number, height: number, split = false): void {
    const half = split ? length * 0.22 : length / 2;
    const inset = height * 0.38;
    for (const centre of split ? [-length * 0.28, length * 0.28] : [0]) {
        const rear = centre - half, front = centre + half;
        for (const side of [-1, 1]) {
            const z = side * (width - trackWidth) / 2;
            s.profile('xy', [
                [rear, height * 0.45], [rear + inset, 0], [front - inset, 0], [front, height * 0.6],
                [front - inset * 0.5, height], [rear + inset * 0.4, height],
            ], z - trackWidth / 2, trackWidth, C.track);
            for (const x of split ? [-0.38, 0.38] : [-0.63, 0, 0.63]) {
                s.hub(centre + x * half, height / 2, side * (width / 2 + 0.04), height * 0.35, C.steelDark);
            }
            s.box(centre, z, half * 1.65, trackWidth * 0.78, height, 0.35, C.trackTop);
        }
    }
}

function wheels(s: Shape, xs: number[], width: number, radius: number, wheelWidth: number): void {
    for (const x of xs) {
        for (const side of [-1, 1]) {
            const zInner = side > 0 ? width / 2 - wheelWidth : -width / 2;
            s.rod(x, radius, zInner, radius, wheelWidth, C.track, { yaw: Math.PI / 2, segments: 8 });
            s.hub(x, radius, side * (width / 2 + 0.04), radius * 0.56, C.steel);
        }
    }
}

function slab(s: Shape, w: number, h: number, paint: Paint = C.slab, height = 2): void {
    s.box(0, 0, w - 2, h - 2, 0, height, paint);
}

interface Gun {
    readonly housing: Shape;
    readonly barrel: Shape;
    /** Barrel tips, pivot-relative. */
    readonly tips: Vec3[];
}

/** A standard tank turret: tapered housing + mantlet, and separately the barrel(s) with muzzle brakes. Pivot-relative. */
function tankTurret(size: number, barrelLength: number, barrelRadius: number, barrels: number[] = [0]): Gun {
    const housing = new Shape();
    housing.taper(0, 0, size * 1.15, size, size * 0.85, size * 0.78, 0, size * 0.42, 'team');
    housing.cyl(-size * 0.15, size * 0.18, size * 0.19, size * 0.21, size * 0.42, size * 0.065, C.gunmetal, 8);
    housing.box(-size * 0.5, 0, size * 0.2, size * 0.7, size * 0.05, size * 0.3, 'teamDark'); // bustle
    housing.box(size * 0.58, 0, size * 0.16, size * 0.7, size * 0.08, size * 0.26, C.gunmetal);
    const barrel = new Shape();
    const tips: Vec3[] = [];
    const x0 = size * 0.6, y = size * 0.22;
    for (const z of barrels) {
        barrel.rod(x0, y, z, barrelRadius * 1.25, barrelLength * 0.38, C.steelDark, { segments: 6, endRadius: barrelRadius * 1.15 });
        barrel.rod(x0 + barrelLength * 0.38, y, z, barrelRadius, barrelLength * 0.62, C.gunmetal, { segments: 6 });
        barrel.rod(x0 + barrelLength, y, z, barrelRadius * 1.4, barrelLength * 0.12, C.black, { segments: 6 });
        tips.push([x0 + barrelLength * 1.12, y, z]);
    }
    return { housing, barrel, tips };
}

function gunParts(gun: Gun, pivot: Vec3, housingRecoil: number, barrelRecoil: number): ModelPart[] {
    return [
        part(gun.housing, 'turret', 'lit', pivot, undefined, { recoil: housingRecoil }),
        part(gun.barrel, 'turret', 'lit', pivot, undefined, { recoil: barrelRecoil }),
    ];
}

function turretMuzzles(pivot: Vec3, tips: Vec3[]): Muzzle[] {
    return tips.map(tip => ({ pos: at(pivot, tip), frame: 'turret' as const }));
}

// ---------------------------------------------------------------------------------------------
// Infantry
// ---------------------------------------------------------------------------------------------

export interface InfantryStyle {
    torso?: Paint;
    helmet?: Paint;
    beret?: Paint;
    head?: Paint;
    legs?: Paint;
    /** Left and right grip positions. The sleeves reach the actual prop, even in a one-handed pose. */
    grips?: [Vec3, Vec3];
    gear: (s: Shape) => void;
    glow?: (s: Shape) => void;
    ammo?: (s: Shape) => void;
    muzzle?: Vec3;
}

function infantry(style: InfantryStyle): ModelDef {
    const s = new Shape();
    for (const side of [-1, 1]) {
        // Stagger the feet under a forward-leaning trunk. Keep the centre of the stance on the pick point.
        s.obox(-side * 0.65, 3.4, side * 1.65, 2.45, 5.7, 2.45, style.legs ?? C.pants, -side * 0.24);
        s.box(0.45 - side * 1.3, side * 1.65, 3.6, 2.6, 0, 1.5, C.gunmetal);
    }
    s.taper(0, 0, 4.1, 5.5, 4.8, 6.6, 5.5, 5.2, style.torso ?? 'teamDark', 0.75);
    for (const side of [-1, 1]) {
        // The upward-facing shoulder panels stay in team paint on every specialist.
        const [x, y, z] = style.grips?.[side < 0 ? 0 : 1] ?? (side < 0 ? [4.6, 8.7, 1] : [2, 8.6, 1.6]);
        const elbowZ = side * 3.9;
        s.taper(0.2, elbowZ, 2.4, 2.15, 3.8, 3.1, 7, 3.6, 'team', 0.35);
        const yaw = Math.atan2(z - elbowZ, x - 0.3);
        const reach = Math.hypot(x - 0.3, z - elbowZ);
        s.obox((x + 0.3) / 2, (y + 7.6) / 2, (z + elbowZ) / 2,
            Math.hypot(reach, y - 7.6) + 1.25, 1.75, 1.8, C.dirt, Math.atan2(y - 7.6, reach), yaw);
    }
    s.gem(1.5, 11.65, 0, 2.45, style.head ?? C.skin, [1.1, 1, 1]);
    if (style.helmet !== undefined) s.dome(0.9, 0, 12.1, 2.95, style.helmet, 0.82, 6);
    if (style.beret !== undefined) {
        s.sphere(0.4, 13.6, 0.6, 3.2, style.beret, [1.02, 0.41, 1.24], 6);
        s.box(2.5, -0.5, 1.2, 1.5, 13.65, 1, C.goldLight);
    }
    style.gear(s);
    const parts = [part(s)];
    if (style.glow) {
        const g = new Shape();
        style.glow(g);
        parts.push(part(g, 'body', 'glow'));
    }
    if (style.ammo) {
        const a = new Shape();
        style.ammo(a);
        parts.push(part(a, 'body', 'lit', undefined, undefined, { ammoSlot: 0 }));
    }
    return {
        parts,
        muzzles: style.muzzle ? [{ pos: style.muzzle, frame: 'body', ammoSlot: style.ammo ? 0 : undefined }] : undefined,
        ammoSlots: style.ammo ? 1 : undefined,
    };
}

// ---------------------------------------------------------------------------------------------
// Vehicles
// ---------------------------------------------------------------------------------------------

function lightTank(w: number): ModelDef {
    const L = w * 0.95, W = w * 0.7, k = w / 28;
    const s = new Shape();
    tracks(s, L, W, 4.5 * k, 5.4 * k);
    s.taper(0, 0, L * 0.98, W * 0.68, L * 0.68, W * 0.58, 2.5 * k, 6 * k, 'team', -2 * k);
    for (const side of [-1, 1]) {
        s.box(-2 * k, side * 7.4 * k, L * 0.6, 4.5 * k, 5.7 * k, 1 * k, 'teamDark');
    }
    s.box(-L * 0.31, 0, 4 * k, 8 * k, 8.5 * k, 0.5 * k, C.gunmetal);
    s.box(-L * 0.31, 0, 1 * k, 8 * k, 9 * k, 0.25 * k, C.steelDark);
    const pivot: Vec3 = [1 * k, 8.5 * k, 0];
    const gun = tankTurret(10 * k, 11 * k, 0.85 * k);
    return {
        parts: [part(s), ...gunParts(gun, pivot, 0.5 * k, 2.2 * k)],
        muzzles: turretMuzzles(pivot, gun.tips),
        emitters: [exhaustAt(-L * 0.5, 5 * k, W * 0.2)],
    };
}

function heavyTank(w: number): ModelDef {
    const L = w * 0.95, W = w * 0.86, k = w / 34;
    const s = new Shape();
    tracks(s, L, W, 7 * k, 7 * k);
    s.taper(0, 0, L * 0.97, W * 0.69, L * 0.68, W * 0.57, 3 * k, 7 * k, 'team', -2 * k);
    for (const side of [-1, 1]) {
        for (const x of [-10, 0, 10]) {
            s.taper(x * k, side * 11 * k, 9.5 * k, 7.7 * k, 8 * k, 6 * k, 7.35 * k, 2.5 * k, 'teamDark');
        }
        s.box(-10 * k, side * 3.2 * k, 5.2 * k, 5.5 * k, 10 * k, 0.55 * k, C.gunmetal);
    }
    const pivot: Vec3 = [0, 10 * k, 0];
    const gun = tankTurret(13 * k, 15 * k, 1.35 * k);
    for (const side of [-1, 1]) {
        gun.housing.taper(1 * k, side * 6.7 * k, 13 * k, 5 * k, 10 * k, 3.5 * k, 0.2 * k, 4 * k, 'teamDark', -1.5 * k);
    }
    return {
        parts: [part(s), ...gunParts(gun, pivot, 0.7 * k, 2.8 * k)],
        muzzles: turretMuzzles(pivot, gun.tips),
        emitters: [exhaustAt(-L * 0.52, 6 * k, W * 0.22), exhaustAt(-L * 0.52, 6 * k, -W * 0.22)],
    };
}

function mammothTank(w: number): ModelDef {
    const L = w * 0.95, W = w * 0.9, k = w / 40;
    const s = new Shape();
    tracks(s, L, W, 9 * k, 8 * k, true);
    s.taper(0, 0, L * 0.95, W * 0.6, L * 0.7, W * 0.55, 3 * k, 8.5 * k, 'teamDark', -1.5 * k);
    for (const side of [-1, 1]) {
        for (const x of [-10.6, 10.6]) {
            s.taper(x * k, side * 13.5 * k, 15 * k, 9 * k, 11 * k, 8 * k, 8.35 * k, 2.6 * k, 'team');
            s.box((x - 2.8) * k, side * 13.5 * k, 2 * k, 8 * k, 10.95 * k, 0.15 * k, C.steel);
        }
    }
    s.box(-L * 0.32, 0, 5 * k, 14 * k, 11.5 * k, 0.6 * k, C.gunmetal);
    const pivot: Vec3 = [0, 11.5 * k, 0];
    const gun = tankTurret(15 * k, 17 * k, 1.55 * k, [-4 * k, 4 * k]);
    for (const side of [-1, 1]) {
        gun.housing.box(-1 * k, side * 9.3 * k, 11 * k, 5.5 * k, 1 * k, 5 * k, C.steelDark);
        gun.housing.box(-2 * k, side * 9.3 * k, 6 * k, 5.6 * k, 5 * k, 1.2 * k, 'teamDark');
        for (const z of [8.2, 10.4]) {
            gun.housing.rod(4.5 * k, 3.5 * k, side * z * k, 1 * k, 1.8 * k, C.red, { segments: 5, endRadius: 0.25 * k });
        }
    }
    return {
        parts: [part(s), ...gunParts(gun, pivot, 0.8 * k, 3 * k)],
        muzzles: turretMuzzles(pivot, gun.tips),
        emitters: [exhaustAt(-L * 0.52, 7 * k, W * 0.2), exhaustAt(-L * 0.52, 7 * k, -W * 0.2)],
    };
}

function flameTank(w: number): ModelDef {
    const L = w * 0.95, W = w * 0.8, k = w / 30;
    const s = new Shape();
    tracks(s, L, W, 6 * k, 6 * k);
    s.taper(0, 0, L * 0.82, W * 0.55, L * 0.7, W * 0.5, 2.5 * k, 6.5 * k, 'team');
    s.box(-L * 0.3, 0, 5 * k, 9 * k, 9 * k, 0.5 * k, C.gunmetal);
    const pivot: Vec3 = [1 * k, 9 * k, 0];
    const t = new Shape();
    t.taper(0, 0, 11 * k, 10 * k, 8.5 * k, 7.5 * k, 0, 4.5 * k, 'team');
    t.box(5 * k, 0, 2 * k, 6 * k, 0.6 * k, 2.6 * k, C.gunmetal);
    // A wide, paired orange silhouette stays legible when the turret turns.
    for (const side of [-1, 1]) {
        const z = side * 4.1 * k;
        t.rod(-11.5 * k, 2.8 * k, z, 2.65 * k, 9.5 * k, C.fuel, { segments: 8 });
        t.rod(-8.5 * k, 2.8 * k, z, 2.75 * k, 1.6 * k, C.gunmetal, { segments: 8 });
        t.box(-5 * k, z, 7 * k, 3 * k, 0, 1.5 * k, C.steelDark);
        t.rod(-4.3 * k, 3 * k, z, 0.75 * k, 6 * k, C.gunmetal, { segments: 5, yaw: side * 0.24 });
        t.rod(1.4 * k, 3 * k, side * 5.5 * k, 0.75 * k, 4.9 * k, C.gunmetal, { segments: 5, yaw: -side * 0.65 });
    }
    const nozzles = new Shape();
    const tips: Vec3[] = [];
    for (const side of [-1, 1]) {
        nozzles.rod(5.5 * k, 2 * k, side * 2.2 * k, 1.2 * k, 7 * k, C.gunmetal, { segments: 6, endRadius: 1.55 * k });
        nozzles.rod(10.3 * k, 2 * k, side * 2.2 * k, 1.7 * k, 1.6 * k, C.steel, { segments: 6 });
        tips.push([12.8 * k, 2 * k, side * 2.2 * k]);
    }
    const flame = new Shape();
    for (const tip of tips) flame.gem(tip[0], tip[1], tip[2], 1.5 * k, C.exhaust, [1.45, 0.85, 0.85]);
    return {
        parts: [
            part(s),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.3 * k }),
            part(nozzles, 'turret', 'lit', pivot),
            part(flame, 'turret', 'glow', pivot),
        ],
        muzzles: turretMuzzles(pivot, tips),
        emitters: [exhaustAt(-L * 0.5, 5 * k, W * 0.2)],
    };
}

/** "Missile tank": twin raised launcher boxes, each carrying one visible missile. */
function stealthTank(w: number): ModelDef {
    const L = w * 0.95, W = w * 0.8, k = w / 28;
    const s = new Shape();
    tracks(s, L, W, 5 * k, 4.5 * k);
    s.taper(0, 0, L * 0.95, W * 0.92, L * 0.6, W * 0.5, 3 * k, 5 * k, C.obsidian, -1 * k);
    for (const side of [-1, 1]) {
        s.taper(-1 * k, side * 8.3 * k, 21 * k, 4.7 * k, 15 * k, 3.3 * k, 4.85 * k, 2.4 * k, 'team', -2 * k);
    }
    const pivot: Vec3 = [-1 * k, 7 * k, 0];
    const t = new Shape();
    t.cyl(0, 0, 3.5 * k, 4 * k, 0, 1.5 * k, C.obsidian, 8);
    const missiles = [new Shape(), new Shape()];
    const tips: Vec3[] = [];
    [-1, 1].forEach((side, i) => {
        const z = side * 5.2 * k;
        t.box(-1 * k, side * 3 * k, 4 * k, 5 * k, 1.2 * k, 1.6 * k, C.steelDark);
        t.box(0, z, 16 * k, 4.9 * k, 1.8 * k, 1.65 * k, 'team');
        t.box(0, z, 16.4 * k, 3 * k, 2.9 * k, 0.8 * k, C.gunmetal);
        for (const x of [-5, 5]) t.box(x * k, z, 1.7 * k, 5 * k, 2.5 * k, 1.5 * k, C.steel);
        const m = missiles[i];
        m.rod(-7.5 * k, 5 * k, z, 1.4 * k, 14 * k, C.white, { segments: 6 });
        m.rod(6.5 * k, 5 * k, z, 1.4 * k, 3.6 * k, C.red, { segments: 6, endRadius: 0.1 * k });
        m.box(-6.5 * k, z, 2.3 * k, 5.4 * k, 4.7 * k, 0.6 * k, C.red);
        tips.push([10.1 * k, 5 * k, z]);
    });
    return {
        parts: [
            part(s),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.3 * k }),
            ...missiles.map((m, i) => part(m, 'turret', 'lit', pivot, undefined, { ammoSlot: i })),
        ],
        muzzles: tips.map((tip, i) => ({ pos: at(pivot, tip), frame: 'turret' as const, ammoSlot: i })),
        ammoSlots: 2,
        emitters: [exhaustAt(-L * 0.5, 4 * k, 0)],
    };
}

function artillery(w: number): ModelDef {
    const L = w * 0.95, W = w * 0.78, k = w / 30;
    const s = new Shape();
    tracks(s, L, W, 5.5 * k, 5.5 * k);
    s.taper(0, 0, L * 0.85, W * 0.6, L * 0.75, W * 0.55, 2.5 * k, 5 * k, 'team');
    s.obox(-L * 0.48, 4 * k, 0, 2 * k, 7 * k, W * 0.92, C.steelDark, 0.23); // rear spade
    for (const side of [-1, 1]) {
        s.box(-L * 0.36, side * 7 * k, 7 * k, 2 * k, 5.85 * k, 1.6 * k, 'teamDark');
    }
    const pivot: Vec3 = [-2 * k, 7.5 * k, 0];
    const t = new Shape();
    t.box(-1 * k, 0, 12 * k, 10 * k, 0, 4 * k, 'teamDark');
    t.box(-1 * k, 0, 8 * k, 6 * k, 4 * k, 1.5 * k, C.steelDark);
    t.box(-6.5 * k, 0, 3 * k, 8 * k, 1 * k, 3 * k, C.olive); // ammo box
    const pitch = 0.22, len = 30 * k;
    for (const side of [-1, 1]) {
        t.obox(1 * k, 3.7 * k, side * 3.6 * k, 11 * k, 2 * k, 1.6 * k, 'team', pitch);
    }
    const barrel = new Shape();
    barrel.rod(-2 * k, 4 * k, 0, 1.4 * k, len, C.steelDark, { pitch, segments: 8 });
    barrel.rod(-2 * k, 4 * k, 0, 2 * k, 7 * k, C.steelDark, { pitch, segments: 8 });       // recoil cylinder
    barrel.rod(-2 * k, 5.6 * k, 0, 0.6 * k, 8 * k, C.steel, { pitch, segments: 6 });       // recuperator
    const ex = -2 * k + Math.cos(pitch) * len, ey = 4 * k + Math.sin(pitch) * len;
    barrel.rod(ex, ey, 0, 2 * k, 2.8 * k, C.black, { pitch, segments: 6 });              // muzzle brake
    const tip: Vec3 = [ex + Math.cos(pitch) * 2.8 * k, ey + Math.sin(pitch) * 2.8 * k, 0];
    return {
        parts: [
            part(s),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.6 * k }),
            part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 5 * k }),
        ],
        muzzles: turretMuzzles(pivot, [tip]),
        emitters: [exhaustAt(-L * 0.45, 5 * k, W * 0.22)],
    };
}

function mlrs(w: number): ModelDef {
    const L = w * 0.95, W = w * 0.78, k = w / 30;
    const s = new Shape();
    tracks(s, L, W, 5.5 * k, 5.5 * k);
    s.box(0, 0, L * 0.85, W * 0.62, 2.5 * k, 5 * k, 'team');
    s.box(L * 0.32, 0, 7 * k, W * 0.62, 7.5 * k, 5 * k, 'teamDark');
    s.obox(L * 0.32 + 3.5 * k, 10.7 * k, 0, 1 * k, 3.8 * k, W * 0.5, C.glass, 0.32);

    const pivot: Vec3 = [-4 * k, 7.5 * k, 0];
    const t = new Shape();
    t.box(0, 0, 8 * k, 8 * k, 0, 2 * k, C.steelDark);
    for (const side of [-1, 1]) t.box(-1 * k, side * 3 * k, 3 * k, 1 * k, 2 * k, 3.5 * k, C.gunmetal); // elevation arms

    // Raised launcher box, pitched up, with a grid of tube mouths on its front face
    const pitch = 0.4;
    const dx = Math.cos(pitch), dy = Math.sin(pitch);   // along the tubes
    const ux = -Math.sin(pitch), uy = Math.cos(pitch);  // up the front face
    const cx = 1 * k, cy = 5 * k, len = 13 * k, height = 6 * k, width = 15 * k;
    t.obox(cx, cy, 0, len, height, width, C.olive, pitch);
    t.obox(cx - dx * 1.5 * k, cy - dy * 1.5 * k, 0, len * 0.7, height + 0.4 * k, width + 0.4 * k, 'teamDark', pitch);
    for (const offset of [-4, 0, 4]) {
        t.obox(cx + dx * offset * k, cy + dy * offset * k, 0, 1.4 * k, height + 0.9 * k, width + 0.9 * k, C.steel, pitch);
    }
    const fx = cx + dx * len / 2, fy = cy + dy * len / 2;
    t.obox(fx, fy, 0, 0.4 * k, height * 0.92, width * 0.92, C.black, pitch);

    const rockets: Shape[] = [];
    const tips: Vec3[] = [];
    for (const u of [1.4, -1.4]) {
        for (const z of [-4.7, 0, 4.7]) {
            const sx = fx - dx * 0.8 * k + ux * u * k, sy = fy - dy * 0.8 * k + uy * u * k;
            const r = new Shape();
            r.rod(sx, sy, z * k, 1.4 * k, 2.6 * k, C.red, { pitch, segments: 6, endRadius: 0.2 * k });
            rockets.push(r);
            tips.push([sx + dx * 2.6 * k, sy + dy * 2.6 * k, z * k]);
        }
    }
    return {
        parts: [
            part(s),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.4 * k }),
            ...rockets.map((r, i) => part(r, 'turret', 'lit', pivot, undefined, { ammoSlot: i })),
        ],
        muzzles: tips.map((tip, i) => ({ pos: at(pivot, tip), frame: 'turret' as const, ammoSlot: i })),
        ammoSlots: rockets.length,
        emitters: [exhaustAt(L * 0.2, 10 * k, W * 0.3)],
    };
}

function jeep(w: number): ModelDef {
    const L = w * 0.95, W = w * 0.72, k = w / 22;
    const s = new Shape();
    wheels(s, [-L * 0.3, L * 0.3], W, 3 * k, 3.3 * k);
    s.box(0, 0, L * 0.85, W * 0.78, 2.4 * k, 3 * k, 'team');
    s.taper(L * 0.3, 0, L * 0.26, W * 0.74, L * 0.24, W * 0.66, 5.4 * k, 1 * k, 'teamDark');     // hood
    s.box(L * 0.42, 0, 0.6 * k, W * 0.6, 3 * k, 2.2 * k, C.gunmetal);                             // grille
    s.obox(L * 0.14, 7 * k, 0, 0.75 * k, 3.5 * k, W * 0.7, C.glass, 0.45);                              // windshield
    s.box(-L * 0.05, 0, L * 0.3, W * 0.66, 5.4 * k, 0.5 * k, C.olive);                            // open cabin floor / seats
    for (const side of [-1, 1]) s.box(-L * 0.02, side * W * 0.18, 2.4 * k, 2 * k, 5.4 * k, 2 * k, C.gunmetal);
    // Roll bar
    for (const side of [-1, 1]) s.box(-L * 0.12, side * W * 0.34, 0.6 * k, 0.6 * k, 5.4 * k, 4.4 * k, C.gunmetal);
    s.box(-L * 0.12, 0, 1.1 * k, W * 0.68 + 0.6 * k, 9 * k, 1 * k, 'teamDark');
    s.rod(-L * 0.53, 5 * k, 0, 3.1 * k, 2.4 * k, C.track, { segments: 8 }); // rear spare
    s.rod(-L * 0.54, 5 * k, 0, 1.55 * k, 0.4 * k, C.steelDark, { segments: 6 });
    const pivot: Vec3 = [-L * 0.28, 5.9 * k, 0];
    const t = new Shape();
    t.cyl(0, 0, 0.65 * k, 0.85 * k, -0.5 * k, 4.6 * k, C.gunmetal, 6);
    t.box(0.5 * k, 0, 3.4 * k, 1.8 * k, 4.1 * k, 1.6 * k, C.gunmetal);
    t.box(-0.5 * k, 1.2 * k, 1.4 * k, 0.9 * k, 4.2 * k, 1.5 * k, C.olive);
    const barrel = new Shape();
    barrel.rod(2.2 * k, 4.9 * k, 0, 0.6 * k, 7 * k, C.gunmetal, { segments: 6 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.6 * k })],
        muzzles: turretMuzzles(pivot, [[9.2 * k, 4.9 * k, 0]]),
        emitters: [exhaustAt(-L * 0.48, 2.5 * k, W * 0.3)],
    };
}

function apc(w: number): ModelDef {
    const L = w * 0.98, W = w * 0.82, k = w / 25;
    const s = new Shape();
    wheels(s, [-L * 0.32, 0, L * 0.3], W, 3 * k, 2.8 * k);
    s.box(0, 0, L * 0.86, W * 0.66, 2 * k, 2 * k, C.gunmetal); // chassis between the wheels
    s.taper(-0.5 * k, 0, L * 0.92, W * 0.74, L * 0.62, W * 0.62, 3.5 * k, 7 * k, 'team', -2.5 * k);
    // Sloped glacis nose
    s.taper(L * 0.4, 0, L * 0.16, W * 0.74, L * 0.02, W * 0.66, 3.5 * k, 4.5 * k, 'teamDark', -2.5 * k);
    for (const side of [-1, 1]) s.box(0, side * W * 0.39, L * 0.86, 0.6 * k, 6.2 * k, 0.6 * k, 'teamDark'); // fender line
    for (const side of [-1, 1]) {
        s.box(-6.4 * k, side * 2.65 * k, 6.8 * k, 4.8 * k, 10.5 * k, 0.6 * k, C.gunmetal);
        s.box(-6.4 * k, side * 2.65 * k, 5.6 * k, 3.6 * k, 11.1 * k, 0.35 * k, 'teamDark');
    }
    s.box(-L * 0.47, 0, 0.9 * k, 9 * k, 3.5 * k, 6.5 * k, C.gunmetal); // rear ramp
    s.obox(6 * k, 8.3 * k, 0, 1 * k, 3.3 * k, 10 * k, C.glass, 0.7);
    const pivot: Vec3 = [2 * k, 10.5 * k, 0];
    const t = new Shape();
    t.cyl(0, 0, 2.5 * k, 3 * k, 0, 2.2 * k, 'teamDark', 8);
    const barrel = new Shape();
    barrel.rod(1.5 * k, 1.2 * k, 0, 0.45 * k, 6 * k, C.gunmetal, { segments: 6 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.6 * k })],
        muzzles: turretMuzzles(pivot, [[7.5 * k, 1.2 * k, 0]]),
        emitters: [exhaustAt(-L * 0.45, 9 * k, W * 0.3)],
    };
}

function harvester(w: number): ModelDef {
    const L = w * 0.97, W = w * 0.86, k = w / 35;
    const s = new Shape();
    tracks(s, L * 0.9, W, 6 * k, 6 * k);
    s.box(-1 * k, 0, L * 0.8, W * 0.66, 3 * k, 5 * k, 'team');
    // Cab (front right)
    s.box(L * 0.28, W * 0.22, 8 * k, 8 * k, 8 * k, 8 * k, C.steelDark);
    s.box(L * 0.28 + 4.1 * k, W * 0.22, 0.4 * k, 6 * k, 11 * k, 4 * k, C.glass);
    s.box(L * 0.28, W * 0.22, 8.6 * k, 8.6 * k, 15 * k, 1 * k, 'team');
    for (let i = -2; i <= 2; i++) {
        s.obox(L * 0.53, 1.5 * k, i * 6 * k, 6 * k, 1.7 * k, 3.3 * k, C.steel, -0.13);
    }
    // Forward bulldozer scoop
    s.taper(L * 0.45, 0, 5 * k, W * 0.96, 2 * k, W * 0.96, 0.5 * k, 8 * k, C.goldDark, 0.5 * k);
    s.box(L * 0.46, 0, 2.6 * k, W, 8.5 * k, 0.85 * k, C.hazard);
    s.box(L * 0.5, 0, 1 * k, W * 0.98, 0.3 * k, 1.2 * k, C.gunmetal);
    for (const side of [-1, 1]) s.box(L * 0.36, side * W * 0.38, 9 * k, 1.4 * k, 4 * k, 1.4 * k, C.gunmetal); // push arms
    // Cargo hopper
    const tubX = -L * 0.12, tubL = L * 0.55, tubW = W * 0.78;
    s.box(tubX, 0, tubL, tubW, 8 * k, 2 * k, 'teamDark');
    s.box(tubX - tubL / 2 + 0.8 * k, 0, 1.6 * k, tubW, 10 * k, 7 * k, 'teamDark');
    s.box(tubX + tubL / 2 - 0.8 * k, 0, 1.6 * k, tubW, 10 * k, 7 * k, 'teamDark');
    s.box(tubX, tubW / 2 - 0.8 * k, tubL - 3.2 * k, 1.6 * k, 10 * k, 7 * k, 'teamDark');
    s.box(tubX, -tubW / 2 + 0.8 * k, tubL - 3.2 * k, 1.6 * k, 10 * k, 7 * k, 'teamDark');
    s.box(tubX, tubW / 2, tubL, 0.4 * k, 13 * k, 1.5 * k, C.hazard);
    s.box(tubX, -tubW / 2, tubL, 0.4 * k, 13 * k, 1.5 * k, C.hazard);
    s.gem(tubX - 2 * k, 13.5 * k, -2 * k, 6 * k, C.gold, [1.2, 0.84, 1.4]);
    s.gem(tubX - 3 * k, 14 * k, 4.8 * k, 4.6 * k, C.goldLight, [1.3, 0.9, 1.1], 0.5);
    s.gem(tubX + 4 * k, 13.3 * k, 3 * k, 4.6 * k, C.goldDark, [1.2, 0.7, 1.1]);
    s.rod(-L * 0.42, 8 * k, -W * 0.3, 0.8 * k, 7 * k, C.gunmetal, { pitch: Math.PI / 2, segments: 6 }); // stack
    // Defensive machine gun on the cab roof
    const pivot: Vec3 = [L * 0.28, 16 * k, W * 0.22];
    const t = new Shape();
    t.cyl(0, 0, 0.6 * k, 0.8 * k, 0, 0.8 * k, C.gunmetal, 6);
    t.box(0.4 * k, 0, 2.6 * k, 1.2 * k, 0.6 * k, 1 * k, C.gunmetal);
    const barrel = new Shape();
    barrel.rod(1.6 * k, 1.1 * k, 0, 0.35 * k, 4.4 * k, C.gunmetal, { segments: 5 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.5 * k })],
        muzzles: turretMuzzles(pivot, [[6 * k, 1.1 * k, 0]]),
        emitters: [exhaustAt(-L * 0.42, 15 * k, -W * 0.3)],
    };
}

function mcv(w: number): ModelDef {
    const L = w * 0.97, W = w * 0.78, k = w / 45;
    const s = new Shape();
    wheels(s, [-L * 0.37, -L * 0.15, L * 0.1, L * 0.34], W, 3.6 * k, 3.4 * k);
    s.box(0, 0, L * 0.92, W * 0.6, 2.5 * k, 3 * k, C.gunmetal);
    s.box(0, 0, L * 0.9, W * 0.74, 5 * k, 4 * k, 'team');
    for (const side of [-1, 1]) s.box(0, side * W * 0.37, L * 0.88, 0.6 * k, 8 * k, 1 * k, 'teamDark');
    // Cab
    s.box(L * 0.36, 0, 9 * k, W * 0.7, 9 * k, 6 * k, 'teamDark');
    s.obox(L * 0.36 + 4.5 * k, 13 * k, 0, 1.2 * k, 4.8 * k, W * 0.61, C.glass, 0.37);
    s.box(L * 0.36 + 4.8 * k, 0, 2 * k, 1.8 * k, 10 * k, 5.3 * k, C.gunmetal);
    // Utility hull
    s.box(-L * 0.12, 0, L * 0.5, W * 0.72, 9 * k, 6 * k, C.concrete);
    s.box(-L * 0.12, 0, L * 0.52, W * 0.74, 13 * k, 1.2 * k, 'team');
    // Folded yellow crane: turntable, boom laid along the hull, hook block
    s.cyl(-L * 0.32, 0, 4 * k, 4.4 * k, 14.2 * k, 2 * k, C.steelDark, 10);
    s.box(-L * 0.32, 0, 7 * k, 6 * k, 16.2 * k, 3 * k, C.hazard);
    s.box(-L * 0.05, 0, L * 0.62, 5 * k, 16.5 * k, 3.3 * k, C.hazard);
    s.box(-L * 0.05, 0, L * 0.59, 1.3 * k, 19.8 * k, 0.12 * k, C.goldLight);
    for (const x of [-9, 4]) s.box(x * k, 0, 2 * k, 5.3 * k, 16.4 * k, 3.6 * k, C.gunmetal);
    for (const side of [-1, 1]) {
        s.box(-L * 0.12, side * 9 * k, L * 0.5, 5 * k, 15 * k, 0.7 * k, 'team');
    }
    s.box(L * 0.26, 0, 3 * k, 4 * k, 13 * k, 4.5 * k, C.gunmetal);
    // Hazard-striped outriggers at the corners
    for (const x of [-L * 0.46, L * 0.22]) {
        for (const side of [-1, 1]) {
            s.box(x, side * W * 0.44, 4 * k, 3 * k, 2 * k, 4 * k, C.hazard);
            s.box(x, side * W * 0.44, 4.2 * k, 3.2 * k, 3.4 * k, 0.8 * k, C.black);
            s.box(x, side * W * 0.44, 3 * k, 2.4 * k, 0.4 * k, 1.6 * k, C.steelDark);
        }
    }
    return { parts: [part(s)], emitters: [exhaustAt(L * 0.25, 14 * k, W * 0.3)] };
}

function inductionRig(w: number): ModelDef {
    const L = w * 0.97, W = w * 0.8, k = w / 40;
    const s = new Shape();
    wheels(s, [-L * 0.34, -L * 0.04, L * 0.3], W, 3.4 * k, 3.4 * k);
    s.box(0, 0, L * 0.9, W * 0.62, 2.5 * k, 3 * k, C.gunmetal);
    s.box(0, 0, L * 0.88, W * 0.7, 5 * k, 4 * k, C.steel);
    s.box(L * 0.34, 0, 8 * k, W * 0.66, 9 * k, 4.5 * k, 'team');
    s.obox(L * 0.34 + 4 * k, 12.1 * k, 0, 1.1 * k, 3.7 * k, W * 0.54, C.glass, 0.4);
    for (const side of [-1, 1]) s.box(-4 * k, side * W * 0.33, 25 * k, 2.8 * k, 8.5 * k, 1.4 * k, 'teamDark');
    // Stowed ochre mast, offset to clear the coil drums.
    for (const z of [-8, -1]) s.rod(-L * 0.46, 10 * k, z * k, 1.2 * k, L * 0.68, C.goldDark, { segments: 6, pitch: 0.12, endRadius: 0.8 * k });
    for (let i = 0; i < 4; i++) {
        s.obox((-14 + i * 6) * k, (10.45 + i * 0.72) * k, -4.5 * k, 9.5 * k, 1.1 * k, 1.3 * k, C.gold, 0.08, i % 2 ? 0.86 : -0.86);
    }
    s.box(-L * 0.46, -4.5 * k, 3 * k, 9 * k, 8 * k, 4.5 * k, C.steelDark);
    s.rod(-L * 0.49, 10 * k, -4.5 * k, 4.5 * k, 6.5 * k, C.steel, { segments: 8, endRadius: 0.45 * k, yaw: Math.PI });
    s.rod(-L * 0.55, 10 * k, -4.5 * k, 3.6 * k, 1.2 * k, C.steelDark, { segments: 8, endRadius: 2.8 * k, yaw: Math.PI });
    // Induction coil drums
    const glow = new Shape();
    for (const x of [-L * 0.26, 0]) {
        const z = W * 0.18;
        s.cyl(x, z, 4.3 * k, 4.3 * k, 9 * k, 1.3 * k, C.steelDark, 8);
        glow.cyl(x, z, 3.8 * k, 3.8 * k, 10.3 * k, 4 * k, C.amber, 8);
        s.cyl(x, z, 2.1 * k, 2.4 * k, 14.3 * k, 0.7 * k, C.steelDark, 8);
    }
    s.rod(-L * 0.3, 7 * k, -W * 0.3, 0.7 * k, L * 0.5, C.goldDark, { segments: 6 }); // pipe
    return { parts: [part(s), part(glow, 'body', 'glow')], emitters: [exhaustAt(L * 0.2, 9.5 * k, -W * 0.3)] };
}

function demoTruck(w: number): ModelDef {
    const L = w * 0.97, W = w * 0.72, k = w / 30;
    const s = new Shape();
    wheels(s, [-L * 0.32, -L * 0.1, L * 0.3], W, 2.8 * k, 2.6 * k);
    s.box(0, 0, L * 0.9, W * 0.75, 2.6 * k, 2.5 * k, C.gunmetal);
    s.box(L * 0.3, 0, 8 * k, W * 0.75, 5 * k, 7 * k, 'team');
    s.obox(L * 0.3 + 4 * k, 10.1 * k, 0, 1.1 * k, 4.4 * k, W * 0.65, C.glass, 0.35);
    s.box(L * 0.3 + 4.4 * k, 0, 0.5 * k, W * 0.6, 5 * k, 2.4 * k, C.gunmetal); // grille
    s.box(-L * 0.15, 0, L * 0.55, W * 0.78, 5 * k, 1 * k, 'teamDark');
    for (const side of [-1, 1]) s.box(-L * 0.15, side * W * 0.38, L * 0.55, 0.4 * k, 6 * k, 2 * k, 'teamDark'); // bed rails
    for (const [x, z, paint] of [[-9, -3.2, C.red], [-9, 3.2, C.hazard], [-3.5, -3.2, C.hazard], [-3.5, 3.2, C.red]] as const) {
        s.cyl(x * k, z * k, 2.6 * k, 2.6 * k, 6 * k, 6.4 * k, paint, 8);
        s.cyl(x * k, z * k, 2.75 * k, 2.75 * k, 8.4 * k, 1 * k, C.black, 8);
        s.cyl(x * k, z * k, 2.75 * k, 2.75 * k, 11.2 * k, 0.7 * k, C.black, 8);
    }
    // Diagonal tie-down across the load. Visible even with the beacon off.
    s.box(-6.25 * k, 0, 2.4 * k, 14.8 * k, 12.4 * k, 0.45 * k, C.gunmetal, 0.35);
    for (const z of [-5, 0, 5]) {
        s.box((-6.25 - z * 0.36) * k, z * k, 2.6 * k, 2.3 * k, 12.85 * k, 0.15 * k, C.hazard, 0.35);
    }
    // Hazard placards
    for (const side of [-1, 1]) s.box(-L * 0.15, side * W * 0.39, 13 * k, 1.2 * k, 6.5 * k, 2.6 * k, C.hazard);
    const lights = new Shape();
    for (const side of [-1, 1]) lights.gem(L * 0.3, 12.5 * k, side * 2.4 * k, 1.55 * k, C.energyRed, [1, 0.8, 1]);
    return {
        parts: [part(s), part(lights, 'body', 'glow', undefined, undefined, { blink: 16 })],
        emitters: [exhaustAt(L * 0.15, 10 * k, W * 0.4)],
    };
}

function heli(w: number): ModelDef {
    const k = w / 20;
    const s = new Shape();
    s.sphere(1.5 * k, 4.9 * k, 0, 4.5 * k, 'team', [1.65, 0.78, 0.82], 8);
    // Stepped glass above the nose, with a dark frame between the seats.
    s.sphere(7 * k, 5.6 * k, 0, 2.45 * k, C.glass, [1.13, 0.75, 0.92], 6);
    s.obox(5.85 * k, 6.8 * k, 0, 0.7 * k, 3 * k, 4.5 * k, C.gunmetal, 0.3);
    s.sphere(4.3 * k, 7.4 * k, 0, 2.3 * k, C.glass, [1, 0.77, 1], 8);
    s.rod(-3 * k, 5.6 * k, 0, 1.65 * k, 11 * k, 'teamDark', { yaw: Math.PI, pitch: 0.08, endRadius: 0.85 * k, segments: 6 });
    s.taper(-13.5 * k, 0, 2.6 * k, 0.6 * k, 1.6 * k, 0.5 * k, 5.6 * k, 4.5 * k, 'teamDark', -1 * k);
    s.box(-12 * k, 0, 1.8 * k, 7 * k, 6.5 * k, 0.55 * k, 'team');
    s.box(-13.4 * k, 0.55 * k, 0.9 * k, 1.1 * k, 7.15 * k, 0.9 * k, C.steelDark);
    // Nose gun
    s.gem(6.5 * k, 2.7 * k, 0, 1.25 * k, C.gunmetal);
    s.rod(6.5 * k, 2.2 * k, 0, 0.3 * k, 3.2 * k, C.gunmetal, { segments: 5 });
    const pods: Vec3[] = [];
    for (const side of [-1, 1]) {
        s.box(0.5 * k, side * 3.6 * k, 11 * k, 0.85 * k, 0, 0.8 * k, C.gunmetal); // skids
        for (const x of [-2, 2.5]) {
            s.obox(x * k, 1.9 * k, side * 2.85 * k, 3.8 * k, 0.65 * k, 0.75 * k, C.gunmetal, -1.12, side * Math.PI / 2);
        }
        s.box(0.5 * k, side * 5 * k, 3.6 * k, 5.5 * k, 4.4 * k, 0.8 * k, 'team');
        s.rod(-1.5 * k, 3.4 * k, side * 7 * k, 1.35 * k, 5 * k, C.steel, { segments: 6 });
        s.rod(3.5 * k, 3.4 * k, side * 7 * k, 1.35 * k, 0.3 * k, C.black, { segments: 6 });
        pods.push([3.8 * k, 3.4 * k, side * 7 * k]);
    }
    s.cyl(1.5 * k, 0, 0.75 * k, 1.3 * k, 8 * k, 2.6 * k, C.gunmetal, 6);
    const rotor = new Shape();
    for (const side of [-1, 1]) {
        rotor.box(side * 6 * k, 0, 11 * k, 1.45 * k, 0, 0.3 * k, C.black);
        rotor.box(0, side * 6 * k, 1.45 * k, 11 * k, 0, 0.3 * k, C.black);
        rotor.box(side * 12.9 * k, 0, 2.8 * k, 1.45 * k, 0, 0.3 * k, C.hazard);
        rotor.box(0, side * 12.9 * k, 1.45 * k, 2.8 * k, 0, 0.3 * k, C.hazard);
    }
    rotor.cyl(0, 0, 1.4 * k, 1.6 * k, -0.2 * k, 0.8 * k, C.steelDark, 6);
    const tail = new Shape();
    tail.box(0, 0, 0.6 * k, 0.2 * k, -2.6 * k, 5.2 * k, C.black);
    tail.box(0, 0, 5.2 * k, 0.2 * k, -0.3 * k, 0.6 * k, C.black);
    return {
        parts: [
            part(s),
            part(rotor, 'spin', 'lit', [1.5 * k, 10.6 * k, 0], 0.85),
            part(tail, 'spin', 'lit', [-13.4 * k, 7.6 * k, 1.1 * k], 1.1, { spinAxis: 'z' }),
        ],
        muzzles: pods.map(pos => ({ pos, frame: 'body' as const })),
    };
}

function harrier(w: number): ModelDef {
    const k = w / 25;
    const s = new Shape();
    s.rod(-10 * k, 3.5 * k, 0, 1.9 * k, 19 * k, C.steel, { endRadius: 1.6 * k, segments: 8 });
    s.rod(9 * k, 3.5 * k, 0, 1.6 * k, 4.5 * k, C.steelDark, { endRadius: 0.2 * k, segments: 8 });
    s.sphere(5 * k, 5 * k, 0, 1.5 * k, C.gunmetal, [2.2, 0.9, 0.9], 6);
    s.box(-2.5 * k, 0, 10 * k, 1.8 * k, 4.9 * k, 0.7 * k, 'team'); // spine stripe
    const missiles = new Shape();
    const muzzles: Muzzle[] = [];
    for (const side of [-1, 1]) {
        const z = side * k;
        s.profile('xz', [[-6 * k, z], [5 * k, z], [-3 * k, 9 * z], [-6.4 * k, 9 * z]], 3 * k, 0.75 * k, C.steel);
        s.profile('xz', [[-6.4 * k, 9 * z], [-3 * k, 9 * z], [-5.5 * k, 12 * z], [-7 * k, 12 * z]], 3 * k, 0.75 * k, 'team');
        s.profile('xz', [[-11 * k, z], [-7 * k, z], [-10.8 * k, 5.5 * z], [-12.5 * k, 5.5 * z]], 3.8 * k, 0.55 * k, 'teamDark');
        s.rod(-5 * k, 3.5 * k, 2.15 * z, 0.9 * k, 8.5 * k, C.steelDark, { segments: 6, endRadius: 1.45 * k });
        s.box(3.65 * k, 2.15 * z, 0.45 * k, 2.2 * k, 2.4 * k, 2.2 * k, C.black);
        s.box(-2.6 * k, side * 6.5 * k, 2.8 * k, 0.7 * k, 2 * k, 1 * k, C.gunmetal); // pylon
        missiles.rod(-3.5 * k, 1.8 * k, side * 6.5 * k, 0.55 * k, 5.5 * k, C.white, { segments: 4 });
        missiles.rod(2 * k, 1.8 * k, side * 6.5 * k, 0.55 * k, 1.2 * k, C.red, { segments: 4, endRadius: 0.1 * k });
        muzzles.push({ pos: [3.2 * k, 1.8 * k, side * 6.5 * k], frame: 'body', ammoSlot: 0 });
    }
    s.taper(-9.5 * k, 0, 4.5 * k, 0.6 * k, 2.2 * k, 0.4 * k, 4.6 * k, 4.4 * k, 'team', -1.6 * k);
    const exhaust = new Shape();
    exhaust.gem(-10.6 * k, 3.5 * k, 0, 1.3 * k, C.exhaust, [1.3, 0.9, 0.9]);
    // One ammo point (RULES harrier.ammo): both underwing missiles belong to slot 0
    return {
        parts: [part(s), part(exhaust, 'body', 'glow'), part(missiles, 'body', 'lit', undefined, undefined, { ammoSlot: 0 })],
        muzzles,
        ammoSlots: 1,
    };
}

// ---------------------------------------------------------------------------------------------
// Buildings (axis aligned; footprint w along X, h along Z, north is -Z)
// ---------------------------------------------------------------------------------------------

function conyard(w: number, h: number): ModelDef {
    const s = new Shape();
    slab(s, w, h, C.concreteDark);
    s.box(-8, 6, 52, 46, 2, 20, C.concrete);
    s.box(-8, 6, 52.6, 46.6, 15, 3, 'team');
    s.taper(-8, 6, 52, 46, 44, 38, 22, 3, C.concreteDark);
    s.box(-8, 6, 34, 28, 25, 0.5, 'teamDark');
    s.box(-8, 29.4, 18, 0.6, 2, 12, C.gunmetal);
    s.box(26, 24, 22, 24, 2, 11, C.steel);
    s.box(26, 24, 22.6, 24.6, 13, 1.5, 'teamDark');
    s.cyl(-22, -6, 2.6, 2.6, 25, 4, C.gunmetal, 8);
    s.cyl(-14, -6, 2.6, 2.6, 25, 4, C.gunmetal, 8);
    // Crane
    s.box(28, -26, 7, 7, 2, 31, C.hazard);
    s.box(12, -26, 42, 4, 30, 3, C.hazard);
    s.box(35, -26, 7, 6, 27, 5, C.gunmetal);
    s.rod(-6, 30, -26, 0.3, 13, C.gunmetal, { pitch: -Math.PI / 2, segments: 4 });
    s.box(-6, -26, 2.2, 2.2, 15, 2.2, C.gunmetal);
    return { parts: [part(s)], emitters: [{ pos: [-22, 29, -6], kind: 'smoke' }] };
}

function powerPlant(w: number, h: number): ModelDef {
    const s = new Shape();
    slab(s, w, h);
    s.box(0, 0, 44, 44, 2, 8, C.concrete);
    s.box(0, 0, 44.6, 44.6, 7, 2, 'team');
    s.box(0, 0, 40, 40, 10, 0.3, 'teamDark');
    const towers: [number, number][] = [[-12, -10], [12, -10], [0, 12]];
    for (const [x, z] of towers) {
        s.cyl(x, z, 6.6, 9.2, 2, 22, C.concrete, 14);
        s.cyl(x, z, 7.4, 6.6, 24, 14, C.concrete, 14);
        s.cyl(x, z, 7.6, 7.6, 33, 2.2, 'team', 14);
        s.cyl(x, z, 6.3, 6.3, 37.9, 0.2, C.gunmetal, 14);
    }
    // Pipes linking the towers to the core
    for (const [x, z] of towers) {
        const dx = 0 - x, dz = -2 - z;
        const len = Math.hypot(dx, dz) - 9;
        const yaw = Math.atan2(dz, dx);
        const sx = x + Math.cos(yaw) * 7.5, sz = z + Math.sin(yaw) * 7.5;
        s.rod(sx, 13, sz, 1.3, len, C.steelDark, { yaw, segments: 8 });
    }
    s.cyl(0, -2, 4.2, 4.2, 10, 1, C.steelDark, 8);
    const glow = new Shape();
    glow.cyl(0, -2, 3, 3, 11, 8, C.energyGreen, 8);
    return {
        parts: [part(s), part(glow, 'body', 'glow')],
        emitters: towers.map(([x, z]) => ({ pos: [x, 38, z] as const, kind: 'steam' as const })),
    };
}

function refinery(w: number, h: number): ModelDef {
    const s = new Shape();
    slab(s, w, h);
    s.box(-20, -6, 50, 44, 2, 18, C.concrete);
    s.box(-20, -6, 50.6, 44.6, 14, 2.5, 'team');
    s.taper(-20, -6, 50, 44, 44, 38, 20, 2, 'teamDark');
    for (const z of [-20, 6]) {
        s.cyl(28, z, 10, 10, 2, 30, C.steel, 16);
        s.cyl(28, z, 10.4, 10.4, 10, 2, 'team', 16);
        s.cyl(28, z, 10.4, 10.4, 24, 2, 'team', 16);
        s.dome(28, z, 32, 10, C.steelDark, 0.5, 16);
        s.rod(5, 8, z, 1.6, 13, C.steelDark, { segments: 8 });
    }
    // Exhaust stack
    s.cyl(-38, -22, 1.8, 2.4, 20, 14, C.steelDark, 8);
    s.cyl(-38, -22, 2.2, 2.2, 31, 1.2, 'team', 8);
    // Conveyor down to the harvester dock on the south side
    s.box(-6, 26, 9, 22, 2, 5, C.gunmetal);
    s.box(-6, 26, 7, 22, 7, 0.4, C.track);
    s.cyl(-6, 32.5, 7, 3, 4, 9, C.steelDark, 10);
    s.box(-6, 38.6, 40, 1, 2, 0.3, C.hazard);
    const glow = new Shape();
    glow.box(-20, -6, 24, 5, 22, 0.4, C.gold);
    glow.box(-20, -16, 24, 5, 22, 0.4, C.gold);
    // Amber ore windows running up the silos
    for (const z of [-20, 6]) {
        glow.box(28, z + 10.05, 2.4, 0.4, 13, 10, C.amber);
        glow.box(17.95, z, 0.4, 2.4, 13, 10, C.amber);
    }
    return {
        parts: [part(s), part(glow, 'body', 'glow')],
        emitters: [{ pos: [-38, 34, -22], kind: 'smoke' }],
    };
}

function barracks(w: number, h: number): ModelDef {
    const s = new Shape();
    s.box(0, -20, w - 2, h / 2 - 2, 0, 1.5, C.dirt);
    s.box(0, 19, w - 2, h / 2, 0, 2, C.concreteDark);
    s.taper(0, 12, 40, 34, 32, 26, 2, 15, C.olive);
    s.taper(0, 12, 32, 26, 26, 20, 17, 1.2, 'teamDark');
    s.box(0, 12, 22, 5, 18.2, 0.4, 'team');
    s.box(0, 12, 4, 4, 18.6, 0.2, C.white, Math.PI / 4); // roof star
    s.box(0, 28.6, 10, 0.8, 2, 8, C.gunmetal);
    for (const x of [-15, 15]) s.taper(x, -22, 14, 12, 14, 0.2, 1.5, 8, C.sand);
    for (const x of [-4, 2]) s.rod(x, 1.5, -30, 0.8, 10, C.dirt, { yaw: Math.PI / 2, segments: 6 });
    s.rod(24, 2, -10, 0.4, 22, C.steel, { pitch: Math.PI / 2, segments: 5 });
    s.box(27, -10, 6, 0.4, 19, 4, 'team');
    return { parts: [part(s)] };
}

function factory(w: number, h: number): ModelDef {
    const s = new Shape();
    slab(s, w, h);
    s.box(0, 36, 40, 24, 2, 0.4, C.tarmac);
    for (const x of [-14, 14]) s.box(x, 36, 2, 22, 2.4, 0.15, C.hazard);
    s.box(0, -22, 84, 26, 2, 30, C.concrete);
    s.box(0, -22, 84.6, 26.6, 24, 3, 'team');
    s.box(0, -22, 78, 20, 32, 0.3, 'teamDark');
    for (const x of [-32, 32]) {
        s.box(x, 6, 20, 32, 2, 24, C.concrete);
        s.box(x, 6, 20.6, 32.6, 19, 2.5, 'team');
        s.box(x, 6, 16, 28, 26, 0.3, 'teamDark');
        // Exhaust stacks
        s.cyl(x, 14, 2, 2.6, 26, 7, C.gunmetal, 8);
        s.cyl(x, 14, 2.3, 2.3, 30.5, 1, C.hazard, 8);
    }
    // Dark garage bay with roll-up door slats
    s.box(0, -8.6, 36, 0.8, 2, 22, C.black);
    for (let i = 0; i < 5; i++) s.box(0, -8.1, 36, 0.3, 14 + i * 2, 0.6, C.steelDark);
    // Gantry crane beam across the bay mouth
    s.box(0, 18, 44, 2, 21, 2, C.hazard);
    s.box(4, 18, 4, 3, 17.5, 3.5, C.gunmetal);
    s.cyl(0, -22, 7.5, 7.5, 32, 1.2, 'team', 10);
    s.cyl(0, -22, 3, 3, 33.2, 0.6, C.gunmetal, 8);
    return {
        parts: [part(s)],
        emitters: [{ pos: [-32, 33, 14], kind: 'smoke' }, { pos: [32, 33, 14], kind: 'smoke' }],
    };
}

function techCenter(w: number, h: number): ModelDef {
    const s = new Shape();
    slab(s, w, h, C.concreteDark);
    // Angular steel main block
    s.taper(-6, 6, 52, 44, 42, 36, 2, 16, C.steel);
    s.box(-6, 6, 52.6, 44.6, 10, 2, 'team');
    s.box(-6, 6, 40, 34, 18, 0.6, C.steelDark);
    for (const x of [-28, 16]) s.taper(x, 26, 6, 6, 4, 4, 2, 14, C.steelDark); // buttresses
    // Lab tower with cyan glass
    s.cyl(22, -18, 8, 8.6, 2, 9, C.steelDark, 12);
    s.cyl(22, -18, 7, 7, 24, 3, C.steel, 12);
    s.dome(22, -18, 27, 5, C.steelDark, 0.4, 10);
    // Antennas
    s.rod(-24, 18, -8, 0.35, 12, C.steel, { pitch: Math.PI / 2, segments: 4 });
    s.rod(-18, 18, -10, 0.3, 9, C.steel, { pitch: Math.PI / 2, segments: 4 });
    const glow = new Shape();
    glow.cyl(22, -18, 6.4, 6.4, 11, 13, C.energyBlue, 12);
    for (const y of [5, 12.5]) glow.box(-6, 27.2, 36, 0.6, y, 2, C.energyBlue);
    glow.box(-31.2, 6, 0.6, 26, 6, 2, C.energyBlue);
    const beacon = new Shape();
    beacon.sphere(-24, 30.2, -8, 0.8, C.energyRed, [1, 1, 1], 6);
    const dish = new Shape();
    dish.rod(0, 0, 0, 0.6, 5, C.steel, { pitch: Math.PI / 2, segments: 5 });
    dish.cyl(1.5, 0, 5, 0.8, 4, 2.5, C.white, 10);
    return {
        parts: [
            part(s),
            part(glow, 'body', 'glow'),
            part(beacon, 'body', 'glow', undefined, undefined, { blink: 40 }),
            part(dish, 'spin', 'lit', [-2, 18.6, 6], 0.03),
        ],
    };
}

function airforceCommand(w: number, h: number): ModelDef {
    const s = new Shape();
    s.box(0, 0, w - 2, h - 2, 0, AIRBASE_PAD_HEIGHT, C.tarmac);
    s.box(0, -(h / 2 - 1.5), w - 2, 1, AIRBASE_PAD_HEIGHT, 0.2, 'team');
    s.box(0, h / 2 - 1.5, w - 2, 1, AIRBASE_PAD_HEIGHT, 0.2, 'team');
    for (const slot of AIRBASE_SLOT_OFFSETS) {
        s.box(slot.x, slot.y, 18, 16, AIRBASE_PAD_HEIGHT, 0.15, 'teamDark');
        s.box(slot.x, slot.y, 16, 14, AIRBASE_PAD_HEIGHT, 0.2, C.tarmacLight);
        s.box(slot.x, slot.y, 1, 10, AIRBASE_PAD_HEIGHT + 0.15, 0.1, C.hazard);
    }
    for (let x = -42; x <= 20; x += 10) s.box(x, 26, 6, 1, AIRBASE_PAD_HEIGHT, 0.15, C.white);
    // Low hangar along the east edge
    s.box(44.5, -14, 9, 44, AIRBASE_PAD_HEIGHT, 7, C.concrete);
    s.taper(44.5, -14, 9, 44, 4, 44, AIRBASE_PAD_HEIGHT + 7, 3, 'teamDark');
    s.box(40, -14, 0.3, 30, AIRBASE_PAD_HEIGHT, 6, C.black);
    // Keep the tower on the hangar line, clear of the rightmost parked jet and its health bar.
    const towerX = 44.5;
    s.box(towerX, 27, 8, 14, AIRBASE_PAD_HEIGHT, 26, C.concrete);
    s.box(towerX, 27, 8.6, 14.6, AIRBASE_PAD_HEIGHT + 20, 2, 'team');
    s.taper(towerX, 27, 9, 15, 9.5, 17, AIRBASE_PAD_HEIGHT + 26, 5, C.glass);
    s.box(towerX, 27, 10, 18, AIRBASE_PAD_HEIGHT + 31, 1.4, 'teamDark');
    s.rod(48, AIRBASE_PAD_HEIGHT + 32.4, 33, 0.3, 4, C.steel, { pitch: Math.PI / 2, segments: 4 });
    const beacon = new Shape();
    beacon.sphere(48, AIRBASE_PAD_HEIGHT + 36.8, 33, 0.9, C.energyRed, [1, 1, 1], 6);
    const radar = new Shape();
    radar.rod(0, 0, 0, 0.5, 3, C.steel, { pitch: Math.PI / 2, segments: 5 });
    radar.box(0, 0, 1.4, 10, 2.5, 3, C.steel);
    return {
        parts: [
            part(s),
            part(radar, 'spin', 'lit', [towerX, AIRBASE_PAD_HEIGHT + 32.4, 27], 0.06),
            part(beacon, 'body', 'glow', undefined, undefined, { blink: 30 }),
        ]
    };
}

function serviceDepot(w: number, h: number): ModelDef {
    const s = new Shape();
    s.box(0, 0, w - 2, 42, 0, 3, C.concreteDark);
    s.box(0, 0, 42, h - 2, 0, 3, C.concreteDark);
    s.box(0, -(h / 2 - 4), 42, 3, 3, 0.2, C.hazard);
    s.box(0, h / 2 - 4, 42, 3, 3, 0.2, C.hazard);
    s.box(-(w / 2 - 4), 0, 3, 42, 3, 0.2, C.hazard);
    s.box(w / 2 - 4, 0, 3, 42, 3, 0.2, C.hazard);
    s.box(0, 0, w - 12, 5, 3, 0.15, 'teamDark');
    s.box(0, 0, 5, h - 12, 3, 0.15, 'teamDark');
    s.box(0, 0, 36, 36, 3, 0.18, 'team');
    s.box(0, 0, 34, 34, 3, 0.25, C.gunmetal);
    // Orange lifting arms at the corners
    for (const [x, z] of [[-24, -24], [24, -24], [-24, 24], [24, 24]]) {
        const yaw = Math.atan2(-z, -x);
        s.cyl(x, z, 3.5, 4.5, 3, 6, C.steel, 8);
        s.rod(x, 8, z, 1.3, 11, C.orange, { pitch: 0.6, yaw, segments: 6 });
    }
    // Overhead gantry crane spanning the pad
    for (const x of [-20, 20]) {
        for (const z of [-17, 17]) {
            s.box(x, z, 2.4, 2.4, 3, 17, C.steelDark);
            s.box(x, z, 2.6, 2.6, 6, 1.2, C.hazard);
        }
        s.box(x, 0, 2.4, 36.4, 19, 2.4, C.steelDark);
    }
    s.box(4, 0, 42.4, 3, 18.5, 3.4, C.hazard); // bridge
    s.box(4, 0, 4, 4.4, 15, 3.5, C.orange);    // hoist
    s.rod(4, 9, 0, 0.25, 6, C.black, { pitch: Math.PI / 2, segments: 4 });
    s.box(4, 0, 2, 1, 8, 1.2, C.orange);
    const glow = new Shape();
    glow.cyl(0, 0, 9, 9, 3.2, 0.2, C.energyGreen, 16);
    const wrench = new Shape();
    wrench.box(0, 0, 1.6, 1.6, 0, 4, C.energyGreen);
    wrench.box(0, 0, 6, 1.6, 4, 1.6, C.energyGreen);
    wrench.box(-2.2, 0, 1.6, 1.6, 5.6, 2.2, C.energyGreen);
    wrench.box(2.2, 0, 1.6, 1.6, 5.6, 2.2, C.energyGreen);
    return {
        parts: [
            part(s),
            part(glow, 'body', 'glow'),
            part(wrench, 'spin', 'glow', [-6, 4, -8], 0.04),
        ]
    };
}

function gunTurret(): ModelDef {
    const s = new Shape();
    s.cyl(0, 0, 14, 17, 0, 8, C.concrete, 8);
    s.cyl(0, 0, 14.3, 14.3, 5.5, 1.6, C.hazard, 8);
    const pivot: Vec3 = [0, 8, 0];
    const t = new Shape();
    t.cyl(0, 0, 8, 9, 0, 1.2, C.steelDark, 8);
    t.taper(-0.5, 0, 15, 13, 10, 9, 1.2, 4.6, 'team', -0.8);
    t.box(-7, 0, 3, 9, 1.5, 3.4, 'teamDark'); // rear bustle
    t.box(6.6, 0, 2.6, 5, 1.8, 3.4, C.gunmetal); // mantlet
    t.cyl(-2.5, 2.5, 1.4, 1.4, 5.8, 0.8, C.gunmetal, 6); // hatch
    const barrel = new Shape();
    barrel.rod(7.5, 3.4, 0, 1.7, 3, C.gunmetal, { segments: 8, endRadius: 1.4 });
    barrel.rod(7.5, 3.4, 0, 1.4, 9, C.gunmetal, { segments: 8 });
    barrel.rod(16.2, 3.4, 0, 2, 2.2, C.black, { segments: 8 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.6 }), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 2.6 })],
        muzzles: turretMuzzles(pivot, [[18.4, 3.4, 0]]),
    };
}

function samSite(): ModelDef {
    const s = new Shape();
    s.box(0, 0, 36, 8, 0, 3, C.concreteDark, Math.PI / 4);
    s.box(0, 0, 36, 8, 0, 3, C.concreteDark, -Math.PI / 4);
    s.cyl(0, 0, 9, 10, 0, 3.2, C.concrete, 10);
    s.box(9, 9, 2, 2, 3, 2, C.gunmetal, Math.PI / 4); // control box
    const status = new Shape();
    status.box(10, 10, 1, 1, 5, 0.8, C.energyBlue, Math.PI / 4);
    const pivot: Vec3 = [0, 3.2, 0];
    const t = new Shape();
    t.cyl(0, 0, 4.5, 5.5, 0, 2.4, C.steel, 8);
    // Four near-upright launch tubes, two each side of the central radar
    const pitch = 1.1, len = 10.5;
    const missiles: Shape[] = [];
    const tips: Vec3[] = [];
    for (const z of [-7.2, -4.4, 4.4, 7.2]) {
        t.box(-3.5, z, 3, 1.2, 1.5, 2.5, C.steelDark);
        t.rod(-4, 2, z, 1.25, len, 'teamDark', { pitch, segments: 6 });
        const ex = -4 + Math.cos(pitch) * len, ey = 2 + Math.sin(pitch) * len;
        const m = new Shape();
        m.rod(ex - Math.cos(pitch) * 0.6, ey - Math.sin(pitch) * 0.6, z, 1.05, 2.6, C.red, { pitch, segments: 6, endRadius: 0.15 });
        missiles.push(m);
        tips.push([ex + Math.cos(pitch) * 2, ey + Math.sin(pitch) * 2, z]);
    }
    const radar = new Shape();
    radar.cyl(0, 0, 0.6, 0.8, 0, 7, C.steel, 6);
    radar.box(0.6, 0, 1, 7, 6.5, 4.5, C.white);
    radar.rod(0.6, 8.75, 0, 0.3, 2.4, C.gunmetal, { segments: 4 });
    return {
        parts: [
            part(s),
            part(status, 'body', 'glow', undefined, undefined, { blink: 50 }),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.3 }),
            ...missiles.map((m, i) => part(m, 'turret', 'lit', pivot, undefined, { ammoSlot: i })),
            part(radar, 'spin', 'lit', [0, 3.2, 0], 0.05),
        ],
        muzzles: tips.map((tip, i) => ({ pos: at(pivot, tip), frame: 'turret' as const, ammoSlot: i })),
        ammoSlots: 4,
    };
}

function pillbox(): ModelDef {
    const s = new Shape();
    s.cyl(0, 0, 16.5, 18, 0, 4, C.sand, 16);
    s.dome(0, 0, 3, 13, C.concrete, 0.75, 14);
    s.cyl(0, 0, 13.3, 13.3, 3, 2, 'team', 14);
    s.cyl(0, 0, 3, 3.4, 12, 1, C.gunmetal, 8);
    s.box(-1.5, 0, 4, 4.5, 13, 0.6, C.gunmetal, 0.3); // hatch lid
    // Ring of sandbags round the base
    for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 15.6;
        s.box(Math.cos(a) * r, Math.sin(a) * r, 2.6, 6.4, 4, 2, i % 2 ? C.sand : C.dirt, a);
    }
    const pivot: Vec3 = [0, 7, 0];
    const t = new Shape();
    t.box(11.4, 0, 2, 7, -1.2, 2.4, C.black);
    const barrel = new Shape();
    barrel.rod(9, 0, 0, 0.9, 4.5, C.gunmetal, { segments: 6 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.8 })],
        muzzles: turretMuzzles(pivot, [[13.5, 0, 0]]),
    };
}

function obelisk(): ModelDef {
    // Built toward the south of its footprint so the tall needle's on-screen lift stays over the
    // footprint (and therefore under the cursor when you click it)
    const z = 12;
    const s = new Shape();
    s.taper(0, z, 30, 34, 20, 24, 0, 9, C.obsidian);
    s.taper(0, z - 2, 11, 11, 3.5, 3.5, 9, 41, C.obsidian);
    s.box(0, z - 2, 11.4, 11.4, 13, 2, 'team');
    s.box(0, z - 2, 8.4, 8.4, 30, 1.2, 'team');
    const glow = new Shape();
    glow.gem(0, 53, z - 2, 3.6, C.energyRed, [1, 1.7, 1]);
    for (const side of [-1, 1]) {
        glow.box(side * 13.2, z, 0.4, 14, 3, 2, C.energyRed);
        glow.box(0, z + side * 15.2, 14, 0.4, 3, 2, C.energyRed);
    }
    return { parts: [part(s), part(glow, 'body', 'glow')], muzzles: [{ pos: [0, 56, z - 2], frame: 'body' }] };
}

function inductionRigDeployed(): ModelDef {
    const s = new Shape();
    for (const [x, z] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) {
        s.box(x, z, 9, 9, 0, 2, C.concreteDark);
        const dx = -x * 0.75, dz = -z * 0.75;
        const horizontal = Math.hypot(dx, dz);
        const length = Math.hypot(horizontal, 36);
        s.rod(x * 0.9, 2, z * 0.9, 1.1, length, C.hazard, { pitch: Math.atan2(36, horizontal), yaw: Math.atan2(dz, dx), segments: 6 });
    }
    for (const [y, half] of [[12, 12], [24, 8]]) {
        s.box(0, -half, half * 2, 1, y, 1, C.hazard);
        s.box(0, half, half * 2, 1, y, 1, C.hazard);
        s.box(-half, 0, 1, half * 2, y, 1, C.hazard);
        s.box(half, 0, 1, half * 2, y, 1, C.hazard);
    }
    s.cyl(0, 0, 2.6, 2.6, 0, 36, C.steel, 8);
    s.cyl(0, 0, 7, 7, 37, 2.4, 'team', 12);
    for (const y of [6, 16]) s.cyl(0, 0, 4.2, 4.2, y, 1, C.steelDark, 10);
    const glow = new Shape();
    glow.cyl(0, 0, 5, 5, 39.4, 1.4, C.amber, 12);
    glow.cyl(0, 0, 8, 8, 0, 0.5, C.amber, 16);
    for (const y of [7, 17]) glow.cyl(0, 0, 3.8, 3.8, y, 3, C.amber, 10);
    return { parts: [part(s), part(glow, 'body', 'glow')] };
}

// ---------------------------------------------------------------------------------------------
// Neutral world objects (authored at unit radius; instances scale them by entity radius)
// ---------------------------------------------------------------------------------------------

function ore(): ModelDef {
    const s = new Shape();
    s.gem(0, 3.4, 0, 5, C.gold, [1, 1.35, 1]);
    s.gem(-5, 2, -3, 3.2, C.goldDark, [1, 1.2, 1], 0.6);
    s.gem(5, 2, 2.5, 3.5, C.gold, [1, 1.1, 1], 1.1);
    s.gem(2, 1.6, -5.5, 2.6, C.goldLight, [1, 1.3, 1], 2);
    s.gem(-3, 1.4, 5, 2.4, C.goldDark, [1, 1.2, 1], 2.6);
    const glow = new Shape();
    glow.gem(0.6, 8.6, 0.4, 1.1, 0xfff4b8, [1, 1.6, 1]);
    return { parts: [part(s), part(glow, 'body', 'glow')] };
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
    // Infantry
    rifle: () => infantry({
        helmet: 0x89946e,
        torso: 'team',
        gear: s => {
            s.box(-2.6, 0, 2.8, 5, 6, 4.8, C.olive);
            s.box(-2.6, 0, 2.95, 4.9, 8.5, 0.9, C.dirt);
            s.box(2.5, 1.4, 6.5, 1.65, 8.5, 1.9, C.gunmetal);
            s.box(7, 1.4, 3.5, 1.15, 8.8, 1.2, C.steelDark);
        },
        muzzle: [8.75, 9.4, 1.4],
    }),
    rocket: () => infantry({
        helmet: C.olive,
        grips: [[4.8, 10.1, 3.4], [2, 10.1, 4]],
        gear: s => {
            s.rod(-5.3, 11.9, 4, 1.75, 12.6, C.olive, { segments: 6 });
            s.rod(-5.5, 11.9, 4, 2.1, 2, C.gunmetal, { segments: 6 });
            s.rod(5.5, 11.9, 4, 2, 2, C.sand, { segments: 6 });
        },
        ammo: s => s.rod(7.5, 11.9, 4, 1.5, 2.6, C.red, { segments: 6, endRadius: 0.2 }),
        muzzle: [10.1, 11.9, 4],
    }),
    engineer: () => infantry({
        helmet: C.hazard,
        legs: C.steelDark,
        grips: [[3.5, 8.3, -3.4], [2.4, 6.5, 4.6]],
        gear: s => {
            s.box(3, 0, 2.8, 5.9, 11.85, 0.65, C.hazard); // brim
            s.box(0.9, 0, 4.4, 1.25, 13.45, 1.3, C.white);
            s.box(2.4, 4.7, 6.6, 3.2, 2.4, 4.1, C.hazard);
            s.box(2.4, 4.7, 2.4, 3.3, 5.3, 1.4, C.gunmetal);
            s.obox(4, 9, -3.4, 1.3, 5, 1.2, C.steel, -0.5);
            s.box(5.2, -3.4, 1.9, 3.2, 10.4, 1.4, C.steel);
        },
    }),
    medic: () => infantry({
        grips: [[2.3, 7, -3.8], [3.7, 7.8, 3.4]],
        gear: s => {
            // A flat helmet crown keeps the medical marking visible from every heading.
            s.cyl(0.9, 0, 2.9, 3.3, 12, 2.25, C.white, 8);
            s.box(0.9, 0, 4.65, 1.45, 14.25, 0.13, C.red);
            s.box(0.9, 0, 1.45, 4.65, 14.25, 0.16, C.red);
            s.box(-3.3, 0, 3.2, 6.3, 5.9, 5.5, C.white);
            s.box(3.2, 3.7, 3.8, 3.2, 4.7, 3.1, C.white);
        },
        muzzle: [5.1, 7.6, 3.7],
    }),
    sniper: () => infantry({
        beret: 0x455b33,
        torso: C.olive,
        grips: [[5.7, 9.7, 1.6], [2.6, 9, 2.4]],
        gear: s => {
            s.taper(-3, 0, 6, 9.6, 3.9, 6.8, 3.4, 8.6, 0x647343, 1.6); // trailing camo mantle
            s.box(5.9, 2.1, 15, 1.35, 9.8, 1.3, C.black);
            s.box(4.4, 2.1, 5, 1.8, 11, 1.6, C.gunmetal);
            s.box(12.5, 2.1, 3, 1.8, 9.55, 1.8, C.steelDark);
        },
        muzzle: [14, 10.45, 2.1],
    }),
    flamer: () => infantry({
        helmet: C.gunmetal,
        head: C.black,
        gear: s => {
            for (const z of [-2.1, 2.1]) s.cyl(-3.6, z, 1.9, 1.8, 5.4, 7.6, C.fuel, 6);
            s.rod(0.8, 9, 1.4, 0.85, 6.7, C.gunmetal, { segments: 6, endRadius: 1.3 });
            s.box(3, 0, 2, 2.4, 10.1, 2.2, C.steelDark);
        },
        glow: s => {
            s.box(3.25, 0, 0.8, 3.4, 12.1, 0.8, C.exhaust);
            s.gem(7.7, 9, 1.4, 0.9, C.exhaust);
        },
        muzzle: [7.7, 9, 1.4],
    }),
    grenadier: () => infantry({
        helmet: C.olive,
        grips: [[3.6, 8, -1.6], [1.8, 10.8, 5.7]],
        gear: s => {
            for (let i = -1; i <= 1; i++) s.box(3, i * 2, 1.8, 1.7, 7.3 + i, 2.5, C.sand);
            s.gem(1.8, 12.1, 5.7, 2.35, C.olive);
            s.box(1.8, 5.7, 2, 2, 13.6, 0.95, C.hazard);
        },
        muzzle: [1.8, 13.5, 5.7],
    }),
    commando: () => infantry({
        beret: 0xd42822,
        legs: C.gunmetal,
        torso: C.black,
        grips: [[5.2, 8.8, 0.8], [2, 8.5, 1.8]],
        gear: s => {
            s.box(-2.6, 0, 2.7, 6, 6, 5, C.gunmetal);
            s.box(4, 1.3, 8.6, 2.2, 8.6, 2.15, C.gunmetal);
            s.box(4.4, 1.3, 1.65, 1.5, 6.1, 2.6, C.black);
            s.box(-2.6, 0, 2.8, 1.7, 6.5, 4.7, C.sand);
        },
        muzzle: [8.3, 9.6, 1.3],
    }),
    hijacker: () => infantry({
        torso: C.dirt,
        head: C.black,
        legs: C.black,
        grips: [[3, 6, -3.4], [3, 8, 3.5]],
        gear: s => {
            s.taper(-0.75, 0, 6.4, 7.7, 3.2, 4.2, 9.8, 5, C.obsidian, 0.45); // hood
            s.box(3.2, 0, 1.2, 4.2, 11.9, 1.6, C.energyBlue);
            s.box(3.9, 3.6, 3.8, 3.5, 7.9, 1.5, C.black);
            s.box(3.9, 3.6, 2.4, 2.1, 9.4, 0.2, C.energyBlue);
        },
    }),

    // Vehicles
    light: () => lightTank(RULES.units.light?.w ?? 28),
    heavy: () => heavyTank(RULES.units.heavy?.w ?? 34),
    mammoth: () => mammothTank(RULES.units.mammoth?.w ?? 40),
    flame_tank: () => flameTank(RULES.units.flame_tank?.w ?? 30),
    stealth: () => stealthTank(RULES.units.stealth?.w ?? 28),
    artillery: () => artillery(RULES.units.artillery?.w ?? 30),
    mlrs: () => mlrs(RULES.units.mlrs?.w ?? 30),
    jeep: () => jeep(RULES.units.jeep?.w ?? 22),
    apc: () => apc(RULES.units.apc?.w ?? 25),
    harvester: () => harvester(RULES.units.harvester?.w ?? 35),
    mcv: () => mcv(RULES.units.mcv?.w ?? 45),
    induction_rig: () => inductionRig(RULES.units.induction_rig?.w ?? 40),
    demo_truck: () => demoTruck(RULES.units.demo_truck?.w ?? 30),
    heli: () => heli(RULES.units.heli?.w ?? 20),
    harrier: () => harrier(RULES.units.harrier?.w ?? 25),

    // Buildings
    conyard: () => conyard(RULES.buildings.conyard?.w ?? 90, RULES.buildings.conyard?.h ?? 90),
    power: () => powerPlant(RULES.buildings.power?.w ?? 60, RULES.buildings.power?.h ?? 60),
    refinery: () => refinery(RULES.buildings.refinery?.w ?? 100, RULES.buildings.refinery?.h ?? 80),
    barracks: () => barracks(RULES.buildings.barracks?.w ?? 60, RULES.buildings.barracks?.h ?? 80),
    factory: () => factory(RULES.buildings.factory?.w ?? 100, RULES.buildings.factory?.h ?? 100),
    tech: () => techCenter(RULES.buildings.tech?.w ?? 80, RULES.buildings.tech?.h ?? 80),
    airforce_command: () => airforceCommand(RULES.buildings.airforce_command?.w ?? 100, RULES.buildings.airforce_command?.h ?? 80),
    service_depot: () => serviceDepot(RULES.buildings.service_depot?.w ?? 120, RULES.buildings.service_depot?.h ?? 120),
    turret: gunTurret,
    sam_site: samSite,
    pillbox,
    obelisk,
    induction_rig_deployed: inductionRigDeployed,

    // Neutral
    ore,
    rock_0: () => rock(0),
    rock_1: () => rock(1),
    rock_2: () => rock(2),
    well_active: () => well(true),
    well_blocked: () => well(false),
};

export const ROCK_VARIANTS = 3;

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

export function getModelDef(key: string): ModelDef {
    let def = MODEL_CACHE.get(key);
    if (!def) {
        const builder = BUILDERS[key];
        def = builder ? builder() : genericModel(key);
        MODEL_CACHE.set(key, def);
    }
    return def;
}
