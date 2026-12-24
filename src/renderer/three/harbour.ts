import { capsule, course, plan, roundedRect } from './curves.js';
import type { ModelDef } from './models.js';
import { at, limb, oreLoad, part, turretMuzzles, type Vec3 } from './parts.js';
import { AIRBASE_PAD_HEIGHT, AIRBASE_SLOT_OFFSETS } from './projection.js';
import { type Outline, type Paint, Shape } from './shape.js';
import { TIDE } from './tidebound.js';

/**
 * Tidebound buildings. Same footprints, doors, landing slots and heights as the shared blueprints in
 * structures.ts, but a harbour instead of a barracks town: rounded quays, pearl shells, brass ribs, basins of
 * sea water and sails. No right angle that a Vanguard engineer would recognise.
 */
const { keel, slate, ivory, ivoryShade, quay: stone, brass, silk, sea, shallows, water, deep, ember } = TIDE;

/** Rounded stone quay with a dark kerb and mooring lamps at the corners. */
function quay(s: Shape, w: number, h: number, radius: number, lamps = true): void {
    const outline = roundedRect(w - 1, h - 1, radius);
    course(s, outline, 0, 1.4, 0, 0.8, slate);
    course(s, outline, 1.4, 0.6, 1, 1.2, brass);
    course(s, outline, 1.4, 0.8, 2.2, 2.4, stone);
    // A border of pale setts let into the paving, lined with brass
    for (const [step, inset, paint] of [[1, 7, brass], [2, 7.8, ivoryShade], [3, 10.6, brass], [4, 11.4, stone]] as const) s.loft(roundedRect(w - inset * 2, h - inset * 2, Math.max(4, radius - inset)), 2, 0.2 + step * 0.16, 1, paint);
    if (!lamps) return;
    const x = w / 2 - radius * 0.36, z = h / 2 - radius * 0.36;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bollard(s, sx * x, sz * z, 2.2);
}

function bollard(s: Shape, x: number, z: number, y: number): void {
    s.cyl(x, z, 1.1, 1.6, y, 2.4, keel, 8);
    s.sphere(x, y + 3.2, z, 1.3, sea, [1, 1, 1], 6);
}

/** Sunken pool: brass rim, still water, a lit edge. */
function basin(s: Shape, outline: Outline, y: number): void {
    course(s, outline, y, 1.2, 0, 0.3, ivory);
    course(s, outline, y + 0.5, 0.8, 1, 1, sea);
    course(s, outline, y + 0.7, 0.6, 1.6, 1.6, shallows);
    course(s, outline, y + 0.7, 0.7, 4.2, 4.2, water);
}

/** Triangular sail between a mast head and two sheets, bellying to one side. */
function sail(s: Shape, head: Vec3, tack: Vec3, clew: Vec3, belly: number, paint: Paint): void {
    const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const steps = [0, 0.25, 0.5, 0.75, 0.97];
    const luff = steps.map(t => mix(tack, head, t)), leech = steps.map(t => mix(clew, head, t));
    const middle = steps.map((t, i): Vec3 => {
        const p = mix(luff[i], leech[i], 0.5);
        return [p[0], p[1] + belly * 0.4 * (1 - t), p[2] + belly * (1 - t)];
    });
    s.ribbon(luff, middle, paint).ribbon(middle, leech, paint);
}

/** Curved boom sweeping up and over, drawn as short rods. Returns its tip. */
function boom(s: Shape, x: number, y: number, z: number, reach: number, rise: number, yaw: number, radius: number, paint: Paint): Vec3 {
    let previous: Vec3 = [x, y, z];
    for (let i = 1; i <= 6; i++) {
        const t = i / 6 * Math.PI / 2;
        const r = (1 - Math.cos(t)) * reach;
        const next: Vec3 = [x + Math.cos(yaw) * r, y + Math.sin(t) * rise, z + Math.sin(yaw) * r];
        const run = Math.hypot(next[0] - previous[0], next[2] - previous[2]);
        const thick = radius * (1 - i / 6 * 0.45);
        s.rod(...previous, thick, Math.hypot(run, next[1] - previous[1]) + 0.4, i % 2 ? paint : brass,
            { pitch: Math.atan2(next[1] - previous[1], run), yaw, segments: 8 });
        previous = next;
    }
    return previous;
}

const shifted = (outline: Outline, x: number, z: number): [number, number][] => outline.map(([px, pz]) => [px + x, pz + z]);

/**
 * A vault like a filled sail: pointed mouth to the south, back running down to the quay. `half` wide to either
 * side and `rise` tall at the mouth, `run` long.
 */
function sailVault(s: Shape, x: number, y: number, z: number, half: number, rise: number, run: number): void {
    const rows = 6, across = 8, rake = rise * 0.24;
    const point = (row: number, k: number): Vec3 => {
        const u = row / rows * Math.PI / 2, v = k / across * 2 - 1, arch = 1 - Math.abs(v) ** 1.7;
        return [x + v * half * Math.cos(u) ** 0.8, y + arch * rise * Math.cos(u) ** 0.9, z + rake * arch * Math.cos(u) - run * Math.sin(u)];
    };
    const line = (k: number, from: number, to: number): Vec3[] => Array.from({ length: to - from + 1 }, (_, i) => point(from + i, k));
    for (let k = 0; k < across; k++) {
        s.ribbon(line(k, 0, 1), line(k + 1, 0, 1), ivory).ribbon(line(k, 1, rows), line(k + 1, 1, rows), 'team');
        limb(s, point(0, k), point(0, k + 1), 0.9, 0.9, brass);
        // Glazed mouth, set back under the rim
        const deep = (p: Vec3): Vec3 => [x + (p[0] - x) * 0.94, y + (p[1] - y) * 0.92, p[2] - 2.6];
        s.facet(deep(point(0, k)), deep(point(0, k + 1)), [x, y, z - 2.6], keel);
        if (k > 0) limb(s, [x + (k / across * 2 - 1) * half * 0.9, y, z - 2], deep(point(0, k)), 0.5, 0.4, k === across / 2 ? brass : slate);
    }
    for (let row = 1; row < rows; row++) limb(s, point(row, across / 2), point(row + 1, across / 2), 0.8, 0.8, brass);
    s.box(x, z - 1.6, half * 1.1, 0.5, y + rise * 0.24, rise * 0.12, sea);
}

