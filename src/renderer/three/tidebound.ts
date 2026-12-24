import { capsule, course, curve, inset, moved, plan, type Plan } from './curves.js';
import { limb, oreLoad } from './parts.js';
import { CURVED_CREASE, type Outline, type Paint, Shape } from './shape.js';
import { Surface, surface } from './surfaces.js';
import type { InfantryStyle } from './infantry.js';
import type { ModelDef, ModelPart } from './models.js';

/**
 * The fleet's palette: pearl-white lacquered shell over a dark keel, polished brass fittings, and sea-glass
 * light. None of it appears on Vanguard machines, so a Tidebound unit reads as one in any team colour.
 */
export const TIDE = {
    keel: surface(0x1b2c3d, Surface.Lacquer),
    slate: surface(0x3c5767, Surface.Lacquer),
    ivory: surface(0xf6efdc, Surface.Lacquer),
    ivoryShade: surface(0xcfc8b6, Surface.Lacquer),
    quay: surface(0x9aa6a4, Surface.Stone),
    /** Still harbour water in basins and slipways. */
    shallows: surface(0x3aa99c, Surface.Water),
    water: surface(0x127a80, Surface.Water),
    deep: surface(0x0c5768, Surface.Water),
    brass: surface(0xeaae3e, Surface.Metal),
    silk: surface(0xffd469, Surface.Cloth),
    sea: surface(0x34ffe2, Surface.Lamp),
    ember: surface(0xff8426, Surface.Lamp),
    /** Burning oil: brass-coloured, so that it belongs to the fleet's metalwork. */
    fire: surface(0xffd98a, Surface.Lamp),
} as const;

const { keel, slate, ivory, brass, silk, sea } = TIDE;
type Point = [number, number, number];

function body(shape: Shape): ModelPart {
    return { shape, mode: 'body', material: 'lit' };
}

/** Curved glass across the face. Only its front half stands clear of the hood. */
function visor(s: Shape): void {
    s.cyl(1.85, 0, 2.05, 2.15, 11.7, 1.3, sea, 10);
}

/** Smooth shell helmet with a brass keel along the crown. */
function cap(s: Shape, paint: Paint = ivory): void {
    s.dome(0.7, 0, 12.6, 2.9, paint, 0.9, 10);
    s.cyl(0.6, 0, 2.95, 2.8, 12, 0.7, paint, 10);
    s.taper(0.2, 0, 5.4, 0.9, 2.6, 0.7, 13.6, 2.2, brass, -0.45);
    visor(s);
}

