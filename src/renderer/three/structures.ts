import type { ModelDef } from './models.js';
import { C } from './palette.js';
import { at, limb, oreLoad, part, slab, stencil, turretMuzzles, type Vec3 } from './parts.js';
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
    for (const side of [-1, 1]) s.mark(x + side * 1.2 * size, z, 3.6 * size, 1.2 * size, y + 0.2, C.white, side * 0.78);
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
    // Buttressed west and south walls, a cable tray, and stair to the roof
    for (const z of [-14, -3, 8, 19]) s.profile('xy', [[-38.4, 2], [-34.4, 2], [-34.4, 15], [-36, 15]], z - 1.6, 3.2, C.concreteDark);
    for (const x of [-30.4, 6.4]) s.taper(x, 26.6, 5, 4, 4, 1.4, 2, 13, C.concreteDark);
    s.rod(-33, 24.6, 26, 0.9, 38, C.steelDark, { segments: 6 }).box(-26, 25.6, 5, 1, 12, 4, C.lamp);
    s.box(12.6, 2, 3, 24, 22, 2.6, C.steelDark);
    for (const z of [-6, 2, 10]) s.box(12.6, z, 3.6, 3, 22, 3.2, C.hazard);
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
    block(s, 0, -4, 50, 38, 2, 6, C.armorDark);
    // Turbine hall between the towers, pipework feeding each of them
    s.taper(-17.4, 7.4, 11, 15, 8, 12, 8, 4, 'team').box(-17.4, 7.4, 5, 9, 12, 0.7, C.armorLight);
    s.taper(17.4, 7.4, 11, 15, 8, 12, 8, 4, 'team').box(17.4, 7.4, 5, 9, 12, 0.7, C.armorLight);
    for (const side of [-1, 1]) {
        s.rod(side * 12.5, 9.4, -4, 1.7, 9, C.hazard, { yaw: Math.PI / 2, segments: 8 });
        s.rod(side * 9, 9.6, 12, 1.7, 9, C.steel, { yaw: side > 0 ? 0 : Math.PI, segments: 8 });
        for (const z of [2.6, 5.8, 9, 12.2]) s.box(side * 17.4, z, 9.6, 0.7, 10, 1.2, C.armorDark);
    }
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
    // Pipe bridge along the south wall, wall piers, a flare stack's worth of valves
    for (const px of [-40, -30, -10, 0]) s.taper(px, 14, 4, 4.4, 3, 2, 2, 13, C.concreteDark);
    for (const [y, paint] of [[8, C.steel], [11.4, C.hazard]] as const) s.rod(-44, y, 14.8, 1.2, 46, paint, { segments: 8 });
    for (const px of [-36, -20, -4]) s.box(px, 15, 2.4, 3.4, 6.6, 6.6, C.armorDark);
    s.box(-21, -1, 3.4, 18, 19.2, 1.6, C.steelDark).box(-21, 9, 5, 4, 19.2, 3.4, C.armorLight);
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
    oreLoad(s, -5, 12.6, 30, 10, 10, 3.4);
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
    // Two ribbed Quonset huts on the drill yard
    s.box(0, -19, w - 8, h / 2 - 5, 2, 0.3, C.tarmac);
    for (const x of [-15.6, 5.6]) {
        const arch = (k: number): [number, number][] => [[9.4, 0], [9.4, 3.4], [7.6, 7], [4, 9.6], [0, 10.4], [-4, 9.6], [-7.6, 7], [-9.4, 3.4], [-9.4, 0]].map(([dx, y]): [number, number] => [x + dx * k, 2 + y * k]);
        s.profile('xy', arch(1), -36, 25, C.armor, CURVED_CREASE);
        for (const [z, depth, paint] of [[-36.5, 2, C.armorLight], [-29.6, 5.4, 'team'], [-20.4, 5.4, 'team'], [-11.8, 1.6, C.armorLight]] as const) s.profile('xy', arch(1.06), z, depth, paint, CURVED_CREASE);
        s.box(x, -10.2, 6, 0.5, 2.2, 6, C.black).box(x, -10, 7, 0.5, 8.2, 0.9, C.lamp);
    }
    // Command block: a walled ground floor, a set-back upper storey, plant on the roof
    block(s, -3, 17, 47, 30, 2, 11, C.armorDark);
    block(s, -10, 14, 27, 19, 13, 8, C.armorDark, C.armor);
    s.taper(-10, 14, 21, 13, 15, 8, 21.2, 2.6, 'team');
    roofMark(s, -10, 14, 23.8, 1.3);
    for (const x of [-18, -12.7, -7.3, -2]) s.box(x, 23.8, 3.4, 0.6, 14.6, 2.6, C.lamp);
    fan(s, 11, 9.4, 13.2, 8);
    vents(s, 11.4, 20.6, 13.2, 6.6, 4);
    for (const x of [-20, -13, -6]) s.box(x, 27.8, 5, 4.6, 13.2, 1.4, C.steelDark);
    // Entrance, firing slits and sandbags
    s.box(-3, 32.8, 14, 2.6, 2, 9, C.armorDark);
    s.box(-3, 34, 8.8, 0.7, 2, 7, C.black);
    s.box(-3, 34.3, 11, 0.6, 9.4, 1, C.lamp);
    for (const x of [-18.6, 12.4]) s.box(x, 32.3, 8.4, 0.6, 5, 2.4, C.black);
    for (const [x, row] of [[-19, 0], [-15.4, 0], [-22.6, 0], [-17.2, 1], [-20.8, 1], [9.6, 0], [13.2, 0], [11.4, 1]]) s.box(x, 36, 3.4, 2.4, 2 + row * 1.6, 1.6, row ? C.sand : C.webbing);
    // Watchtower on the corner
    const x = 23.4, z = 30;
    s.taper(x, z, 11, 11, 8, 8, 2, 14, C.concrete);
    s.box(x, z, 11.4, 11.4, 16, 1.4, C.armorDark);
    s.box(x, z, 9, 9, 17.4, 4.2, C.black);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(x + sx * 4.8, z + sz * 4.8, 1.2, 1.2, 17.4, 4.4, C.armorLight);
    s.taper(x, z, 12.4, 12.4, 6, 6, 21.6, 3, 'team');
    s.box(x, z + 5, 4, 0.8, 18.4, 2, C.lamp);
    // Flag over the yard
    s.rod(24.4, 2, -10, 0.55, 22, C.steel, { pitch: Math.PI / 2, segments: 6 });
    s.ribbon([[24.4, 23.6, -10], [20, 23, -9], [14.6, 23.8, -10]], [[24.4, 16.4, -10], [20, 15.8, -8.6], [14.6, 16.6, -10]], 'team');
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
    // Mullions, buttresses at the corners, and radial ducts with cooling units across the roof
    const ring = oct(26.4, 11.9);
    ring.forEach(([ax, az], i) => {
        const [bx, bz] = ring[(i + 1) % 8], facing = Math.atan2(bz - az, bx - ax);
        for (const t of [0.25, 0.5, 0.75]) s.box(-7 + ax + (bx - ax) * t, 6 + az + (bz - az) * t, 1.6, 1.2, 7.6, 2.6, C.armorDark, facing);
        const turn = Math.atan2(az, ax);
        s.obox(-7 + ax * 1.02, 8.4, 6 + az * 1.02, 3, 12.4, 3.4, C.armorLight, 0.12, turn);
        s.box(-7 + ax * 0.58, 6 + az * 0.58, 8.6, 1.6, 18, 1, C.steelDark, turn);
    });
    for (const [x, z] of [[-20.4, -7.4], [6.4, -7.4], [-20.4, 19.4], [6.4, 19.4]]) fan(s, x, z, 18, 5);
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
    s.taper(0, 0, w - 1, h - 1, w - 3, h - 3, 0, deck, C.concrete);
    // Two aprons of darker blacktop on a pale concrete field, edged in paint
    for (const z of [-21, 10]) s.box(-3, z, 82, 25, deck, 0.1, C.tarmac).mark(-3, z - 12, 82, 0.8, deck + 0.14, C.hazard).mark(-3, z + 12, 82, 0.8, deck + 0.14, C.hazard);
    s.box(0, h / 2 - 2.2, w - 4, 2.4, deck, 1.2, C.slab);
    s.box(-(w / 2 - 2.6), 4, 2.6, 60, deck, 1.2, C.slab);
    for (const slot of AIRBASE_SLOT_OFFSETS) {
        s.loft(([[9.6, 6], [9.6, -6], [7, -9], [-7, -9], [-9.6, -6], [-9.6, 6], [-7, 9], [7, 9]] as const).map(([x, z]) => [slot.x + x, slot.y + z] as const), deck, 0.5, 1, C.slab);
        s.cyl(slot.x, slot.y, 7.6, 7.6, deck + 0.5, 0.15, 'team', 24).cyl(slot.x, slot.y, 6.2, 6.2, deck + 0.5, 0.25, C.tarmacLight, 24);
        for (const side of [-1, 1]) s.box(slot.x, slot.y + side * 2.3, 7, 1.3, deck + 0.7, 0.12, C.white);
        s.box(slot.x, slot.y, 1.3, 4, deck + 0.7, 0.12, C.white);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(slot.x + sx * 9, slot.y + sz * 8, 0.9, 0.9, deck, 0.6, C.lamp);
    }
    // Lead-in lines from the taxiway, blast screens between the rows, ground crew's clutter and a hazard kerb
    for (const slot of AIRBASE_SLOT_OFFSETS) if (slot.y > 0) s.box(slot.x, (slot.y + 9 + 23) / 2, 1.2, Math.max(1, 14 - slot.y), deck, 0.14, C.hazard);
    for (const x of [-16.5, 13.5]) {
        s.obox(x, deck + 2.2, -1, 1, 5, 16, C.armorLight, 0.35).box(x + 1.6, -1, 3, 15, deck, 1, C.armorDark);
        s.box(x, 14, 4, 6, deck, 2.4, C.hazard).box(x, 12.6, 3.4, 2.6, deck + 2.4, 1.6, C.glass);
        crate(s, x - 1, -15, deck, 4, C.olive, 0.3);
    }
    for (let i = -7; i <= 7; i++) s.box(i * 6.2, h / 2 - 2.2, 3, 2.5, deck + 1.2, 0.12, C.hazard, 0.5);
    // Taxiway
    s.box(-2, 28, 90, 10, deck, 0.12, C.tarmacLight);
    for (let x = -42; x <= 38; x += 10) s.box(x, 28, 6, 1.1, deck + 0.12, 0.1, C.white);
    for (let x = -46; x <= 42; x += 11) for (const z of [23, 33]) s.box(x, z, 0.8, 0.8, deck, 0.6, C.amber);
    // Barrel-roofed hangars along the north edge, doors open toward the pads
    for (const x of [-33, -4]) {
        const arch: [number, number][] = [[x - 13, deck], [x - 13, deck + 7], [x - 9.6, deck + 12], [x - 3.4, deck + 14.6], [x + 3.4, deck + 14.6], [x + 9.6, deck + 12], [x + 13, deck + 7], [x + 13, deck]];
        s.profile('xy', arch, -38.6, 7.6, 'team', CURVED_CREASE);
        for (const z of [-38.9, -32]) s.profile('xy', arch.map(([px, y]): [number, number] => [x + (px - x) * 1.05, deck + (y - deck) * 1.05]), z, 1.6, C.armorLight);
        s.box(x, -30.5, 19, 0.5, deck, 9.4, C.black);
        s.box(x, -30.2, 19.6, 0.5, deck + 9, 1, C.hazard);
        for (const side of [-1, 1]) s.box(x + side * 7.4, -30, 4.6, 0.6, deck, 9, C.armorDark);
        for (const side of [-3, 0, 3]) s.box(x + side, -30.1, 1.6, 0.5, deck + 10.8, 1, C.lamp);
    }
    // Radome beside the tower, floodlights on masts at the corners of the field
    s.cyl(20, -33, 4, 4.4, deck + 11.2, 2, C.armorDark, 10).sphere(20, deck + 16.6, -33, 4.6, C.white, [1, 1, 1], 12);
    for (const [mx, mz] of [[-46.4, 21], [44.6, 21]]) {
        s.box(mx, mz, 2.6, 2.6, deck, 2, C.hazard).box(mx, mz, 0.9, 0.9, deck + 2, 15, C.steelDark);
        s.box(mx, mz, 5.4, 1.4, deck + 16, 3, C.armorDark).box(mx, mz + 0.8, 4.6, 0.5, deck + 16.4, 2.2, C.lamp);
    }
    // Control tower on its own block at the end of the line
    const x = 30, z = -34;
    s.box(x, z, 29, 9, deck, 10, C.concrete);
    s.box(x, z, 29.6, 9.4, deck + 7, 1.8, 'team');
    s.box(x, z, 30, 9.6, deck + 10, 1.2, C.armorLight);
    for (const dx of [-10, -5, 0, 5, 10]) s.box(x + dx, z + 4.6, 3, 0.4, deck + 3, 2.4, C.lamp);
    s.taper(x, z, 12, 8.4, 9.6, 7.4, deck + 11.2, 11, C.armor);
    s.box(x, z, 10.8, 8, deck + 17.6, 2, 'team');
    s.taper(x, z, 11, 7.6, 17, 9.4, deck + 22.2, 2, C.armorDark);
    s.taper(x, z, 15.4, 8.6, 17.4, 9.8, deck + 24.2, 5.2, C.glass);
    for (const dx of [-7.9, -2.7, 2.7, 7.9]) s.box(x + dx, z + 4.5, 0.8, 0.8, deck + 24.2, 5.2, C.armorLight);
    s.box(x, z, 19, 10.4, deck + 29.4, 1.6, 'team');
    s.box(x, z, 15, 7.6, deck + 31, 0.5, C.armor);
    s.rod(x + 7, deck + 31.4, z, 0.4, 5, C.steel, { pitch: Math.PI / 2, segments: 4 });
    vents(s, x + 10.4, z, deck + 11.2, 5, 3);
    // Fuel farm on the east side
    for (const [z, paint] of [[-14, C.armorLight], [-4, C.armorLight], [6, C.armorLight]] as const) {
        s.rod(42.6, deck + 3, z - 4, 2.7, 8, paint, { yaw: Math.PI / 2, segments: 12 });
        s.rod(42.6, deck + 3, z - 1, 2.8, 1.6, C.hazard, { yaw: Math.PI / 2, segments: 12 });
        s.box(42.6, z, 5, 6, deck, 1.6, C.armorDark);
    }
    s.box(42.6, 15.4, 5.6, 5, deck, 3.6, C.red);
    const beacon = new Shape().sphere(x + 7, deck + 36.6, z, 1, C.energyRed, [1, 1, 1], 6);
    const radar = new Shape();
    radar.rod(0, 0, 0, 0.7, 2.4, C.steel, { pitch: Math.PI / 2, segments: 6 });
    radar.ribbon([[0.9, 2, -4.4], [-0.2, 2, -2.2], [-0.6, 2, 0], [-0.2, 2, 2.2], [0.9, 2, 4.4]], [[1.8, 5.2, -4.4], [0.4, 5.6, -2.2], [0, 5.8, 0], [0.4, 5.6, 2.2], [1.8, 5.2, 4.4]], C.white);
    return {
        parts: [
            part(s),
            part(radar, 'spin', 'lit', [x - 3, deck + 31.4, z], 0.06),
            part(beacon, 'body', 'glow', undefined, undefined, { blink: 30 }),
        ],
    };
}

