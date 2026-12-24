import { C } from './palette.js';
import { at, exhaustAt, limb, oreLoad, part, stencil, tracks, turretMuzzles, type Vec3, wheels } from './parts.js';
import type { InfantryStyle } from './infantry.js';
import type { ModelDef, ModelPart, Muzzle } from './models.js';
import { CURVED_CREASE, Shape } from './shape.js';

/**
 * Vanguard vehicles: heavy industry on tracks and tyres. Bare grey field armour below, team paint on the
 * glacis, hood and turret, cut corners, bolted-on skirts and a white chevron. Sizes are world units, authored
 * for the footprints in rules.json. The camera looks down at 40 degrees, so roofs carry the detail.
 */

/** The regiment's mark, painted on a flat roof or hood. Points forward. */
function chevron(s: Shape, x: number, z: number, y: number, size = 1): void {
    for (const side of [-1, 1]) s.mark(x, z + side * 1.05 * size, 3.2 * size, 1.05 * size, y + 0.14, C.white, side * -0.78);
}

/** Mudguards over the tracks, with a drooping front lip and bolted side skirts. */
function fenders(s: Shape, rear: number, front: number, z: number, width: number, y: number, skirt: number): void {
    const length = front - rear, x = (front + rear) / 2;
    for (const side of [-1, 1]) {
        s.box(x, side * z, length, width, y, 0.8, C.armor);
        s.obox(front + 1.1, y - 0.25, side * z, 2.6, 0.7, width, C.armor, -0.5);
        const plates = Math.max(2, Math.round(length / 9));
        for (let i = 0; i < plates; i++) {
            const plate = length / plates;
            s.box(rear + (i + 0.5) * plate, side * (z + width / 2 - 0.1), plate - 0.7, 0.8, y - skirt, skirt + 0.5, C.armor);
        }
    }
}

/** Slatted engine deck. */
function grille(s: Shape, x: number, z: number, length: number, width: number, y: number): void {
    s.box(x, z, length, width, y, 0.4, C.gunmetal);
    for (let i = 0; i < 3; i++) s.box(x + (i - 1) * length * 0.3, z, length * 0.13, width * 0.86, y + 0.4, 0.35, C.steel);
}

/** Stub exhausts and tail lamps across the back plate. */
function tail(s: Shape, x: number, y: number, z: number): void {
    for (const side of [-1, 1]) {
        s.rod(x + 0.8, y, side * z, 0.9, 2.4, C.steelDark, { yaw: Math.PI, segments: 6 });
        s.box(x, side * (z + 2.2), 0.5, 1.4, y - 0.4, 0.9, C.red);
    }
}

function headlamps(s: Shape, x: number, y: number, z: number): void {
    // A lens in a dark housing
    for (const side of [-1, 1]) s.box(x - 0.2, side * z, 1.5, 2.6, y - 0.4, 2, C.black).rod(x + 0.4, y + 0.6, side * z, 0.75, 0.5, C.lamp, { segments: 6 });
}

/** Eight-sided turret plan: flat mantlet face, cut cheeks, narrower bustle. */
function turretPlan(front: number, rear: number, halfWidth: number): [number, number][] {
    const half: [number, number][] = [
        [front, halfWidth * 0.5], [front * 0.42, halfWidth], [rear * 0.55, halfWidth * 0.95], [rear, halfWidth * 0.62],
    ];
    return [...half, ...half.map(([x, z]): [number, number] => [x, -z]).reverse()];
}

/** Barrel with a sleeve, a bore evacuator and a slotted muzzle brake. Returns the tip. */
function cannon(s: Shape, x: number, y: number, z: number, radius: number, length: number): Vec3 {
    s.rod(x, y, z, radius * 1.5, length * 0.26, C.steelDark, { segments: 8, endRadius: radius * 1.3 });
    s.rod(x + length * 0.26, y, z, radius, length * 0.6, C.gunmetal, { segments: 8 });
    s.rod(x + length * 0.46, y, z, radius * 1.45, length * 0.16, C.steel, { segments: 8 });
    s.rod(x + length * 0.86, y, z, radius * 1.65, length * 0.14, C.black, { segments: 6 });
    return [x + length, y, z];
}

function hatch(s: Shape, x: number, z: number, y: number, radius: number): void {
    s.cyl(x, z, radius, radius * 1.15, y, 0.9, C.armorDark, 8);
    s.cyl(x, z, radius * 0.72, radius * 0.72, y + 0.9, 0.3, C.gunmetal, 8);
}

function gun(housing: Shape, barrel: Shape, tips: Vec3[], pivot: Vec3, kick: number): { parts: ModelPart[]; muzzles: Muzzle[] } {
    return {
        parts: [
            part(housing, 'turret', 'lit', pivot, undefined, { recoil: kick * 0.22 }),
            part(barrel, 'turret', 'lit', pivot, undefined, { recoil: kick }),
        ],
        muzzles: turretMuzzles(pivot, tips),
    };
}

/** Scout tank: a long bare wedge on exposed road wheels, a tiny turret set far back, a needle of a gun. */
function light(): ModelDef {
    const s = new Shape();
    tracks(s, 29, 16.4, 3.6, 5.4);
    s.profile('xy', [[-12, 1.6], [11, 1.6], [17, 2.6], [-1, 6.4], [-12.6, 6.4]], -5, 10, 'team');
    s.profile('xy', [[10, 1.9], [18, 2.4], [5.6, 5.7], [5, 4.4]], -5.4, 10.8, 'team');
    s.box(-7.4, 0, 9, 10.6, 3.4, 2.4, 'team');
    for (const side of [-1, 1]) {
        s.box(-1, side * 6.7, 16, 3.2, 4.9, 0.6, 'team');
        s.obox(-11.2, 5.8, side * 6.6, 5, 3, 3.6, C.armorDark, 0.1);
        s.rod(-13, 7.6, side * 6.6, 0.28, 7, C.gunmetal, { pitch: 1.9, segments: 4, endRadius: 0.12 });
    }
    grille(s, -9.6, 0, 4.2, 6.6, 6.4);
    headlamps(s, 11.6, 4, 3.8);
    tail(s, -13, 5.2, 2.4);
    const pivot: Vec3 = [-3.4, 6.4, 0];
    // Low arrowhead turret, a flat contrast to the heavies' cast domes
    const housing = new Shape().loft([[8.4, 1.4], [8.4, -1.4], [-3, -7.2], [-8.6, -6], [-8.6, 6], [-3, 7.2]], 0.8, 4.2, [[4.4, 1], [4.4, -1], [-3.4, -4.8], [-7.4, -4.4], [-7.4, 4.4], [-3.4, 4.8]], C.white);
    // A pale turret on a painted hull, the reverse of the Heavy Tank
    housing.loft([[3.6, 0.9], [3.6, -0.9], [-3.5, -4.4], [-7, -4], [-7, 4], [-3.5, 4.4]], 5, 0.25, 0.96, 'team');
    housing.cyl(-2, 0, 5.4, 5.8, 0, 1, C.gunmetal, 10); // stands clear of the hull on its ring
    // Smoke dischargers, a sight, and a basket of kit hung behind
    for (const side of [-1, 1]) {
        for (const i of [0, 1, 2]) housing.rod(-3.6 - i * 1.7, 4, side * 6, 0.7, 2, C.gunmetal, { pitch: 0.7, yaw: side * 0.9, segments: 5 });
    }
    housing.box(2, 2, 2.4, 1.8, 4.6, 1.3, C.gunmetal).box(3.2, 2, 0.3, 1.3, 4.9, 0.8, C.glass);
    housing.box(-10, 0, 4, 9.4, 1.2, 0.6, C.steelDark).box(-11.9, 0, 0.5, 9.4, 1.2, 2.8, C.steelDark);
    housing.rod(-10, 3, -4, 1.4, 4.6, C.sand, { yaw: Math.PI / 2, segments: 7 }).box(-10, 2.6, 2.8, 3, 1.8, 2.2, C.olive);
    stencil(housing, '14', -1, -1.6, 5.3, 1.7);
    hatch(housing, -4.4, 2.2, 5, 1.6);
    const barrel = new Shape();
    const tip = cannon(barrel, 6.4, 2.6, 0, 1.45, 16);
    const { parts, muzzles } = gun(housing, barrel, [tip], pivot, 2.2);
    return { parts: [part(s), ...parts], muzzles, emitters: [exhaustAt(-15, 5.2, 2.4)] };
}