export const tideboundCrew: Record<string, InfantryStyle> = {
    /** Rifle crew: short dark carbine, a scallop shell on the back. */
    skipper: {
        build: 'mariner', sleeves: slate, head: keel, torso: 'teamCloth', legs: slate, stride: 1.4,
        headgear: cap,
        gear: s => {
            // A scallop shell for a pack, fanned out behind the shoulders
            const fan = (k: number, r: number): Point => {
                const a = (k / 5 - 0.5) * 3;
                return [-3.2 - 0.05 * r * r, 7 + Math.cos(a) * r, Math.sin(a) * r * 1.08];
            };
            for (let k = 0; k < 5; k++) {
                s.ribbon([fan(k, 1), fan(k, 5.4)], [fan(k + 1, 1), fan(k + 1, 5.4)], 'team').ribbon([fan(k, 5.4), fan(k, 7.4)], [fan(k + 1, 5.4), fan(k + 1, 7.4)], ivory);
                limb(s, fan(k, 7.4), fan(k + 1, 7.4), 0.5, 0.5, brass);
            }
            s.box(-3.2, 0, 1.8, 3.4, 5.6, 3, brass);
            // Short dark carbine held at the hip
            s.taper(3.8, 1.4, 6.4, 1.8, 5, 1.6, 7.4, 2.2, keel);
            s.rod(6.4, 8.6, 1.4, 1, 4, brass, { segments: 8 }).rod(10.2, 8.6, 1.4, 1.2, 0.8, sea, { segments: 8 });
        },
        muzzle: [11, 8.6, 1.4],
    },
    /** Tank hunter: wide brass storm hat, a fat glass-cored tube on the shoulder. */
    needle: {
        build: 'mariner', sleeves: slate, head: keel, torso: ivory, legs: slate, girth: 1.02, lean: 0.08, stride: 1.4,
        grips: [[5, 9.8, 3.4], [1.2, 9.6, 4]],
        headgear: s => {
            // Heavy diver's helm with a team keel
            s.dome(0.5, 0, 12.4, 3.5, ivory, 0.85, 10);
            for (const side of [-1, 1]) s.rod(1.4, 13, side * 2.6, 1.2, 0.9, brass, { yaw: side * Math.PI / 2, segments: 8 }).rod(1.4, 13, side * 3.2, 0.8, 0.5, sea, { yaw: side * Math.PI / 2, segments: 6 });
            s.cyl(0.5, 0, 3.6, 3.6, 11.9, 0.7, brass, 12);
            s.taper(-0.4, 0, 6.6, 1.6, 4, 1.1, 14, 2, 'team', -0.8);
            visor(s);
        },
        gear: s => {
            // Harpoon ballista: a great bow standing across the stock, drawn by two cords of light
            s.rod(-5.4, 11.6, 4.7, 1.7, 3, ivory, { segments: 8 }).rod(3.6, 11.6, 4.7, 1.9, 3, ivory, { segments: 8 });
            for (const side of [-1, 1]) {
                const bend: Point = [6.4, 11.6 + side * 3.6, 4.7 + side * 2.8], horn: Point = [2.6, 11.6 + side * 6.6, 4.7 + side * 5];
                limb(s, [5.4, 11.6, 4.7], bend, 1.1, 0.9, brass);
                limb(s, bend, horn, 0.9, 0.5, ivory);
                limb(s, horn, [-3, 11.6, 4.7], 0.25, 0.25, sea);
            }
            for (const x of [-3.4, 3]) s.rod(x, 11.6, 4.7, 2.25, 0.9, brass, { segments: 8 });
            s.rod(-3, 11.6, 4.7, 1.55, 7, sea, { segments: 8 });
            s.rod(6.6, 11.6, 4.7, 1.5, 6, brass, { segments: 6, endRadius: 0.1 });
        },
        muzzle: [12.4, 11.6, 4.7],
    },
    /** Fire warden: broad and squat under a brass turtle shell, swinging a burning censer from a pole. */
    censer: {
        build: 'mariner', sleeves: ivory, head: keel, torso: slate, legs: slate, girth: 1.34, size: 0.96, stride: 1.4,
        grips: [[3.4, 7.4, -2.6], [2.8, 9.6, 3.2]],
        headgear: cap,
        gear: s => {
            // Scuted shell: brass dome, pearl rim, team spine
            s.sphere(-3, 8.6, 0, 4.9, brass, [0.72, 1.15, 1.15], 10);
            s.cyl(-2.4, 0, 5.4, 5.6, 7.4, 0.9, ivory, 10);
            s.taper(-4.6, 0, 3.6, 1.8, 1.6, 1.2, 10.6, 3.8, 'team', 1);
            limb(s, [-1, 8, 4.4], [7, 13.4, 3], 0.55, 0.45, keel);
            for (const z of [0.4, 5.6]) limb(s, [7, 13.4, 3], [8.4, 8.6, z], 0.25, 0.25, brass);
            // A round brass pot, fire showing through the slots around its waist and roaring out of its mouth
            s.cyl(8.4, 3, 3.6, 1.6, 3.6, 2.2, brass, 10).cyl(8.4, 3, 3.2, 3.2, 5.8, 1.9, TIDE.ember, 10);
            for (let i = 0; i < 5; i++) s.box(8.4 + Math.cos(i * 1.257) * 3.2, 3 + Math.sin(i * 1.257) * 3.2, 0.9, 1, 5.7, 2.1, brass, -i * 1.257);
            s.cyl(8.4, 3, 2.9, 3.8, 7.7, 1.2, ivory, 10).cyl(8.4, 3, 2.3, 2.3, 8.9, 0.12, keel, 8);
            for (const [x, z, r, length, yaw, paint] of [[8.3, 3, 1.9, 5.6, 0, TIDE.ember], [9.6, 4, 1.2, 3.8, 1, TIDE.fire], [7.3, 2, 1.2, 4.2, -2.4, TIDE.fire]] as const) s.rod(x, 8.2, z, r, length, paint, { pitch: 1.45, yaw, segments: 6, endRadius: 0.1 });
        },
        muzzle: [8.2, 10, 3],
    },
    /** Engineer: a long pearl robe, a brim as wide as a parasol, and a great golden tuning fork. */
    tuner: {
        build: 'mariner', sleeves: slate, head: keel, torso: ivory, legs: slate, hem: -1,
        grips: [[3.6, 8.4, 0], [6, 8.8, 0.6]],
        headgear: s => {
            // A pointed hat: from above, the only round one on the field
            s.cyl(0.4, 0, 1, 4.3, 13, 2.8, 'team', 14);
            s.cyl(0.4, 0, 4.5, 4.2, 12.6, 0.5, brass, 14);
            s.sphere(0.4, 16.4, 0, 1.1, brass, [1, 1, 1], 6);
            visor(s);
        },
        gear: s => {
            limb(s, [-0.6, 7.6, 0.4], [7.6, 9.2, 0.4], 0.65, 0.75, keel);
            // Held out flat like a dowser's rod: from above, the two tines show at every heading
            for (const side of [-1, 1]) {
                const tine = [[7, 9.1, 0], [8, 9.3, 2.8], [10.2, 9.8, 3.9], [15.6, 10.9, 3.9]].map(([x, y, out]): Point => [x, y, 0.4 + side * out]);
                for (let i = 0; i < 3; i++) limb(s, tine[i], tine[i + 1], 0.95, 0.95, brass);
                limb(s, tine[2], [11.4, 10.2, 0.4], 0.5, 0.5, brass); // claws that hold the crystal
                s.sphere(...tine[3], 1.35, brass, [1, 1, 1], 6);
            }
            s.obox(3, 5.4, 0, 0.5, 8.4, 2.4, 'teamCloth', 0.24);
            s.gem(11.8, 10.4, 0.4, 2.1, sea, [1.6, 0.9, 0.9]);
            s.rod(7.4, 9.3, 0.4, 0.9, 2.8, brass, { pitch: 0.2, segments: 6, endRadius: 1.4 }); // the crystal's socket
        },
        muzzle: [15.6, 11, 0.4],
    },
    /** Heavy guard: finned helm, swallow-tailed cape, a glaive half again as tall as its bearer. */
    lancer: {
        build: 'mariner', sleeves: ivory, head: keel, torso: ivory, legs: slate,
        size: 1.02, lean: -0.08, girth: 1, hem: 0.8, stride: 2.8, crouch: 0.6,
        grips: [[4.6, 8.4, -3.4], [2.4, 8.8, 4.8]],
        headgear: s => {
            cap(s);
            // Crest like a dorsal fin: three spines with cloth between
            const root: Point[] = [[2.6, 15, 0], [0, 15.6, 0], [-2.6, 14.4, 0], [-3.6, 12.4, 0]], tip: Point[] = [[1.4, 18.6, 0], [-3, 18.8, 0], [-6.6, 16.6, 0], [-7.6, 13, 0]];
            for (const z of [-0.35, 0.35]) s.ribbon(root.map((p): Point => [p[0], p[1], z]), tip, 'team');
            root.forEach((p, i) => limb(s, p, tip[i], 0.5, 0.25, brass));
        },
        gear: s => {
            for (const side of [-1, 1]) {
                const collar: Point[] = [[-1.6, 10.8, 0], [-2.2, 10.8, side * 2], [-0.6, 10.2, side * 3.8]];
                const hem: Point[] = [[-5.4, 3.6, 0], [-8.8, 2.2, side * 3.4], [-4.6, 3.8, side * 5]];
                s.ribbon(collar, hem, 'teamCloth');
            }
            // Couched lance with a pennon, and a pearl shield on the other arm
            limb(s, [-8.6, 6.8, 4.8], [12, 10.4, 4.8], 0.75, 0.75, keel);
            limb(s, [9.6, 10, 4.8], [12.4, 10.5, 4.8], 1.5, 1.2, brass);
            s.profile('xy', [[11.8, 9.2], [13, 12.6], [15.6, 13], [20, 11.8], [15.4, 9.8]], 4.2, 1.2, sea);
            s.profile('xy', [[3.6, 8.6], [9.8, 9.8], [9, 6.4], [4.6, 4.6]], 4.6, 0.4, 'teamCloth');
            // A tall kite shield, keeled down the middle: the other crews carry nothing upright and pointed
            const kite = (y: number, half: number, x: number): [Point, Point, Point] => [[x - half * 0.4, y, -4.2 - half], [x, y, -4.2], [x - half * 0.4, y, -4.2 + half]];
            const rows = [kite(17.4, 0.2, 5), kite(14.2, 2.8, 6.2), kite(9.6, 3.7, 6.8), kite(5, 2.4, 6.4), kite(0.6, 0.2, 5.4)];
            s.ribbon(rows.map(r => r[0]), rows.map(r => r[1]), 'team').ribbon(rows.map(r => r[1]), rows.map(r => r[2]), 'team');
            for (let i = 0; i < 4; i++) {
                for (const edge of [0, 2]) limb(s, rows[i][edge], rows[i + 1][edge], 0.7, 0.7, brass);
                if (i % 3) limb(s, rows[i][1], rows[i + 1][1], 0.8, 0.8, ivory);
            }
            s.gem(7.2, 9.6, -4.2, 1.7, sea, [0.7, 1.4, 1]);
        },
        muzzle: [19, 11.6, 4.8],
    },
};

