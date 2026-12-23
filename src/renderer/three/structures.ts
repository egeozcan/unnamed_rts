import type { ModelDef } from './models.js';
import { C } from './palette.js';
import { at, part, slab, turretMuzzles, type Vec3 } from './parts.js';
import { AIRBASE_PAD_HEIGHT, AIRBASE_SLOT_OFFSETS } from './projection.js';
import { CURVED_CREASE, type Paint, Shape } from './shape.js';

/**
 * Buildings and base defences: axis aligned, footprint w along X and h along Z, north is -Z. Both factions build
 * from these blueprints, and liveries.ts swaps the palette for the Tidebound. Most of what a player sees is
 * roof, so that is where the detail is: parapets, vents, skylights, and one landmark per building.
 */

/** Concrete apron with a chamfered lip and painted corner brackets. */
function apron(s: Shape, w: number, h: number, paint: Paint = C.slab): void {
    s.taper(0, 0, w - 1, h - 1, w - 3, h - 3, 0, 1, C.concreteDark);
    slab(s, w - 2, h - 2, paint);
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            s.box(sx * (w / 2 - 7), sz * (h / 2 - 4), 7, 1.1, 2, 0.15, C.hazard);
            s.box(sx * (w / 2 - 4), sz * (h / 2 - 7), 1.1, 7, 2, 0.15, C.hazard);
        }
    }
}

/** Walled block with corner piers, a team band under the eaves and a sunken roof behind a parapet. */
function block(s: Shape, x: number, z: number, w: number, d: number, y: number, height: number, roof: Paint, wall: Paint = C.concrete): void {
    const top = y + height;
    s.box(x, z, w, d, y, height, wall);
    s.box(x, z, w + 0.8, d + 0.8, y, 1.8, C.concreteDark);
    s.box(x, z, w + 0.6, d + 0.6, top - 4.4, 2.2, 'team');
    s.box(x, z, w - 3, d - 3, top, 0.2, roof);
    for (const side of [-1, 1]) {
        s.box(x, z + side * (d / 2 - 0.8), w + 1.2, 2, top - 0.6, 2, C.armorLight);
        s.box(x + side * (w / 2 - 0.8), z, 2, d + 1.2, top - 0.6, 2, C.armorLight);
        for (const other of [-1, 1]) s.box(x + side * (w / 2 - 1), z + other * (d / 2 - 1), 4.4, 4.4, y, height + 2, C.armor);
    }
}

/** Ventilation fan sunk in a square housing. */
function fan(s: Shape, x: number, z: number, y: number, size: number): void {
    s.box(x, z, size, size, y, 1.6, C.armor);
    s.cyl(x, z, size * 0.42, size * 0.42, y + 1.6, 0.25, C.black, 12);
    for (const yaw of [0.3, 0.3 + Math.PI / 2]) s.box(x, z, size * 0.78, size * 0.15, y + 1.8, 0.2, C.steel, yaw);
    s.cyl(x, z, size * 0.1, size * 0.1, y + 1.9, 0.4, C.steelDark, 6);
}

function vents(s: Shape, x: number, z: number, y: number, length: number, count: number): void {
    s.box(x, z, count * 2.2 + 1, length + 1.6, y, 0.7, C.armorDark);
    for (let i = 0; i < count; i++) s.obox(x + (i - (count - 1) / 2) * 2.2, y + 1.2, z, 1.7, 0.4, length, C.steel, 0.5);
}

function chimney(s: Shape, x: number, z: number, y: number, radius: number, height: number): void {
    s.cyl(x, z, radius * 1.5, radius * 1.7, y, 1.6, C.armorDark, 10);
    s.cyl(x, z, radius, radius * 1.15, y, height, C.steelDark, 10);
    s.cyl(x, z, radius * 1.1, radius * 1.1, y + height * 0.55, 1.2, C.hazard, 10);
    s.cyl(x, z, radius * 1.3, radius * 1.1, y + height - 0.8, 1.2, C.gunmetal, 10);
    s.cyl(x, z, radius * 0.9, radius * 0.9, y + height + 0.4, 0.1, C.black, 8);
}

function crate(s: Shape, x: number, z: number, y: number, size: number, paint: Paint, yaw = 0): void {
    s.box(x, z, size, size, y, size * 0.8, paint, yaw);
    s.box(x, z, size * 1.04, size * 0.2, y, size * 0.84, C.gunmetal, yaw);
}

/** Roll-up door in a south wall, framed in hazard paint. */
function rollerDoor(s: Shape, x: number, z: number, y: number, w: number, h: number): void {
    s.box(x, z, w + 3, 1, y, h + 1.6, C.hazard);
    s.box(x, z + 0.3, w, 1, y, h, C.gunmetal);
    for (let i = 0; i < Math.floor(h / 2.4); i++) s.box(x, z + 0.6, w - 1, 0.8, y + 0.8 + i * 2.4, 1.2, C.steelDark);
}

/** The owner's mark on a roof: a white chevron pointing north. */
function roofMark(s: Shape, x: number, z: number, y: number, size: number): void {
    for (const side of [-1, 1]) s.box(x + side * 1.2 * size, z, 3.6 * size, 1.2 * size, y, 0.2, C.white, side * 0.78);
}