function serviceDepot(w: number, h: number): ModelDef {
    const s = new Shape();
    // Cross-shaped drive-on ramps
    s.box(0, 0, w - 2, 42, 0, 2.6, C.concrete);
    s.box(0, 0, 42, h - 2, 0, 2.6, C.concrete);
    for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
            s.box(-17.5 + i * 7, side * (h / 2 - 4), 4.4, 2.2, 2.6, 0.2, C.hazard, 0.5);
        }
        for (const lane of [-13, 13]) s.mark(lane, side * 39, 5, 32, 2.8, C.tarmacLight);
        // A long workshop hall on either flank, its arched roof ending in a lit door toward the table
        const hall = (k: number): [number, number][] => [[15.4, 0], [15.4, 7], [12.6, 12.4], [6.8, 16], [0, 17.2], [-6.8, 16], [-12.6, 12.4], [-15.4, 7], [-15.4, 0]].map(([z, y]): [number, number] => [z * k, 2.4 + y * k]);
        const vault = new Shape().profile('xy', hall(1), 24, 29, C.armorLight, CURVED_CREASE);
        for (const [x, depth, paint] of [[23.4, 1.8, C.armor], [30.6, 6, 'team'], [42, 6, 'team'], [51.4, 1.8, C.armor]] as const) vault.profile('xy', hall(1.04), x, depth, paint, CURVED_CREASE);
        vault.box(0, 23.4, 21, 0.7, 2.6, 11, C.black).box(0, 23, 23, 0.8, 13.4, 1.2, C.hazard);
        for (const x of [-7, 0, 7]) vault.box(x, 23.1, 3.6, 0.6, 14.8, 1, C.lamp);
        for (const x of [28, 37.6, 47]) vault.box(0, x, 5, 4.4, 19, 1.6, C.armorDark).mark(0, x, 3.4, 3, 20.7, C.black);
        s.absorb(vault.turn(side * Math.PI / 2));
    }
    // Kerbs and lamps along the ramps give the cross some thickness
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        s.box(sx * 20, sz * 45, 2.2, 24, 2.6, 1.6, C.armor);
        s.box(sx * 56, sz * 20, 2.6, 3, 2.6, 3, 'team').box(sx * 20, sz * 56, 3, 2.6, 2.6, 3, 'team');
        s.box(sx * 56, sz * 20, 1.4, 1.4, 5.6, 0.7, C.amber).box(sx * 20, sz * 56, 1.4, 1.4, 5.6, 0.7, C.amber);
    }
    // Turntable
    s.cyl(0, 0, 19, 19.6, 2.6, 0.9, 'team', 28);
    s.cyl(0, 0, 17.4, 17.4, 3.5, 0.15, C.armorDark, 28);
    
    for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * Math.PI / 4;
        s.box(Math.cos(a) * 15.4, Math.sin(a) * 15.4, 1.4, 1.4, 3.6, 0.5, C.energyGreen, a);
    }
    // Workshop clutter in the elbows of the cross, clear of the lanes
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        s.box(sx * 38, sz * 27.4, 13, 10, 0, 2.2, C.concreteDark).box(sx * 27.4, sz * 38, 10, 13, 0, 2.2, C.concreteDark);
        block(s, sx * 38, sz * 28, 13, 9.6, 2, 9, 'team');
        fan(s, sx * 40, sz * 28, 11.2, 5);
        if (sz < 0) rollerDoor(s, sx * 38, sz * 28 + 5, 2, 6, 5.6);
        else for (const dx of [-3, 0, 3]) s.box(sx * 38 + dx, sz * 28 + 5, 1.8, 0.5, 4.4, 2, C.lamp);
        if (sx * sz > 0) for (const [x, z] of [[25.4, 34.6], [29.8, 36.6], [26, 40]]) for (const y of [2.2, 4.2]) s.cyl(sx * x, sz * z, 2.4, 2.4, y, 1.8, C.track, 12).cyl(sx * x, sz * z, 1.2, 1.2, y + 1.8, 0.1, C.black, 8);
        else for (const [x, z, paint] of [[25.4, 34.6, C.fuel], [29.6, 35.4, C.fuel], [27, 40.4, C.hazard]] as const) s.cyl(sx * x, sz * z, 2, 2, 2.2, 5, paint, 10).cyl(sx * x, sz * z, 2.1, 2.1, 4.2, 0.8, C.gunmetal, 10);
    }
    // Inspection pits and roller plates on the ramps
    for (const side of [-1, 1]) {
        s.box(0, side * 43, 6, 14, 2.6, 0.2, C.black);
        for (let i = 0; i < 5; i++) s.box(0, side * (37.6 + i * 2.7), 6, 1.2, 2.7, 0.5, C.steel);
    }
    // Robot welding arms at the two southern corners
    for (const [sx, sz] of [[-1, 1], [1, 1]]) {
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
    // The wrench everyone looks for, painted across the turntable
    s.mark(-1.5, 1.5, 20, 3.8, 4, C.white, -Math.PI / 4).mark(7.4, -7.4, 8, 10, 4.05, C.white, -Math.PI / 4).mark(9.2, -9.2, 6, 4, 4.1, C.armorDark, -Math.PI / 4);
    s.cyl(-8.6, 8.6, 4, 4, 3.5, 0.55, C.white, 12).cyl(-8.6, 8.6, 1.8, 1.8, 4, 0.12, C.armorDark, 8);
    const lamp = new Shape().cyl(0, 0, 1.5, 1.8, 0, 0.8, C.gunmetal, 8).box(0, 0, 2.6, 1.2, 0.8, 1.8, C.amber);
    return {
        parts: [
            part(s),
            part(lamp, 'spin', 'glow', [-6, 21, -15], 0.08),
        ],
    };
}