/**
 * The fleet's hull: a dark keel flaring up into a bulged pearl rim, a brass pinstripe, and an inlaid deck in
 * team paint. Every skimmer is built on one, whatever its outline.
 */
function skimmer(s: Shape, outline: Outline, deck: number, rim = 1.4): void {
    course(s, outline, 1.1, deck - 3, 2.6, 0.9, keel);
    course(s, outline, deck - 1.9, 1.1, 0.7, 0, ivory);
    course(s, outline, deck - 0.8, 0.8, 0, rim, ivory);
    course(s, outline, deck, 0.25, rim - 0.1, rim, brass);
    course(s, outline, deck, 0.9, rim + 0.6, rim + 1.6, 'team');
}

/** Brass-collared thruster with a sea-glass throat. */
function thruster(s: Shape, x: number, y: number, z: number, radius: number): void {
    s.rod(x, y, z, radius, 3.2, slate, { yaw: Math.PI, endRadius: radius * 1.15 });
    s.rod(x - 2.2, y, z, radius * 1.3, 0.9, brass, { yaw: Math.PI });
    s.rod(x - 3, y, z, radius * 0.85, 0.5, sea, { yaw: Math.PI });
}

/** Ore barge: long and straight-sided, a full-width hold amidships, wheelhouse on the stern, dredging drum ahead. */
function dredger(): ModelDef {
    const s = new Shape();
    const outline = plan([[-20.6, 0], [-18.6, 6], [-12, 9], [4, 9.4], [10, 6.8], [13.4, 0]]);
    course(s, outline, 1.1, 3.4, 1.8, 0.7, keel);
    course(s, outline, 4.5, 1.6, 0.6, 0, ivory);
    course(s, outline, 6.1, 1, 0, 1, ivory);
    course(s, outline, 7.1, 0.25, 0.9, 1, brass);
    course(s, outline, 7.1, 0.6, 1.5, 2, 'team');
    // Hold with a pearl coaming, heaped with ore
    s.taper(-1.6, 0, 19, 16.4, 18.4, 15.6, 7.1, 2.6, ivory);
    s.box(-1.6, 0, 16.6, 13.8, 9.7, 0.2, keel);
    oreLoad(s, -1.6, 9.4, 0, 14.4, 11.6, 6);
    for (const side of [-1, 1]) {
        for (const x of [-8, -1.6, 4.8]) s.box(x, side * 8.4, 1.2, 1.2, 6.6, 3.4, brass);
        // Horned bows curl out ahead and hold the drum between them
        const horn = (from: number, half: number): Plan => curve([[from, half], [11, half * 1.1], [18, half * 0.75], [23.4, 0], [17, -half * 0.5], [11, -half * 0.7], [from, -half * 0.6]], 2);
        s.loft(moved(horn(3, 2.1), 0, side * 9.8), 3.4, 2.4, moved(horn(3, 2.3), 0.6, side * 9.8), keel, 0, CURVED_CREASE);
        s.loft(moved(horn(3, 2.3), 0.6, side * 9.8), 5.8, 1.5, moved(horn(3, 1.7), 0.4, side * 9.8), ivory, 0, CURVED_CREASE);
        s.loft(moved(horn(4, 1.4), 0, side * 9.8), 7.3, 0.5, 0.96, 'team', 0, CURVED_CREASE);
        s.rod(17, 3.6, side * 8, 3.9, 1.1, slate, { yaw: side * Math.PI / 2, segments: 10 });
        thruster(s, -18.4, 5.4, side * 5, 1.6);
    }
    // Wheelhouse
    s.loft(plan([[-19, 0], [-18.4, 5], [-13, 5.6], [-11.4, 0]]), 7.2, 4.4, 0.94, ivory, 0, CURVED_CREASE);
    s.loft(plan([[-18.6, 0], [-18, 4.8], [-13, 5.2], [-11.4, 0]]), 11.6, 2.4, 0.95, sea, 0, CURVED_CREASE);
    s.loft(plan([[-19.8, 0], [-18.6, 5.6], [-12.6, 6], [-9.4, 0]]), 14, 0.8, 0.96, ivory, 0, CURVED_CREASE);
    s.loft(plan([[-19, 0], [-18, 4.6], [-12.8, 4.9], [-10.6, 0]]), 14.8, 1.2, 0.8, 'team', -0.4, CURVED_CREASE);
    s.taper(-15.6, 0, 6, 1, 3, 0.7, 15.8, 1.6, brass, -0.8);
    // Drum
    s.rod(17, 3.6, -8.6, 2.7, 17.2, slate, { yaw: Math.PI / 2, segments: 12 });
    for (let i = 0; i < 4; i++) {
        for (const turn of [0, Math.PI / 2]) s.obox(17, 3.6, -6 + i * 4, 7.6, 1.2, 1.8, brass, turn + 0.4);
    }
    return { parts: [body(s)] };
}