function conyard(w: number, h: number): ModelDef {
    const s = new Shape();
    apron(s, w, h);
    block(s, -10, 2, 50, 46, 2, 20, C.armorDark);
    // Bay doors in the roof, one slid half open over the lit assembly hall
    s.box(-10, 2, 36, 32, 22, 1.1, C.armor);
    s.box(-20, 2, 15, 28, 23, 1.2, 'team');
    s.box(3, 2, 9, 28, 23, 1.2, 'team');
    s.box(-7, 2, 11, 28, 23, 0.2, C.black);
    for (const x of [-12.6, -1.4]) s.box(x, 2, 1.2, 28, 23, 1.5, C.hazard);
    for (const z of [-6, 2, 10]) s.box(-7, z, 9, 1, 23.2, 0.2, C.amber);
    roofMark(s, -20, 2, 24.2, 1.8);
    rollerDoor(s, -12, 25.4, 2, 22, 12);
    chimney(s, -31, -17, 22, 2, 8);
    chimney(s, -24, -17, 22, 2, 6);
    vents(s, 6, -16.6, 22, 4, 4);
    // Site office
    block(s, 29, 18, 21, 26, 2, 12, 'teamDark', C.armor);
    fan(s, 29, 12, 14, 9);
    s.box(29, 25, 11, 6, 14, 1.4, C.armorDark);
    for (const x of [24, 29, 34]) s.box(x, 31.4, 3, 0.4, 5.6, 3, C.lamp);
    // Tower crane over the north-east corner
    s.box(30, -27, 10, 10, 2, 3, C.concreteDark);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(30 + sx * 2.6, -27 + sz * 2.6, 1.3, 1.3, 5, 24, C.hazard);
    for (const y of [10, 16, 22]) s.box(30, -27, 6.6, 6.6, y, 1, C.hazard);
    s.box(30, -27, 8, 8, 28.6, 2.4, C.gunmetal);
    for (const z of [-29.2, -24.8]) s.box(9, z, 58, 1.2, 31, 1.4, C.hazard);
    for (let i = 0; i < 9; i++) s.box(-17 + i * 6.5, -27, 1, 5, 31, 1, C.hazard, i % 2 ? 0.5 : -0.5);
    s.box(37, -27, 5, 7, 28, 5, C.gunmetal);
    s.box(26, -21.6, 5, 4.6, 27, 4.6, C.white);
    s.box(26, -19.2, 4, 0.4, 28.6, 2, C.glass);
    s.rod(-8, 31, -27, 0.35, 12, C.black, { pitch: -Math.PI / 2, segments: 4 });
    s.box(-8, -27, 9, 3.4, 16, 2.4, C.steel);
    // Building supplies
    for (let i = 0; i < 4; i++) s.box(18 + i * 2.4, 38, 1.4, 9, 2, 1.4 + (i % 2), C.steel);
    crate(s, -36, 36, 2, 7, C.olive, 0.2);
    crate(s, -28, 38, 2, 5, C.sand, -0.15);
    return { parts: [part(s)], emitters: [{ pos: [-31, 30, -17], kind: 'smoke' }] };
}

function powerPlant(w: number, h: number): ModelDef {
    const s = new Shape();
    apron(s, w, h);
    s.box(0, -1, 48, 42, 2, 6, C.concrete);
    s.box(0, -1, 48.6, 42.6, 5, 1.8, 'team');
    s.box(0, -1, 44, 38, 8, 0.3, 'teamDark');
    const towers: [number, number][] = [[-12.5, -11], [12.5, -11], [0, 9]];
    for (const [x, z] of towers) {
        // Hyperbolic shell: wide foot, narrow waist, flared mouth
        const courses: [number, number, number, Paint][] = [
            [10, 9, 5, C.armor], [9, 7.4, 8, C.concrete], [7.4, 6.6, 8, C.concrete], [6.6, 6.8, 5, C.concrete], [7.1, 7.7, 3.4, 'team'],
        ];
        let y = 7;
        for (const [low, high, height, paint] of courses) {
            s.cyl(x, z, high, low, y, height, paint, 18);
            y += height;
        }
        s.cyl(x, z, 7.9, 7.9, y, 0.9, C.armorLight, 18);
        s.cyl(x, z, 6.5, 6.5, y + 0.9, 0.1, C.black, 18);
        s.cyl(x, z, 4.4, 4.4, y + 1, 0.1, C.energyGreen, 14);
    }
    s.box(0, -11, 9, 5, 8, 5, C.steelDark);
    s.box(0, -8.4, 7, 0.4, 9.4, 2, C.energyGreen);
    // Transformers in the south corners, with ceramic stacks
    for (const x of [-18, 18]) {
        s.box(x, 18.5, 12, 10, 8, 4, C.armor);
        for (const dx of [-3.4, 0, 3.4]) {
            s.cyl(x + dx, 18.5, 0.9, 1.2, 12, 3.6, C.white, 8);
            s.sphere(x + dx, 16.2, 18.5, 1, C.energyGreen, [1, 1, 1], 6);
        }
        s.rod(x - Math.sign(x) * 6, 9.6, 17, 1.3, 6, C.steel, { yaw: x > 0 ? Math.PI : 0 });
    }
    for (const x of [-10, 10]) s.box(x, 24.6, 14, 2.4, 2, 1.4, C.armorDark);
    return {
        parts: [part(s)],
        emitters: towers.map(([x, z]) => ({ pos: [x, 38, z] as const, kind: 'steam' as const })),
    };
}

