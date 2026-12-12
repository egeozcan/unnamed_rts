import { Shape } from './shape.js';
import type { InfantryStyle, ModelDef, ModelPart } from './models.js';

// The fleet skims about one unit above the ground. Keep the dark lower hull visible
// under the thin upper shell, especially when looking down over the white salt flats.
const keel = 0x142232, slate = 0x344c5c, ivory = 0xfff8e1, brass = 0xef9f23, silk = 0xffd469;
const sea = 0x34ffe2, ember = 0xff8426;
type Point = [number, number, number];

function body(shape: Shape, material: ModelPart['material'] = 'lit'): ModelPart {
    return { shape, mode: 'body', material };
}

function visor(s: Shape): void {
    s.taper(3.55, 0, 1.2, 3.6, 1.7, 4.4, 11.6, 1.45, sea);
}

function cap(s: Shape): void {
    s.dome(0.7, 0, 12.4, 3.3, ivory, 0.84, 6);
    s.taper(0.2, 0, 6, 1.5, 2.8, 1.1, 13.4, 2.1, brass, -0.45);
}

export const tideboundCrew: Record<string, InfantryStyle> = {
    skipper: {
        head: keel, torso: ivory, legs: slate,
        gear: s => {
            cap(s);
            // Three folded panels anchored at the waist.
            const mast: Point = [-5.7, 17.4, -5.8], tack: Point = [-1.4, 5, 0];
            const clew: Point = [-6.4, 10.1, 5.8], seam: Point = [-4, 11, -1.5];
            s.facet(mast, tack, seam, brass).facet(mast, seam, clew, silk).facet(clew, seam, tack, brass);
            s.obox(-3.55, 11.2, -2.9, 14.4, 0.6, 0.6, keel, 1.05, 0.93);
            s.facet(mast, [-4.5, 11.6, -1.6], [-6.6, 12, 1.5], ivory);
            s.taper(4.5, 1.4, 7.2, 1.9, 5.6, 1.8, 8.3, 1.7, ivory);
            s.box(7.7, 1.4, 2.8, 1.5, 8.5, 1.3, keel);
        },
        glow: visor,
        muzzle: [9.1, 9.1, 1.4],
    },
    needle: {
        head: keel, torso: ivory, legs: slate,
        grips: [[5, 10.2, 3.6], [1.5, 10.1, 3.9]],
        gear: s => {
            cap(s);
            s.taper(-2.7, 0, 2.9, 5.7, 2.2, 6.5, 5.5, 6.5, ivory, -0.9);
            s.box(0.1, 3.75, 14, 2.4, 10.2, 2.1, keel);
            for (const x of [-4.3, 2.8]) s.box(x, 3.75, 1.65, 3.2, 9.9, 2.7, ivory);
            s.rod(6.7, 11.25, 3.75, 2.05, 4.7, brass, { segments: 5, endRadius: 0 });
        },
        glow: s => {
            visor(s);
            s.box(1, 3.75, 12.5, 1.35, 12.2, 0.45, sea);
        },
        muzzle: [11.4, 11.25, 3.75],
    },
    censer: {
        head: keel, torso: ivory, legs: slate,
        grips: [[3.5, 7.5, -2.5], [2.4, 9, 4.8]],
        gear: s => {
            s.taper(-3, 0, 3.2, 6.4, 2.6, 5.7, 5, 7, brass);
            s.dome(0.9, 0, 12.45, 3.3, slate, 0.73, 6);
            for (const z of [-1, 1]) s.obox(0.6, 14.3, z, 5.5, 1.4, 0.65, brass, 0.04);
            s.cyl(3.2, 5.1, 2.6, 1.3, 8.3, 3.9, brass, 6);
            s.cyl(3.2, 5.1, 2.2, 2.3, 12.2, 0.4, keel, 6);
        },
        glow: s => {
            visor(s);
            s.gem(3.2, 12.8, 5.1, 1.6, ember, [1, 1.55, 1]);
        },
        muzzle: [3.2, 14.5, 5.1],
    },
    tuner: {
        head: keel, torso: 'teamDark', legs: slate,
        grips: [[3.6, 7.6, -2.8], [4, 7.4, 3.3]],
        gear: s => {
            s.taper(-0.2, 0, 7, 7, 3.5, 3.5, 11.5, 4.3, ivory, -0.9);
            s.gem(-1.1, 15.9, 0, 1.3, sea, [1, 0.67, 1]);
            s.box(-3.6, 0, 1.7, 5, 6.5, 6.8, brass);
            s.box(4.2, 3.5, 1.3, 1.3, 2, 10, keel);
            s.box(4.2, 3.5, 1.6, 6, 10.5, 1.5, brass);
            for (const z of [1.2, 5.8]) s.taper(4.2, z, 1.6, 1.4, 1.5, 1.6, 11.8, 5.8, silk, 2);
        },
        glow: s => {
            visor(s);
            s.gem(5.5, 15.3, 3.5, 1.6, sea);
        },
        muzzle: [5.5, 15.3, 3.5],
    },
    lancer: {
        head: keel, torso: 'teamDark', legs: keel,
        grips: [[5.8, 9.5, 2], [1.7, 9.2, 2.4]],
        gear: s => {
            s.taper(-0.9, 0, 7.2, 7, 3.7, 4.7, 11.5, 3.8, slate, -0.8);
            s.taper(-1, 0, 6.7, 2.6, 5.3, 1.2, 13.5, 2.05, ivory, -0.85);
            for (const side of [-1, 1]) {
                const hem: Point = [-8.4, 4, 6.3 * side], shoulder: Point = [-2.5, 13, 3 * side];
                s.facet(hem, shoulder, [-4.5, 3, 0], keel);
                s.facet(shoulder, [-4.5, 3, 0], [-4, 14, 0], slate);
                s.facet(hem, shoulder, [-7.3, 4.8, 4.2 * side], brass);
            }
            s.box(5.2, 2.25, 14, 1.5, 9.5, 1.75, keel);
            s.box(3, 2.25, 4.5, 2.3, 9.6, 2.5, ivory);
            s.rod(10.3, 10.3, 2.25, 1.6, 5, brass, { segments: 4, endRadius: 0 });
        },
        glow: s => {
            visor(s);
            s.box(7.8, 2.25, 5.4, 1.1, 11.1, 0.5, sea);
            s.gem(4, 12, 2.5, 1.1, sea);
        },
        muzzle: [15.3, 10.3, 2.25],
    },
};