/** Main battle tank: low and wide on bare running gear, all broad round turret and one long gun. */
function heavy(): ModelDef {
    const s = new Shape();
    tracks(s, 34, 29, 6.8, 7);
    s.profile('xy', [[-15.6, 2], [13, 2], [17.4, 5], [13.8, 7], [-16, 7]], -7.8, 15.6, C.armorDark);
    s.profile('xy', [[-4, 6.4], [17, 5.4], [8.4, 9.2], [-4, 9.2]], -7.8, 15.6, 'team');
    s.box(-10, 0, 12.4, 15.6, 6.6, 2.4, C.armor);
    for (const side of [-1, 1]) {
        s.obox(0, 7.5, side * 11.2, 29, 0.9, 6.6, C.armorLight);
        for (const x of [-9.6, 0, 9.6]) s.obox(x, 4.9, side * 14.9, 9, 4.8, 0.9, x ? 'team' : C.armorLight, 0); // skirts
        s.obox(15.4, 6.6, side * 11.2, 4.4, 0.9, 6.6, 'team', -0.5);
        for (const x of [-9.4, -2.6]) s.box(x, side * 12, 5, 3.4, 7.9, 2, C.armorDark);
        s.rod(-13.6, 9.2, side * 5.4, 1.9, 5, C.steelDark, { yaw: side * 0.001, segments: 8 }); // fuel drums
    }
    grille(s, -9.6, 0, 6, 8, 9);
    headlamps(s, 13.6, 7.3, 5.6);
    tail(s, -16.6, 6, 4);
    const pivot: Vec3 = [0.6, 9.2, 0];
    const oval = [[8.8, 3.6], [8.8, -3.6], [5, -8], [-3.4, -8.8], [-9.6, -5.6], [-10.8, 0], [-9.6, 5.6], [-3.4, 8.8], [5, 8]] as const;
    const housing = new Shape().loft(oval, 0, 2.4, 1, C.armor);
    housing.loft(oval, 2.4, 3.2, 0.7, 'team', -0.8);
    housing.box(8.6, 0, 3.6, 7.4, 0.8, 3.6, C.gunmetal);
    hatch(housing, -3, 2.9, 5.6, 2.1);
    stencil(housing, '27', -2, -2.8, 5.75, 2.1);
    for (const side of [-1, 1]) chevron(s, 7, side * 11.2, 8, 0.8);
    housing.rod(-9, 3, 4.4, 0.25, 8, C.gunmetal, { pitch: 1.8, segments: 4, endRadius: 0.1 });
    const barrel = new Shape();
    const tip = cannon(barrel, 9.6, 2.6, 0, 1.45, 17.4);
    barrel.rod(15.6, 2.6, 0, 2.05, 3.6, C.armor, { segments: 10 });
    const { parts, muzzles } = gun(housing, barrel, [tip], pivot, 2.8);
    return { parts: [part(s), ...parts], muzzles, emitters: [exhaustAt(-18.8, 6, 4), exhaustAt(-18.8, 6, -4)] };
}

/** Four independent track pods, twin guns and shoulder missile racks. */
function mammoth(): ModelDef {
    const s = new Shape();
    tracks(s, 38, 36, 9, 8, true);
    s.profile('xy', [[-17, 2.4], [14, 2.4], [18.6, 6], [15.4, 8.6], [-18, 8.6]], -9, 18, C.armorDark);
    s.profile('xy', [[-6, 8], [17.6, 7.6], [9.6, 11.8], [-6, 11.8]], -9, 18, 'team');
    s.profile('xy', [[-18.4, 7.8], [-6, 7.8], [-6, 11.4], [-16.6, 11.4]], -9, 18, C.armor);
    for (const side of [-1, 1]) {
        for (const x of [-10.8, 10.8]) {
            s.taper(x, side * 13.6, 15.6, 9.4, 11.6, 8, 8, 3.2, x > 0 ? 'team' : C.armor);
            s.box(x, side * 18, 12, 0.9, 3.6, 5, C.armorDark);
            if (x < 0) s.mark(x - 3.4, side * 13.6, 1.6, 7.6, 11.34, C.white);
            else stencil(s, '52', x, side * 13.6, 11.34, 2.4);
        }
        grille(s, -12, side * 4.4, 5.6, 6.6, 11.4);
    }
    headlamps(s, 14, 9.4, 6.4);
    tail(s, -18.4, 7.4, 4.4);
    const pivot: Vec3 = [0, 11.6, 0];
    const housing = new Shape().loft(turretPlan(9.4, -10, 8.6), 0, 6, 0.76, 'team', -0.6);
    housing.box(-10.4, 0, 3, 10, 0.8, 3.6, C.armorDark);
    housing.box(8.6, 0, 2.8, 11.6, 1.2, 3.6, C.gunmetal);
    for (const side of [-1, 1]) {
        // Missile boxes stand clear above the hull, warheads showing in their open lids
        housing.box(-1.4, side * 8.8, 5, 3.4, 1.4, 3, C.armorDark);
        housing.obox(-1, 6.6, side * 11.4, 14.4, 5.6, 7, C.armor, 0.12);
        housing.obox(-1.3, 9.6, side * 11.4, 13, 0.4, 5.8, C.black, 0.12);
        for (const x of [-5.2, -1.2, 2.8]) for (const z of [9.9, 12.9]) housing.sphere(x, 9.6 + x * 0.12, side * z, 1.35, C.red, [1, 0.8, 1], 6);
        housing.obox(6, 7.4, side * 11.4, 0.9, 6, 7.4, C.hazard, 0.12);
    }
    hatch(housing, -3, 0, 6, 2.2);
    chevron(housing, 2.6, 0, 6, 1.1);
    const barrel = new Shape();
    const tips = [-3.7, 3.7].map(z => cannon(barrel, 9.4, 3, z, 1.35, 16.6));
    const { parts, muzzles } = gun(housing, barrel, tips, pivot, 3);
    return { parts: [part(s), ...parts], muzzles, emitters: [exhaustAt(-20.6, 7.4, 4.4), exhaustAt(-20.6, 7.4, -4.4)] };
}

/** Flame tank: a long hull carrying two fat orange fuel bottles, with a stubby twin-nozzle turret up front. */
function flameTank(): ModelDef {
    const s = new Shape();
    tracks(s, 33, 21.6, 5, 5.8);
    s.profile('xy', [[-15.4, 2], [13, 2], [16.4, 4.6], [14, 6.2], [-15.8, 6.2]], -5.8, 11.6, C.armorDark);
    s.profile('xy', [[2, 5.8], [16, 5.4], [10, 8.6], [2, 8.6]], -6.2, 12.4, 'team');
    s.box(-7.4, 0, 17.4, 19.6, 6, 1.4, C.armor);
    fenders(s, 0.6, 13, 8.3, 4.8, 6, 2.2);
    for (const side of [-1, 1]) {
        const z = side * 4.7;
        s.rod(-15, 11, z, 4.3, 14.6, C.fuel, { segments: 12, open: true });
        s.sphere(-15, 11, z, 4.3, C.fuel, [0.42, 1, 1], 12).sphere(-0.4, 11, z, 4.3, C.fuel, [0.42, 1, 1], 12);
        for (const x of [-12.2, -5]) s.rod(x, 11, z, 4.5, 1.4, C.armorDark, { segments: 12 });
        s.rod(-10.6, 11, z, 4.42, 5.2, 'team', { segments: 12, open: true });
        s.rod(-1, 8, side * 4, 0.9, 6, C.steel, { segments: 6, pitch: -0.1 });
    }
    s.box(-8, 0, 9, 1.6, 13.8, 1, C.gunmetal);
    headlamps(s, 13.6, 6.4, 4.8);
    tail(s, -15.8, 4.6, 3.4);
    const pivot: Vec3 = [6, 8.4, 0];
    const t = new Shape().loft(turretPlan(5, -4.4, 4.8), 0, 4, 0.76, 'team');
    t.box(4.4, 0, 2.2, 7, 0.7, 2.7, C.gunmetal);
    hatch(t, -0.8, 0, 4, 1.5);
    const nozzles = new Shape();
    const tips = [-1, 1].map((side): Vec3 => {
        const z = side * 2.3;
        nozzles.rod(5, 2, z, 1.2, 4.6, C.gunmetal, { segments: 6, open: true });
        nozzles.rod(8.6, 2, z, 1.3, 3.4, C.steel, { segments: 8, endRadius: 2.2 });
        nozzles.rod(11.9, 2, z, 1.7, 0.4, C.exhaust, { segments: 8 });
        nozzles.rod(10.8, 2, z, 2.35, 0.8, C.goldDark, { segments: 8 }); // heat-blued rim
        return [12.4, 2, z];
    });
    return {
        parts: [
            part(s),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.3 }),
            part(nozzles, 'turret', 'lit', pivot),
        ],
        muzzles: turretMuzzles(pivot, tips),
        emitters: [exhaustAt(-18, 4.6, 3.4)],
    };
}