/** Shipyard: three sail vaults, one behind the other, beside a basin with a hull on the stocks. */
function conyard(w: number, h: number): ModelDef {
    const s = new Shape();
    quay(s, w, h, 24);
    const base = shifted(roundedRect(54, 72, 16), -15, -4);
    course(s, base, 2.2, 2.2, 0, 0.6, ivoryShade);
    course(s, base, 4.2, 0.3, 0.6, 0.6, brass);
    course(s, base, 4.3, 0.4, 1.6, 1.6, stone);
    sailVault(s, -15, 4.6, -6, 26, 28, 30);
    sailVault(s, -15, 4.6, 12, 20.6, 19, 20);
    sailVault(s, -15, 4.6, 25, 14, 11.4, 14);
    s.box(-15, 34, 13, 8, 2.2, 1.4, ivory);
    // Fitting-out basin with a half-planked hull
    const pool = shifted(roundedRect(24, 62, 11), 28, 6);
    basin(s, pool, 2.2);
    const hull = shifted(plan([[-19, 0], [-15, 5.6], [4, 6.6], [20, 0]]).map(([x, z]) => [z, x]), 28, 6);
    course(s, hull, 3, 3, 1.6, 0.4, keel);
    course(s, hull, 6, 1.2, 0.4, 0, ivory);
    course(s, hull, 7.2, 0.2, 1.2, 1.2, slate);
    for (const z of [-8, -1, 6, 13, 20]) {
        s.box(28, z, 12.4 - Math.abs(z - 6) * 0.22, 1, 7.2, 1.2, brass);
        s.rod(28, 7, z, 0.5, 4 - Math.abs(z - 6) * 0.08, brass, { pitch: Math.PI / 2, segments: 5 });
    }
    // Swan-neck crane
    s.cyl(16, -36, 4.4, 5, 2, 5, slate, 14);
    s.cyl(16, -36, 3.6, 3.6, 7, 1.4, brass, 14);
    const tip = boom(s, 16, 8, -36, 22, 23, 1.05, 2.6, ivory);
    s.rod(tip[0], tip[1], tip[2], 0.35, 12, keel, { pitch: -Math.PI / 2, segments: 4 });
    s.box(tip[0], tip[2], 5, 5, tip[1] - 14, 2, brass, 0.4);
    for (const [x, z, r] of [[-38, 38, 3.4], [-30, 41, 2.4]]) s.cyl(x, z, r, r, 2.2, 3, brass, 10).cyl(x, z, r * 0.6, r * 0.6, 5.2, 0.3, keel, 10);
    return { parts: [part(s)], emitters: [{ pos: [16, 9, -36], kind: 'steam' }] };
}

/** Tide engine: a captive sphere of sea light turning over a round basin, gripped by three pearl fins. */
function powerPlant(w: number, h: number): ModelDef {
    const s = new Shape();
    quay(s, w, h, 26, false);
    basin(s, plan([[-24, 0], [-17, 17], [0, 24], [17, 17], [24, 0]], 3), 2.2);
    s.cyl(0, 0, 9, 13, 3.4, 5, ivory, 20);
    s.cyl(0, 0, 9.4, 9.4, 8.4, 1.2, brass, 20);
    s.cyl(0, 0, 6, 8.6, 9.6, 4, slate, 16);
    s.sphere(0, 22, 0, 10.4, sea, [1, 1, 1], 16);
    for (const y of [16, 22, 28]) {
        const r = Math.sqrt(10.4 ** 2 - (y - 22) ** 2) + 0.7;
        s.cyl(0, 0, r, r, y - 0.6, 1.2, brass, 20);
    }
    s.cyl(0, 0, 2, 5, 31.6, 3, ivory, 14).cyl(0, 0, 0.7, 1.2, 34.6, 3.2, brass, 8);
    const steam: Vec3[] = [];
    for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + i * Math.PI * 2 / 3;
        const fin = (r: number, y: number, side: number): Vec3 =>
            [Math.cos(a) * r - Math.sin(a) * side, y, Math.sin(a) * r + Math.cos(a) * side];
        // Tapering horn: outer face in team paint, flanks in pearl
        const outer: [number, number, number][] = [[23, 2, 5.4], [22, 11, 4.8], [18.6, 21, 3.8], [13.4, 29, 2.2], [10.4, 33, 0.6]];
        const inner: [number, number, number][] = [[14, 2, 4.6], [14.8, 11, 4], [13.4, 20, 3], [10.6, 27, 1.8], [9.6, 32, 0.5]];
        const line = (rows: typeof outer, sign: number) => rows.map(([r, y, half]) => fin(r, y, half * sign));
        s.ribbon(line(outer, -1), line(outer, 1), 'team');
        s.ribbon(line(inner, -1), line(inner, 1), ivoryShade);
        for (const sign of [-1, 1]) s.ribbon(line(outer, sign), line(inner, sign), ivory);
        s.rod(...fin(17, 6, 0), 1.6, 8, brass, { yaw: a + Math.PI, segments: 8 });
        const foot = fin(24.4, 0, 0);
        s.cyl(foot[0], foot[2], 3, 3.6, 2, 3, slate, 10);
        const b = a + Math.PI / 3;
        steam.push([Math.cos(b) * 20, 4, Math.sin(b) * 20]);
        s.cyl(Math.cos(b) * 20, Math.sin(b) * 20, 2, 2.6, 3, 3, brass, 10);
        s.cyl(Math.cos(b) * 20, Math.sin(b) * 20, 1.4, 1.4, 6, 0.1, keel, 8);
    }
    return { parts: [part(s)], emitters: steam.map(pos => ({ pos, kind: 'steam' as const })) };
}