/** Racing catamaran under a single gold sail. */
function skipjack(): ModelDef {
    const s = new Shape();
    const float = moved(plan([[-12.4, 0], [-11, 2.6], [1, 3.1], [15, 0]]), 0, 5.9);
    course(s, float, 1, 2.4, 1, 0.3, keel);
    course(s, float, 3.4, 1, 0.3, 0, ivory);
    course(s, float, 4.4, 0.8, 0, 0.8, ivory);
    course(s, float, 5.2, 0.8, 0.9, 1.5, 'team');
    s.rod(1.6, 6.8, 5.9, 1.7, 4, ivory, { segments: 8, endRadius: 1.4 });
    s.rod(5.4, 6.8, 5.9, 1.05, 6.6, slate, { segments: 6 });
    s.rod(11, 6.8, 5.9, 1.6, 1.6, brass, { segments: 6 });
    s.rod(12.5, 6.8, 5.9, 0.9, 0.5, sea, { segments: 6 });
    s.mirrorZ();
    for (const x of [-6, 2.2]) s.obox(x, 4.6, 0, 2.2, 1.1, 12, slate);
    capsule(s, -1, 4.9, 0, 21, 4.6, 'team', 0.85);
    capsule(s, -1, 4, 0, 22, 5, ivory, 0.6);
    capsule(s, 2, 7, 0, 9.4, 2.6, sea);
    for (const side of [-1, 1]) thruster(s, -11, 4, side * 5.9, 1.2);
    // A ram between the bows, and a pair of sails swept back off the floats: an arrow from every heading
    s.rod(8.2, 5.4, 0, 1.9, 1.2, brass, { segments: 8 }).rod(9.4, 5.4, 0, 1.6, 7, brass, { segments: 8, endRadius: 0.1 });
    for (const side of [-1, 1]) {
        const luff: Point[] = [[3.6, 6.4, side * 5.6], [-3, 11.6, side * 6], [-10.4, 16.4, side * 6.8]];
        const leech: Point[] = [[-9, 6.2, side * 5.4], [-12, 10.4, side * 6], [-14.4, 15.8, side * 6.8]];
        s.ribbon(luff, leech, 'team');
        for (let i = 0; i < 2; i++) limb(s, luff[i], luff[i + 1], 1.1, 0.8, ivory);
    }
    return {
        parts: [body(s)],
        muzzles: [-5.9, 5.9].map(z => ({ pos: [13, 6.8, z], frame: 'body' })),
    };
}