/** Missile tank: an open launcher on a low skirted hull. Two missiles as long as the tank, nose up. */
function stealth(): ModelDef {
    const s = new Shape();
    tracks(s, 27, 21, 4.4, 5);
    s.box(-1, 0, 25, 12.6, 1.8, 4.6, C.armorDark);
    // Cab-forward hull: crew box in the bow, open launcher deck behind it
    s.profile('xy', [[5.4, 5], [14.4, 4], [13.4, 7.6], [10.6, 10.6], [5.4, 10.6]], -5.6, 11.2, 'team');
    s.obox(12.3, 9.2, 0, 0.5, 2.6, 8.6, C.glass, 0.8);
    s.box(7.6, 0, 3.4, 10, 10.6, 0.6, C.armor);
    fenders(s, -12.6, 13, 8.3, 4.4, 5.4, 2.4);
    s.box(-4.6, 0, 16, 12.4, 6.4, 0.6, C.armor);
    for (const side of [-1, 1]) s.box(-9.6, side * 8.3, 5.6, 3.8, 6, 2.2, C.armorDark).box(2, side * 8.3, 13, 4.2, 6.2, 0.7, 'team');
    headlamps(s, 14, 5, 4.4);
    tail(s, -13, 5, 3);
    // Launcher: two big missiles on open rails, always reared up
    const pivot: Vec3 = [-3.4, 7, 0];
    const t = new Shape().cyl(0, 0, 4.8, 5.4, 0, 1.4, C.steelDark, 12);
    const pitch = 0.5, cos = Math.cos(pitch), sin = Math.sin(pitch);
    const rail = (d: number, up: number): [number, number] => [d * cos - sin * up - 0.4, 6 + d * sin + cos * up];
    for (const side of [-1, 1]) {
        limb(t, [-3, 1, side * 2.4], [...rail(-3.4, -0.6), side * 2.4], 0.9, 0.8, C.gunmetal);
        limb(t, [2.4, 1, side * 2.4], [...rail(3, -0.6), side * 2.4], 0.7, 0.6, C.steel);
    }
    t.obox(...rail(0, 0.2), 0, 13, 1.2, 4, 'team', pitch);
    const missiles = [new Shape(), new Shape()];
    const tips = [-1, 1].map((side, i): Vec3 => {
        const z = side * 4.3;
        t.obox(...rail(0, 0.4), z, 14.6, 0.9, 1.6, C.armorDark, pitch);
        for (const x of [-4.6, 3.6]) t.obox(...rail(x, 0.5), z, 1.6, 1.3, 5, C.armor, pitch);
        const m = missiles[i];
        const on = (d: number): Vec3 => [...rail(d, 3), z];
        m.rod(...on(-7.4), 2.1, 12.6, C.white, { pitch, segments: 10 });
        m.rod(...on(5.2), 2.1, 4.8, C.red, { pitch, segments: 10, endRadius: 0.1 });
        for (const d of [-3.6, 2.8]) m.rod(...on(d), 2.18, 1.1, C.hazard, { pitch, segments: 10 });
        const fin = on(-6.4);
        m.obox(fin[0], fin[1], z, 2.8, 0.6, 6.6, C.red, pitch).obox(fin[0], fin[1], z, 2.8, 6.4, 0.6, C.red, pitch);
        return on(9.8);
    });
    return {
        parts: [
            part(s),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.3 }),
            ...missiles.map((m, i) => part(m, 'turret', 'lit', pivot, undefined, { ammoSlot: i })),
        ],
        muzzles: tips.map((tip, i) => ({ pos: at(pivot, tip), frame: 'turret' as const, ammoSlot: i })),
        ammoSlots: 2,
        emitters: [exhaustAt(-15, 5, 3)],
    };
}

/** Self-propelled howitzer: a huge raised barrel on an open deck, spades at the back. */
function artillery(): ModelDef {
    const s = new Shape();
    tracks(s, 28.5, 23.4, 5.6, 5.6);
    s.profile('xy', [[-13, 2], [11, 2], [14.2, 4.8], [12, 6], [-13.4, 6]], -6.2, 12.4, C.armorDark);
    s.profile('xy', [[3, 5.6], [14, 5.2], [10, 8.2], [3, 8.2]], -6.4, 12.8, 'team');
    s.box(-5, 0, 16, 12.8, 5.6, 1.4, C.armor);
    fenders(s, -12.4, 10.6, 9, 5.2, 5.7, 2);
    // Trail legs swung out behind, each dug in with its own spade
    for (const side of [-1, 1]) {
        s.obox(-17.4, 3.6, side * 9.4, 12, 2.4, 2.6, C.armorLight, 0.14, side * -0.42);
        s.obox(-22.6, 3, side * 11.8, 1.6, 6, 7, C.hazard, 0.2, side * -0.42);
        s.rod(-14, 5.4, side * 6, 0.8, 8, C.steel, { yaw: Math.PI - side * 0.55, pitch: -0.12, segments: 6 });
    }
    for (const side of [-1, 1]) {
        s.box(-13.4, side * 6.6, 4, 1.8, 3.4, 1.6, C.hazard);
        s.box(-9, side * 9, 7, 3.6, 6.5, 2.4, C.armorDark);
        s.box(4, side * 9, 9, 4.8, 6.4, 0.7, C.armorLight);
        for (const x of [-11, -8.6, -6.2]) s.cyl(x, side * 9, 0.95, 0.95, 8.8, 2.4, C.goldDark, 6).cyl(x, side * 9, 0.1, 0.95, 11.2, 1.5, C.red, 6); // ready rounds
    }
    headlamps(s, 12, 6.2, 4.8);
    const pivot: Vec3 = [-2, 7, 0];
    const pitch = 0.56, length = 31;
    const t = new Shape().cyl(-0.6, 0, 5.4, 6, 0, 1.2, C.steelDark, 10);
    for (const side of [-1, 1]) {
        t.obox(0.6, 4.2, side * 3.7, 12, 5, 1.3, 'team', pitch);         // cradle cheeks
        t.obox(4.6, 5, side * 5.6, 1, 6, 4.4, C.armor, 0.2, side * -0.2); // gun shield
    }
    t.box(-6.6, 0, 4.4, 7, 1.2, 3.4, C.armor);
    for (const z of [-2.2, 0, 2.2]) t.rod(-8, 5.2, z, 0.95, 3.6, C.goldDark, { segments: 6, endRadius: 0.4 });
    const barrel = new Shape();
    barrel.rod(-3, 4, 0, 2.3, 9, C.steelDark, { pitch, segments: 8 });
    barrel.rod(-2, 4.2, 0, 1.45, length, C.steel, { pitch, segments: 8 });
    barrel.rod(-1, 6.9, 0, 0.9, 11, C.gunmetal, { pitch, segments: 6 });
    const ex = -2 + Math.cos(pitch) * length, ey = 4.2 + Math.sin(pitch) * length;
    barrel.rod(ex, ey, 0, 2.5, 3.2, C.black, { pitch, segments: 8 });
    for (const d of [17, 20]) barrel.rod(-2 + Math.cos(pitch) * d, 4.2 + Math.sin(pitch) * d, 0, 1.6, 1.4, C.white, { pitch, segments: 8 });
    const tip: Vec3 = [ex + Math.cos(pitch) * 3.2, ey + Math.sin(pitch) * 3.2, 0];
    return {
        parts: [
            part(s),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.6 }),
            part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 5 }),
        ],
        muzzles: turretMuzzles(pivot, [tip]),
        emitters: [exhaustAt(-13, 5, 5)],
    };
}

