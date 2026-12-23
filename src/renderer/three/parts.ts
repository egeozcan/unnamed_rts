import type { Emitter, ModelPart, Muzzle, PartMaterial, PartMode } from './models.js';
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
                s.hub(centre + x * half, height * 0.42, side * (width / 2 + 0.04), Math.min(height * 0.36, half * 0.2 + 0.6), C.steelDark);
            }
        }
    }
}

export function wheels(s: Shape, xs: number[], width: number, radius: number, wheelWidth: number): void {
    for (const x of xs) {
        for (const side of [-1, 1]) {
            const zInner = side > 0 ? width / 2 - wheelWidth : -width / 2;
            s.rod(x, radius, zInner, radius, wheelWidth, C.track, { yaw: Math.PI / 2, segments: 12 });
            s.hub(x, radius, side * (width / 2 + 0.04), radius * 0.58, C.steel);
        }
    }
}

export function slab(s: Shape, w: number, h: number, paint: Paint = C.slab, height = 2): void {
    s.box(0, 0, w - 2, h - 2, 0, height, paint);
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