function refinery(w: number, h: number): ModelDef {
    const s = new Shape();
    apron(s, w, h);
    block(s, -20, -8, 50, 42, 2, 17, C.armorDark);
    // Two raised roof monitors, glazed over the smelter
    for (const x of [-31, -11]) {
        s.taper(x, -8, 15, 32, 10, 30, 19, 4, 'team');
        s.box(x, -8, 6.4, 27, 23, 0.4, C.gunmetal);
        for (const z of [-17, -8, 1]) s.box(x, z, 5, 7, 23.3, 0.2, C.amber);
    }
    fan(s, -21, -21, 19, 5);
    // Storage silos with amber sight glasses
    for (const z of [-21, 5]) {
        s.cyl(29, z, 11.4, 11.8, 2, 3, C.concreteDark, 20);
        s.cyl(29, z, 10, 10, 5, 23, C.steel, 20);
        for (const y of [8, 23]) s.cyl(29, z, 10.4, 10.4, y, 2, 'team', 20);
        s.cyl(29, z, 7.4, 10.3, 28, 3.4, C.armorLight, 20);
        s.cyl(29, z, 3, 7.4, 31.4, 2, C.armor, 20);
        s.cyl(29, z, 2.6, 2.6, 33.4, 1.4, C.hazard, 10);
        s.box(29, z + 10.1, 2.6, 0.5, 11, 11, C.amber);
        for (const y of [6.5, 13]) s.rod(5, y, z, 1.7, 15, y > 10 ? C.hazard : C.steel, { segments: 10 });
    }
    s.box(29, -8, 5, 10, 26, 1, C.steelDark);
    for (const x of [27, 31]) s.box(x, -8, 0.5, 14, 27, 2, C.hazard);
    chimney(s, -40, -24, 19, 2.2, 16);
    // Ore hopper over the harvester dock on the south side
    s.box(-6, 25, 40, 25, 2, 0.4, C.tarmac);
    for (let i = 0; i < 6; i++) s.box(-23.5 + i * 7, 36.6, 4, 1.6, 2.4, 0.15, C.hazard, 0.5);
    s.box(-6, 21, 10, 18, 2, 8, C.armorDark);
    s.box(-6, 21, 7, 18, 10, 0.4, C.track);
    for (let i = 0; i < 5; i++) s.box(-6, 14 + i * 3.4, 6.4, 0.7, 10.3, 0.4, C.steel);
    s.cyl(-6, 29, 8.4, 4, 5, 7, C.armor, 10);
    s.cyl(-6, 29, 9, 9, 11.4, 1.6, C.hazard, 10);
    s.cyl(-6, 29, 7.4, 7.4, 13, 0.1, C.black, 10);
    s.gem(-6, 13, 29, 4.6, C.gold, [1.1, 0.55, 1.1], 0.4);
    s.gem(-3.4, 13, 31, 2.8, C.goldLight, [1.1, 0.7, 1.1], 0.9);
    for (const x of [-38, 27]) {
        s.box(x, 30, 3, 3, 2, 9, C.armorDark);
        s.box(x, 30, 2, 2, 11, 1.4, C.lamp);
    }
    return {
        parts: [part(s)],
        emitters: [{ pos: [-40, 36, -24], kind: 'smoke' }],
    };
}

function barracks(w: number, h: number): ModelDef {
    const s = new Shape();
    apron(s, w, h);
    // Parade ground: packed earth, tents, a wire course and a target
    s.box(0, -19, w - 9, h / 2 - 7, 2, 0.3, C.dirt);
    for (const x of [-16, 0]) {
        s.taper(x, -25, 13, 13, 0.4, 13, 2.3, 8, C.camo);
        s.box(x, -18.3, 3, 0.3, 2.3, 4.6, C.black);
        s.box(x, -25, 1, 13.4, 10, 0.5, 'team');
    }
    for (let i = 0; i < 4; i++) {
        s.box(10 + i * 4, -10.5, 0.8, 8, 2.3, 2.6, C.sand);
        s.box(12 + i * 4 - 2, -10.5, 1.4, 1.4, 2.3, 4, C.gunmetal);
    }
    s.cyl(18, -27, 3.2, 3.2, 2.3, 1, C.white, 14).cyl(18, -27, 2, 2, 3.3, 0.2, C.red, 12);
    // Blockhouse
    block(s, 0, 15, 44, 34, 2, 14, C.armorDark);
    s.taper(0, 15, 34, 24, 27, 17, 16, 3.4, 'team');
    s.box(0, 15, 20, 10, 19.4, 0.3, 'teamDark');
    roofMark(s, 0, 15, 19.7, 1.9);
    s.box(0, 32.4, 14, 1.4, 2, 9, C.armorDark);
    s.box(0, 33, 9, 1, 2, 7, C.black);
    s.box(0, 33.4, 11, 0.5, 9.6, 1, C.lamp);
    for (const x of [-15, 15]) {
        s.box(x, 32.4, 9, 1, 7, 3, C.black);
        s.box(x, 33.4, 11, 3.4, 2, 2.6, C.sand);
    }
    // Flag
    s.rod(24, 2, -4, 0.55, 20, C.steel, { pitch: Math.PI / 2, segments: 6 });
    s.ribbon([[24, 21.6, -4], [18, 21, -3], [12, 21.8, -4]], [[24, 15.4, -4], [18, 14.8, -2.6], [12, 15.6, -4]], 'team');
    return { parts: [part(s)] };
}