/** Rocket truck: eight wheels, a flat-faced cab, and a box of six tubes held up on arms behind it. */
function mlrs(): ModelDef {
    const s = new Shape();
    wheels(s, [-11, -4, 10.4], 22.6, 3.4, 3.6);
    s.box(-1, 0, 28, 12, 2.6, 3.4, C.armorDark);
    s.box(-4.4, 0, 18, 13.4, 5.8, 1.6, C.armor);
    s.profile('xy', [[5, 5.8], [14, 5.8], [14, 8], [11, 12], [5, 12]], -7, 14, 'team');
    s.obox(12.7, 10, 0, 0.8, 4.2, 11.6, C.glass, 0.64);
    s.box(14.4, 0, 1.2, 15, 3.6, 2, C.gunmetal);
    for (const side of [-1, 1]) s.box(12.7, side * 0.01 + side * 6.2, 1, 1, 8, 3.6, C.armorDark);
    chevron(s, 7.6, 0, 12, 0.9);
    for (const side of [-1, 1]) {
        s.box(10.2, side * 9.2, 8.6, 4, 6.8, 0.9, 'team');
        s.box(-7.4, side * 9.2, 14.6, 4, 6.8, 0.8, C.armor);
        s.obox(-14.6, 3.6, side * 8.4, 1.4, 5.4, 2.4, C.hazard, -0.3); // stabiliser feet
    }
    headlamps(s, 13.8, 6.2, 5);
    tail(s, -14, 4.6, 3.2);

    const pivot: Vec3 = [-4, 7.4, 0];
    const t = new Shape().cyl(0, 0, 4.4, 5, 0, 1.6, C.steelDark, 10);
    for (const side of [-1, 1]) t.box(-1, side * 3, 3, 1, 1.6, 7.4, C.steelDark); // elevation arms
    const pitch = 0.42;
    const dx = Math.cos(pitch), dy = Math.sin(pitch);   // along the tubes
    const ux = -Math.sin(pitch), uy = Math.cos(pitch);  // up the front face
    const cx = -1, cy = 9.8, len = 18.5, height = 6.4, width = 15.4;
    // Six pale tubes in open frames, so the load is plain from above and behind as well as in front
    for (const u of [1.6, -1.6]) for (const z of [-4.8, 0, 4.8]) {
        t.rod(cx - dx * len / 2 + ux * u, cy - dy * len / 2 + uy * u, z, 2.3, len, C.armorLight, { pitch, segments: 8, open: true });
        t.rod(cx - dx * (len / 2 - 0.6) + ux * u, cy - dy * (len / 2 - 0.6) + uy * u, z, 1.9, 0.2, C.black, { pitch, yaw: Math.PI, segments: 6 });
    }
    for (const [offset, paint] of [[-7, 'team'], [0, C.armorDark], [6.6, 'team']] as const) t.obox(cx + dx * offset, cy + dy * offset, 0, 2, height + 1.3, width + 0.9, paint, pitch);
    const fx = cx + dx * len / 2, fy = cy + dy * len / 2;
    t.obox(fx - dx * 0.6, fy - dy * 0.6, 0, 0.5, height * 0.8, width * 0.86, C.black, pitch);

    const rockets: Shape[] = [];
    const tips: Vec3[] = [];
    for (const u of [1.5, -1.5]) {
        for (const z of [-4.8, 0, 4.8]) {
            const sx = fx - dx * 0.8 + ux * u, sy = fy - dy * 0.8 + uy * u;
            
            const r = new Shape();
            r.rod(sx, sy, z, 1.6, 3, C.hazard, { pitch, segments: 6, endRadius: 0.2 });
            rockets.push(r);
            tips.push([sx + dx * 3, sy + dy * 3, z]);
        }
    }
    return {
        parts: [
            part(s),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.4 }),
            ...rockets.map((r, i) => part(r, 'turret', 'lit', pivot, undefined, { ammoSlot: i })),
        ],
        muzzles: tips.map((tip, i) => ({ pos: at(pivot, tip), frame: 'turret' as const, ammoSlot: i })),
        ammoSlots: rockets.length,
        emitters: [exhaustAt(-15, 4.6, 3.2)],
    };
}

/** Open-topped scout car: big wheels, windscreen, roll bar and a pintle gun. */
function jeep(): ModelDef {
    const s = new Shape();
    wheels(s, [-6.6, 6.6], 16.4, 3.2, 3.4);
    s.box(0, 0, 19, 9, 2.2, 1.8, C.armorDark);
    s.box(-1, 0, 19, 10.4, 3.8, 1.8, C.armor);
    s.profile('xy', [[2.6, 5], [10, 5], [10.4, 6.4], [9.4, 7.4], [2.6, 7.9]], -4.9, 9.8, 'team'); // hood
    chevron(s, 6.2, 0, 7.6, 0.8);
    for (const side of [-1, 1]) {
        for (const x of [-6.6, 6.6]) s.taper(x, side * 6.6, 8, 3.5, 5.6, 3, 5.6, 1.5, 'team');
        s.box(0, side * 4.9, 6, 1, 5.2, 1.9, 'team');                        // doors
        s.box(-2, side * 2.5, 2.8, 3, 5.4, 2.4, C.sand);                // seats
        s.box(-4.4, side * 4.6, 1, 1, 5.4, 5.2, C.armorLight);
    }
    s.obox(2.4, 8.4, 0, 0.6, 3.6, 9.4, C.glass, 0.42);
    s.box(-4.4, 0, 1.1, 10.2, 10.2, 1, C.armorLight);
    s.box(10.4, 0, 1.2, 10.6, 3, 1.8, C.gunmetal);                           // bumper
    headlamps(s, 10.2, 5, 3.6);
    s.rod(-11.4, 5.8, 0, 3, 2, C.track, { segments: 10 });
    s.rod(-11.6, 5.8, 0, 1.5, 0.5, C.steel, { segments: 8 });
    const pivot: Vec3 = [-6, 6, 0];
    const t = new Shape().cyl(0, 0, 0.8, 1.2, -0.6, 6.4, C.gunmetal, 6);
    t.box(0.6, 0, 4.4, 2.4, 5.6, 2.2, C.steelDark);
    for (const side of [-1, 1]) t.obox(2, 7, side * 2.1, 0.8, 4, 3.4, C.armorLight, -0.2, side * -0.35); // shield
    t.box(-0.4, 2, 2.4, 1.6, 5.8, 1.9, C.olive);
    const barrel = new Shape().rod(2.4, 6.9, 0, 1.1, 8.6, C.steel, { segments: 6 }).rod(9.6, 6.9, 0, 1.5, 2.6, C.black, { segments: 6 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.6 })],
        muzzles: turretMuzzles(pivot, [[12.2, 6.9, 0]]),
        emitters: [exhaustAt(-10.4, 2.5, 4.6)],
    };
}

/** Troop carrier: a tall slab-sided box on eight wheels, with roof hatches and a gun far forward. */
function apc(): ModelDef {
    const s = new Shape();
    wheels(s, [-10.4, -3.6, 3.2, 10], 21.4, 3.2, 3.2);
    s.box(0, 0, 25, 13, 2, 2.4, C.armorDark);
    // A boat-nosed lower hull, a troop box behind and a lower cab in front of it
    s.profile('xy', [[-14, 4], [12, 4], [16, 7.4], [12.6, 10], [-14, 10]], -7.6, 15.2, C.armor);
    s.loft([[4, 7.6], [4, -7.6], [-14, -7.6], [-14, 7.6]], 10, 7, 0.86, 'team', -0.3);
    s.profile('xy', [[3, 9.6], [13.2, 9.6], [8.8, 14], [3, 14]], -7, 14, 'team');
    s.box(-5.4, 0, 14.4, 12, 16.8, 0.5, 'team');
    for (const side of [-1, 1]) {
        // Mudguards over the wheels, plates bolted on above them
        s.box(-0.2, side * 9.2, 27.4, 3.2, 6.4, 0.8, C.armorDark);
        s.obox(14.6, 5.8, side * 9.2, 3, 0.7, 3.2, C.armorDark, -0.7);
        for (const x of [-11, -5, 1]) s.obox(x, 11.9, side * 7.8, 5.2, 4.6, 0.9, C.armor, 0, 0).box(x, side * 8.3, 2, 0.5, 11.8, 1.3, C.black);
        // Long troop doors standing on hinges, with a grab rail beside them
        s.obox(-5.4, 17.8, side * 2.9, 12.2, 0.8, 4.6, C.white, 0, 0);
        for (const x of [-9.6, -1.2]) s.box(x, side * 5.2, 1.8, 1.2, 17.2, 1.2, C.steelDark);
        s.obox(10.8, 12.3, side * 3.4, 4.4, 0.6, 5.2, C.glass, -0.785);
        s.rod(-12.4, 8.4, side * 9.2, 1.5, 7, C.sand, { segments: 8 }).box(-1.6, side * 9.2, 4, 2.4, 7.2, 2.4, C.olive);
        s.box(-14.2, side * 5.4, 1.4, 3, 9, 3, C.armorDark);
    }
    stencil(s, '35', -5.4, -2.9, 18.3, 1.6, C.gunmetal);
    chevron(s, -5.4, 2.9, 18.1, 0.9);
    s.box(-14.4, 0, 0.9, 10, 3, 10, C.armorDark);                              // rear ramp
    s.obox(15.4, 6.6, 0, 2.6, 0.9, 12.6, C.hazard, 0.75);                      // trim vane
    s.rod(13.7, 8.8, 0, 2.6, 1.3, C.track, { pitch: 0.7, segments: 12 }).rod(14.5, 9.5, 0, 1.3, 0.5, C.armorLight, { pitch: 0.7, segments: 8 }); // spare wheel
    headlamps(s, 14, 8.6, 5.6);
    const pivot: Vec3 = [6, 14, 0];
    // A cupola with a shielded machine gun over the cab: a carrier must not pass for a tank
    const t = new Shape().cyl(0, 0, 3, 3.3, 0, 1.4, C.gunmetal, 10);
    for (const side of [-1, 1]) t.obox(2.2, 3, side * 1.9, 0.7, 3.8, 2.8, C.armorLight, 0.2, side * -0.35);
    const barrel = new Shape().box(0.6, 0, 4.6, 1.5, 2.2, 1.7, C.gunmetal);
    barrel.rod(2.8, 3, 0, 0.7, 6.4, C.steel, { segments: 6 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.6 })],
        muzzles: turretMuzzles(pivot, [[9.2, 3, 0]]),
        emitters: [exhaustAt(-14.6, 11, 7)],
    };
}