/** Pearl works: a long ribbed smelting shell, two vats under ship's ventilators and a round ore pool at the dock. */
function refinery(w: number, h: number): ModelDef {
    const s = new Shape();
    quay(s, w, h, 22);
    // Ribbed shell lying east-west
    course(s, shifted(roundedRect(54, 36, 16), 19, -14), 2.2, 7, 0, 0.6, ivory);
    course(s, shifted(roundedRect(54, 36, 16), 19, -14), 9, 1, -0.4, -0.4, brass);
    capsule(s, 19, 10, -14, 53, 17, 'team', 0.62);
    for (const [x, r] of [[36, 11.6], [27.6, 15.8], [19, 17.1], [10.4, 15.8], [2, 11.6]]) {
        for (let i = 0; i < 10; i++) {
            const a = i / 10 * Math.PI, b = (i + 1) / 10 * Math.PI;
            const y = Math.sin(a) * r * 0.64, z = -14 + Math.cos(a) * r, y2 = Math.sin(b) * r * 0.64, z2 = -14 + Math.cos(b) * r;
            s.rod(x, 10 + y, z, 1.1, Math.hypot(z2 - z, y2 - y) + 0.3, ivory, { pitch: Math.atan2(y2 - y, z - z2), yaw: -Math.PI / 2, segments: 5 });
        }
    }
    // Furnace light along the ridge
    for (const x of [32, 23.4, 14.8, 6.2]) s.sphere(x, 19.4, -14, 2.4, ember, [1.2, 0.7, 1.5], 8);
    // Two iron-bound vats with a furnace band, and ship's ventilators turned to the yard
    for (const [x, z, k] of [[-30, -20, 1], [-32, 9, 0.86]]) {
        s.cyl(x, z, 11.6 * k, 12.4 * k, 2, 3, slate, 20);
        s.cyl(x, z, 11 * k, 11 * k, 5, 15 * k, ivory, 20);
        s.cyl(x, z, 11.5 * k, 11.5 * k, 7, 2 * k, 'team', 20);
        s.cyl(x, z, 11.6 * k, 11.6 * k, 5 + 7 * k, 3 * k, brass, 20);
        s.cyl(x, z, 11.9 * k, 11.9 * k, 5 + 7.9 * k, 1.3 * k, ember, 20);
        s.cyl(x, z, 11.8 * k, 11.8 * k, 5 + 14 * k, 1.8 * k, brass, 20);
        s.cyl(x, z, 9.4 * k, 10.8 * k, 5 + 15.8 * k, 1.6 * k, 'team', 20);
        const y = 5 + 17 * k, cowl = (dx: number, dy: number): Vec3 => [x + dx * k, y + dy * k, z + 2 * k];
        s.rod(...cowl(0, 0), 2.7 * k, 5 * k, ivory, { pitch: Math.PI / 2, segments: 12 });
        s.sphere(...cowl(0, 5.4), 3 * k, ivory, [1, 1, 1], 12);
        s.rod(...cowl(0, 5.6), 2.8 * k, 4 * k, ivory, { yaw: Math.PI / 2, pitch: 0.2, segments: 12, endRadius: 4 * k });
        s.rod(x, y + 6.3 * k, z + 5.6 * k, 4.4 * k, 0.8 * k, brass, { yaw: Math.PI / 2, pitch: 0.2, segments: 12 });
        s.rod(x, y + 6.4 * k, z + 6.3 * k, 3.4 * k, 0.3 * k, ember, { yaw: Math.PI / 2, pitch: 0.2, segments: 12 });
    }
    s.rod(-20, 8, -18, 2, 13, brass, { segments: 10 });
    s.rod(-4, 6, -6, 1.8, 20, brass, { yaw: Math.PI - 0.6, segments: 10 });
    // Ore pool over the dock on the south side
    basin(s, shifted(plan([[-15, 0], [-10.6, 10.6], [0, 15], [10.6, 10.6], [15, 0]], 3), -6, 22), 2.2);
    s.cyl(-6, 22, 9, 6, 3.6, 5, ivory, 18);
    s.cyl(-6, 22, 9.6, 9.6, 8.6, 1.2, brass, 18);
    s.cyl(-6, 22, 8.2, 8.2, 9.8, 0.1, keel, 16);
    oreLoad(s, -6, 9.6, 22, 10.5, 10.5, 3.6);
    // Spiral flue
    s.cyl(43, -30, 2.2, 3.2, 2, 28, ivory, 12);
    for (let i = 0; i < 4; i++) s.cyl(43, -30, 3 - i * 0.18, 3.1 - i * 0.18, 7 + i * 6, 1.4, i % 2 ? brass : 'team', 12);
    s.cyl(43, -30, 3.4, 2.4, 30, 3, brass, 12);
    return { parts: [part(s)], emitters: [{ pos: [43, 34, -30], kind: 'smoke' }] };
}

