import type { ModelDef } from './models.js';
import { C } from './palette.js';
import { part, type Vec3 } from './parts.js';
import { CURVED_CREASE, type Paint, Shape } from './shape.js';

/** Crews are drawn larger than their collision radius: at normal zoom they are only a few pixels wide. */
const INFANTRY_SCALE = 1.42;

export interface InfantryStyle {
    /**
     * trooper: Vanguard, square and stocky in plate carrier, shoulder pads and combat boots.
     * mariner: Tidebound, a pleated sea coat under a shell cuirass and layered mantle.
     */
    build: 'trooper' | 'mariner';
    /** Overall size, next to the usual build. */
    size?: number;
    /** Breadth of chest and shoulders, next to the usual build. */
    girth?: number;
    /** How far the feet stand apart, front to back. */
    stride?: number;
    /** How far they stand apart from side to side, next to the usual stance. */
    straddle?: number;
    /** How far the hips sink between bent knees. */
    crouch?: number;
    /** Height of the mariner's coat hem; long coats hide the legs. */
    hem?: number;
    torso?: Paint;
    /** Trooper's plate carrier. */
    vest?: Paint;
    helmet?: Paint;
    beret?: Paint;
    head?: Paint;
    legs?: Paint;
    sleeves?: Paint;
    /** Down on one knee behind a long weapon. */
    kneels?: boolean;
    /** Trunk and all it carries, tipped back (positive) or forward about the hips. */
    lean?: number;
    /** Trooper's upper arms, in the owner's colour unless they are bare. */
    upperArms?: Paint;
    /** Trooper's shoulders: full plates, small ones, one big plate on the left, or nothing. */
    pads?: 'plate' | 'cap' | 'left' | 'none';
    /** Left and right grip positions. The sleeves reach the actual prop, even in a one-handed pose. */
    grips?: [Vec3, Vec3];
    /** Everything worn on the head, around a skull centred on (1.4, 12.2, 0). */
    headgear?: (s: Shape) => void;
    /** Everything carried, with the hips at 5.8 and the shoulders at 9.9. */
    gear: (s: Shape) => void;
    ammo?: (s: Shape) => void;
    muzzle?: Vec3;
}

/** Legs are this much longer than the frame the gear is authored in. */
const LEG_LIFT = 1.6;
/** Height the trunk leans about. */
const HIPS = 5.8;
const CHIN_UP = 0.38;
/** Thigh and shin, and upper arm and forearm. */
const SHIN = 3.4, SLEEVE = 3;
/** Heads are drawn on a big skull and then shrunk toward the neck: easier to detail, and less of a toy. */
const HEAD_SCALE = 0.84;

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
    const length = Math.hypot(...a) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
};

/** Level ring, squarer than an ellipse, `x` ahead of the spine. */
function oval(y: number, halfX: number, halfZ: number, points: number, x = 0): Vec3[] {
    return Array.from({ length: points }, (_, i): Vec3 => {
        const a = ((i + 0.5) / points) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        return [x + halfX * Math.sign(c) * Math.abs(c) ** 0.8, y, halfZ * Math.sign(s) * Math.abs(s) ** 0.8];
    });
}

/** A limb in one skin through all its joints. */
function tube(s: Shape, path: readonly Vec3[], radii: readonly number[], paint: Paint, segments = 6, base = false): void {
    let across: Vec3 | null = null;
    s.skin(path.map((p, i) => {
        const along = unit(add(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)], -1));
        const guide: Vec3 = across ?? (Math.abs(along[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]);
        across = unit(add(guide, along, -dot(guide, along)));
        const over = cross(along, across), u = across;
        return Array.from({ length: segments }, (_, k) => {
            const a = ((k + 0.5) / segments) * Math.PI * 2;
            return add(add(p, u, Math.cos(a) * radii[i]), over, Math.sin(a) * radii[i]);
        });
    }), paint, undefined, base);
}

/** Where a joint lies between two ends of a limb whose halves are both `length` long, bending toward `out`. */
function joint(from: Vec3, to: Vec3, length: number, out: Vec3): Vec3 {
    const along = unit(add(to, from, -1)), half = Math.hypot(...add(to, from, -1)) / 2;
    const bend = unit(add(out, along, -dot(out, along)));
    return add(add(from, along, half), bend, Math.sqrt(Math.max(length * length - half * half, 0.1)));
}