// A narrow taper toward the bow, a wide square-cut transom aft. Build the smaller
// coloured upper hull up from the same footprint and leave a lip around the deck.
function hull(s: Shape, aft: number, bow: number, halfBeam: number, deck: number): void {
    const length = bow - aft;
    const plan = (r: number): [number, number][] => [
        [aft, -r * 0.65], [aft + 0.18 * length, -r], [aft + 0.67 * length, -r * 0.83],
        [bow, 0], [aft + 0.67 * length, r * 0.83], [aft + 0.18 * length, r], [aft, r * 0.65],
    ];
    s.profile('xz', plan(halfBeam * 0.88), 1.1, deck - 2.4, keel);
    s.profile('xz', plan(halfBeam), deck - 1.3, 1.3, ivory);
    s.taper((bow + aft) / 2 - 0.08 * length, 0, length * 0.8, halfBeam * 1.52,
        length * 0.53, halfBeam, deck, 1.5, 'team', -0.07 * length);
}

function dredger(): ModelDef {
    const s = new Shape();
    // Raised sliding side doors, black runners and a comb spanning the bow.
    s.profile('xz', [[-15, 8], [-11, 12], [5, 13], [11, 8]], 1, 4.5, keel);
    s.profile('xz', [[-15, 7], [-11, 12.5], [6.5, 13], [11, 8]], 5.5, 1.4, ivory);
    s.taper(-3, 10.1, 19.3, 4, 15, 3.2, 6.9, 2.4, 'team', 1);
    s.box(-7.3, 10, 4.2, 3.1, 9.3, 0.35, keel);
    for (const x of [-8.4, -7, -5.6]) s.box(x, 10, 0.45, 2.9, 9.6, 0.3, brass);
    s.obox(11, 5.2, 8, 6.2, 1.4, 1.7, slate, -0.4);
    s.mirrorZ();
    s.box(0, 0, 24, 17.5, 1.3, 4.3, slate);
    s.box(-12.2, 0, 2, 17.7, 5.1, 3.3, ivory);
    s.box(-5.3, 0, 12.5, 15.6, 5.65, 0.4, keel);
    s.gem(-6.3, 7.6, -2.6, 3.9, brass, [1.4, 1.06, 1.18], 0.2);
    s.gem(-3.3, 6.6, 3.4, 4.3, silk, [1.12, 0.85, 1.01], 0.5);
    s.gem(-9.2, 7.1, 3.4, 2.9, brass, [1, 1, 1.4], -0.2);
    s.taper(6, 0, 12, 19, 9, 13, 5.6, 4.7, ivory);
    s.taper(5, 0, 7, 12.5, 4.7, 10.6, 10.3, 4.4, 'team', -0.8);
    s.box(4.5, 0, 6.2, 12.4, 14.7, 0.65, ivory);
    s.obox(7.7, 12.6, 0, 1.5, 5.8, 1.1, keel, 0.48);
    s.obox(13.7, 3.4, 0, 2.3, 6.8, 24.7, brass, 0.19);
    for (let z = -12; z <= 12; z += 3) s.taper(15, z, 3.8, 2, 1.5, 1.8, 0.4, 3, ivory, -1.1);
    const glass = new Shape().obox(7.8, 12.3, 0, 0.9, 4.8, 10.6, sea, 0.48);
    return { parts: [body(s), body(glass, 'glow')] };
}