/** Crew lodge: an upturned hull for a roof, and training sails on the north quay. */
function barracks(w: number, h: number): ModelDef {
    const s = new Shape();
    quay(s, w, h, 18, false);
    // Roof ribs follow the hull's plan, narrowing toward the bow in the north
    const half: [number, number, number][] = [[33, 15, 11], [24, 19.6, 14.4], [12, 20.6, 15.8], [0, 18, 15], [-8, 12, 12.6], [-14, 3, 9.6]];
    const wall = plan([[33, 0], [33, 14], [22, 19], [0, 17.6], [-13, 0]].map(([z, x]) => [z, x] as const)).map(([z, x]): [number, number] => [x, z]);
    course(s, wall.reverse(), 2.2, 6, 0.6, 0, ivory);
    for (const side of [-1, 1]) {
        const eave = half.map(([z, x]): Vec3 => [side * (x + 0.8), 7, z]);
        const bilge = half.map(([z, x, top]): Vec3 => [side * x * 0.78, 2 + top * 0.86, z]);
        const ridge = half.map(([z, , top]): Vec3 => [0, 4 + top, z]);
        const upper = half.map(([z, x, top]): Vec3 => [side * x * 0.4, 3.6 + top, z]);
        s.ribbon(eave, bilge, ivory).ribbon(bilge, upper, 'team').ribbon(upper, ridge, 'team');
        s.facet([0, 15, 33], [side * 11.7, 11.5, 33], [side * 15.8, 7, 33], ivoryShade).facet([0, 15, 33], [side * 15.8, 7, 33], [0, 2, 33], ivoryShade);
    }
    for (let i = 0; i + 1 < half.length; i++) {
        const [z, , top] = half[i], [z2, , top2] = half[i + 1];
        s.rod(0, 4.3 + top, z, 1, Math.hypot(z - z2, top - top2) + 0.4, brass, { yaw: -Math.PI / 2, pitch: Math.atan2(top2 - top, z - z2), segments: 6 });
    }
    // Pearl ribs, rows of portholes, and a lantern deck riding on the ridge
    for (const i of [1, 2, 3, 4]) {
        const [z, x, top] = half[i];
        for (const side of [-1, 1]) {
            const rib = (u: number, v: number): Vec3 => [side * x * u, v, z];
            limb(s, rib(1.02, 7), rib(0.8, 2.4 + top * 0.86), 0.9, 0.8, brass);
            limb(s, rib(0.8, 2.4 + top * 0.86), rib(0.4, 4 + top), 0.8, 0.8, ivory);
            limb(s, rib(0.4, 4 + top), rib(0, 4.6 + top), 0.8, 0.8, ivory);
        }
    }
    for (const z of [18, 6, -4]) for (const side of [-1, 1]) s.sphere(side * (z === -4 ? 12.6 : 16.6), 11.4, z, 1.9, sea, [0.8, 0.8, 1], 8);
    s.box(0, 9, 9.6, 14, 18.4, 2.2, ivory).box(0, 9, 7, 11, 20.6, 1.8, sea);
    s.taper(0, 9, 11.4, 15.6, 5, 9, 22.4, 2.6, 'team').sphere(0, 25.6, 9, 1.4, brass, [1, 1, 1], 8);
    // Oars stacked along the quay
    for (const x of [-21.6, 21.6]) for (const d of [0, 1.8]) s.rod(x + Math.sign(x) * d * 0.4, 3 + d, -2, 0.6, 26, brass, { yaw: -Math.PI / 2, segments: 6 }).box(x + Math.sign(x) * d * 0.4, 25, 2.2, 6, 2.6 + d, 0.7, 'team');
    s.box(0, 33.6, 10, 1.4, 2, 7.6, brass);
    s.box(0, 34.2, 7.4, 1, 2, 6.2, keel);
    s.box(0, 34.6, 6.4, 0.4, 6.6, 0.8, sea);
    for (const x of [-11, 11]) s.box(x, 33.4, 4, 0.8, 5.4, 2.4, sea);
    // Training masts
    for (const [x, paint] of [[-15, 'team'], [9, silk]] as const) {
        s.rod(x, 2, -20, 0.8, 22, keel, { pitch: Math.PI / 2, segments: 6, endRadius: 0.5 });
        sail(s, [x, 23, -20], [x + 0.6, 6, -20.5], [x + 14, 6.4, -25], -3, paint);
        s.rod(x, 5.8, -20, 0.6, 15, brass, { yaw: -0.33, segments: 6 });
        s.cyl(x, -20, 2.4, 3, 2, 1.6, brass, 10);
    }
    return { parts: [part(s)] };
}