/** Gun tower on a square redoubt. */
function gunTurret(): ModelDef {
    const s = new Shape();
    // A gun tower: tall and narrow, where the pillbox is low and wide
    s.taper(0, 0, 31, 31, 28, 28, 0, 2.6, C.concreteDark);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
        s.taper(x * 11, z * 11, 6.6, 6.6, 4.4, 4.4, 2.6, 5.4, C.concrete).mark(x * 11, z * 11, 2.6, 2.6, 8.1, C.hazard);
    }
    for (const side of [-1, 1]) s.box(0, side * 12.4, 12, 2.6, 2.6, 2.4, C.sand).box(side * 12.4, 0, 2.6, 12, 2.6, 2.4, C.sand);
    s.taper(0, 0, 17, 17, 12.6, 12.6, 2.6, 11, C.concrete);
    s.box(0, 0, 15.6, 15.6, 8, 2, 'team');
    s.cyl(0, 0, 9.4, 8, 13.4, 1.4, C.armorLight, 16);
    s.cyl(0, 0, 9, 9, 14.8, 0.4, C.hazard, 16);
    const pivot: Vec3 = [0, 15.2, 0];
    const t = new Shape();
    t.loft([[7.4, -3], [7.4, 3], [3, 6.8], [-6.4, 6.4], [-9.4, 3.6], [-9.4, -3.6], [-6.4, -6.4], [3, -6.8]], 0.3, 5.4, 0.74, 'team', -0.4);
    for (const side of [-1, 1]) t.obox(2.4, 2.8, side * 6.4, 8, 3.8, 1.6, C.armor, 0, side * -0.3);
    t.box(-9.4, 0, 3.4, 8, 1, 3.8, C.armorDark);
    t.box(6.8, 0, 3.4, 9, 0.8, 4.4, C.gunmetal);
    stencil(t, '4', 1.6, 0, 5.85, 1.8);
    t.cyl(-2.8, 2.2, 1.8, 2, 5.7, 1, C.armorDark, 8);
    t.box(-2.6, -2.4, 3.2, 2.6, 5.7, 1.3, C.glass);
    const barrel = new Shape();
    // Twin guns in square jackets
    for (const z of [-2.4, 2.4]) {
        barrel.box(9.6, z, 5, 3.2, 1.7, 3, C.steelDark);
        barrel.rod(12, 3.2, z, 1.2, 6.4, C.steel, { segments: 8 }).rod(17.4, 3.2, z, 1.7, 2.8, C.black, { segments: 6 });
    }
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.6 }), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 2.6 })],
        muzzles: turretMuzzles(pivot, [[20.2, 3.2, -2.4], [20.2, 3.2, 2.4]]),
    };
}