/** Main battle skimmer: swept ray wings around a domed lance turret. */
function manta(): ModelDef {
    const s = new Shape();
    // One wing, tip trailing aft. The mirrored copy makes the other
    const wing = curve([[11, 1.5], [7, 7.6], [-1, 14.6], [-14, 21.4], [-10.4, 12], [-9, 1.5]], 3);
    const panel = curve([[7.4, 3.8], [3.8, 8], [-1.8, 13], [-9.6, 17], [-7.2, 10], [-6, 4]], 3);
    s.profile('xz', inset(wing, 1), 2.2, 1.7, keel, CURVED_CREASE);
    s.profile('xz', wing, 3.9, 1.3, ivory, CURVED_CREASE);
    s.profile('xz', panel, 5.2, 0.7, 'team', CURVED_CREASE);
    s.ribbon([[-6.4, 5.2, 15.8], [-9.8, 7.2, 17.2], [-13.8, 10.8, 18.4]], [[-12.2, 5.2, 19.4], [-13.2, 7, 19.4], [-14.8, 10.8, 18.8]], brass);
    s.mirrorZ();
    capsule(s, 0.6, 4.6, 0, 27, 5.8, ivory, 0.55);
    course(s, plan([[-11, 0], [-9, 3.6], [0, 5], [11, 0]]), 5.9, 1.3, 0, 1.4, 'team');
    for (const side of [-1, 1]) thruster(s, -10.4, 4.8, side * 3.6, 1.6);
    const pivot: Point = [-0.6, 7.2, 0];
    const crown = plan([[-6.4, 0], [-4.8, 4.6], [2, 5], [6, 0]]);
    const pod = new Shape();
    course(pod, crown, 0, 1.8, 0.6, 0, ivory);
    course(pod, crown, 1.8, 0.4, 0, 0.3, brass);
    course(pod, crown, 2.2, 2, 0.4, 1.8, 'team');
    pod.cyl(-1.6, 0, 1.3, 1.6, 4.2, 0.5, brass, 8);
    pod.gem(-1.6, 4.8, 0, 1, sea, [1, 0.6, 1]);
    const lance = new Shape();
    lance.rod(4.4, 2, 0, 2, 5, ivory, { endRadius: 1.4 });
    for (const side of [-1, 1]) lance.box(12, side * 1.15, 11, 0.8, 1.3, 1.5, keel);
    lance.box(11.6, 0, 11, 1.4, 1.7, 0.7, sea);
    lance.rod(8.6, 2, 0, 1.75, 1, brass);
    lance.rod(16.4, 2, 0, 1.7, 3.4, brass, { segments: 6, endRadius: 0.4 });
    return {
        parts: [
            body(s),
            { shape: pod, mode: 'turret', material: 'lit', pivot },
            { shape: lance, mode: 'turret', material: 'lit', pivot, recoil: 2 },
        ],
        muzzles: [{ pos: [19.2, 9.2, 0], frame: 'turret' }],
    };
}