/** Slipway: a vaulted hall astride a launching channel that runs out to the south. */
function factory(w: number, h: number): ModelDef {
    const s = new Shape();
    quay(s, w, h, 20, false);
    // Launching channel
    const channel = shifted(roundedRect(40, 56, 10), 0, 19);
    basin(s, channel, 2);
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) s.box(side * 13, 4 + i * 9, 1.4, 4, 3.4, 0.5, brass);
    for (let i = 0; i < 4; i++) s.box(0, 14 + i * 9, 2, 4, 3.4, 0.3, sea);
    // Vault: ribs step back to the north, panels alternate between them
    const arch = (radius: number, height: number): [number, number][] => Array.from({ length: 13 }, (_, i) => {
        const a = i / 12 * Math.PI;
        return [Math.cos(a) * radius, 2 + Math.sin(a) ** 0.8 * height];
    });
    const bays: [number, number, Paint][] = [[-8, 1, 'team'], [-20, 0.98, ivory], [-32, 0.92, 'team'], [-44, 0.8, ivory]];
    bays.forEach(([z, k, paint], i) => {
        const next = bays[i + 1]?.[1] ?? 0.62;
        const front = arch(43 * k, 29 * k).map(([x, y]): Vec3 => [x, y, z + 6]);
        const back = arch(43 * next, 29 * next).map(([x, y]): Vec3 => [x, y, i === 3 ? -47 : z - 6]);
        s.ribbon(front, back, paint);
        for (let j = 0; j < 12; j++) {
            const [ax, ay] = front[j], [bx, by] = front[j + 1];
            s.rod(ax, ay + 0.2, z + 6, 1.3, Math.hypot(bx - ax, by - ay) + 0.5, brass,
                { pitch: Math.atan2(by - ay, Math.abs(bx - ax)), yaw: bx < ax ? Math.PI : 0, segments: 6 });
        }
        if (i === 3) for (let j = 0; j < 12; j++) s.facet(back[j], back[j + 1], [0, 2, -47], ivoryShade);
    });
    // Glazed gable set back in the mouth
    for (let j = 0; j < 12; j++) {
        const mouth = arch(42, 28);
        s.facet([mouth[j][0], mouth[j][1], -3], [mouth[j + 1][0], mouth[j + 1][1], -3], [0, 2, -3], keel);
    }
    for (const x of [-30, -15, 0, 15, 30]) s.box(x, -2.6, 1.6, 0.8, 2, 27 * Math.sqrt(Math.max(0, 1 - (x / 44) ** 2)), slate);
    s.box(0, -2.2, 70, 0.8, 13, 1.4, brass);
    for (const x of [-12, -4, 4, 12]) s.box(x, -2, 5, 0.6, 15.4, 5, sea);
    s.box(0, -1.8, 26, 0.8, 3, 9, keel);
    s.dome(0, -20, 30, 5.4, sea, 0.55, 14);
    s.cyl(0, -20, 5.8, 6.4, 28.4, 2, brass, 14);
    // Lantern towers either side of the channel
    for (const side of [-1, 1]) {
        const x = side * 34, z = 26;
        s.cyl(x, z, 11.4, 12.4, 2, 3, slate, 20);
        s.cyl(x, z, 9, 11, 5, 9, ivory, 20);
        s.cyl(x, z, 9.8, 9.8, 13.4, 1.6, brass, 20);
        // Lamp room under a flat team cap, like the light at the end of a mole
        s.cyl(x, z, 5.6, 5.6, 15, 4.6, sea, 14);
        for (let i = 0; i < 6; i++) s.rod(x + Math.cos(i * 1.047) * 5.9, 15, z + Math.sin(i * 1.047) * 5.9, 0.6, 4.6, brass, { pitch: Math.PI / 2, segments: 5 });
        s.cyl(x, z, 7.4, 8.6, 19.4, 1.6, 'team', 18).cyl(x, z, 2, 6.6, 21, 1.4, ivory, 14).cyl(x, z, 0.5, 0.9, 22.4, 2.6, brass, 6);
        boom(s, x - side * 6, 12, z - 8, 18, 8, side > 0 ? Math.PI : 0, 1.5, ivory);
    }
    return {
        parts: [part(s)],
        emitters: [{ pos: [0, 34, -20], kind: 'steam' }],
    };
}

/** One valve of a scallop, hinged at (0, y, z) and opened to `tilt`, with a team border and a brass lip. */
function scallop(s: Shape, y: number, z: number, radius: number, tilt: number, cup: number): void {
    const ribs = 13, rows = 6, sweep = 1.42;
    const point = (row: number, k: number): Vec3 => {
        const t = row / rows, a = (k / (ribs * 2) * 2 - 1) * sweep, ridge = k % 2;
        const r = radius * t * (1 - 0.1 * (Math.abs(a) / sweep) ** 2 + ridge * 0.05), out = Math.cos(a * 0.94) * r;
        // The valve bellies away from the pearl, and every other line is a rib
        const depth = -cup * Math.sin(t * Math.PI * 0.72) - ridge * 1.3 * t;
        return [Math.sin(a * 0.94) * r, y + out * Math.sin(tilt) - depth * Math.cos(tilt) * -1, z + out * Math.cos(tilt) - depth * Math.sin(tilt)];
    };
    const line = (k: number, from: number, to: number): Vec3[] => Array.from({ length: to - from + 1 }, (_, i) => point(from + i, k));
    for (let k = 0; k < ribs * 2; k++) {
        s.ribbon(line(k, 0, 4), line(k + 1, 0, 4), k % 4 < 2 ? ivory : ivoryShade).ribbon(line(k, 4, rows), line(k + 1, 4, rows), 'team');
        limb(s, point(rows, k), point(rows, k + 1), 0.8, 0.8, brass);
    }
}

/** Oracle: a giant open clam in a moat, with a pearl of sea light held in turning brass rings. */
function techCenter(w: number, h: number): ModelDef {
    const s = new Shape();
    quay(s, w, h, 26, false);
    const moat = plan([[-35, 0], [-24.8, 24.8], [0, 35], [24.8, 24.8], [35, 0]], 3);
    basin(s, moat, 2);
    s.cyl(0, 2, 20, 24, 2.6, 3, slate, 24);
    scallop(s, 5.4, -18, 41, 0.1, 3);
    scallop(s, 5, -17, 27.4, 2.1, 3.4);
    // Hinge
    s.rod(-11, 6, -18, 3.4, 22, ivory, { segments: 10 });
    for (const x of [-11.6, -4, 3, 10.4]) s.rod(x, 6, -18, 3.8, 1.4, brass, { segments: 10 });
    s.cyl(0, 2, 6, 10, 5, 2.6, ivory, 18).cyl(0, 2, 6.6, 6.6, 7.4, 0.9, brass, 18);
    s.sphere(0, 15.4, 2, 9.6, sea, [1, 1, 1], 18);
    // Landing stage with a gatehouse
    s.box(0, 33, 14, 12, 2.4, 1.6, stone);
    for (const side of [-1, 1]) {
        s.cyl(side * 7, 38, 1.4, 1.8, 2.6, 5, ivory, 8).sphere(side * 7, 8.6, 38, 1.7, sea, [1, 1, 1], 8);
        s.cyl(side * 34, 32, 5, 5.6, 2, 3.4, slate, 14).cyl(side * 34, 32, 4.6, 4.6, 5.4, 1, brass, 14).dome(side * 34, 32, 6.4, 3.8, 'team', 0.5, 12);
    }
    const ring = (radius: number, tilt: number): Shape => {
        const r = new Shape();
        for (let i = 0; i < 20; i++) {
            const at = (k: number): Vec3 => {
                const a = k / 20 * Math.PI * 2, lift = Math.sin(a) * radius * Math.sin(tilt);
                return [Math.cos(a) * radius, lift, Math.sin(a) * radius * Math.cos(tilt)];
            };
            const a = at(i), b = at(i + 1), run = Math.hypot(b[0] - a[0], b[2] - a[2]);
            r.rod(...a, 0.8, Math.hypot(run, b[1] - a[1]) + 0.2, brass, { pitch: Math.atan2(b[1] - a[1], run), yaw: Math.atan2(b[2] - a[2], b[0] - a[0]), segments: 5 });
        }
        r.sphere(radius, 0, 0, 1.7, silk, [1, 1, 1], 8);
        return r;
    };
    return { parts: [part(s), part(ring(11.6, 0.7), 'spin', 'lit', [0, 15.4, 2], 0.03)] };
}