function skipjack(): ModelDef {
    const s = new Shape();
    s.profile('xz', [[-10.5, 4], [-9, 9], [2, 9.3], [11.4, 6.3], [3, 3.9]], 0.9, 2.7, keel);
    s.profile('xz', [[-11, 4], [-9, 9.5], [2, 9.6], [11.4, 6.3], [3, 3.7]], 3.6, 1, ivory);
    s.taper(-2.2, 6.7, 14.8, 4.35, 10, 3.4, 4.6, 1.8, 'team', -1);
    s.profile('xz', [[1, 9], [11.4, 6.3], [3, 6.3]], 4.6, 0.5, brass);
    s.obox(4.6, 4.9, 5.3, 7, 1.2, 1.45, slate, 0.08);
    s.mirrorZ();
    s.box(-2.6, 0, 9, 10, 2.4, 1.7, slate);
    hull(s, -7.5, 6, 4, 5.2);
    s.gem(0.7, 6.8, 0, 3.1, keel, [1.44, 0.82, 0.95]);
    const tip: Point = [-8.6, 15.3, -5.2], base: Point = [-2.7, 6.2, 0];
    const clew: Point = [-10, 7.3, 2.4], fold: Point = [-6.6, 11.6, 0];
    s.facet(base, clew, fold, brass).facet(fold, base, tip, silk).facet(clew, fold, tip, brass);
    s.obox(-5.65, 10.75, -2.6, 12, 0.8, 0.7, ivory, 0.86, 0.72);
    const lights = new Shape().box(-10.2, 6.5, 1, 3, 1.9, 1, sea).mirrorZ();
    lights.gem(1.5, 7.05, 0, 2.8, sea, [1.45, 0.73, 0.88]);
    return {
        parts: [body(s), body(lights, 'glow')],
        muzzles: [-5.3, 5.3].map(z => ({ pos: [8.1, 5.2, z], frame: 'body' })),
    };
}