function factory(w: number, h: number): ModelDef {
    const s = new Shape();
    apron(s, w, h);
    s.box(0, 24, 40, 48, 2, 0.4, C.tarmac);
    for (const x of [-15, 15]) s.box(x, 26, 1.6, 42, 2.4, 0.15, C.hazard);
    for (let i = 0; i < 4; i++) s.box(0, 18 + i * 8, 2, 4, 2.4, 0.15, C.white);
    // Main hall, with a saw-tooth roof whose glazing faces south
    block(s, 0, -24, 88, 36, 2, 25, C.armorDark);
    for (let i = 0; i < 5; i++) {
        const x = -32 + i * 16;
        const roof = i === 2 ? C.armor : 'team';
        s.taper(x, -26.5, 13.6, 25, 13.6, 14, 27, 5.4, roof);
        s.box(x, -16.6, 11.4, 1.2, 27.2, 3, C.gunmetal);
        s.obox(x, 30.4, -16.6, 11, 0.4, 3.4, C.lamp);
        if (i !== 2) s.box(x, -27, 9.4, 8, 32.4, 0.5, 'teamDark');
    }
    fan(s, 0, -27, 32.4, 10);
    for (const side of [-1, 1]) {
        const x = side * 33;
        block(s, x, 12, 22, 34, 2, 19, 'teamDark');
        fan(s, x, 3, 21, 9);
        vents(s, x, 20, 21, 7, 5);
        chimney(s, x + side * 6, 12, 21, 2, 11);
        s.box(side * 21.6, 24, 0.6, 8, 5, 8, C.hazard);
    }
    // Dark bay with a half-raised door and work lights inside
    s.box(0, -5.6, 42, 1, 2, 22, C.black);
    for (let i = 0; i < 4; i++) s.box(0, -4.8, 41, 1.2, 14.4 + i * 2.6, 1.9, C.steelDark);
    for (const x of [-12, 12]) s.box(x, -4.9, 5, 0.5, 11, 1.2, C.lamp);
    // Gantry crane across the bay mouth, carrying a turret
    for (const z of [6, 11]) s.box(0, z, 46, 1.6, 21, 2, C.hazard);
    s.box(4, 8.5, 7, 7, 22.4, 1.8, C.gunmetal);
    s.rod(4, 21, 8.5, 0.4, 6, C.black, { pitch: -Math.PI / 2, segments: 4 });
    s.loft([[0, -3.6], [6, -2.4], [6, 2.4], [0, 3.6], [-5, 2.4], [-5, -2.4]].map(([x, z]) => [x + 4, z + 8.5] as const), 12, 3.4, 0.96, C.armor);
    s.rod(9, 13.6, 8.5, 0.8, 7, C.gunmetal);
    return {
        parts: [part(s)],
        emitters: [{ pos: [-39, 33, 12], kind: 'smoke' }, { pos: [39, 33, 12], kind: 'smoke' }],
    };
}

function techCenter(w: number, h: number): ModelDef {
    const s = new Shape();
    apron(s, w, h);
    // Stepped octagonal lab
    const oct = (half: number, cut: number): [number, number][] => [
        [-half, -half + cut], [-half + cut, -half], [half - cut, -half], [half, -half + cut],
        [half, half - cut], [half - cut, half], [-half + cut, half], [-half, half - cut],
    ];
    const lab = (half: number, y: number, height: number, top: number, paint: Paint) =>
        s.loft(oct(half, half * 0.45).map(([x, z]) => [x - 7, z + 6] as const), y, height, oct(top, top * 0.45).map(([x, z]) => [x - 7, z + 6] as const), paint);
    lab(27, 2, 3, 27, C.concreteDark);
    lab(26, 5, 9, 23.6, C.armor);
    lab(24.4, 14, 2.4, 24.4, 'team');
    lab(22.6, 16.4, 1.4, 21.6, C.armorLight);
    lab(19.6, 17.8, 0.3, 19.6, C.armorDark);
    lab(12.6, 18, 2.4, 11, 'team');
    s.loft(oct(26.2, 11.8).map(([x, z]) => [x - 7, z + 6] as const), 8, 1.8, oct(25.7, 11.6).map(([x, z]) => [x - 7, z + 6] as const), C.lamp);
    for (const [x, z] of [[-24, 6], [10, 6], [-7, -11], [-7, 23]]) s.box(x, z, 5, 5, 18, 1.6, C.armor);
    s.box(-7, 32.4, 10, 1.6, 2, 9, C.gunmetal);
    s.box(-7, 33, 7, 0.8, 3, 6, C.lamp);
    // Plasma column in a cage of four pylons
    const cx = 25, cz = -23;
    s.cyl(cx, cz, 10, 11, 2, 4, C.armorDark, 14);
    s.cyl(cx, cz, 7.4, 8.6, 6, 3, 'team', 14);
    s.cyl(cx, cz, 7.6, 6.6, 24, 3, C.armor, 14);
    s.cyl(cx, cz, 5, 7.6, 27, 2.6, 'team', 14);
    s.cyl(cx, cz, 2, 2.4, 29.6, 1, C.gunmetal, 8);
    s.cyl(cx, cz, 5.2, 5.2, 9, 15, C.amber, 14);
    for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + i * Math.PI / 2;
        s.box(cx + Math.cos(a) * 6.8, cz + Math.sin(a) * 6.8, 1.8, 1.8, 6, 20, C.armorLight, a);
    }
    s.rod(10, 7, -14, 1.5, 12, C.steel, { yaw: -0.55 });
    // Antenna farm
    s.box(-28, -27, 14, 12, 2, 4, C.armor);
    for (const [x, z, height] of [[-32, -29, 18], [-28, -25, 13], [-24, -30, 22]]) {
        s.rod(x, 6, z, 0.6, height, C.steel, { pitch: Math.PI / 2, segments: 5, endRadius: 0.25 });
        s.box(x, z, 3.6, 0.5, 4 + height * 0.8, 0.5, C.white);
    }
    const beacon = new Shape().sphere(-24, 28.6, -30, 1, C.energyRed, [1, 1, 1], 6);
    // Tracking dish
    const dish = new Shape();
    dish.cyl(0, 0, 1.6, 2.2, 0, 3, C.steelDark, 8);
    dish.rod(0, 3.4, 0, 1, 1.6, C.steel, { pitch: 0.95, endRadius: 2, segments: 12 });
    dish.rod(0.9, 4.7, 0, 2, 2.4, C.white, { pitch: 0.95, endRadius: 7.4, segments: 14 });
    dish.rod(2.4, 6.7, 0, 0.4, 5.4, C.gunmetal, { pitch: 0.95, segments: 5 });
    return {
        parts: [
            part(s),
            part(beacon, 'body', 'glow', undefined, undefined, { blink: 40 }),
            part(dish, 'spin', 'lit', [-7, 20.4, 6], 0.03),
        ],
    };
}