function samSite(): ModelDef {
    const s = new Shape();
    for (const yaw of [Math.PI / 4, -Math.PI / 4]) {
        s.box(0, 0, 37, 8, 0, 2.2, C.concreteDark, yaw);
        s.box(0, 0, 32, 5, 2.2, 0.8, C.armor, yaw);
    }
    for (const [x, z] of [[-10.6, -10.6], [10.6, -10.6], [-10.6, 10.6], [10.6, 10.6]]) s.cyl(x, z, 2, 2.4, 2.6, 1.6, 'team', 8);
    s.taper(0, 0, 27, 27, 23, 23, 0, 2.8, C.concrete);
    s.cyl(0, 0, 9.6, 11, 0, 3.4, C.concrete, 12);
    s.cyl(0, 0, 8.2, 8.2, 3.4, 0.3, C.hazard, 14);
    const status = new Shape().cyl(10.6, 10.6, 1, 1, 4.2, 0.8, C.energyGreen, 8);
    const pivot: Vec3 = [0, 3.7, 0];
    const t = new Shape();
    t.cyl(0, 0, 6, 7, 0, 2, C.armorDark, 12);
    for (const side of [-1, 1]) t.taper(-1, side * 6, 9, 2.6, 5, 2.2, 1.6, 5.6, C.armor);
    // Four big missiles on one cradle: the whole site is a pointer at the sky
    const pitch = 0.62, length = 15;
    const cos = Math.cos(pitch), sin = Math.sin(pitch);
    const missiles: Shape[] = [], tips: Vec3[] = [];
    t.obox(-0.6, 6, 0, length, 2.4, 20, 'team', pitch);
    t.obox(-0.6 - cos * 7.4, 6 - sin * 7.4 + 1.4, 0, 1.8, 6, 21, C.armorDark, pitch);
    for (const z of [-10.2, 0, 10.2]) t.obox(-0.6 - sin * 1.8, 6 + cos * 1.8, z, length - 1, 2.6, 0.9, C.armorLight, pitch);
    for (const z of [-7.7, -2.7, 2.7, 7.7]) {
        const bx = -0.6 - cos * 6.4 - sin * 3, by = 6 - sin * 6.4 + cos * 3;
        const on = (d: number): Vec3 => [bx + cos * d, by + sin * d, z];
        missiles.push(new Shape().rod(...on(0), 2.1, 11, C.white, { pitch, segments: 8 }).rod(...on(8.6), 2.2, 1.2, C.hazard, { pitch, segments: 8 })
            .rod(...on(11), 2.1, 4.6, C.red, { pitch, segments: 8, endRadius: 0.15 }).obox(bx + cos, by + sin, z, 2.6, 0.5, 4, C.red, pitch));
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
    // A squat casemate: clipped rectangle, one long slit all round, sandbags piled against it
    const slabOf = (x: number, z: number): [number, number][] => [[x, z - 5], [x, 5 - z], [x - 5, -z], [5 - x, -z], [-x, 5 - z], [-x, z - 5], [5 - x, z], [x - 5, z]];
    s.loft(slabOf(17.4, 14), 0, 3, 0.95, C.concreteDark);
    s.loft(slabOf(14.4, 11), 3, 2.6, 1, C.black);
    for (const [x, z] of [[14.6, 11.2], [14.6, -11.2], [-14.6, 11.2], [-14.6, -11.2], [0, 12.6], [0, -12.6]]) s.box(x, z, 4.6, 4, 2.6, 3.2, C.concrete);
    s.loft(slabOf(17.6, 14.2), 5.6, 2, 0.93, C.concrete);
    s.loft(slabOf(16, 12.8), 7.6, 0.8, 0.94, 'team');
    // Upper tier: a second ring of concrete that carries the guns clear of the roof
    s.loft(slabOf(10.4, 8.4), 8, 3.4, 0.86, 'team').loft(slabOf(8.6, 7), 11.4, 0.5, 0.95, C.armorDark);
    for (const side of [-1, 1]) s.box(0, side * 8, 8, 0.8, 9.2, 1, C.black);
    // Roof furniture in the four corners: ammunition, a periscope, a vent and a radio mast
    crate(s, -11.4, -7.4, 8.2, 4, C.olive, 0.3);
    s.box(11.4, -7.6, 3.4, 3.4, 8.2, 2.6, C.armor).box(12.2, -7.6, 2.2, 2.2, 10.8, 1.2, C.glass);
    s.cyl(-11.6, 7.4, 1.9, 1.9, 8.2, 2.2, C.steelDark, 8).cyl(-11.6, 7.4, 2.6, 2.6, 10.4, 0.7, C.steel, 8);
    s.box(11.4, 7.4, 3, 2.4, 8.2, 1.6, C.armorDark).rod(11.4, 9.8, 7.4, 0.35, 5, C.steel, { pitch: Math.PI / 2, segments: 5 });
    for (const side of [-1, 1]) s.box(side * 7, 13.4, 4.4, 0.7, 6, 1.2, C.hazard);
    for (let i = 0; i < 9; i++) for (const side of [-1, 1]) s.box((i - 4) * 3.5, side * 15.4, 3.2, 2.6, 0, i % 2 ? 1.7 : 2, i % 2 ? C.sand : C.webbing);
    const pivot: Vec3 = [0, 11.9, 0];
    // An open mount behind a wide folded shield, where the gun tower's guns sit in a closed turret
    const t = new Shape().cyl(0, 0, 4.6, 5, 0, 0.9, C.armorDark, 12).box(0.6, 0, 4.6, 3.4, 0.9, 1.4, C.gunmetal);
    t.obox(3, 1.9, 0, 0.8, 3.8, 5.2, 'team', -0.3);
    for (const side of [-1, 1]) {
        t.obox(1.8, 1.9, side * 4.3, 0.8, 3.8, 4.4, 'team', -0.3, side * -0.6);
        t.box(-0.6, side * 2.9, 2.8, 1.8, 0.9, 1.7, C.olive);
    }
    t.obox(3.2, 3.8, 0, 0.9, 0.5, 5.2, C.armorLight, -0.3).box(-2.6, 0, 1.8, 2.4, 0.9, 1.2, C.webbing);
    t.scale(1.5);
    const barrel = new Shape();
    for (const z of [-1.1, 1.1]) barrel.rod(-1.6, 2.1, z, 0.95, 3.6, C.steelDark, { segments: 6 }).rod(2, 2.1, z, 0.7, 8, C.steel, { segments: 8 }).rod(9.6, 2.1, z, 1, 2, C.black, { segments: 8 });
    barrel.scale(1.5);
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.8 })],
        muzzles: turretMuzzles(pivot, [[17.4, 3.15, -1.65], [17.4, 3.15, 1.65]]),
    };
}