function manta(): ModelDef {
    const s = new Shape();
    s.profile('xz', [[-13, 13], [-5, 5], [8, 2], [12, 3], [4, 8], [-5, 12]], 3.5, 1.5, keel);
    s.profile('xz', [[-14, 14], [-6, 6], [8, 2], [12, 3], [4, 8], [-5, 12]], 5, 1.1, ivory);
    s.profile('xz', [[-11, 12], [-5, 7], [5, 4], [8, 4], [2, 8]], 6.1, 0.8, 'team');
    s.profile('xy', [[-13.2, 5.9], [-7.8, 6], [-14.5, 10.6]], 11, 0.85, brass);
    s.taper(-8.6, 3.9, 9, 4.9, 6.5, 3.7, 1, 5.7, ivory);
    s.box(-10, 3.9, 3.9, 2.4, 6.7, 0.7, keel);
    s.mirrorZ();
    hull(s, -10, 14, 6.9, 6.2);
    s.cyl(0, 0, 5.4, 6.1, 7.35, 1.25, slate, 8);
    const pod = new Shape().taper(0, 0, 12, 11, 8.5, 7, 0, 3.7, ivory, -0.8);
    pod.taper(-0.9, 0, 7.9, 6.9, 5.9, 5, 3.7, 1.3, 'team');
    pod.gem(3, 3.55, 0, 1.9, sea, [1.4, 0.65, 1]);
    const lance = new Shape().box(10.3, 0, 11, 3.6, 0.6, 2.3, keel);
    lance.box(10.3, 0, 10.9, 1.35, 2.9, 0.36, sea);
    lance.rod(12, 1.8, 0, 2.8, 7.4, brass, { segments: 4, endRadius: 0.12 });
    const jet = new Shape().box(-11, 3.9, 2.1, 2.1, 7.4, 0.32, sea).mirrorZ();
    const pivot: Point = [0, 8.6, 0];
    return {
        parts: [
            body(s), body(jet, 'glow'),
            { shape: pod, mode: 'turret', material: 'lit', pivot },
            { shape: lance, mode: 'turret', material: 'lit', pivot, recoil: 2 },
        ],
        muzzles: [{ pos: [19.4, 10.4, 0], frame: 'turret' }],
    };
}

function veil(): ModelDef {
    const s = new Shape();
    // Two open arcs flank the shield. The central cage turns around the glass independently.
    s.profile('xz', [[-12, 0], [-9, 8], [-3, 12], [4, 12], [12, 5], [4, 9.5],
        [-2, 9.5], [-7, 6], [-9, 0]], 3.9, 2.2, ivory);
    s.profile('xz', [[-11, 0], [-8, 7], [-3, 11], [4, 11], [-2, 10],
        [-7, 6], [-9, 0]], 6.1, 0.6, brass);
    s.box(-1.5, 6, 5.5, 9.3, 3.4, 1.8, slate);
    s.obox(1, 7.7, 8.3, 12.1, 3.9, 4.1, keel, 0.33);
    s.obox(0.5, 8.65, 8.3, 10, 3.7, 4.3, 'team', 0.33);
    s.rod(-0.2, 9.7, 8.3, 1.45, 7, ivory, { pitch: 0.33, segments: 6 });
    s.rod(6.4, 11.96, 8.3, 1.5, 4.5, brass, { pitch: 0.33, segments: 6, endRadius: 0 });
    s.mirrorZ();
    hull(s, -9.5, 12, 6.5, 5.4);
    s.cyl(-1.5, 0, 5.6, 6.25, 6.5, 1.5, ivory, 10);
    const dome = new Shape().dome(-1.5, 0, 8, 4.7, sea, 1, 8);
    const cage = new Shape().profile('xy', [
        [-5.6, 0], [-4.6, 3.2], [-2.4, 5.3], [2.4, 5.3], [4.6, 3.2], [5.6, 0],
        [4.8, 0], [3.8, 2.7], [2.1, 4.5], [-2.1, 4.5], [-3.8, 2.7], [-4.8, 0],
    ], 1.05, 0.9, brass).mirrorZ();
    return {
        parts: [body(s), body(dome, 'glow'), { shape: cage, mode: 'spin', material: 'lit', pivot: [-1.5, 8, 0], spinSpeed: 0.027 }],
        muzzles: [-8.3, 8.3].map(z => ({ pos: [10.7, 13.4, z], frame: 'body' })),
    };
}