function airforceCommand(w: number, h: number): ModelDef {
    const s = new Shape();
    const deck = AIRBASE_PAD_HEIGHT;
    s.taper(0, 0, w - 1, h - 1, w - 3, h - 3, 0, deck, C.tarmac);
    for (const side of [-1, 1]) s.box(0, side * (h / 2 - 2.2), w - 4, 2.4, deck, 1.2, C.slab);
    for (const side of [-1, 1]) s.box(-(w / 2 - 2.6), side * 24, 2.6, 28, deck, 1.2, C.slab);
    // Blast screens behind the upper row of pads
    for (const slot of AIRBASE_SLOT_OFFSETS) {
        if (slot.y > 0) continue;
        s.obox(slot.x, deck + 2.4, slot.y - 11.4, 17, 4.8, 0.8, 'team');
        for (const side of [-1, 1]) s.box(slot.x + side * 7.4, slot.y - 12.4, 1.4, 2.6, deck, 4.4, C.armor);
    }
    for (const slot of AIRBASE_SLOT_OFFSETS) {
        s.loft(([[9.6, 6], [9.6, -6], [7, -9], [-7, -9], [-9.6, -6], [-9.6, 6], [-7, 9], [7, 9]] as const).map(([x, z]) => [slot.x + x, slot.y + z] as const), deck, 0.5, 1, C.slab);
        s.cyl(slot.x, slot.y, 7.6, 7.6, deck + 0.5, 0.15, 'team', 24).cyl(slot.x, slot.y, 6.2, 6.2, deck + 0.5, 0.25, C.tarmacLight, 24);
        for (const side of [-1, 1]) s.box(slot.x, slot.y + side * 2.3, 7, 1.3, deck + 0.7, 0.12, C.white);
        s.box(slot.x, slot.y, 1.3, 4, deck + 0.7, 0.12, C.white);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(slot.x + sx * 9, slot.y + sz * 8, 0.9, 0.9, deck, 0.6, C.lamp);
    }
    // Taxiway
    s.box(-6, 28, 82, 10, deck, 0.12, C.tarmacLight);
    for (let x = -42; x <= 28; x += 10) s.box(x, 28, 6, 1.1, deck + 0.12, 0.1, C.white);
    for (let x = -46; x <= 32; x += 13) for (const z of [23, 33]) s.box(x, z, 0.8, 0.8, deck, 0.6, C.amber);
    // Low hangar along the east edge
    s.box(45.6, -15, 6.8, 44, deck, 5, C.armor);
    s.profile('xy', [[42, 8], [43, 10], [45.4, 11], [47.6, 10.4], [49.2, 8]], -37, 44, 'team', CURVED_CREASE);
    for (const z of [-28, -15, -2]) s.box(45.6, z, 7, 1.2, deck, 8.2, C.armorLight);
    s.box(42, -15, 0.4, 38, deck, 4, C.black);
    // Keep the tower on the hangar line, clear of the rightmost parked jet and its health bar.
    const x = 45.4, z = 25;
    s.box(x, z, 7.6, 16, deck, 6, C.concrete);
    s.box(x, z, 5.6, 9, deck + 6, 17, C.armor);
    s.box(x, z, 6.2, 9.6, deck + 17, 2.4, 'team');
    s.taper(x, z, 6, 10, 7.6, 14, deck + 23, 2, C.armorDark);
    s.taper(x, z, 6.8, 13, 7.6, 15, deck + 25, 5, C.glass);
    s.box(x, z, 8, 16, deck + 30, 1.4, 'team');
    s.box(x, z, 6, 13, deck + 31.4, 0.4, C.armor);
    s.rod(47, deck + 31.8, 31, 0.4, 5, C.steel, { pitch: Math.PI / 2, segments: 4 });
    const beacon = new Shape().sphere(47, deck + 36.6, 31, 1, C.energyRed, [1, 1, 1], 6);
    const radar = new Shape();
    radar.rod(0, 0, 0, 0.7, 2.4, C.steel, { pitch: Math.PI / 2, segments: 6 });
    radar.ribbon([[0.9, 2, -5], [-0.2, 2, -2.4], [-0.6, 2, 0], [-0.2, 2, 2.4], [0.9, 2, 5]], [[1.8, 5.2, -5], [0.4, 5.6, -2.4], [0, 5.8, 0], [0.4, 5.6, 2.4], [1.8, 5.2, 5]], C.white);
    return {
        parts: [
            part(s),
            part(radar, 'spin', 'lit', [x, deck + 31.8, z], 0.06),
            part(beacon, 'body', 'glow', undefined, undefined, { blink: 30 }),
        ],
    };
}