/** Ore hauler: tall hopper full of ore, offset cab, wide yellow blade with teeth. */
function harvester(): ModelDef {
    const s = new Shape();
    tracks(s, 30.6, 30, 6.4, 6.4);
    s.box(-1, 0, 28, 18, 2.6, 4.8, C.armorDark);
    s.box(6, -5.4, 10.6, 9.4, 7.2, 2.8, C.armor);                            // engine bay
    grille(s, 6, -5.4, 7, 7, 10);
    // Cab
    s.box(9.4, 6.6, 9, 9, 7.2, 5.2, 'team');
    s.box(9.4, 6.6, 7.6, 8, 12.4, 2.8, C.glass);
    s.box(9.2, 6.6, 9.2, 9.2, 15.1, 1, 'team');
    // Blade
    s.profile('xy', [[14, 0.6], [16.6, 0.4], [17.6, 2.4], [16.4, 6], [17, 9], [14.4, 9]], -14.6, 29.2, C.hazard);
    s.box(15.8, 0, 2.4, 29.6, 9, 0.7, C.armorDark);
    for (let i = -3; i <= 3; i++) s.obox(18, 1.5, i * 4.4, 4.4, 1.5, 2.1, C.steel, -0.16);
    for (const side of [-1, 1]) s.box(11.4, side * 11.6, 9, 1.8, 3.4, 1.8, C.gunmetal);
    // Hopper: grey ribs, team-painted walls
    const x = -5, length = 19.4, width = 24.6;
    s.box(x, 0, length, width, 7, 2.4, C.armorDark);
    for (const side of [-1, 1]) {
        s.box(x + side * (length / 2 - 0.8), 0, 1.6, width, 9, 7.6, side > 0 ? 'team' : C.armor);
        s.box(x, side * (width / 2 - 0.8), length - 3.2, 1.6, 9, 7.6, 'team');
        s.box(x, side * (width / 2 + 0.1), length, 0.6, 14.6, 1.4, C.hazard);
        for (const rib of [-6.4, 0, 6.4]) s.box(x + rib, side * (width / 2 + 0.2), 2, 1, 8, 7.4, C.armorLight);
    }
    s.box(x, 0, length - 3.4, width - 3.4, 9, 2.6, C.gunmetal);
    oreLoad(s, x, 11, 0, length - 8, width - 8, 6);
    // Tailgate: a chute door between two rams, a ladder, lamps
    s.obox(x - length / 2 - 0.7, 10.6, 0, 1, 7, 13, 'team', -0.14);
    s.box(x - length / 2 - 1.2, 0, 1, 14, 13.4, 1.2, C.hazard);
    for (const side of [-1, 1]) {
        s.rod(x - length / 2 - 1.2, 6, side * 8.4, 0.9, 8, C.steel, { pitch: Math.PI / 2, segments: 6 });
        s.box(x - length / 2 - 0.5, side * 10.8, 0.8, 1.8, 8, 1.4, C.red);
        for (const corner of [-1, 1]) s.box(x + corner * (length / 2 - 1), side * (width / 2 - 0.9), 3, 3, 7, 10.8, C.armorDark);
    }
    s.rod(3.2, 9, -11, 1, 7, C.gunmetal, { pitch: Math.PI / 2, segments: 6 });
    const pivot: Vec3 = [9.4, 16, 6.6];
    const t = new Shape().cyl(0, 0, 0.7, 1, 0, 0.8, C.gunmetal, 6);
    t.box(0.4, 0, 2.8, 1.4, 0.6, 1.1, C.gunmetal);
    const barrel = new Shape().rod(1.6, 1.1, 0, 0.45, 4.4, C.gunmetal, { segments: 5 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 0.5 })],
        muzzles: turretMuzzles(pivot, [[6, 1.1, 0]]),
        emitters: [exhaustAt(3.2, 16, -11)],
    };
}

/** A base on wheels: eight tyres, a folded yellow crane over prefab decks. */
function mcv(): ModelDef {
    const s = new Shape();
    wheels(s, [-16.4, -6.6, 5, 15.2], 35.4, 4, 4);
    s.box(0, 0, 40, 21, 2.4, 3.2, C.armorDark);
    s.box(-1, 0, 41, 27, 5.4, 2.6, C.armor);
    // Cab
    s.profile('xy', [[11.4, 6], [21.8, 6], [21.8, 10], [18.6, 15.4], [11.4, 15.4]], -12.4, 24.8, 'team');
    s.obox(20.5, 12.6, 0, 0.9, 5.4, 21.4, C.glass, 0.54);
    for (const z of [-3.6, 3.6]) s.obox(20.6, 12.7, z, 1.2, 5.6, 1, C.armorDark, 0.54);
    s.box(21.6, 0, 1.6, 25.4, 5, 2.6, C.hazard);
    headlamps(s, 21.8, 8, 9.4);
    chevron(s, 14.6, 0, 15.4, 1.4);
    stencil(s, '01', -3.4, 9.2, 15.75, 1.7);
    for (const side of [-1, 1]) {
        s.box(14.6, side * 8.4, 4.6, 5.4, 15.4, 1, C.armorDark);
        s.gem(17.2, 16.2, side * 11, 1, C.amber);
    }
    // Prefab hull: grey container walls under team-painted roof panels
    s.box(-6.4, 0, 30, 25.4, 8, 6, C.armorLight);
    for (const x of [-20, -12.4, -4.8, 2.8, 7.8]) s.box(x, 0, 1.3, 26.4, 8, 6.4, C.armorDark);
    for (const side of [-1, 1]) {
        s.box(-6.4, side * 9.2, 28, 7, 14, 0.9, 'team');
        grille(s, 3, side * 9.2, 5, 5, 14.9);
        s.box(-8, side * 9.2, 7, 4.6, 14.9, 0.7, C.armor);
        hatch(s, -16.4, side * 9.2, 14.9, 1.9);
        for (const x of [-19.8, 9.6]) {
            s.box(x, side * 15, 4.2, 3.4, 1.8, 5, C.hazard);
            s.box(x, side * 15, 4.5, 3.7, 3.8, 1, C.black);
        }
    }
    // Crane
    s.cyl(-15, 0, 4.4, 4.8, 14, 1.8, C.steelDark, 10);
    s.box(-15, 0, 7.4, 6.6, 15.8, 3, C.hazard);
    s.box(-2.4, 0, 27, 4.4, 16.2, 2.6, C.hazard);
    for (const x of [-9, -2.4, 4.2]) s.box(x, 0, 1.4, 4.7, 16.1, 3, C.gunmetal);
    s.box(10.6, 0, 3, 4, 12, 5.6, C.gunmetal);
    s.box(-20, 0, 2, 9, 9, 4.4, C.gunmetal);
    return { parts: [part(s)], emitters: [exhaustAt(11, 15, 11)] };
}

/** Mobile extractor: a tracked drill crane, its boom lying past a half-width cab, amber coils behind. */
function inductionRig(): ModelDef {
    const s = new Shape();
    tracks(s, 34, 31, 7, 6.6);
    s.box(-1, 0, 33, 18, 2.6, 4.4, C.armorDark);
    s.box(-2, 0, 33, 25, 6.6, 2, C.armor);
    fenders(s, -16.4, 14, 12, 7, 6.6, 2.2);
    // Half cab on the right
    s.profile('xy', [[5.4, 8.4], [15.4, 8.4], [15.4, 11.4], [12.6, 16], [5.4, 16]], 2.4, 10.6, 'team');
    s.obox(14.3, 13.4, 7.7, 0.9, 4.6, 9, C.glass, 0.55);
    s.box(8.6, 13.1, 5, 0.4, 11.4, 3, C.glass);
    chevron(s, 8.4, 7.7, 16, 1);
    s.box(15.6, 0, 1.6, 26, 5, 2.4, C.hazard);
    for (const z of [-10.8, 10.8]) s.box(16, z, 1.3, 2, 7.4, 1.5, C.lamp);
    // Lattice boom reaching over the nose, with the drill on its end
    const y = 13, z = -6.4;
    for (const dz of [-2.6, 2.6]) for (const dy of [0, 4]) s.box(-0.6, z + dz, 33, 1.1, y + dy - 0.5, 1, C.hazard);
    for (let i = 0; i < 6; i++) {
        const x = -14 + i * 5.4;
        s.obox(x, y + 4, z, 7.4, 0.8, 0.9, C.hazard, 0, i % 2 ? 0.78 : -0.78);
        s.obox(x, y + 2, z + 2.6, 6.6, 0.8, 0.8, C.hazard, i % 2 ? 0.7 : -0.7);
    }
    for (const x of [-15, 9]) s.box(x, z, 2.4, 7.6, 8, 10.4, C.armorDark);
    s.rod(15.6, y + 2, z, 3.8, 2.4, C.armorDark, { segments: 12 });
    s.rod(18, y + 2, z, 3.2, 1, C.steelDark, { segments: 12 });
    s.rod(19, y + 2, z, 3, 5, C.steel, { segments: 8, endRadius: 0.3 });
    for (const d of [0.4, 1.9]) s.rod(19 + d, y + 2, z, 3.5 - d * 0.6, 0.6, C.gunmetal, { segments: 8 });
    // Induction coils
    for (const x of [-13, -2.6]) {
        s.cyl(x, 6.6, 5.4, 5.8, 8.4, 1.2, C.armorDark, 14);
        s.cyl(x, 6.6, 4.6, 4.6, 9.6, 4.4, C.amber, 14);
        for (const h of [10.4, 12.4]) s.cyl(x, 6.6, 5, 5, h, 0.8, C.gunmetal, 14);
        s.cyl(x, 6.6, 4.4, 5, 14, 1, 'team', 14);
        s.cyl(x, 6.6, 1.8, 2.2, 15, 0.8, C.steelDark, 8);
    }
    tail(s, -18, 7, 6);
    return { parts: [part(s)], emitters: [exhaustAt(-20, 7, 6)] };
}