function breaker(): ModelDef {
    const s = new Shape();
    s.profile('xz', [[-18, 8], [-14, 15], [6.5, 15], [18, 6], [14, 3], [-16, 3]], 0.85, 6.7, keel);
    s.profile('xz', [[-19, 8], [-16, 16], [6.5, 17], [19, 5], [15, 3], [-16, 3]], 7.5, 2.4, ivory);
    s.taper(-6.3, 11.7, 19.5, 8.6, 13, 6, 9.9, 3.9, 'team');
    s.obox(-14.6, 11.5, 11.5, 4.7, 3.6, 5.8, slate, -0.02);
    for (const x of [-15.6, -13.6]) s.box(x, 11.5, 0.85, 4.3, 13.2, 0.45, sea);
    s.profile('xz', [[2, 15.9], [6.6, 16.4], [14.2, 8.4], [7, 10.1], [4, 8.9]], 9.9, 2.2, brass);
    s.box(10.2, 7.3, 13, 5.4, 7.3, 3.3, keel, -0.74);
    s.box(12, 7.9, 10.7, 3.5, 10.6, 1.65, ivory, -0.74);
    s.mirrorZ();
    hull(s, -15.5, 18.5, 10.6, 10.3);
    s.taper(15.7, 0, 6.7, 10.2, 4.6, 6, 2.8, 8.7, slate, 0.9);
    s.cyl(0, 0, 8.7, 10, 11.2, 2, keel, 8);
    const pod = new Shape().taper(-1, 0, 17, 18, 12.5, 14.5, 0, 6.4, ivory, -0.7);
    pod.taper(-3, 0, 9, 13.7, 6.3, 9, 6.4, 2.3, 'team', -0.6);
    pod.box(-3.2, 0, 3.5, 3.5, 8.7, 0.7, keel, Math.PI / 4);
    pod.box(-3.2, 0, 1.9, 1.9, 9.4, 0.45, brass, Math.PI / 4);
    const ports = new Shape().taper(10, 4, 15, 7, 14.5, 5, 1, 5.9, keel);
    ports.box(7.5, 4, 9.8, 4.7, 6.9, 1.05, ivory);
    ports.box(14.1, 4, 3.6, 7.6, 0.65, 7.8, brass);
    ports.box(18.5, 4, 5, 7.3, 0.8, 7.4, slate);
    ports.box(21, 4, 0.8, 5.8, 1.6, 5.7, keel);
    ports.box(21.45, 4, 0.18, 4.4, 3.5, 2.15, sea);
    ports.mirrorZ();
    const pivot: Point = [0, 13.2, 0];
    return {
        parts: [
            body(s),
            { shape: pod, mode: 'turret', material: 'lit', pivot, recoil: 0.45 },
            { shape: ports, mode: 'turret', material: 'lit', pivot, recoil: 2.9 },
        ],
        muzzles: [-4, 4].map(z => ({ pos: [21.54, 17.7, z], frame: 'turret' })),
    };
}

function chime(): ModelDef {
    const s = new Shape();
    s.profile('xz', [[-14, 4], [-8, 13], [3, 10.4], [10, 4], [2, 1]], 1.1, 3.8, keel);
    s.profile('xz', [[-14, 4], [-8, 13.5], [3, 11], [10, 4], [2, 1]], 4.9, 1.5, ivory);
    s.profile('xz', [[-12, 4], [-7, 12], [2, 10], [4, 7], [-3, 4]], 6.4, 1.7, 'team');
    s.obox(-9.7, 8.5, 9, 3.6, 7.8, 6, brass, 0.55, -0.6);
    s.obox(-10.6, 10.8, 9.7, 4.1, 1.1, 6.5, silk, 0.55, -0.6);
    s.mirrorZ();
    hull(s, -13.8, 14.3, 7.3, 6.6);
    s.gem(9.3, 6.9, 0, 3.4, sea, [1.1, 0.64, 1]);
    s.cyl(0, 0, 6.3, 7.25, 7.85, 2, ivory, 8);
    const yoke = new Shape().taper(-2.2, 0, 11.5, 11.2, 6, 8.2, 0, 5.7, 'team', -0.9);
    yoke.rod(-1.2, 3.2, -6.5, 2.25, 13, slate, { yaw: Math.PI / 2 });
    const bell = new Shape();
    const pitch = 0.92;
    function ring(offset: number, length: number, radius: number, endRadius: number, color: number): void {
        bell.rod(-1.2 + offset * Math.cos(pitch), 3.2 + offset * Math.sin(pitch), 0,
            radius, length, color, { endRadius, pitch, segments: 9 });
    }
    ring(0, 9, 2.9, 5.7, brass);
    ring(3.2, 1.2, 4.3, 4.7, slate);
    ring(5.3, 1.25, 4.9, 5.3, slate);
    ring(9, 2, 5.7, 7.5, silk);
    ring(11, 0.35, 6.3, 6.4, keel);
    ring(11.35, 0.25, 4.9, 4.9, brass);
    ring(11.6, 0.3, 4, 4.1, slate);
    ring(11.9, 0.75, 2.6, 2.1, sea);
    const pivot: Point = [0, 9.85, 0];
    return {
        parts: [
            body(s),
            { shape: yoke, mode: 'turret', material: 'lit', pivot },
            { shape: bell, mode: 'turret', material: 'lit', pivot, recoil: 1.65 },
        ],
        muzzles: [{ pos: [-1.2 + 12.65 * Math.cos(pitch), 13.05 + 12.65 * Math.sin(pitch), 0], frame: 'turret' }],
    };
}