/** Roost: lily-pad landing rings on a curved mole, watched over by a lighthouse. */
function airforceCommand(w: number, h: number): ModelDef {
    const s = new Shape();
    const deck = AIRBASE_PAD_HEIGHT;
    const mole = roundedRect(w - 1, h - 1, 18);
    course(s, mole, 0, deck - 0.8, 0, 0.8, keel);
    course(s, mole, deck - 1, 0.9, 0.6, 0.8, ivory);
    course(s, mole, deck - 1, 1, 2.8, 2.8, brass);
    // A lagoon with the landing discs standing in it, joined by causeways
    course(s, mole, deck - 1, 1.02, 3.6, 3.6, shallows);
    course(s, mole, deck - 1, 1.08, 6.4, 6.4, water);
    course(s, mole, deck - 1, 1.14, 16, 16, deep);
    for (const z of [-20, 10]) s.box(0, z, 74, 5, deck, 0.35, stone);
    for (const x of [-30, 0, 30]) s.box(x, 5, 5, 56, deck, 0.35, stone);
    for (const slot of AIRBASE_SLOT_OFFSETS) {
        s.cyl(slot.x, slot.y, 11, 11.6, deck - 0.2, 0.6, ivory, 26);
        s.cyl(slot.x, slot.y, 10, 10, deck + 0.2, 0.3, 'team', 26);
        s.cyl(slot.x, slot.y, 8.2, 8.2, deck + 0.2, 0.4, stone, 24);
        for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2;
            s.box(slot.x + Math.cos(a) * 5.6, slot.y + Math.sin(a) * 5.6, 4.4, 0.8, deck + 0.2, 0.5, brass, a);
        }
        s.cyl(slot.x, slot.y, 1.4, 1.4, deck + 0.2, 0.6, sea, 10);
    }
    // Shallows around the discs, a tender at either end of the lagoon, and awnings over the jetty between the rows
    for (const slot of AIRBASE_SLOT_OFFSETS) s.cyl(slot.x, slot.y, 13.4, 13.4, deck - 0.1, 0.25, sea, 26).cyl(slot.x, slot.y, 12.8, 12.8, deck - 0.1, 0.32, water, 26);
    for (const [x, z, turn] of [[-15, -20, 0], [15, 10, Math.PI]] as const) {
        const boat = new Shape();
        const hull = plan([[-6, 0], [-5, 2.2], [1, 2.6], [7, 0]]);
        course(boat, hull, 0, 1.6, 0.6, 0, ivory);
        course(boat, hull, 1.6, 0.3, 0.2, 0.3, brass);
        course(boat, hull, 1.6, 0.5, 0.8, 1, slate);
        boat.box(-2, 0, 3.4, 3, 2, 1.8, 'team').box(-0.1, 0, 0.5, 2.4, 2.4, 1.1, sea);
        s.absorb(boat.turn(turn + Math.PI / 2).move(x, deck + 0.1, z));
    }
    for (const x of [-15, 15]) {
        for (const side of [-1, 1]) s.rod(x + side * 7, deck, -5, 0.5, 6, ivory, { pitch: Math.PI / 2, segments: 6 });
        const eave = (z: number): Vec3[] => [[x - 8, deck + 4.6, z], [x, deck + 6.6, z], [x + 8, deck + 4.6, z]];
        s.ribbon(eave(-10), eave(-5).map(([a, b, c]): Vec3 => [a, b + 1.4, c]), silk).ribbon(eave(-5).map(([a, b, c]): Vec3 => [a, b + 1.4, c]), eave(0), 'teamCloth');
        s.box(x, -5, 14, 4, deck, 0.5, stone);
    }
    // Curved promenade and mooring lights along the south
    course(s, shifted(roundedRect(80, 7, 3.4), 0, 31), deck, 0.4, 0, 0, stone);
    for (let x = -34; x <= 34; x += 8.5) s.cyl(x, 31, 1, 1, deck + 0.3, 0.4, sea, 8);
    // Three scallop hangars open toward the pads
    for (const [x, k] of [[-30, 0.92], [-4, 1.06]]) {
        s.absorb(new Shape().dome(0, 0, 0, 1, 'team', 1, 16).scale(12.6 * k, 13 * k, 5.2).move(x, deck, -33.4));
        for (const t of [-0.7, -0.35, 0, 0.35, 0.7]) {
            const r = Math.sqrt(1 - t * t);
            for (let i = 0; i < 6; i++) {
                const a = i / 6 * Math.PI, b = (i + 1) / 6 * Math.PI;
                limb(s, [x + t * 12.6 * k, deck + Math.sin(a) * r * 13.2 * k, -33.4 + Math.cos(a) * r * 5.4], [x + t * 12.6 * k, deck + Math.sin(b) * r * 13.2 * k, -33.4 + Math.cos(b) * r * 5.4], 0.7, 0.7, ivory);
            }
        }
        s.absorb(new Shape().dome(0, 0, 0, 1, keel, 1, 12).scale(7.6 * k, 6.4 * k, 2.6).move(x, deck, -30.4));
        s.box(x, -27.6, 10, 0.5, deck, 0.9, sea);
    }
    // Lighthouse on a round bastion
    const x = 31, z = -33;
    s.cyl(x, z, 6, 6.4, deck - 0.4, 3.4, slate, 18);
    s.cyl(x, z, 4, 5.4, deck + 3, 19, ivory, 18);
    s.cyl(x, z, 4.7, 5.1, deck + 7, 3.4, 'team', 18);
    s.cyl(x, z, 4.3, 4.6, deck + 14, 3.4, 'team', 18);
    s.cyl(x, z, 6.4, 4.2, deck + 21, 2, ivory, 18);
    s.cyl(x, z, 6.4, 6.4, deck + 23, 0.8, brass, 18);
    s.cyl(x, z, 4.4, 4.4, deck + 23.8, 5.2, sea, 16);
    s.dome(x, z, deck + 28.8, 5.6, 'team', 0.7, 14);
    s.cyl(x, z, 0.4, 1, deck + 32.4, 4.2, brass, 8);
    const beam = new Shape();
    for (const side of [-1, 1]) beam.taper(0, side * 5, 1.6, 1.2, 3, 1.4, -1.6, 4, brass);
    return { parts: [part(s), part(beam, 'spin', 'lit', [x, deck + 26, z], 0.06)] };
}