/** Flatbed stacked with red and yellow drums under a hazard strap. Unmistakably a bomb. */
function demoTruck(): ModelDef {
    const s = new Shape();
    wheels(s, [-9.6, -2.6, 9], 21.6, 3, 3);
    s.box(0, 0, 26, 14, 2.4, 2.4, C.armorDark);
    s.profile('xy', [[3.8, 4.6], [14, 4.6], [14, 8], [11, 12], [3.8, 12]], -8, 16, 'team');
    // Ram bar, roof rack and stack: a requisitioned army truck
    for (const z of [-6, 0, 6]) s.box(15, z, 1, 1.2, 3, 5.6, C.armorDark);
    s.box(15, 0, 1.2, 15, 7.8, 1, C.armorDark);
    s.box(7, 0, 5, 12.6, 12, 0.7, C.hazard);
    for (const z of [-4, 0, 4]) s.box(7, z, 5.1, 1.7, 12.1, 0.7, C.black, 0.5);
    s.rod(4, 6, 8.8, 0.9, 10, C.steelDark, { pitch: Math.PI / 2, segments: 6 });
    s.obox(12.7, 10, 0, 0.8, 4.4, 13.4, C.glass, 0.64);
    s.box(14, 0, 1.2, 16.4, 3.4, 2.2, C.hazard);
    headlamps(s, 14, 6, 6);
    s.box(-5.4, 0, 18, 16.8, 4.8, 1, C.armor);
    for (const side of [-1, 1]) {
        s.box(-5.4, side * 8.2, 18, 1, 5.6, 3.2, 'team');
        for (const x of [-11.6, -5.4, 0.8]) s.box(x, side * 8.3, 1.8, 0.9, 5.5, 2.4, C.black);
    }
    const drums = [[-10.4, -4, 0xb02a20], [-10.4, 4, 0xb02a20], [-3, -4, 0xb02a20], [-3, 4, 0xb02a20]] as const;
    for (const [x, z, paint] of drums) {
        s.cyl(x, z, 4, 4, 5.8, 7.2, paint, 12);
        s.cyl(x, z, 4.15, 4.15, 8.2, 1.8, C.white, 12);
        s.cyl(x, z, 1.5, 1.5, 13, 0.35, C.black, 6);
    }
    s.box(-6.8, 0, 2.2, 17, 13.2, 0.5, C.black, 0.4);
    for (const z of [-5.4, 0, 5.4]) s.box(-6.8 - z * 0.42, z, 2.4, 2.4, 13.35, 0.45, C.hazard, 0.4);
    const lights = new Shape();
    for (const side of [-1, 1]) lights.gem(6.6, 12.6, side * 4.4, 1.6, C.energyRed, [1, 0.8, 1]);
    return {
        parts: [part(s), part(lights, 'body', 'glow', undefined, undefined, { blink: 16 })],
        emitters: [exhaustAt(4, 10, 8.6)],
    };
}

/** Gunship: a narrow armoured wedge with a stepped canopy, stub wings with rocket pods and a broad rotor. */
function heli(): ModelDef {
    const s = new Shape(), k = 1.3;
    // Cut from flat plate like everything else in the motor pool
    s.profile('xy', [[-8, 4], [-4, 1.6], [8, 1.6], [13, 3.4], [13, 5], [8, 6.4], [-8, 6.4]], -3.7, 7.4, C.armorDark);
    s.profile('xy', [[-9, 5.6], [12.6, 4.8], [8.6, 6.8], [6.4, 8.6], [3.2, 10], [-6, 9.4], [-9, 7.6]], -3.4, 6.8, 'team');
    for (const [x, y, length, pitch] of [[9.4, 6.9, 4, -0.66], [4.9, 9.6, 3.4, -0.45]]) s.obox(x, y, 0, length, 0.7, 6, C.glass, pitch);
    s.profile('xy', [[-7, 4.6], [-7, 7.8], [-20, 7.2], [-20, 6]], -1.6, 3.2, 'team');
    s.profile('xy', [[-15.6, 6.8], [-18.4, 6.8], [-21.4, 12.4], [-19.6, 12.4]], -0.7, 1.4, 'team');
    s.box(-13, 0, 2.6, 3.7, 5.2, 2.6, C.white);
    s.box(-17.4, 0, 2.6, 9, 6.6, 0.7, C.hazard);
    s.gem(10.6, 2, 0, 1.5, C.gunmetal);
    s.rod(10.6, 1.7, 0, 0.5, 4, C.gunmetal, { segments: 5 });
    const pods: Vec3[] = [];
    for (const side of [-1, 1]) {
        s.box(0.5, side * 3.7, 11, 0.9, 0, 0.8, C.gunmetal);
        s.box(0.3, side * 5.8, 3.4, 7, 4.3, 0.9, C.armorDark);
        s.box(-2.6, side * 3.4, 6.4, 1.6, 6.6, 2.2, C.armorLight);
        s.rod(-1.7, 3.4, side * 8, 2.3, 6.4, C.armorLight, { segments: 8 });
        s.rod(4.2, 3.4, side * 8, 1.8, 0.8, C.red, { segments: 6 });
        pods.push([5 * k, 3.4 * k, side * 8 * k]);
    }
    s.box(-1.4, 0, 8, 4.4, 9.4, 1.4, C.armorDark); // engine deck
    s.cyl(1.2, 0, 0.8, 1.6, 9, 2.4, C.gunmetal, 6);
    const rotor = new Shape();
    for (const side of [-1, 1]) {
        rotor.box(side * 5.8, 0, 10.4, 1.5, 0, 0.35, C.black);
        rotor.box(0, side * 5.8, 1.5, 10.4, 0, 0.35, C.black);
        rotor.box(side * 10.4, 0, 1.8, 1.35, 0, 0.4, C.hazard);
        rotor.box(0, side * 10.4, 1.35, 1.8, 0, 0.4, C.hazard);
    }
    rotor.cyl(0, 0, 1.4, 1.7, -0.2, 0.8, C.steelDark, 6);
    const tailRotor = new Shape().box(0, 0, 0.6, 0.2, -2.6, 5.2, C.black).box(0, 0, 5.2, 0.2, -0.3, 0.6, C.black);
    return {
        parts: [
            part(s.scale(k)),
            part(rotor.scale(k), 'spin', 'lit', [1.2 * k, 11.3 * k, 0], 0.85),
            part(tailRotor.scale(k), 'spin', 'lit', [-19.8 * k, 9.8 * k, 1 * k], 1.1, { spinAxis: 'z' }),
        ],
        muzzles: pods.map(pos => ({ pos, frame: 'body' as const })),
    };
}

/** Jump jet: grey airframe, team-painted wing tips, spine and tail, big shoulder intakes. */
function harrier(): ModelDef {
    const s = new Shape(), k = 1.24;
    s.rod(-10.4, 3.6, 0, 2.7, 12, C.armorLight, { endRadius: 3.1, segments: 8 });
    s.rod(1.6, 3.6, 0, 3.1, 7.4, 'team', { endRadius: 2.1, segments: 8 });
    s.rod(9, 3.6, 0, 2.1, 4.4, C.armorDark, { endRadius: 0.2, segments: 8 });
    s.sphere(4.6, 5.5, 0, 1.6, C.glass, [2.2, 0.95, 0.95], 8);
    s.box(-3.4, 0, 10, 2.2, 5.8, 0.7, 'team');
    const missiles = new Shape();
    const muzzles: Muzzle[] = [];
    for (const side of [-1, 1]) {
        s.profile('xz', [[-7, side], [5.6, side], [-2, 8 * side], [-7, 8 * side]], 3, 1.2, C.armorLight);
        s.profile('xz', [[-7, 8 * side], [-2, 8 * side], [-5, 12 * side], [-7.8, 12 * side]], 3, 1.2, 'team');
        if (side > 0) stencil(s, '03', -3.6, 4.4, 4.35, 1.3);
        else chevron(s, -3.6, -4.4, 4.25, 0.7);
        s.profile('xz', [[-11.4, side], [-7, side], [-10.6, 5.8 * side], [-12.6, 5.8 * side]], 3.9, 0.6, 'team');
        s.rod(-4.6, 3.7, 2.7 * side, 1.3, 8.4, C.armorDark, { segments: 8, endRadius: 1.8 });
        s.box(3.7, 2.2 * side, 0.4, 2.2, 2.6, 2.2, C.black);
        s.box(-2.6, side * 6.5, 2.8, 0.7, 2, 1.2, C.gunmetal);
        missiles.rod(-3.7, 1.8, side * 6.5, 0.7, 5.6, C.white, { segments: 6 });
        missiles.rod(1.9, 1.8, side * 6.5, 0.7, 1.5, C.red, { segments: 6, endRadius: 0.1 });
        muzzles.push({ pos: [3.4 * k, 1.8 * k * 1.35, side * 6.5 * k], frame: 'body', ammoSlot: 0 });
    }
    s.taper(-9.5, 0, 4.6, 0.7, 2.2, 0.5, 4.6, 4.4, 'team', -1.8);
    s.gem(-10.8, 3.6, 0, 1.5, C.exhaust, [1.3, 0.9, 0.9]);
    // One ammo point (RULES harrier.ammo): both underwing missiles belong to slot 0
    return {
        parts: [part(s.scale(k, k * 1.35, k)), part(missiles.scale(k * 1, k * 1.35, k), 'body', 'lit', undefined, undefined, { ammoSlot: 0 })],
        muzzles,
        ammoSlots: 1,
    };
}