function obelisk(): ModelDef {
    // Built toward the south of its footprint so the tall spire's on-screen lift stays over the
    // footprint (and therefore under the cursor when you click it)
    const z = 12, mast = z - 2;
    const s = new Shape();
    s.taper(0, z, 38, 35, 35, 32, 0, 2.6, C.slab);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        s.mark(sx * 14.6, z + sz * 14.8, 5, 1, 2.75, C.hazard).mark(sx * 16.6, z + sz * 12.8, 1, 5, 2.75, C.hazard);
    }
    // Concrete footing with cut corners, buttressed on the diagonals
    const block = (y: number, height: number, a: number, b: number, paint: Paint, at = mast): void => {
        const cut = (r: number): [number, number][] => [[r, r * 0.6], [r * 0.6, r], [-r * 0.6, r], [-r, r * 0.6], [-r, -r * 0.6], [-r * 0.6, -r], [r * 0.6, -r], [r, -r * 0.6]];
        s.loft(cut(a).map(([x, d]) => [x, d + at]), y, height, cut(b).map(([x, d]) => [x, d + at]), paint);
    };
    block(2.6, 10, 14.4, 12, C.concrete, z);
    block(9, 2, 13.2, 12.8, 'team', z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.taper(sx * 12, z + sz * 11.4, 6, 6, 4.4, 4.4, 2.6, 7.4, C.concreteDark);
    rollerDoor(s, 0, z + 13.6, 2.6, 6, 4.6);
    // Mast: two square machine housings, girders up the corners, capacitor cells behind grilles
    const housing = (y: number, height: number, r: number, paint: Paint): void => {
        s.box(0, mast, r * 2, r * 2, y, height, paint);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(sx * r, mast + sz * r, 3, 3, y - 0.6, height + 1.4, C.armorLight);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1]]) {
            const face = (out: number, wide: number, deep: number, y0: number, sy: number, paint: Paint): void => { s.box(dx * (r + out), mast + dz * (r + out), dx ? deep : wide, dx ? wide : deep, y0, sy, paint); };
            face(0.1, r * 1.3, 0.8, y + 2, height - 4, C.black);
            for (let i = 0; i < 3; i++) face(0.4, r * 1.1, 0.8, y + 2.8 + i * (height - 4.6) / 3, 1.5, C.amber);
        }
    };
    housing(12.6, 13, 9.2, C.concrete);
    s.box(0, mast, 21.6, 21.6, 26.2, 2, 'team');
    housing(28.8, 12, 7.2, C.armor);
    // Gangway with rails, coolers in the yard, and the cables that feed the mast
    s.box(0, mast, 20, 20, 41.4, 1.2, C.steelDark);
    for (const side of [-1, 1]) {
        s.box(side * 10, mast, 0.8, 20, 42.6, 2, C.hazard).box(0, mast + side * 10, 20, 0.8, 42.6, 2, C.hazard);
        limb(s, [side * 14.6, 5, z + 6], [side * 9.4, 27, mast + 6], 1, 1, C.black);
        s.box(side * 14.6, z + 5, 4, 7, 2.6, 5.4, C.steelDark);
        for (let i = 0; i < 3; i++) s.box(side * 14.6, z + 3 + i * 2.2, 4.6, 0.9, 3, 5.6, C.steel);
    }
    // Projector: a searchlight-like drum in a yoke, its red lens turned to the south and up
    s.cyl(0, mast, 5, 6.4, 42.6, 2.4, C.armorDark, 12);
    for (const side of [-1, 1]) s.taper(side * 7.4, mast, 2, 7, 2, 4, 43.6, 10.6, C.armorLight);
    const drum = { yaw: Math.PI / 2, segments: 14 };
    s.rod(0, 50.4, mast - 6.4, 4.4, 3, C.armorDark, { ...drum, endRadius: 6 }).rod(0, 50.4, mast - 3.4, 6.2, 8, 'team', drum);
    s.rod(0, 50.4, mast + 4.4, 6.7, 1.8, C.armorLight, drum).rod(0, 50.4, mast + 6, 5.6, 0.5, C.black, drum);
    s.sphere(0, 50.4, mast + 5.6, 4.6, C.energyRed, [1, 1, 0.5], 12);
    for (const dz of [-2, 1]) s.box(0, mast + dz, 5, 1.6, 56, 1.4, C.steelDark);
    return { parts: [part(s)], muzzles: [{ pos: [0, 50.4, mast + 8], frame: 'body' }] };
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
    // Concrete pad with cut corners around the well, armour skirts between the legs
    s.loft([[23, 14], [14, 23], [-14, 23], [-23, 14], [-23, -14], [-14, -23], [14, -23], [23, -14]], 0, 1, 0.97, C.slab);
    for (const side of [-1, 1]) {
        s.box(0, side * 12.8, 20, 1.2, 14.6, 5, 'team').box(side * 12.8, 0, 1.2, 20, 14.6, 5, 'team');
        s.box(side * 18.5, 0, 6, 11, 1, 5, C.armor).box(side * 18.5, 0, 4, 9, 6, 0.8, C.armorLight);
        for (const dz of [-3, 0, 3]) s.box(side * 18.5, dz, 6.4, 1, 2, 3, C.steelDark);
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
    s.cyl(0, 0, 9.6, 9.6, 0, 1.3, C.amber, 18);
    s.cyl(0, 0, 8, 8, 0, 1.6, C.gunmetal, 16);
    return { parts: [part(s)] };
}

export const defences = { turret: gunTurret, sam_site: samSite, pillbox, obelisk, induction_rig_deployed: inductionRigDeployed };

/** Sized to the footprint in rules.json. */
export const structures = {
    conyard, power: powerPlant, refinery, barracks, factory, tech: techCenter,
    airforce_command: airforceCommand, service_depot: serviceDepot,
};