/** Low round foundation with six brass buttresses. */
function plinth(s: Shape, radius: number, height: number): void {
    s.cyl(0, 0, radius * 0.94, radius, 0, height * 0.45, slate, 20);
    s.cyl(0, 0, radius * 0.74, radius * 0.9, height * 0.45, height * 0.55, ivory, 20);
    for (let i = 0; i < 6; i++) {
        const a = (i + 0.5) / 6 * Math.PI * 2;
        s.obox(Math.cos(a) * radius * 0.84, height * 0.6, Math.sin(a) * radius * 0.84, 5, 1.6, 2.2, brass, -0.75, a);
    }
}

/** Lance emplacement: a pearl limpet with one long ringed barrel and a single eye. */
function gunTurret(): ModelDef {
    const s = new Shape();
    // A lamp-post of a tower, where the pillbox is a limpet
    plinth(s, 15.6, 4.4);
    s.cyl(0, 0, 11, 11.2, 4, 0.7, sea, 20);
    s.cyl(0, 0, 4.6, 8.4, 4.4, 5, ivory, 16);
    s.cyl(0, 0, 4.4, 4.6, 9.4, 4.4, ivory, 16);
    s.cyl(0, 0, 5, 5.2, 9.6, 2, 'team', 16);
    s.cyl(0, 0, 7.6, 4.6, 13.6, 1.8, ivory, 18);
    s.cyl(0, 0, 7.7, 7.7, 15.2, 0.6, brass, 18);
    const pivot: Vec3 = [0, 15.8, 0];
    const t = new Shape();
    const crown = plan([[-9.6, 0], [-7.6, 6.6], [2, 7.6], [9, 0]]);
    course(t, crown, 0, 2, 0.8, 0, ivory);
    course(t, crown, 2, 0.5, 0, 0.4, brass);
    course(t, crown, 2.5, 3, 0.4, 3, 'team');
    t.dome(-1.6, 0, 5.2, 3, sea, 0.8, 12);
    t.ribbon([[-6, 4.6, 0], [-9, 6.4, 0], [-12, 7.4, 0]], [[-10, 2.6, 0], [-11.6, 4.4, 0], [-12.6, 7.4, 0]], brass);
    const barrel = new Shape();
    barrel.rod(5.6, 2.8, 0, 2.3, 5, ivory, { segments: 12, endRadius: 1.8 });
    barrel.rod(10, 2.8, 0, 1.2, 9, slate, { segments: 10 });
    for (const x of [11.2, 13.6, 16]) barrel.rod(x, 2.8, 0, 2, 0.9, brass, { segments: 12 });
    barrel.rod(18, 2.8, 0, 1.4, 2, sea, { segments: 8, endRadius: 0.5 });
    return {
        parts: [part(s), part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.6 }), part(barrel, 'turret', 'lit', pivot, undefined, { recoil: 2.6 })],
        muzzles: turretMuzzles(pivot, [[20, 2.8, 0]]),
    };
}