function serviceDepot(w: number, h: number): ModelDef {
    const s = new Shape();
    // Cross-shaped drive-on ramps
    s.box(0, 0, w - 2, 42, 0, 2.6, C.slab);
    s.box(0, 0, 42, h - 2, 0, 2.6, C.slab);
    for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
            s.box(-17.5 + i * 7, side * (h / 2 - 4), 4.4, 2.2, 2.6, 0.2, C.hazard, 0.5);
            s.box(side * (w / 2 - 4), -17.5 + i * 7, 2.2, 4.4, 2.6, 0.2, C.hazard, 0.5);
        }
        for (const lane of [-13, 13]) {
            s.box(side * 39, lane, 32, 5, 2.6, 0.25, C.tarmacLight);
            s.box(lane, side * 39, 5, 32, 2.6, 0.25, C.tarmacLight);
        }
        // Arrows pointing in to the table
        for (let i = 0; i < 3; i++) {
            const r = side * (28 + i * 9);
            for (const arm of [-1, 1]) {
                s.box(r, arm * 2, 7, 1.9, 2.6, 0.25, 'team', -arm * side * 0.78);
                s.box(arm * 2, r, 1.9, 7, 2.6, 0.25, 'team', arm * side * 0.78);
            }
        }
    }
    // Kerbs and lamps along the ramps give the cross some thickness
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        s.box(sx * 45, sz * 20, 24, 2.2, 2.6, 1.6, C.armor).box(sx * 20, sz * 45, 2.2, 24, 2.6, 1.6, C.armor);
        s.box(sx * 56, sz * 20, 2.6, 3, 2.6, 3, 'team').box(sx * 20, sz * 56, 3, 2.6, 2.6, 3, 'team');
        s.box(sx * 56, sz * 20, 1.4, 1.4, 5.6, 0.7, C.amber).box(sx * 20, sz * 56, 1.4, 1.4, 5.6, 0.7, C.amber);
    }
    // Turntable
    s.cyl(0, 0, 19, 19.6, 2.6, 0.9, 'team', 28);
    s.cyl(0, 0, 17.4, 17.4, 3.5, 0.15, C.armorDark, 28);
    s.box(0, 0, 32, 7, 3.6, 0.3, C.armor).box(0, 0, 7, 32, 3.6, 0.3, C.armor);
    s.cyl(0, 0, 6, 6, 3.7, 0.5, C.gunmetal, 16);
    s.cyl(0, 0, 4.4, 4.4, 4.1, 0.25, C.energyGreen, 16);
    for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * Math.PI / 4;
        s.box(Math.cos(a) * 15.4, Math.sin(a) * 15.4, 1.4, 1.4, 3.6, 0.5, C.energyGreen, a);
    }
    // Robot welding arms at the corners
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = sx * 25, z = sz * 25, yaw = Math.atan2(-sz, -sx);
        s.box(sx * 26, sz * 26, 13, 13, 0, 3.4, C.armorDark);
        s.cyl(x, z, 4, 5, 3.4, 4, C.armor, 12);
        s.cyl(x, z, 3.2, 3.2, 7.4, 1.6, 'team', 12);
        s.rod(x, 8.6, z, 1.7, 9, C.orange, { pitch: 1.1, yaw, segments: 8 });
        const ex = x + Math.cos(yaw) * 9 * Math.cos(1.1), ez = z + Math.sin(yaw) * 9 * Math.cos(1.1), ey = 8.6 + 9 * Math.sin(1.1);
        s.sphere(ex, ey, ez, 2.1, C.gunmetal, [1, 1, 1], 8);
        s.rod(ex, ey, ez, 1.3, 9, C.orange, { pitch: -0.55, yaw, segments: 8 });
        s.rod(ex + Math.cos(yaw) * 7.6, ey - 4.7, ez + Math.sin(yaw) * 7.6, 0.8, 3, C.steel, { pitch: -1.2, yaw, segments: 6, endRadius: 0.3 });
    }
    // Overhead crane on the north side, clear of whatever is parked on the table
    for (const x of [-21, 21]) {
        for (const z of [-20, 4]) s.box(x, z, 2.6, 2.6, 2.6, 16, C.steelDark);
        s.box(x, -8, 2.6, 27, 18, 2.6, C.hazard);
    }
    for (const z of [-17, -13]) s.box(0, z, 44, 1.6, 18.8, 2.2, C.hazard);
    s.box(6, -15, 7, 6.4, 19.6, 2.4, C.gunmetal);
    s.rod(6, 19, -15, 0.4, 7, C.black, { pitch: -Math.PI / 2, segments: 4 });
    s.box(6, -15, 3, 1.6, 10.6, 1.8, C.orange);
    // The wrench everyone looks for
    const wrench = new Shape();
    wrench.box(0, 0, 1.8, 1.8, 0, 5, C.energyGreen).box(0, 0, 6, 1.8, 5, 1.7, C.energyGreen);
    for (const x of [-2.1, 2.1]) wrench.box(x, 0, 1.8, 1.8, 6.7, 2.4, C.energyGreen);
    return {
        parts: [
            part(s),
            part(wrench, 'spin', 'glow', [26, 13, 26], 0.04),
        ],
    };
}

/** Octagonal emplacement shared by the base defences. */
function emplacement(s: Shape, radius: number, height: number): void {
    s.cyl(0, 0, radius * 0.9, radius, 0, height * 0.55, C.concreteDark, 8);
    s.cyl(0, 0, radius * 0.78, radius * 0.88, height * 0.55, height * 0.45, C.concrete, 8);
}