/** Shield tender: a glass dome held between two pearl horns, open toward the bow. */
function veil(): ModelDef {
    const s = new Shape();
    // Half of a horseshoe. The arcs are sampled rather than splined so the ring stays truly round
    const arc = (radius: number, x: number, to: number): Plan =>
        Array.from({ length: 8 }, (_, i) => [x - radius * Math.cos((i / 7) * to), radius * Math.sin((i / 7) * to)]);
    const horn = (outer: number, inner: number): Plan =>
        [...arc(outer, -0.6, 2.5), ...arc(inner, 0.4, 2.3).reverse()];
    s.profile('xz', horn(12, 8.6), 1.6, 2.4, keel, CURVED_CREASE);
    s.profile('xz', horn(12.8, 8), 4, 1.5, ivory, CURVED_CREASE);
    s.profile('xz', horn(12.2, 9), 5.5, 0.9, 'team', CURVED_CREASE);
    s.profile('xz', horn(9.3, 8.4), 5.5, 0.5, brass, CURVED_CREASE);
    s.rod(3.4, 7.1, 9.3, 1.75, 5.4, slate, { yaw: 0.12, pitch: 0.15 });
    // A shield projector on each horn says which way it faces
    s.rod(6.2, 7.6, 8.5, 1.8, 2.2, 'team', { yaw: -0.25, pitch: 0.3, segments: 10, endRadius: 4.3 }); // its bowl, from behind
    s.rod(8.2, 8.2, 8, 4.4, 1, brass, { yaw: -0.25, pitch: 0.3, segments: 12 }).rod(9, 8.5, 7.8, 3.7, 0.5, sea, { yaw: -0.25, pitch: 0.3, segments: 12 });
    s.mirrorZ();
    s.cyl(-0.2, 0, 8.6, 7, 1.8, 3.8, keel, 10);
    s.cyl(-0.2, 0, 6.6, 7, 5.6, 0.9, ivory, 14);
    // The prow: a long ivory beak with a team deck, so the ring has a front
    s.loft(plan([[6, 0], [6.4, 4.4], [10, 3.9], [18, 0]]), 2.4, 3, 0.9, ivory).loft(plan([[6, 0], [6.4, 3.6], [10, 3.2], [16.4, 0]]), 5.4, 0.8, 0.85, 'team');
    s.rod(16.2, 4.2, 0, 1.6, 4.4, brass, { segments: 8, endRadius: 0.1 });
    s.dome(-0.2, 0, 6.5, 5.4, sea, 0.95, 12);
    for (const side of [-1, 1]) thruster(s, -11, 4.4, side * 4.6, 1.4);
    // Three brass ribs turn around the glass
    const cage = new Shape();
    for (let i = 0; i < 3; i++) {
        const heading = (i / 3) * Math.PI * 2;
        for (const [r, y, length, pitch] of [[6, 0, 3.2, 1.35], [5.3, 3.1, 3.4, 0.85], [3.1, 5.6, 3.4, 0.22]]) {
            cage.rod(Math.cos(heading) * r, y, Math.sin(heading) * r, 0.62, length, brass,
                { pitch, yaw: heading + Math.PI, segments: 5 });
        }
    }
    cage.gem(0, 6.4, 0, 1.4, silk, [1, 0.8, 1]);
    return {
        parts: [body(s), { shape: cage, mode: 'spin', material: 'lit', pivot: [-0.2, 6.5, 0], spinSpeed: 0.027 }],
        muzzles: [-10.3, 10.3].map(z => ({ pos: [12.6, 8.5, z], frame: 'body' })),
    };
}

