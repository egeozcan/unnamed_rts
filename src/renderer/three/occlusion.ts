import * as THREE from 'three';
import type { ModelDef, ModelPart } from './models.js';
import { Surface } from './surfaces.js';

/**
 * Baked ambient occlusion for the models.
 *
 * The camera only ever looks down, so a height map says almost everything about what shades what. Every model
 * part that others stand on gets one, with the openness of the sky above each texel stored next to the height.
 * The model shader looks both up (see `openness` in materials.ts), which darkens the foot of every turret, the
 * gaps between tracks and hull, and the corners of yards for the price of two texture samples. Two more channels
 * hold the light that lamps throw on their surroundings, as a strength and a hue.
 *
 * All maps are layers of one texture. A layer's number travels in the vertex colour's alpha, above the surface
 * data that shape.ts packs there, so models still share their materials and need no more attributes.
 */
export const OCCLUSION_LAYER = 128;

const SIZE = 96;
/** Layer 0 is the open sky. Numbers above 127 would eat into the precision of the packed surface data. */
const LAYERS = 128;
const DIRECTIONS = 12;
/** How far lamps shine, in world units. */
const SPILL = 2.6;
const REACH = [0.9, 1.8, 3.2, 5.5, 9];

export class OcclusionAtlas {
    readonly maps = new THREE.DataArrayTexture(new Uint8Array(SIZE * SIZE * LAYERS * 4), SIZE, SIZE, LAYERS);
    /** Per layer: centre x, centre z, 1 / width, height scale (0 for a layer that is not in use). */
    readonly frames = new THREE.DataTexture(new Float32Array(LAYERS * 4), LAYERS, 1, THREE.RGBAFormat, THREE.FloatType);
    private count = 1;
    /** Layer of each part. Owners and liveries repaint a model but never reshape it, so they share its maps. */
    private readonly baked = new Map<ModelDef, number[]>();

    constructor() {
        this.maps.format = THREE.RGBAFormat;
        this.maps.magFilter = this.maps.minFilter = THREE.LinearFilter;
        this.frames.needsUpdate = true;
        this.maps.needsUpdate = true;
    }

    /** Bakes the maps of a model, once, and stamps their numbers into `geometries` (one per part, in order). */
    apply(def: ModelDef, geometries: readonly THREE.BufferGeometry[]): void {
        let layers = this.baked.get(def);
        if (!layers) {
            const steady = def.parts.map(isSteady);
            // Hulls are shaded by the turret above them, at rest. Turrets turn, so they only shade themselves
            const hull = def.parts.some((part, i) => steady[i] && part.mode === 'body')
                ? this.bake(def.parts.flatMap((part, i) => steady[i] ? [{ geometry: geometries[i], pivot: part.pivot }] : []))
                : 0;
            layers = def.parts.map((part, i) => !steady[i] ? 0 : part.mode === 'body' ? hull : this.bake([{ geometry: geometries[i] }]));
            this.baked.set(def, layers);
        }
        geometries.forEach((geometry, i) => stamp(geometry, layers[i]));
    }

    private bake(solids: readonly { geometry: THREE.BufferGeometry; pivot?: ModelPart['pivot'] }[]): number {
        if (this.count >= LAYERS) return 0;
        const box = new THREE.Box3(), own = new THREE.Box3();
        for (const { geometry, pivot = [0, 0, 0] } of solids) {
            box.union(own.setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute).translate(new THREE.Vector3(...pivot)));
        }
        const layer = this.count++;
        const width = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 1.12;
        const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, top = Math.max(box.max.y, 1);
        const heights = new Float32Array(SIZE * SIZE), light = new Float32Array(SIZE * SIZE * 3);
        for (const { geometry, pivot = [0, 0, 0] } of solids) {
            raster(geometry, heights, light, SIZE / width, cx - width / 2 - pivot[0], cz - width / 2 - pivot[2], pivot[1]);
        }
        const data = this.maps.image.data as Uint8Array;
        const open = opennessOf(heights, width / SIZE), spill = blur(light, SPILL * SIZE / width);
        const offset = layer * SIZE * SIZE * 4, hue = { h: 0, s: 0, l: 0 }, color = new THREE.Color();
        for (let i = 0; i < heights.length; i++) {
            data[offset + i * 4] = Math.round(heights[i] / top * 255);
            data[offset + i * 4 + 1] = Math.round(open[i] * 255);
            color.fromArray(spill, i * 3);
            data[offset + i * 4 + 2] = Math.min(255, Math.round(Math.max(color.r, color.g, color.b) * 255));
            data[offset + i * 4 + 3] = Math.round(color.getHSL(hue, THREE.LinearSRGBColorSpace).h * 255);
        }
        (this.frames.image.data as Float32Array).set([cx, cz, 1 / width, top], layer * 4);
        this.maps.addLayerUpdate(layer);
        this.maps.needsUpdate = true;
        this.frames.needsUpdate = true;
        return layer;
    }

    dispose(): void {
        this.maps.dispose();
        this.frames.dispose();
    }
}