/** Round-toed boot on a thick sole, turned out a little, its shaft closing around the shin. */
function boot(s: Shape, x: number, z: number, turn: number, paint: Paint): void {
    const plan = [[2.7, 0.55], [1.7, 1.15], [-0.2, 0.95], [-1.6, 0.8], [-1.6, -0.8], [-0.2, -0.95], [1.7, -1.15], [2.7, -0.55]];
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const ring = (y: number, shape: (px: number, pz: number) => [number, number]): Vec3[] => plan.map(([px, pz]) => {
        const [a, b] = shape(px, pz);
        return [x + a * cos - b * sin, y, z + a * sin + b * cos];
    });
    s.skin([ring(0, (a, b) => [a * 1.06, b * 1.08]), ring(0.6, (a, b) => [a * 1.06, b * 1.08])], C.black, CURVED_CREASE, false);
    const shaft = (r: number) => (a: number, b: number): [number, number] => [-0.5 + (a > 2 ? 1 : a > 1 ? 0.75 : a > -1 ? -0.4 : -1) * r, Math.sign(b) * (Math.abs(b) > 0.7 && Math.abs(a) < 2 ? 0.85 : 0.5) * r];
    s.skin([ring(0.6, (a, b) => [a, b]), ring(1.25, (a, b) => [a > 2 ? a - 0.3 : a, b * 0.94]), ring(1.9, shaft(1.15)), ring(3.1, shaft(1.35))], paint, undefined, false);
}

/** Back of the hand, four fingers bent over whatever it holds, and a thumb under it. */
function hand(s: Shape, wrist: Vec3, along: Vec3, side: number, paint: Paint): void {
    const across = unit(cross(along, [0, 1, 0])), back = cross(across, along);
    const at = (d: number, w: number, up: number): Vec3 => add(add(add(wrist, along, d), across, w), back, up);
    s.skin([
        [at(-0.2, -0.6, 0.4), at(-0.2, 0.6, 0.4), at(-0.2, 0.6, -0.4), at(-0.2, -0.6, -0.4)],
        [at(1.15, -0.98, 0.55), at(1.15, 0.98, 0.55), at(1.15, 0.98, -0.3), at(1.15, -0.98, -0.3)],
    ], paint, CURVED_CREASE, false);
    for (const w of [-0.74, -0.25, 0.25, 0.74]) {
        const reach = 1 - Math.abs(w) * 0.25;
        tube(s, [at(1, w, 0.2), at(1 + 0.75 * reach, w, 0.12), at(1 + 0.8 * reach, w * 0.9, -0.8)], [0.3, 0.3, 0.22], paint, 4);
    }
    tube(s, [at(0.4, side * -0.8, -0.1), at(1.5, side * -1.05, -0.7)], [0.36, 0.26], paint, 4);
}

/** Curved plate over a mariner's shoulder, falling away to the outside. */
function pauldron(s: Shape, side: number, z: number, size: number, paint: Paint, drop = 0, edge?: Paint): void {
    const station = (out: number, y: number, half: number): Vec3[] => {
        const arc = [-1, -0.55, 0, 0.55, 1].map((a): Vec3 => [0.2 + a * half * size, y - drop - a * a * 0.9 * size, side * (z + out * size)]);
        return [...arc, [0.2 + half * size * 0.8, y - drop - 1.5 * size, side * (z + out * size * 0.9)], [0.2 - half * size * 0.8, y - drop - 1.5 * size, side * (z + out * size * 0.9)]];
    };
    s.skin([station(-1.1, 11.3, 1.7), station(0.3, 11.2, 2.1), station(1.4, 10.3, 2.15), station(1.9, 8.9, 1.8)], paint, CURVED_CREASE);
    if (edge !== undefined) s.skin([station(1.74, 9.55, 2.08), station(2, 8.55, 1.88)], edge, CURVED_CREASE);
}

