import { CURVED_CREASE, type Outline, type Paint, type Shape } from './shape.js';

/** Curved outlines and smooth-sided shells: the building blocks of everything Tidebound. */

export type Plan = [number, number][];

/** Closed curve through every control point. */
export function curve(points: Outline, steps: number): Plan {
    const n = points.length, out: Plan = [];
    for (let i = 0; i < n; i++) {
        const [a, b, c, d] = [-1, 0, 1, 2].map(k => points[(i + k + n) % n]);
        for (let step = 0; step < steps; step++) {
            const t = step / steps;
            const at = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t
                + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
            out.push([at(0), at(1)]);
        }
    }
    return out;
}

/** Rounded symmetric plan from its right-hand half, stern to bow. Ends on the centre line are not doubled. */
export function plan(half: Outline, steps = 2): Plan {
    const left = half.filter(([, z]) => z > 0).map(([x, z]): [number, number] => [x, -z]).reverse();
    return curve([...half, ...left], steps);
}

export function moved(outline: Outline, dx: number, dz: number): Plan {
    return outline.map(([x, z]) => [x + dx, z + dz]);
}

/** The outline pulled in by `by` on every side (pushed out when negative). */
export function inset(outline: Outline, by: number): Plan {
    const xs = outline.map(([x]) => x), zs = outline.map(([, z]) => z);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cz = (Math.max(...zs) + Math.min(...zs)) / 2;
    const kx = 1 - by / (Math.max(...xs) - cx), kz = 1 - by / (Math.max(...zs) - cz);
    return outline.map(([x, z]) => [cx + (x - cx) * kx, cz + (z - cz) * kz]);
}

/** One smooth-sided course of a shell, from the outline inset by `low` to the outline inset by `high`. */
export function course(s: Shape, outline: Outline, y: number, height: number, low: number, high: number, paint: Paint): void {
    s.loft(inset(outline, low), y, height, inset(outline, high), paint, 0, CURVED_CREASE);
}

/** Rounded capsule lying along X. */
export function capsule(s: Shape, x: number, y: number, z: number, length: number, radius: number, paint: Paint, squash = 1): void {
    s.sphere(x, y, z, 1, paint, [length / 2, radius * squash, radius], 10);
}

/** Rectangle with quarter-round corners, centred on the origin. */
export function roundedRect(w: number, h: number, radius: number, steps = 4): Plan {
    const out: Plan = [];
    for (let corner = 0; corner < 4; corner++) {
        const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius), cz = (corner < 2 ? 1 : -1) * (h / 2 - radius);
        for (let i = 0; i <= steps; i++) {
            const a = (corner + i / steps) * Math.PI / 2;
            out.push([cx + Math.cos(a) * radius, cz + Math.sin(a) * radius]);
        }
    }
    return out;
}