/** Harpoon battery: four brass bolts fanned in an open pearl flower. */
function samSite(): ModelDef {
    const s = new Shape();
    for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const petal = (r: number, y: number, side: number): Vec3 => [Math.cos(a) * r - Math.sin(a) * side, y, Math.sin(a) * r + Math.cos(a) * side];
        const rows: [number, number, number][] = [[7, 3, 4], [11.4, 3.4, 5.8], [15.2, 4.6, 4.8], [17.6, 6, 0.8]];
        s.ribbon(rows.map(([r, y, half]) => petal(r, y, -half)), rows.map(([r, y]) => petal(r, y - 0.8, 0)), i % 2 ? ivory : 'team');
        s.ribbon(rows.map(([r, y]) => petal(r, y - 0.8, 0)), rows.map(([r, y, half]) => petal(r, y, half)), i % 2 ? ivory : 'team');
        for (let j = 0; j < 3; j++) limb(s, petal(rows[j][0], rows[j][1] - 0.5, 0), petal(rows[j + 1][0], rows[j + 1][1] - 0.5, 0), 0.7, 0.6, brass);
    }
    s.cyl(0, 0, 9.4, 12.6, 0, 3.6, ivory, 18);
    s.cyl(0, 0, 12.8, 13.4, 0, 1.4, slate, 18);
    s.cyl(0, 0, 10, 10.6, 2.8, 1.2, 'team', 18);
    s.cyl(0, 0, 8.4, 8.4, 3.4, 0.7, brass, 18);
    const status = new Shape().cyl(0, 0, 7, 7, 3.9, 0.2, sea, 16);
    const pivot: Vec3 = [0, 4, 0];
    const t = new Shape();
    // Four fat harpoons fanned over a pearl cradle, all pointing at the sky
    const pitch = 0.7, cos = Math.cos(pitch), sin = Math.sin(pitch);
    const missiles: Shape[] = [], tips: Vec3[] = [];
    t.cyl(0, 0, 5, 6, 0, 2, ivory, 16);
    t.sphere(-1, 3, 0, 1, 'team', [5.6, 4, 9.6], 12);
    for (const [z, yaw] of [[-8.2, -0.16], [-2.8, -0.05], [2.8, 0.05], [8.2, 0.16]]) {
        const on = (d: number): Vec3 => [-4 + cos * d * Math.cos(yaw), 4.6 + sin * d, z + cos * d * Math.sin(yaw)];
        t.rod(...on(-1), 2.3, 3.4, slate, { pitch, yaw, segments: 10 }).rod(...on(2), 2.5, 1.2, brass, { pitch, yaw, segments: 10 });
        missiles.push(new Shape().rod(...on(3), 1.9, 7.4, keel, { pitch, yaw, segments: 10 })
            .rod(...on(8), 2, 1, brass, { pitch, yaw, segments: 10 }).rod(...on(9), 1.95, 1.6, sea, { pitch, yaw, segments: 8 }).rod(...on(10.4), 2.4, 5, brass, { pitch, yaw, segments: 8, endRadius: 0.1 }));
        tips.push(on(15.2));
    }
    return {
        parts: [
            part(s),
            part(status, 'body', 'glow', undefined, undefined, { blink: 50 }),
            part(t, 'turret', 'lit', pivot, undefined, { recoil: 0.3 }),
            ...missiles.map((m, i) => part(m, 'turret', 'lit', pivot, undefined, { ammoSlot: i })),
        ],
        muzzles: tips.map((tip, i) => ({ pos: at(pivot, tip), frame: 'turret' as const, ammoSlot: i })),
        ammoSlots: 4,
    };
}

/** Watch star: a starfish of a bunker, flat and wide, with a brass swivel lance on its back. */
function pillbox(): ModelDef {
    const s = new Shape();
    s.cyl(0, 0, 12.6, 13.6, 0, 3, slate, 20);
    s.cyl(0, 0, 12, 12, 3, 1.6, sea, 20);
    s.cyl(0, 0, 11, 12.8, 4.4, 1.4, ivory, 20);
    for (let i = 0; i < 5; i++) {
        const a = Math.PI / 2 + i / 5 * Math.PI * 2;
        const on = (r: number, y: number, side: number): Vec3 => [Math.cos(a) * r - Math.sin(a) * side, y, Math.sin(a) * r + Math.cos(a) * side];
        const rows: [number, number, number][] = [[3, 9.4, 4], [8, 8.6, 6.4], [13, 6, 4.6], [17, 3.4, 2.8], [19, 1.6, 0.8]];
        const ridge = rows.map(([r, y]) => on(r, y, 0));
        for (const side of [-1, 1]) {
            s.ribbon(ridge, rows.map(([r, y, half]) => on(r, y - half * 0.3, half * 0.62 * side)), 'team');
            s.ribbon(rows.map(([r, y, half]) => on(r, y - half * 0.3, half * 0.62 * side)), rows.map(([r, , half]) => on(r, 0, half * side)), ivory);
        }
        for (const [r, y] of [[9.4, 8.1], [12.2, 6.6], [15, 4.9]]) s.sphere(...on(r, y, 0), 1, brass, [1, 0.8, 1], 6);
    }
    s.cyl(0, 0, 6.4, 7.4, 8, 1.6, ivory, 16).cyl(0, 0, 6.6, 6.6, 9.4, 0.8, brass, 16);
    // The gun is most of what there is: this is a weapon, not a chapel
    const pivot: Vec3 = [0, 10, 0], size = 1.34;
    const t = new Shape();
    t.sphere(-0.6, 0.6, 0, 4.4, ivory, [1.15, 0.8, 1], 12);
    t.sphere(1.6, 2, 0, 2.4, sea, [1.1, 0.9, 1], 10);
    for (const side of [-1, 1]) t.box(2.6, side * 2.8, 6.4, 1.3, 0.2, 2.4, 'team');
    const barrel = new Shape();
    barrel.rod(3, 1.4, 0, 1.6, 6, slate, { segments: 8, endRadius: 1.2 });
    barrel.rod(8.6, 1.4, 0, 1.9, 1.2, brass, { segments: 10 });
    barrel.rod(9.8, 1.4, 0, 1.2, 2.6, sea, { segments: 8 });
    barrel.rod(12.2, 1.4, 0, 1.6, 2.4, brass, { segments: 8, endRadius: 0.2 });
    return {
        parts: [part(s), part(t.scale(size), 'turret', 'lit', pivot), part(barrel.scale(size), 'turret', 'lit', pivot, undefined, { recoil: 0.8 })],
        muzzles: turretMuzzles(pivot, [[14.6 * size, 1.4 * size, 0]]),
    };
}

export const harbour: Record<string, (w: number, h: number) => ModelDef> = {
    conyard, power: powerPlant, refinery, barracks, factory, tech: techCenter, airforce_command: airforceCommand,
    turret: gunTurret, sam_site: samSite, pillbox,
};