function gunTurret(): ModelDef {
    const s = new Shape();
    emplacement(s, 17.6, 7);
    for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * Math.PI / 4;
        s.box(Math.cos(a) * 13.6, Math.sin(a) * 13.6, 3, 5.4, 3, 4.4, i % 2 ? C.armor : 'team', a);
    }
    s.cyl(0, 0, 10.6, 10.6, 7, 0.4, C.hazard, 16);
    s.cyl(0, 0, 9.6, 9.6, 7.4, 0.3, C.gunmetal, 16);
    const pivot: Vec3 = [0, 7.6, 0];
    const t = new Shape();
    t.loft([[8, -4], [8, 4], [3, 7.4], [-6, 7], [-9, 4], [-9, -4], [-6, -7], [3, -7.4]], 0.4, 5, 0.74, 'team', -0.4);
    for (const side of [-1, 1]) t.obox(2.4, 2.8, side * 6.9, 8, 3.8, 1.6, C.armor, 0, side * -0.3);
    t.box(-8.8, 0, 3.4, 8, 1, 3.6, C.armorDark);
    t.box(7, 0, 2.8, 7.4, 1, 3.8, C.gunmetal);
    t.cyl(-2.8, 2.4, 1.8, 2, 5.4, 1, C.armorDark, 8);
    t.box(-2.6, -2.4, 3.2, 2.6, 5.4, 1.3, C.glass);
    const barrel = new Shape();
    for (const z of [-1.9, 1.9]) {
        barrel.rod(7.6, 3.2, z, 1.6, 3.4, C.steelDark, { endRadius: 1.3 });
        barrel.rod(10.6, 3.2, z, 1, 6, C.gunmetal);
        barrel.rod(16, 3.2, z, 1.55, 2.4, C.black, { segments: 6 });
    }
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.6 }), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 2.6 })],
        muzzles: turretMuzzles(pivot, [[18.4, 3.2, -1.9], [18.4, 3.2, 1.9]]),
    };
}

function samSite(): ModelDef {
    const s = new Shape();
    for (const yaw of [Math.PI / 4, -Math.PI / 4]) {
        s.box(0, 0, 37, 8, 0, 2.2, C.concreteDark, yaw);
        s.box(0, 0, 32, 5, 2.2, 0.8, C.armor, yaw);
    }
    for (const [x, z] of [[-10.6, -10.6], [10.6, -10.6], [-10.6, 10.6], [10.6, 10.6]]) s.cyl(x, z, 2, 2.4, 2.6, 1.6, 'team', 8);
    s.cyl(0, 0, 9.6, 11, 0, 3.4, C.concrete, 12);
    s.cyl(0, 0, 8.2, 8.2, 3.4, 0.3, C.hazard, 14);
    const status = new Shape().cyl(10.6, 10.6, 1, 1, 4.2, 0.8, C.energyGreen, 8);
    const pivot: Vec3 = [0, 3.7, 0];
    const t = new Shape();
    t.cyl(0, 0, 6, 7, 0, 2, C.armorDark, 12);
    for (const side of [-1, 1]) t.taper(-1, side * 3, 7, 1.6, 4, 1.4, 1.6, 5.6, C.armor);
    // Four big missiles on one cradle: the whole site is a pointer at the sky
    const pitch = 0.62, length = 15;
    const cos = Math.cos(pitch), sin = Math.sin(pitch);
    const missiles: Shape[] = [], tips: Vec3[] = [];
    t.obox(-0.6, 6, 0, length, 2, 17, 'team', pitch);
    t.obox(-0.6 - cos * 7.4, 6 - sin * 7.4 + 1.4, 0, 1.4, 5, 18, C.armorDark, pitch);
    for (const z of [-8.8, 0, 8.8]) t.obox(-0.6 - sin * 1.8, 6 + cos * 1.8, z, length - 1, 2.6, 0.9, C.armorLight, pitch);
    for (const z of [-6.6, -2.4, 2.4, 6.6]) {
        const bx = -0.6 - cos * 6.4 - sin * 3, by = 6 - sin * 6.4 + cos * 3;
        const on = (d: number): Vec3 => [bx + cos * d, by + sin * d, z];
        missiles.push(new Shape().rod(...on(0), 1.6, 11, C.white, { pitch, segments: 8 }).rod(...on(8.6), 1.7, 1.2, C.hazard, { pitch, segments: 8 })
            .rod(...on(11), 1.6, 4.4, C.red, { pitch, segments: 8, endRadius: 0.15 }).obox(bx + cos, by + sin, z, 2.6, 0.5, 4, C.red, pitch));
        tips.push(on(15.6));
    }
    const radar = new Shape();
    radar.cyl(0, 0, 0.7, 0.9, 0, 5.8, C.steel, 6);
    radar.box(0, 0, 1, 6, 5.6, 1.6, C.white);
    return {
        parts: [
            part(s),
            part(status, 'body', 'glow', undefined, undefined, { blink: 50 }),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.3 }),
            ...missiles.map((m, i) => part(m, 'turret', 'lit', pivot, undefined, { ammoSlot: i })),
            part(radar, 'spin', 'lit', [-12, 2.6, -12], 0.05),
        ],
        muzzles: tips.map((tip, i) => ({ pos: at(pivot, tip), frame: 'turret' as const, ammoSlot: i })),
        ammoSlots: 4,
    };
}