/** Barrels, missiles, rotors and lights move about or come and go: they neither cast nor receive baked shade. */
function isSteady(part: ModelPart): boolean {
    return part.material === 'lit' && part.mode !== 'spin' && part.ammoSlot === undefined && (part.recoil ?? 0) < 1 && part.blink === undefined;
}

function stamp(geometry: THREE.BufferGeometry, layer: number): void {
    const color = geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let v = 0; v < color.count; v++) color.setW(v, color.getW(v) + layer * OCCLUSION_LAYER);
}

/** Draws the triangles' heights and lamps from above, keeping the highest at each texel. */
function raster(geometry: THREE.BufferGeometry, heights: Float32Array, light: Float32Array, scale: number, x0: number, z0: number, lift: number): void {
    const position = geometry.getAttribute('position'), color = geometry.getAttribute('color');
    for (let t = 0; t < position.count; t += 3) {
        const lit = Math.floor(color.getW(t) / 8) === Surface.Lamp;
        const [ax, bx, cx] = [0, 1, 2].map(v => (position.getX(t + v) - x0) * scale - 0.5);
        const [az, bz, cz] = [0, 1, 2].map(v => (position.getZ(t + v) - z0) * scale - 0.5);
        const [ay, by, cy] = [0, 1, 2].map(v => position.getY(t + v) + lift);
        const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-6) continue;
        const minZ = Math.max(0, Math.ceil(Math.min(az, bz, cz))), maxZ = Math.min(SIZE - 1, Math.floor(Math.max(az, bz, cz)));
        const minX = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), maxX = Math.min(SIZE - 1, Math.floor(Math.max(ax, bx, cx)));
        for (let z = minZ; z <= maxZ; z++) {
            for (let x = minX; x <= maxX; x++) {
                const b = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, c = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
                if (b < 0 || c < 0 || b + c > 1) continue;
                const i = z * SIZE + x, y = ay + (by - ay) * b + (cy - ay) * c;
                if (y <= heights[i]) continue;
                heights[i] = y;
                for (let k = 0; k < 3; k++) light[i * 3 + k] = lit ? color.getComponent(t, k) : 0;
            }
        }
    }
}

/** Gaussian blur of an RGB image, one axis after the other. */
function blur(image: Float32Array, sigma: number): Float32Array {
    const reach = Math.ceil(sigma * 2.5);
    const kernel = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)));
    const total = kernel.reduce((sum, w) => sum + w, 0);
    for (const stride of [1, SIZE]) {
        const out = new Float32Array(image.length);
        for (let i = 0; i < SIZE * SIZE; i++) {
            const along = stride === 1 ? i % SIZE : Math.floor(i / SIZE);
            for (let k = 0; k < 3; k++) {
                const value = image[i * 3 + k];
                if (value === 0) continue;
                for (let d = Math.max(-reach, -along); d <= Math.min(reach, SIZE - 1 - along); d++) out[(i + d * stride) * 3 + k] += value * kernel[d + reach] / total;
            }
        }
        image = out;
    }
    return image;
}

/** Share of the sky each texel sees over its surroundings: 1 in the open, less at the foot of a wall. */
function opennessOf(heights: Float32Array, texel: number): Float32Array {
    const open = new Float32Array(heights.length);
    const at = (x: number, z: number) => x < 0 || z < 0 || x >= SIZE || z >= SIZE ? 0 : heights[z * SIZE + x];
    const steps = Array.from({ length: DIRECTIONS }, (_, i) => {
        const a = i / DIRECTIONS * Math.PI * 2;
        return REACH.map(d => ({ dx: Math.round(Math.cos(a) * d / texel), dz: Math.round(Math.sin(a) * d / texel), d: Math.max(d, texel) }));
    });
    for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
            const y = heights[z * SIZE + x];
            let blocked = 0;
            for (const ray of steps) {
                let slope = 0;
                for (const { dx, dz, d } of ray) slope = Math.max(slope, (at(x + dx, z + dz) - y) / d);
                blocked += slope / Math.sqrt(1 + slope * slope);
            }
            open[z * SIZE + x] = 1 - blocked / DIRECTIONS;
        }
    }
    return open;
}