/** Flat plate with cut corners, bevelled like the tanks' armour, sloping down and out over a trooper's shoulder. */
function shoulderPlate(s: Shape, side: number, z: number, y: number, length: number, width: number, thick: number, slope: number, paint: Paint): void {
    const cos = Math.cos(slope), sin = Math.sin(slope), a = length / 2, b = width / 2, cut = 0.75;
    const ring = (up: number, k: number): Vec3[] => [[a, b - cut], [a - cut, b], [cut - a, b], [-a, b - cut], [-a, cut - b], [cut - a, -b], [a - cut, -b], [a, cut - b]]
        .map(([u, v]): Vec3 => [0.1 + u * k, y - v * k * sin + up * cos, side * (z + v * k * cos + up * sin)]);
    s.skin([ring(0, 1), ring(thick * 0.55, 1), ring(thick, 0.8)], paint, 0.35, false);
}

function face(head: Shape, skin: Paint): void {
    head.skin([oval(10.6, 0.8, 0.75, 8, 2.1), oval(11.4, 1.65, 1.55, 8, 1.7), oval(13, 1.9, 1.75, 8, 1.35)], skin, undefined, false);
}

/** Combat helmet: lifted over the brow, drawn down over the ears and the neck. */
function combatHelmet(head: Shape, paint: Paint): void {
    const ring = (y: number, r: number, rim: number): Vec3[] => Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2, c = Math.cos(a);
        return [0.85 + c * r * 1.08, y + rim * (c > 0.4 ? 0.75 : c > -0.2 ? -0.55 : -0.35), Math.sin(a) * r];
    });
    head.skin([ring(12, 3.15, 1), ring(12.5, 2.8, 0.7), ring(13.6, 2.55, 0.2), ring(14.7, 1.75, 0), ring(15.1, 0.6, 0)], paint, undefined, false);
}

