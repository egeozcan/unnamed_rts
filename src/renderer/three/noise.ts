/** Deterministic noise for the procedural textures. */

export function hash2(x: number, y: number): number {
    const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
}

export function valueNoise(x: number, y: number): number {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

const LATTICE = 128;
const lattice = new Float32Array(LATTICE * LATTICE).map((_, i) => hash2(i % LATTICE, Math.floor(i / LATTICE)));

/**
 * Fractal value noise that tiles over the unit square (0..1, averaging 0.5). `cells` is the lattice size of
 * the first octave; each further octave doubles it. The lattice is precomputed: textures need millions of these.
 */
export function fractalNoise(u: number, v: number, cells: number, octaves: number): number {
    let sum = 0, amplitude = 1, total = 0;
    for (let octave = 0; octave < octaves; octave++) {
        const x = u * cells, y = v * cells;
        const x0 = Math.floor(x), y0 = Math.floor(y);
        const fx = x - x0, fy = y - y0;
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const xa = (x0 % cells + cells) % cells, xb = (xa + 1) % cells;
        const ya = (y0 % cells + cells) % cells, yb = (ya + 1) % cells;
        const offset = octave * 37;
        const at = (cx: number, cy: number) => lattice[((cy + offset) % LATTICE) * LATTICE + (cx + offset) % LATTICE];
        const a = at(xa, ya), b = at(xb, ya), c = at(xa, yb), d = at(xb, yb);
        sum += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * amplitude;
        total += amplitude;
        amplitude *= 0.5;
        cells *= 2;
    }
    return sum / total;
}