/** Capital skimmer: a turtle-backed hull carrying two wave cannons as thick as a truck. */
function breaker(): ModelDef {
    const s = new Shape();
    // Two hulls, wide apart, and a gun deck slung between them
    for (const side of [-1, 1]) {
        const hull = moved(plan([[-20, 0], [-18, 4.6], [5, 5.4], [14, 3.4], [22, 0]]), 0, side * 12.6);
        course(s, hull, 1, 4.6, 1.8, 0.6, keel);
        course(s, hull, 5.6, 1.6, 0.5, 0, ivory);
        course(s, hull, 7.2, 1.2, 0, 1, ivory);
        course(s, hull, 8.4, 0.3, 0.9, 1, brass);
        course(s, hull, 8.4, 1.3, 1.5, 2.4, 'team');
        s.rod(17.4, 7, side * 12.6, 1.5, 6.4, brass, { segments: 8, endRadius: 0.1 });
        for (const x of [-12.6, -9.8, -7]) s.box(x, side * 12.6, 1, 4.4, 9.6, 0.5, sea);
        thruster(s, -17.6, 5.4, side * 12.6, 2.4);
    }
    for (const x of [-10.6, 6]) s.box(x, 0, 4, 18, 4.4, 3.4, slate);
    s.loft(plan([[-13.6, 0], [-12, 8], [6, 8.4], [10.4, 0]]), 6.4, 2.8, 0.94, TIDE.ivoryShade, 0, CURVED_CREASE);
    const pivot: Point = [-1.4, 9.7, 0];
    const crown = plan([[-9.6, 0], [-7.6, 7.6], [2.6, 8.6], [7.4, 0]]);
    const pod = new Shape();
    pod.cyl(0, 0, 8.4, 8.8, -0.4, 1, keel, 14);
    course(pod, crown, 0.6, 3, 1, 0, ivory);
    course(pod, crown, 3.6, 0.5, 0, 0.5, brass);
    course(pod, crown, 4.1, 3, 0.5, 2.8, 'team');
    pod.cyl(-2, 0, 2.8, 3.2, 7.1, 0.7, ivory, 10);
    pod.dome(-2, 0, 7.8, 2.2, sea, 0.55, 10);
    const guns = new Shape();
    for (const side of [-1, 1]) {
        const z = side * 5.4;
        guns.rod(1, 3.4, z, 3.9, 8.6, ivory, { segments: 12, endRadius: 3.5 });
        guns.rod(9.4, 3.4, z, 2.9, 9.4, slate, { segments: 12, endRadius: 3.1 });
        guns.rod(11.8, 3.4, z, 3.7, 1.1, brass, { segments: 12 });
        guns.rod(15, 3.4, z, 3.8, 1.1, brass, { segments: 12 });
        guns.rod(18.6, 3.4, z, 3.6, 2.8, brass, { segments: 12, endRadius: 4.6 });
        guns.rod(21.25, 3.4, z, 3.5, 0.3, sea, { segments: 12 });
        guns.box(5, z, 6, 1.3, 6.9, 0.55, sea);
    }
    return {
        parts: [
            body(s),
            { shape: pod, mode: 'turret', material: 'lit', pivot, recoil: 0.45 },
            { shape: guns, mode: 'turret', material: 'lit', pivot, recoil: 2.9 },
        ],
        muzzles: [-5.4, 5.4].map(z => ({ pos: [20.4, 13.1, z], frame: 'turret' })),
    };
}

/** Siege bell: a great flared horn aimed at the sky from a round-sterned barge. */
function chime(): ModelDef {
    const s = new Shape();
    skimmer(s, plan([[-14, 0], [-13, 8.4], [-5, 12.4], [5, 9.6], [15.5, 0]]), 6.4);
    capsule(s, 10, 7.2, 0, 5.4, 1.9, sea, 0.7);
    s.loft(plan([[6.6, 0], [7.4, 3], [11, 2.6], [13.6, 0]]), 6.9, 0.7, 0.96, ivory, 0.3, CURVED_CREASE);
    for (const side of [-1, 1]) {
        // Counterweights hang off the stern quarters
        s.rod(-11, 8.4, side * 9.4, 2.6, 6.6, brass, { segments: 10 });
        s.rod(-9.6, 8.4, side * 9.4, 2.9, 1, ivory, { segments: 10 });
        s.rod(-6.8, 8.4, side * 9.4, 2.9, 1, ivory, { segments: 10 });
        thruster(s, -11.6, 4.8, side * 4.4, 1.6);
    }
    const pivot: Point = [-1.6, 7.3, 0];
    const yoke = new Shape();
    yoke.cyl(0, 0, 7, 7.6, 0, 1.3, ivory, 14);
    yoke.cyl(0, 0, 6.2, 6.4, 1.3, 0.4, brass, 14);
    for (const side of [-1, 1]) {
        yoke.taper(-1, side * 6.2, 7.6, 2.2, 3.6, 1.8, 0.8, 7.6, 'team', -0.4);
        yoke.rod(-1.4, 6.3, side * 5, 1.7, 3, brass, { yaw: side * Math.PI / 2 });
    }
    const bell = new Shape();
    const pitch = 0.86;
    const ring = (offset: number, length: number, radius: number, endRadius: number, color: Paint): void => {
        bell.rod(-1.4 + offset * Math.cos(pitch), 6.3 + offset * Math.sin(pitch), 0,
            radius, length, color, { endRadius, pitch, segments: 18 });
    };
    ring(-4.6, 2, 1.8, 3, slate);
    ring(-2.6, 5, 3.2, 4, ivory);
    ring(2.4, 1, 4.5, 4.5, brass);
    ring(3.4, 3.4, 4, 4.8, ivory);
    ring(6.8, 1, 5.3, 5.5, brass);
    ring(7.8, 2.6, 5, 7.6, silk);
    ring(10.4, 0.8, 8.1, 8.1, brass);
    ring(11.2, 0.15, 7, 7, keel);
    // Three struts brace the horn, so that it is a horn from behind as well
    for (const [y, z] of [[-1, 0], [0.5, -0.87], [0.5, 0.87]]) {
        const rim = (d: number, r: number): Point => [-1.4 + d * Math.cos(pitch) - y * r * Math.sin(pitch), 6.3 + d * Math.sin(pitch) + y * r * Math.cos(pitch), z * r];
        limb(bell, rim(-3.4, 2.6), rim(9.6, 7.8), 0.6, 0.6, 'team');
    }
    // Light wells up in the throat, ring within ring
    ring(11.3, 0.12, 5.7, 5.7, sea);
    ring(11.36, 0.14, 3.5, 3.5, brass);
    ring(11.44, 0.14, 2.9, 2.9, sea);
    return {
        parts: [
            body(s),
            { shape: yoke, mode: 'turret', material: 'lit', pivot },
            { shape: bell, mode: 'turret', material: 'lit', pivot, recoil: 1.65 },
        ],
        muzzles: [{ pos: [-3 + 12 * Math.cos(pitch), 13.6 + 12 * Math.sin(pitch), 0], frame: 'turret' }],
    };
}