/** Gun pit: a squat concrete ring with firing slits, and a traversing steel cupola on its roof. */
function pillbox(): ModelDef {
    const s = new Shape();
    const ring = (r: number): [number, number][] => Array.from({ length: 8 }, (_, i) => {
        const a = (i + 0.5) / 8 * Math.PI * 2;
        return [Math.cos(a) * r, Math.sin(a) * r];
    });
    s.loft(ring(15.4), 0, 3.6, 0.95, C.concreteDark);
    s.loft(ring(12.6), 3.6, 3, 1, C.black);
    for (const [x, z] of ring(12.9)) s.box(x, z, 5, 5, 3, 3.8, C.concrete, Math.atan2(z, x));
    s.loft(ring(15.2), 6.6, 2, 0.94, C.concrete);
    s.loft(ring(13.4), 8.6, 0.8, 0.9, 'team');
    s.cyl(0, 0, 8.2, 8.8, 9.2, 0.7, C.armorDark, 14);
    // Sandbags, leaving the front of each slit open
    for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        s.sphere(Math.cos(a) * 15.6, 1.4, Math.sin(a) * 15.6, 1, i % 2 ? C.sand : C.webbing, [1.9, 1.5, 1.9], 6);
    }
    const pivot: Vec3 = [0, 9.8, 0];
    const t = new Shape().loft([[6.6, 2.6], [6.6, -2.6], [2, -6], [-4.4, -5.4], [-6.6, 0], [-4.4, 5.4], [2, 6]], 0, 3.6, 0.72, 'team', -0.4);
    t.box(5.4, 0, 3, 5.6, 0.5, 2.6, C.gunmetal);
    t.cyl(-1.6, 0, 1.9, 2.1, 3.6, 0.6, C.armorDark, 8);
    const barrel = new Shape();
    for (const z of [-1.5, 1.5]) barrel.rod(6.2, 1.8, z, 0.95, 8, C.gunmetal, { segments: 8 }).rod(13.2, 1.8, z, 1.3, 1.8, C.steel, { segments: 8 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.8 })],
        muzzles: turretMuzzles(pivot, [[15, 1.8, -1.5], [15, 1.8, 1.5]]),
    };
}

function obelisk(): ModelDef {
    // Built toward the south of its footprint so the tall needle's on-screen lift stays over the
    // footprint (and therefore under the cursor when you click it)
    const z = 12, needle = z - 2;
    const s = new Shape();
    s.taper(0, z, 34, 35, 30, 31, 0, 3, C.concreteDark);
    s.taper(0, z, 28, 30, 20, 22, 3, 7, C.armor);
    for (const side of [-1, 1]) s.box(side * 15, z, 1.6, 26, 3, 1.4, C.hazard);
    s.box(0, z, 20.8, 22.8, 9, 1.6, 'team');
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            s.taper(sx * 11, z + sz * 11.6, 5, 5, 2.6, 2.6, 3, 11, C.armorDark);
            s.box(sx * 11, z + sz * 11.6, 1.8, 1.8, 14, 0.8, C.energyRed);
        }
    }
    // Three-stage needle with lit seams
    const stages: [number, number, number, number][] = [[12, 9.4, 10.6, 14], [8.4, 6.2, 26, 13], [5.4, 3, 40.4, 9]];
    for (const [low, high, y, height] of stages) {
        s.taper(0, needle, low, low, high, high, y, height, C.armor);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.taper(sx * low * 0.46, needle + sz * low * 0.46, 1.8, 1.8, 1.4, 1.4, y, height, C.armorDark, -sx * (low - high) * 0.46);
        s.box(0, needle, high + 2, high + 2, y + height - 1, 1.8, 'team');
        s.box(0, needle, high + 2.2, high + 2.2, y + height - 2, 1, C.hazard);
        s.taper(0, needle, 1.2, low + 0.4, 0.8, high + 0.4, y + 1, height - 3, C.energyRed);
        s.taper(0, needle, low + 0.4, 1.2, high + 0.4, 0.8, y + 1, height - 3, C.energyRed);
    }
    // Prongs holding the crystal
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) s.box(dx * 2.4, needle + dz * 2.4, 1, 1, 50, 4.4, C.armor);
    s.gem(0, 53.4, needle, 3.2, C.energyRed, [0.85, 1.7, 0.85]);
    return { parts: [part(s)], muzzles: [{ pos: [0, 56, needle], frame: 'body' }] };
}

function inductionRigDeployed(): ModelDef {
    const s = new Shape();
    for (const [x, z] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) {
        s.taper(x, z, 11, 11, 8, 8, 0, 2.4, C.concreteDark);
        s.cyl(x, z, 2.6, 3, 2.4, 2, 'team', 8);
        const dx = -x * 0.75, dz = -z * 0.75;
        const horizontal = Math.hypot(dx, dz);
        s.rod(x * 0.96, 3, z * 0.96, 1.4, Math.hypot(horizontal, 34), C.hazard, { pitch: Math.atan2(34, horizontal), yaw: Math.atan2(dz, dx), segments: 8 });
    }
    for (const [y, half] of [[13, 12.6], [25, 8.2]]) {
        for (const side of [-1, 1]) {
            s.box(0, side * half, half * 2, 1.4, y, 1.4, C.hazard).box(side * half, 0, 1.4, half * 2, y, 1.4, C.hazard);
        }
    }
    s.cyl(0, 0, 2.6, 2.6, 0, 36, C.steel, 10);
    // Induction coils stacked on the shaft
    for (const y of [4, 9, 14, 19]) {
        s.cyl(0, 0, 5.4, 5.4, y, 2, C.armorDark, 14);
        s.cyl(0, 0, 4.8, 4.8, y + 2, 1.4, C.amber, 14);
    }
    s.cyl(0, 0, 7, 5, 34.6, 2, C.armor, 14);
    s.cyl(0, 0, 8, 8, 36.6, 2.2, 'team', 14);
    s.cyl(0, 0, 5.6, 6.6, 38.8, 1, C.armorDark, 14);
    s.cyl(0, 0, 4, 4, 39.6, 1, C.amber, 14);
    s.cyl(0, 0, 9, 9, 0, 0.5, C.amber, 18);
    s.cyl(0, 0, 7, 7, 0, 0.9, C.gunmetal, 16);
    return { parts: [part(s)] };
}

export const defences = { turret: gunTurret, sam_site: samSite, pillbox, obelisk, induction_rig_deployed: inductionRigDeployed };

/** Sized to the footprint in rules.json. */
export const structures = {
    conyard, power: powerPlant, refinery, barracks, factory, tech: techCenter,
    airforce_command: airforceCommand, service_depot: serviceDepot,
};