export function infantry(style: InfantryStyle): ModelDef {
    const trooper = style.build === 'trooper';
    // Tidebound crews are taller and narrower, standing upright in a bell of a coat; troopers are squat and plant their feet
    const { size = trooper ? 1 : 1.05, girth = trooper ? 1.06 : 0.92, stride = trooper ? 2 : 1, straddle = 1, hem = 0.3 } = style;
    const crouch = style.kneels ? 2.9 : style.crouch ?? 0;
    const legs = style.legs ?? C.pants, torso = style.torso ?? 'teamCloth';
    const s = new Shape();
    for (const side of [-1, 1]) {
        // Stagger the feet under the trunk. Keep the centre of the stance on the pick point.
        const down = style.kneels && side > 0;
        const x = style.kneels ? (down ? -3 : 3.2) : 0.3 - side * stride, z = side * (1.6 + girth * 0.4) * straddle;
        const hip: Vec3 = [-0.2, 7.2 - crouch, side * 1.25 * girth], ankle: Vec3 = [x - 0.4, down ? 1 : 2.4, z];
        const knee: Vec3 = down ? [1.4, 1.3, z] : joint(hip, ankle, SHIN * 0.92, [1, 0, side * 0.3]);
        const shows = trooper || hem > 1.5;
        // Trousers in one piece, bloused over the boot
        if (shows) tube(s, [hip, add(add(hip, knee, 0.5), hip, -0.5), knee, add(add(knee, ankle, 0.6), knee, -0.6), ankle], [1.75, 1.7, 1.3, 1.45, 1.15], legs, 6);
        if (down) s.taper(x - 1, z, 1.7, 2.1, 1.5, 1.7, 0, 2.5, trooper ? C.boot : legs, -0.3);
        else boot(s, x, z, side * 0.22, trooper ? C.boot : C.shell);
        if (trooper) {
            const shin = unit(add(ankle, knee, -1)), front = unit(add([1, 0, 0], shin, -shin[0]));
            const pad = add(knee, front, 0.7);
            s.rod(...pad, 1.25, 0.8, C.armorLight, { pitch: Math.asin(front[1]), yaw: Math.atan2(front[2], front[0]), segments: 6, endRadius: 0.75 });
        }
    }

    const chest = new Shape();
    if (trooper) {
        // Barrel chest under a plate carrier with a row of pouches
        chest.skin([oval(4.6, 1.7, 1.9, 10), oval(5.8, 2, 2.1, 10), oval(9.7, 2.2, 3.1, 10), oval(10.6, 1.7, 2.6, 10), oval(11.2, 1, 1.2, 10, 0.4)], torso, undefined, false);
        chest.loft([[2.4, 1.4], [2.4, -1.4], [1.4, -2.3], [-1.8, -2.3], [-2.6, -1.1], [-2.6, 1.1], [-1.8, 2.3], [1.4, 2.3]], 6.8, 3.2, 1.15, style.vest ?? C.armorLight, 0.2);
        for (const side of [-1, 1]) chest.obox(0.2, 10.5, side * 1.7, 4.4, 0.7, 1, style.vest ?? C.armorLight, 0.06); // carrier straps
        chest.cyl(-0.1, 0, 2.45, 2.45, 5.5, 0.8, C.webbing, 10);
        for (const z of [-1.5, 0, 1.5]) chest.box(2.4 - Math.abs(z) * 0.3, z, 1.1, 1.25, 5.7, 1.7, C.webbing);
        for (const side of [-1, 1]) chest.box(-0.4, side * 2.6, 2, 0.9, 5, 1.8, C.webbing);
    } else {
        // Coat skirts hang in pleats over the legs; the sash and mantle are always in team paint
        const pleats = (y: number, r: number, depth: number): Vec3[] => oval(y, r, r, 16, -0.4).map(([px, py, pz], i): Vec3 => {
            const k = 1 + (i % 2 ? depth : -depth);
            return [-0.4 + (px + 0.4) * k, py, pz * k];
        });
        const bottom = 4.2 - hem * 0.27;
        chest.skin([pleats(hem, bottom, 0.09), pleats(hem + (6 - hem) * 0.5, bottom * 0.76, 0.05), pleats(6.5, 2.2, 0)], torso, CURVED_CREASE, false);
        if (hem < 0) chest.skin([pleats(hem, bottom + 0.15, 0.09), pleats(hem + 0.9, bottom + 0.05, 0.085), pleats(hem + 0.95, bottom - 0.4, 0.085)], C.goldLight, CURVED_CREASE, false);
        for (const side of [-1, 1]) chest.obox(1.2, 4.6, side * 2.1, 2.6, 3.6, 2, C.shell, 0.3, side * 0.7); // tassets
        chest.skin([oval(6, 2, 2, 10), oval(8.4, 2.2, 2.5, 10), oval(10, 2, 2.6, 10), oval(10.9, 1.2, 1.4, 10, 0.3)], torso, undefined, false);
        chest.skin([oval(6.6, 1.5, 1.7, 8, 0.9), oval(8.4, 2, 2.2, 8, 0.9), oval(9.8, 1.5, 2, 8, 0.8)], C.shell); // breastplate, keeled like a hull
        chest.cyl(-0.2, 0, 2.4, 2.6, 5.7, 1.1, 'teamCloth', 10);
        chest.cyl(0.5, 0, 1.7, 3.6, 9.4, 1.6, 'teamCloth', 10);
        chest.cyl(0.5, 0, 3.65, 3.75, 9, 0.5, C.goldLight, 10);
    }
    const trunk = new Shape().absorb(chest.scale(girth, 1, girth));
    for (const side of [-1, 1]) {
        // Upper arm in the owner's colour, forearm in the uniform's, and a hand on the actual prop
        const grip = style.grips?.[side < 0 ? 0 : 1] ?? (side < 0 ? [4.6, 8.7, 1] : [2, 8.6, 1.6]);
        const shoulder: Vec3 = [0.3, 9.8, side * 3 * girth];
        const rough = joint(shoulder, grip, SLEEVE * 1.1, [-0.35, -0.8, side * 0.7]);
        const along = unit(add(grip, rough, -1));
        const wrist = add(grip, along, -1.1), elbow = joint(shoulder, wrist, SLEEVE, [-0.35, -0.8, side * 0.7]);
        const sleeve = trooper ? style.upperArms ?? 'teamCloth' : style.sleeves ?? C.pants;
        tube(trunk, [shoulder, add(add(shoulder, elbow, 0.5), shoulder, -0.5), elbow, add(elbow, unit(add(wrist, elbow, -1)), 0.5)], [1.35, 1.4, 1.2, 1.05], sleeve);
        tube(trunk, [elbow, add(add(elbow, wrist, 0.4), elbow, -0.4), wrist], [1.05, 1.15, 0.78], style.sleeves ?? C.pants);
        // Cuff
        const cuff = unit(add(wrist, elbow, -1));
        tube(trunk, [add(wrist, cuff, -0.7), add(wrist, cuff, 0.1)], [1.1, 1.05], trooper ? C.armorLight : C.goldLight);
        hand(trunk, wrist, along, side, trooper ? C.glove : C.shell);
        // Upward-facing shoulder plates keep the owner readable from the camera's side
        const pads = trooper ? style.pads ?? 'plate' : 'plate', z = 3.2 * girth;
        if (!trooper) pauldron(trunk, side, z - 0.3, 0.95 * girth, C.shell, 0.1, C.goldLight);
        else if (pads === 'plate' || (pads === 'left' && side < 0)) {
            const k = pads === 'left' ? 1.2 : 1;
            trunk.box(0.1, side * (z + 1.7 * k), 3.6 * k, 0.9, 7.6, 2, C.armorDark);
            shoulderPlate(trunk, side, z + 0.5 * k, 10.3, 4.6 * k, 3.9 * k, 1.2, 0.5, 'team');
        } else if (pads === 'cap') shoulderPlate(trunk, side, z + 0.4, 10.1, 3.8, 3.2, 1.1, 0.55, 'team');
    }
    trunk.cyl(0.7, 0, 1.15, 1.35, 10, 2, style.head ?? C.skin, 7);
    if (trooper) trunk.cyl(0.5, 0, 1.75, 2.2, 10.2, 0.9, style.vest ?? C.armorLight, 8); // collar

    const head = new Shape();
    if (trooper) face(head, style.head ?? C.skin); // a mariner's is behind glass
    if (style.helmet !== undefined) {
        combatHelmet(head, style.helmet);
        head.box(3.15, 0, 0.7, 2.7, 11.9, 0.8, C.black); // eyes in the shade of the brim
    }
    if (style.beret !== undefined) {
        head.sphere(0.4, 13.7, 0.7, 3.25, style.beret, [1.04, 0.42, 1.2], 12);
        head.cyl(1.1, 0, 2.15, 2.1, 12.9, 0.6, C.black, 10);
        head.box(3.2, 0, 0.6, 2.7, 11.9, 0.8, C.black);
        head.box(2.9, -0.4, 0.9, 1.3, 13.6, 1, C.goldLight);
    }
    style.headgear?.(head);
    // Chin up: a face turned a little to the camera above, not a row of helmets
    trunk.absorb(head.move(-1, -10.2, 0).scale(HEAD_SCALE).tilt(CHIN_UP, 1.5).move(1, trooper ? 11 : 10.6, 0));
    style.gear(trunk);
    const lean = style.lean ?? 0;
    trunk.tilt(lean, HIPS);

    const scale = INFANTRY_SCALE * size, lift = LEG_LIFT - crouch;
    const parts = [part(s.absorb(trunk.move(0, lift, 0)).scale(scale))];
    if (style.ammo) {
        const a = new Shape();
        style.ammo(a);
        a.tilt(lean, HIPS);
        parts.push(part(a.move(0, lift, 0).scale(scale), 'body', 'lit', undefined, undefined, { ammoSlot: 0 }));
    }
    const [mx, my, mz] = style.muzzle ?? [0, 0, 0], up = my - HIPS;
    const muzzle = style.muzzle && [mx * Math.cos(lean) - up * Math.sin(lean), HIPS + mx * Math.sin(lean) + up * Math.cos(lean) + lift, mz].map(v => v * scale) as Vec3;
    return {
        parts,
        muzzles: muzzle ? [{ pos: muzzle, frame: 'body', ammoSlot: style.ammo ? 0 : undefined }] : undefined,
        ammoSlots: style.ammo ? 1 : undefined,
    };
}