function petrel(): ModelDef {
    // The dihedral runs in two directions: the wing bends down outboard of
    // the gold hinge, then the gold tip bends up like a gull's outer feather.
    const s = new Shape();
    const root: Point = [10.5, 4.7, 1.1], aft: Point = [-5, 4.6, 2];
    const wrist: Point = [-4, 7.6, 13], elbow: Point = [-9.6, 6.5, 9.1];
    const tip: Point = [-12.8, 8.5, 18], bar: Point = [-11, 5.2, 15];
    const seam: Point = [-4.5, 7.3, 10.4], pin: Point = [4.1, 5.7, 5.3];
    s.facet(root, pin, aft, ivory).facet(pin, aft, elbow, keel);
    s.facet(pin, elbow, seam, 'team').facet(elbow, seam, bar, 'team');
    s.facet(seam, wrist, bar, ivory).facet(root, seam, wrist, ivory).facet(root, pin, seam, silk);
    s.facet(wrist, tip, bar, brass);
    s.profile('xy', [[-10.4, 3.9], [-7.2, 4.1], [-13, 9.6], [-14.7, 9.1]], 1.2, 0.8, brass);
    s.facet([-14.7, 4.8, 8.4], [-8.9, 3.7, 0], [-4.1, 4.7, 1.3], ivory);
    s.rod(-10, 4.3, 4, 1.4, 13, keel, { endRadius: 0.75, segments: 6 });
    s.rod(-1.5, 2.4, 5.8, 1, 7, ivory, { endRadius: 0.2, segments: 5 });
    s.box(-1.7, 5.8, 2.4, 0.75, 2.5, 3.4, slate);
    s.mirrorZ();
    s.profile('xy', [[-13, 3.8], [-8, 2.4], [6.8, 1.6], [16, 4.1], [4, 6], [-4, 6]], -1.6, 3.2, keel);
    s.profile('xz', [[-13.6, 0], [1, -3.2], [6, -2.6], [16.4, 0], [6, 2.6], [1, 3.2]], 4, 1.15, ivory);
    s.taper(-4.3, 0, 13.2, 3.4, 7.1, 2.4, 5.1, 1.7, 'team', 1.9);
    s.gem(4.5, 5.5, 0, 2.6, slate, [2.28, 1.05, 0.95]);
    const glass = new Shape().rod(-10.4, 4.3, 4, 1.1, 0.5, sea, { segments: 6 }).mirrorZ();
    glass.gem(5.1, 5.8, 0, 2.5, sea, [2, 1.04, 0.87]);
    return {
        parts: [body(s), body(glass, 'glow')],
        muzzles: [-5.8, 5.8].map(z => ({ pos: [5.5, 2.4, z], frame: 'body' })),
    };
}

export const tideboundVehicles = { dredger, skipjack, manta, veil, breaker, chime, petrel };