/** Gull-winged raider. The wings kink down at the wrist and flick up into gold tip feathers. */
function petrel(): ModelDef {
    const s = new Shape();
    // Leading edge, seam and trailing edge from the root out to the wrist
    const lead: Point[] = [[7, 4.8, 1.4], [6.4, 6.8, 5], [5.6, 8.2, 9], [1.4, 8, 13]];
    const seam: Point[] = [[2.4, 4.9, 1.6], [2.4, 6.9, 5.2], [2.2, 8.2, 9], [-1, 7.9, 13]];
    const trail: Point[] = [[-6.4, 4.6, 2.4], [-4.6, 6.2, 5.8], [-3.6, 7.6, 9.4], [-5.4, 7.6, 13]];
    const drop = (p: Point): Point => [p[0], p[1] - 0.7, p[2]];
    s.ribbon(lead, seam, ivory).ribbon(seam, trail, 'team').ribbon(lead.map(drop), trail.map(drop), keel);
    for (let i = 0; i < 3; i++) limb(s, seam[i], seam[i + 1], 0.45, 0.4, brass);
    s.ribbon([lead[3], [-4.6, 6.6, 16.2], [-13.4, 4.6, 18]], [trail[3], [-8.6, 6.4, 15.6], [-13.8, 4.6, 18]], brass);
    s.ribbon([[-8, 5, 0.4], [-13, 5.8, 3], [-18.6, 7, 6.4]], [[-9, 5, 3.4], [-14, 5.8, 6], [-18.6, 7, 6.8]], 'team');
    s.rod(-9.6, 4.2, 3.4, 1.7, 8.6, slate, { segments: 8, endRadius: 1.3 });
    s.rod(-10.2, 4.2, 3.4, 1.95, 1, brass, { segments: 8 });
    s.rod(-0.6, 4, 6, 0.95, 6.6, slate, { endRadius: 0.5, segments: 6 });
    s.rod(3.6, 4, 6, 1.05, 0.9, brass, { segments: 6 });
    s.mirrorZ();
    capsule(s, 0.4, 4.6, 0, 25, 3.2, ivory, 0.85);
    s.rod(9.6, 4.5, 0, 1.55, 7.6, brass, { endRadius: 0.1, segments: 8 });
    s.loft(plan([[-11, 0], [-8, 1.5], [-2, 1.8], [1.4, 0]]), 6.1, 1.5, 0.75, 'team', -1.4, CURVED_CREASE);
    capsule(s, 4.4, 6, 0, 8.4, 1.75, sea, 0.95);
    for (const side of [-1, 1]) s.rod(-10.1, 4.2, side * 3.4, 1.6, 9, sea, { yaw: Math.PI, segments: 8, endRadius: 0.1 });
    // Light runs along the wings into the tips
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) limb(s, [(seam[i][0] + trail[i][0]) / 2, (seam[i][1] + trail[i][1]) / 2 + 0.2, side * (seam[i][2] + trail[i][2]) / 2], [(seam[i + 1][0] + trail[i + 1][0]) / 2, (seam[i + 1][1] + trail[i + 1][1]) / 2 + 0.2, side * (seam[i + 1][2] + trail[i + 1][2]) / 2], 0.55, 0.55, sea);
    return {
        parts: [body(s)],
        muzzles: [-6, 6].map(z => ({ pos: [6.2, 4, z], frame: 'body' })),
    };
}

export const tideboundVehicles = { dredger, skipjack, manta, veil, breaker, chime, petrel };