// ---------------------------------------------------------------------------------------------
// Infantry. One uniform: the tool, the headgear, the pack and the build tell the specialists apart.
// ---------------------------------------------------------------------------------------------

export const vanguardCrew: Record<string, InfantryStyle> = {
    rifle: {
        build: 'trooper', lean: -0.08, crouch: 0.5, helmet: 'team', torso: 'team', vest: C.armorLight, stride: 2.4,
        grips: [[7.4, 9.9, 1.6], [3, 9.5, 2.3]],
        headgear: s => s.cyl(1.2, 0, 3.1, 3.3, 11.8, 0.5, C.armorDark, 10),
        gear: s => {
            // The plain soldier: nothing on the back but a roll at the belt, and a long rifle at the hip
            s.rod(-3.4, 6.6, -3.4, 1.5, 6.8, C.sand, { yaw: Math.PI / 2, segments: 8 });
            s.box(-2.8, 0, 1.6, 4, 7.4, 3.4, C.armorLight);
            // Shouldered, the eye behind the sight
            s.profile('xy', [[0.6, 9.4], [0.6, 11.4], [3.4, 11.4], [3.4, 10.2]], 1.7, 1.1, C.camo); // stock
            s.box(5.4, 2.2, 4.6, 1.5, 10, 1.7, C.gunmetal).box(8.6, 2.2, 2.6, 1.3, 10.1, 1.4, C.camo);
            s.box(5, 2.2, 3.4, 0.7, 11.7, 0.6, C.steel).rod(4.2, 12.6, 2.2, 0.6, 2.4, C.black, { segments: 6 });
            s.rod(9.8, 10.9, 2.2, 0.5, 2.8, C.steel, { segments: 6 }).rod(12, 10.9, 2.2, 0.75, 1.4, C.black, { segments: 6 });
            s.obox(5.8, 8.8, 2.2, 1.4, 2.8, 1, C.black, 0.25);
        },
        muzzle: [13.4, 10.9, 2.2],
    },
    rocket: {
        build: 'trooper', helmet: 'teamDark', pads: 'left', stride: 2.6, crouch: 0.7,
        grips: [[4.6, 11.4, 4.4], [0.6, 10.6, 5]],
        gear: s => {
            s.rod(-7.4, 13.4, 5, 1.7, 13.4, C.sand, { segments: 8 });
            s.rod(-9.2, 13.4, 5, 2.7, 2.4, C.gunmetal, { segments: 8, endRadius: 1.6 });
            for (const x of [-3.6, 1.8]) s.rod(x, 13.4, 5, 1.8, 1.1, C.white, { segments: 8 });
            s.rod(4.8, 13.4, 5, 2, 1.5, C.gunmetal, { segments: 8 });
            s.box(0.8, 6.8, 2, 1.2, 13.2, 1.8, C.gunmetal).box(3.6, 4.8, 0.8, 0.8, 10.4, 1.8, C.black).box(0.4, 5, 0.9, 0.9, 10, 2.2, C.black);
            s.box(-3.2, -0.6, 2.4, 4.4, 5.8, 4, C.armorDark);
        },
        ammo: s => s.rod(6, 13.4, 5, 1.55, 3.2, C.red, { segments: 8, endRadius: 0.2 }),
        muzzle: [9.2, 13.4, 5],
    },
    engineer: {
        build: 'trooper', stride: 1, helmet: C.hazard, vest: 'team', upperArms: C.hivis, pads: 'none', torso: C.hivis, legs: C.pants, sleeves: C.hivis,
        grips: [[3.5, 8.3, -3.6], [2.4, 6.5, 4.8]],
        headgear: s => {
            s.box(0.7, 0, 3.8, 1.2, 14.5, 0.8, C.white);
        },
        gear: s => {
            s.box(2.4, 5.1, 6.8, 3.2, 2.2, 3.8, 'team');
            s.box(2.4, 5.1, 7.1, 3.5, 4.8, 0.7, C.steelDark);
            for (const side of [-1, 1]) s.rod(0.2, 8.7, side * 4.1, 1.5, 0.8, C.white, { pitch: 1.2, segments: 6 }); // reflective armbands
            s.box(2.4, 5.1, 2.6, 1, 6, 1.2, C.gunmetal);
            // A spanner as long as an arm
            const outline = [[-1.6, 0.8], [5, 0.8], [6, 2.6], [8, 3], [10.4, 2.2], [10, 1], [8, 0.9], [7.6, 0], [8, -0.9], [10, -1], [10.4, -2.2], [8, -3], [6, -2.6], [5, -0.8], [-1.6, -0.8]];
            s.profile('xy', outline.map(([along, across]): [number, number] => [3.5 + along * 0.5 - across * 0.87, 8.3 + along * 0.87 + across * 0.5]), -4.4, 1.6, C.steel);
        },
    },
    medic: {
        build: 'trooper', stride: 2.5, lean: -0.05, pads: 'cap', vest: C.white,
        grips: [[3.3, 9.2, -1.4], [3.7, 7.8, 3.4]],
        headgear: s => {
            // A flat helmet crown keeps the medical marking visible from every heading.
            s.cyl(0.9, 0, 3.35, 3.5, 11.6, 0.7, C.armorDark, 10);
            s.cyl(0.9, 0, 2.6, 3.1, 12.3, 2, C.white, 10);
            s.box(3.1, 0, 0.7, 2.6, 11.4, 0.8, C.black);
            s.box(0.9, 0, 5.1, 1.6, 14.3, 0.2, C.red);
            s.box(0.9, 0, 1.6, 5.1, 14.3, 0.22, C.red);
        },
        gear: s => {
            s.box(-3.5, 0, 3.2, 6.2, 5.6, 5.4, C.white);
            s.box(-3.5, 0, 3.4, 1.2, 5.4, 5.7, C.red); // one strap, so that the cross on the helmet stands alone
            s.obox(2.6, 9.4, -1.6, 0.6, 5.4, 1.3, C.red, 0.3, 0.5); // satchel strap
            s.box(3.4, 4, 4, 3, 4.6, 3.2, C.white);
            s.box(3.4, 4, 4.2, 1, 5.7, 1, C.red);
        },
        muzzle: [5.4, 7.6, 4],
    },
    sniper: {
        build: 'trooper', kneels: true, pads: 'none', vest: C.armorLight, sleeves: C.camo, girth: 0.98, stride: 1.4,
        grips: [[5.7, 8.7, 1.6], [2.6, 8, 2.4]],
        headgear: s => {
            // Deep hood instead of a helmet
            s.dome(-0.3, 0, 12, 3, C.sand, 1, 8);
            s.cyl(-0.6, 0, 3, 3.9, 9.4, 2.7, C.sand, 8);
            s.rod(-0.2, 12.4, 0, 3.1, 1.5, C.camo, { segments: 8, endRadius: 2.7, open: true }); // its rolled rim
            s.box(3.2, 0, 0.8, 3, 12, 1.1, C.black); // dark glasses
        },
        gear: s => {
            // A pale scrim cloak thrown back over the shoulders, and a very long rifle
            const cloak = [[-0.6, -2.8], [-1.4, -5.2], [-4, -5.4], [-6.4, -3], [-6.8, 0], [-6.4, 3], [-4, 5.4], [-1.4, 5.2], [-0.6, 2.8]] as const;
            s.loft(cloak, 2.2, 8.2, 0.5, C.sand, 0.8, CURVED_CREASE);
            // Its hem hangs in tatters
            for (let i = 1; i < 8; i++) {
                const [x, z] = cloak[i], [nx, nz] = cloak[Math.min(i + 1, 8)];
                s.facet([x, 2.3, z], [nx, 2.3, nz], [(x + nx) * 0.56, 1.5, (z + nz) * 0.56], i % 2 ? C.camo : C.sand);
            }
            s.taper(-1.6, 0, 7, 8.8, 4.4, 6, 8.4, 2.4, 'teamCloth', 0.7);
            for (const [x, y, z] of [[-5.4, 4.6, 2.6], [-2.8, 3.6, -5], [-2.6, 3.4, 5]]) s.gem(x, y, z, 1.8, C.olive, [1, 1.3, 0.6], z);
            s.box(6.6, 2.1, 9, 1.5, 8.6, 1.7, C.sand);
            s.box(13, 2.1, 9, 0.8, 9, 0.8, C.gunmetal);
            for (const side of [-1, 1]) limb(s, [11, 8.8, 2.1], [12, 1.6, 2.1 + side * 2.4], 0.4, 0.3, C.steel); // bipod
            s.rod(2, 11.1, 2.1, 1, 5.4, C.gunmetal, { segments: 6 });
            s.rod(17.2, 9.4, 2.1, 0.75, 2.6, C.steelDark, { segments: 6 });
            for (const x of [17.7, 18.8]) s.box(x, 2.1, 0.5, 2.1, 8.9, 1, C.black);
        },
        muzzle: [19.4, 9.5, 2.1],
    },
    flamer: {
        build: 'trooper', pads: 'cap', helmet: C.gunmetal, head: C.black, vest: C.gunmetal, torso: C.soot, legs: C.soot, sleeves: C.soot, girth: 1.08, crouch: 0.5, straddle: 1.25,
        headgear: s => s.box(3.5, 0, 0.8, 3.4, 11.9, 1.1, C.exhaust),
        gear: s => {
            for (const z of [-2.8, 2.8]) {
                s.cyl(-4.4, z, 2.6, 2.6, 3.8, 8.6, C.fuel, 8);
                s.dome(-4.4, z, 12.4, 2.6, C.fuel, 0.6, 8);
                s.cyl(-4.4, z, 2.75, 2.75, 8.2, 1, C.gunmetal, 8);
            }
            s.rod(0.8, 9, 1.4, 0.9, 7.6, C.gunmetal, { segments: 8, endRadius: 1.1 });
            s.rod(7.4, 9, 1.4, 1.1, 1.6, C.steel, { segments: 8, endRadius: 1.8 });
            s.rod(2.6, 10.8, 0, 1.3, 2, C.steelDark, { segments: 6, pitch: -0.2 }); // respirator
            s.rod(8.9, 9, 1.4, 1.35, 0.4, C.exhaust, { segments: 8 }); // pilot light in the mouth
        },
        muzzle: [9.6, 9, 1.4],
    },
    grenadier: {
        build: 'trooper', helmet: C.olive, vest: C.olive, lean: 0.14, girth: 1.14, stride: 2.8, crouch: 0.8, straddle: 1.2,
        grips: [[7, 8.4, 2.6], [1.8, 6.6, 3.8]],
        headgear: s => s.box(0.6, 0, 3.6, 1.3, 14.9, 0.6, C.black),
        gear: s => {
            // A stubby revolver launcher at the hip, tilted up to lob, and a drum of spare rounds flat on the back: a disc from every heading
            const pitch = 0.42, on = (d: number): Vec3 => [2.4 + d * Math.cos(pitch), 7.4 + d * Math.sin(pitch), 3.4];
            s.rod(...on(-3), 0.8, 3.4, C.gunmetal, { pitch, segments: 6 });
            s.rod(...on(0.6), 2.1, 2.8, C.steel, { pitch, segments: 8 }).rod(...on(1.4), 2.25, 0.9, C.hazard, { pitch, segments: 8 });
            s.rod(...on(3.4), 1.2, 4.2, C.steelDark, { pitch, segments: 8 }).rod(...on(7), 1.6, 1.4, C.black, { pitch, segments: 8 });
            s.box(-3.6, 0, 2.6, 5, 5.4, 4.6, C.webbing);
            s.cyl(-4.6, 0, 4.5, 4.5, 9.6, 2.2, C.olive, 10).cyl(-4.6, 0, 3.7, 4.2, 11.8, 0.5, C.white, 10);
            for (let i = 0; i < 5; i++) s.cyl(-4.6 + Math.cos(i * 1.257) * 2.2, Math.sin(i * 1.257) * 2.2, 0.8, 0.9, 12.2, 0.6, C.black, 5);
        },
        muzzle: [10, 10.8, 3.4],
    },
    commando: {
        build: 'trooper', pads: 'none', upperArms: C.skin, beret: 0xd42822, vest: 'team', sleeves: C.skin, girth: 1.34, stride: 1.4, straddle: 1.5, crouch: 0.5, lean: 0.06,
        grips: [[5.2, 8.2, 0.8], [2, 7.9, 3]],
        gear: s => {
            // Minigun slung low, fed from a drum on the back: twice the breadth of a rifleman
            s.rod(-4.4, 7.6, -3.4, 3, 6.8, C.armorLight, { yaw: Math.PI / 2, segments: 12 });
            for (const z of [-3.6, 2.2]) s.rod(-4.4, 7.6, z, 3.2, 1.2, C.steel, { yaw: Math.PI / 2, segments: 12 });
            s.box(3.4, 2.2, 5.6, 3.6, 6.9, 3.4, C.armorLight);
            for (const [y, z] of [[9.8, 2.2], [7.7, 1], [7.7, 3.4]]) s.rod(6, y, z, 0.85, 6.4, C.steel, { segments: 6 });
            for (const x of [6.4, 10.4]) s.rod(x, 8.4, 2.2, 2.5, 1.1, C.gunmetal, { segments: 8 });
            // A belt of linked rounds, sagging from the drum to the gun
            const belt = (t: number, z: number): Vec3 => [-4 + 6.6 * t, 8 - Math.sin(t * Math.PI) * 1.8 + z * 0.35, 3.6 + Math.sin(t * Math.PI) * 2.2 + z];
            const steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
            s.ribbon(steps.map(t => belt(t, -0.9)), steps.map(t => belt(t, 0.9)), C.goldDark);
            for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) limb(s, belt(t, -0.8), belt(t, 1.2), 0.45, 0.45, C.goldLight);
            for (const side of [-1, 1]) s.obox(3.2, 8.8, side * 1.2, 0.8, 1.3, 5, C.goldDark, 0, side * 0.1);
        },
        muzzle: [12.6, 8.4, 2.2],
    },
    hijacker: {
        build: 'trooper', pads: 'cap', helmet: C.gunmetal, vest: C.soot, torso: C.soot, legs: C.soot, sleeves: C.soot, upperArms: C.soot, head: C.black, girth: 0.94, stride: 1.4, crouch: 0.9, lean: -0.06,
        grips: [[3.6, 7, -3], [3.6, 7.6, 3]],
        headgear: s => {
            s.box(3.5, 0, 0.8, 3.5, 11.9, 1.2, C.amber);
            s.box(0.6, 0, 3.6, 1.3, 14.9, 0.6, 'team');
        },
        gear: s => {
            // Signals pack with a dish over the shoulder: nobody else carries anything round
            s.box(-3.7, 0, 2.8, 5.6, 5.4, 5.2, C.armor);
            s.box(-3.7, 0, 3, 1.3, 5.2, 5.6, C.hazard);
            s.box(-4, 0, 2.6, 2.6, 10.6, 1.2, C.steelDark); // turntable and yoke
            for (const z of [-1.1, 1.1]) limb(s, [-4, 11.4, z], [-4.6, 14.4, z], 0.45, 0.45, C.steelDark);
            s.rod(-4.4, 13.2, 0, 1.1, 1.6, 'team', { pitch: 1.32, endRadius: 3.9, segments: 12 });
            s.rod(-4, 14.8, 0, 3.3, 0.3, C.armorLight, { pitch: 1.32, segments: 12 }).rod(-3.95, 14.95, 0, 1.8, 0.3, C.steelDark, { pitch: 1.32, segments: 8 });
            limb(s, [-4, 15, 0], [-3.5, 17.6, 0], 0.4, 0.3, C.gunmetal);
            s.rod(-4.4, 10, -2.6, 0.3, 9, C.black, { pitch: Math.PI / 2, segments: 4 }); // whip aerial
            // Slicing deck: a keyboard and a hinged screen with lines of text on it
            s.box(4, 0, 2.6, 6, 7, 0.7, C.gunmetal).mark(4, 0, 1.6, 4.8, 7.8, C.steel);
            s.obox(6.2, 8.7, 0, 0.7, 3.4, 6, C.gunmetal, -0.7);
            for (const [up, width] of [[1, 3.4], [0.2, 4.4], [-0.6, 2.6]]) s.obox(5.85 + up * 0.62, 9 + up * 0.76, (width - 4.6) / 2, 0.2, 0.5, width, C.energyGreen, -0.7);
            s.sphere(-3.4, 17.7, 0, 1.1, C.amber, [1, 1, 1], 6);
        },
    },
};

export const vanguardVehicles = {
    light, heavy, mammoth, flame_tank: flameTank, stealth, artillery, mlrs, jeep, apc, harvester, mcv,
    induction_rig: inductionRig, demo_truck: demoTruck, heli, harrier,
};
