import type { Emitter, ModelPart, Muzzle, PartMaterial, PartMode } from './models.js';
import { hash2 } from './noise.js';
import { C } from './palette.js';
import type { Paint, Shape } from './shape.js';

/** Building blocks shared by the model files. */

export type Vec3 = [number, number, number];
type PartExtras = Pick<ModelPart, 'spinAxis' | 'recoil' | 'ammoSlot' | 'blink'>;

export function part(shape: Shape, mode: PartMode = 'body', material: PartMaterial = 'lit', pivot?: Vec3, spinSpeed?: number, extras: PartExtras = {}): ModelPart {
    return { shape, mode, material, pivot, spinSpeed, ...extras };
}

/** Model-space point at `local` relative to `pivot`. */
export function at(pivot: Vec3, local: Vec3): Vec3 {
    return [pivot[0] + local[0], pivot[1] + local[1], pivot[2] + local[2]];
}

export function exhaustAt(x: number, y: number, z: number): Emitter {
    return { pos: [x, y, z], kind: 'exhaust' };
}

/** Clipped ends and a run of inset road wheels. One continuous belt or two independent bogies per side. */
export function tracks(s: Shape, length: number, width: number, trackWidth: number, height: number, split = false): void {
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
            for (const x of split ? [-0.42, 0.42] : [-0.66, -0.22, 0.22, 0.66]) {
                s.hub(centre + x * half, height * 0.42, side * (width / 2 + 0.04), Math.min(height * 0.4, half * 0.2 + 0.7), C.armorLight);
            }
        }
    }
}

export function wheels(s: Shape, xs: number[], width: number, radius: number, wheelWidth: number): void {
    for (const x of xs) {
        for (const side of [-1, 1]) {
            const zInner = side > 0 ? width / 2 - wheelWidth : -width / 2;
            s.rod(x, radius, zInner, radius, wheelWidth, C.track, { yaw: Math.PI / 2, segments: 12 });
            s.hub(x, radius, side * (width / 2 + 0.04), radius * 0.62, C.armorLight);
        }
    }
}

export function slab(s: Shape, w: number, h: number, paint: Paint = C.slab, height = 2): void {
    s.box(0, 0, w - 2, h - 2, 0, height, paint);
}

/** Which strokes of a stencil each digit uses: three across (top, middle, bottom), then the left and right pairs. */
const DIGITS: Record<string, readonly string[]> = {
    0: ['t', 'b', 'tl', 'bl', 'tr', 'br'], 1: ['tr', 'br'], 2: ['t', 'm', 'b', 'tr', 'bl'], 3: ['t', 'm', 'b', 'tr', 'br'],
    4: ['m', 'tl', 'tr', 'br'], 5: ['t', 'm', 'b', 'tl', 'br'], 6: ['t', 'm', 'b', 'tl', 'bl', 'br'], 7: ['t', 'tr', 'br'],
};

/** Stencilled unit number on a level surface, read from the vehicle's right-hand side. `size` is half its height. */
export function stencil(s: Shape, digits: string, x: number, z: number, y: number, size: number, paint: Paint = C.white): void {
    [...digits].forEach((digit, i) => {
        const cx = x + (i - (digits.length - 1) / 2) * size * 1.55;
        for (const stroke of DIGITS[digit]) {
            const up = stroke[0] === 't' ? -1 : stroke[0] === 'b' ? 1 : 0;
            if (stroke.length === 1) s.mark(cx, z + up * size * 0.84, size * 1.36, size * 0.42, y, paint);
            else s.mark(cx + (stroke[1] === 'l' ? -1 : 1) * size * 0.47, z + up * size * 0.44, size * 0.42, size * 1.3, y, paint);
        }
    });
}

/** Muzzles at the given pivot-relative barrel tips, turning with the turret. */
export function turretMuzzles(pivot: Vec3, tips: Vec3[]): Muzzle[] {
    return tips.map(tip => ({ pos: at(pivot, tip), frame: 'turret' as const }));
}

/** Tapered round segment between two points (arms, legs, struts). */
export function limb(s: Shape, from: Vec3, to: Vec3, radius: number, endRadius: number, paint: Paint): void {
    const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], run = Math.hypot(dx, dz);
    s.rod(...from, radius, Math.hypot(run, dy), paint, { pitch: Math.atan2(dy, run), yaw: Math.atan2(dz, dx), endRadius, segments: 6, open: true });
}

/** A load of ore: the same square gold prisms that grow in the fields, tipped into a bed w long and d wide. */
export function oreLoad(s: Shape, x: number, y: number, z: number, w: number, d: number, size: number): void {
    s.taper(x, z, w, d, w * 0.45, d * 0.45, y, size * 0.75, C.goldDark);
    for (let i = 0; i < 12; i++) {
        const along = (i % 4 - 1.5) * w * 0.25 + (hash2(i, 3) - 0.5) * size * 0.5, across = (Math.floor(i / 4) - 1) * d * 0.3 + (hash2(i, 8) - 0.5) * size * 0.5;
        const middle = i === 5 || i === 6, length = size * (middle ? 1.05 : 0.55 + hash2(i, 5) * 0.35), r = size * (middle ? 0.52 : 0.44);
        const yaw = middle ? 0.6 : Math.atan2(across, along) + (hash2(i, 1) - 0.5), pitch = middle ? 1.15 : 0.7 + hash2(i, 2) * 0.5;
        const paint = [C.gold, C.goldLight, C.gold, C.goldDark][i % 4];
        const reach = Math.cos(pitch) * length;
        s.rod(x + along, y, z + across, r * 0.85, length, paint, { pitch, yaw, segments: 4, endRadius: r, open: true });
        s.rod(x + along + Math.cos(yaw) * reach, y + Math.sin(pitch) * length, z + across + Math.sin(yaw) * reach, r, r * 1.4, paint, { pitch, yaw, segments: 4, endRadius: 0.05, open: true });
    }
}
