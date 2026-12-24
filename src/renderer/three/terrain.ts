import * as THREE from 'three';
import { fractalNoise, hash2, valueNoise } from './noise.js';

/** World units covered by one repeat of the turf and of the bare-earth texture. */
export const GROUND_TILE = 220;
const EARTH_TILE = 110;
const TURF_SIZE = 1024, EARTH_SIZE = 512;

type Rgb = readonly [number, number, number];
const GRASS_DARK: Rgb = [66, 74, 46], GRASS: Rgb = [83, 90, 55], GRASS_DRY: Rgb = [112, 107, 68];
const SOIL: Rgb = [104, 86, 67], SOIL_DARK: Rgb = [74, 61, 49], GRAVEL: Rgb = [130, 120, 104];

function mix(a: Rgb, b: Rgb, t: number): Rgb {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function step(low: number, high: number, value: number): number {
    const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
}

/**
 * The ground is two seamlessly tiling textures, turf and bare earth, blended in the shader by noise that does
 * not repeat within a map. Muted and fine-grained on purpose: units must stand out against it in any team
 * colour. The relief is lit into the textures from the sun's direction. Alpha holds the blending noise (turf)
 * and the cracks of dried mud (earth), which only open up deep inside bare ground.
 */
export interface GroundTextures {
    turf: THREE.Texture;
    earth: THREE.Texture;
}

export function makeGroundTextures(): GroundTextures {
    const turf = paint(TURF_SIZE, (u, v, out) => {
        const tone = fractalNoise(u, v, 22, 4);
        out.color = mix(mix(GRASS_DARK, GRASS, 0.45 + 0.55 * step(0.2, 0.55, tone)), GRASS_DRY, 0.4 * step(0.55, 0.85, tone));
        out.height = fractalNoise(u, v, 64, 2) * 1.5 + tone * 1.4;
        out.alpha = fractalNoise(u, v, 4, 6);
    });
    const earth = paint(EARTH_SIZE, (u, v, out) => {
        const tone = fractalNoise(u, v, 16, 4), grain = fractalNoise(u, v, 64, 2);
        out.color = mix(mix(SOIL_DARK, SOIL, step(0, 0.62, tone)), GRAVEL, step(0.55, 0.9, grain) * 0.35);
        out.height = tone * 2.6 + grain * 1.6;
        out.alpha = step(0.02, 0.1, crackDistance(u * MUD_CELLS, v * MUD_CELLS, MUD_CELLS) + (grain - 0.5) * 0.1);
    });
    const random = randomizer(20);
    for (let n = 0; n < 52000; n++) blade(turf, TURF_SIZE, random);
    for (let n = 0; n < 1500; n++) pebble(earth, EARTH_SIZE, random);
    return { turf: toTexture(turf, TURF_SIZE), earth: toTexture(earth, EARTH_SIZE) };
}

/** Plates of dried mud across one repeat of the earth texture. */
const MUD_CELLS = 9;

/** Distance to the nearest border between the plates of a Voronoi diagram that wraps after `cells`. */
function crackDistance(x: number, y: number, cells: number): number {
    let first = Infinity, second = Infinity;
    for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
            const cx = Math.floor(x) + i, cy = Math.floor(y) + j, wx = (cx + cells) % cells, wy = (cy + cells) % cells;
            const d = Math.hypot(cx + hash2(wx, wy + 40) - x, cy + hash2(wx + 40, wy) - y);
            if (d < first) { second = first; first = d; } else if (d < second) second = d;
        }
    }
    return second - first;
}

interface Spot {
    color: Rgb;
    height: number;
    alpha: number;
}

function paint(size: number, sample: (u: number, v: number, out: Spot) => void): Float32Array {
    const heights = new Float32Array(size * size), data = new Float32Array(size * size * 4);
    const spot: Spot = { color: [0, 0, 0], height: 0, alpha: 0 };
    for (let i = 0; i < size * size; i++) {
        sample((i % size) / size, Math.floor(i / size) / size, spot);
        heights[i] = spot.height;
        data.set(spot.color, i * 4);
        data[i * 4 + 3] = spot.alpha * 255;
    }
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            // Rows run south to north (v = 0 is the plane's +Z edge)
            const row = y * size, east = heights[row + (x + 1) % size], west = heights[row + (x + size - 1) % size];
            const north = heights[(y + 1) % size * size + x], south = heights[(y + size - 1) % size * size + x];
            const light = 1 + Math.max(-0.3, Math.min(0.32, (east - west) * 0.55 + (north - south) * 0.22));
            for (let c = 0; c < 3; c++) data[(row + x) * 4 + c] *= light;
        }
    }
    return data;
}

function toTexture(source: Float32Array, size: number): THREE.Texture {
    const texture = new THREE.DataTexture(Uint8Array.from(source, value => Math.max(0, Math.min(255, value))), size, size, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
}

function randomizer(seed: number): () => number {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Scales one texel's brightness, wrapping around the edges. `color` replaces it by `amount` first. */
function touch(data: Float32Array, size: number, x: number, y: number, amount: number, factor: number, color?: Rgb): void {
    const i = ((y % size + size) % size * size + (x % size + size) % size) * 4;
    for (let c = 0; c < 3; c++) data[i + c] += ((color ? color[c] : data[i + c]) * factor - data[i + c]) * amount;
}

/** One blade of grass, spread over neighbouring texels so that it has no pixel stairs. */
function blade(data: Float32Array, size: number, random: () => number): void {
    const x0 = random() * size, y0 = random() * size;
    const length = 5 + random() * 8, lean = (random() - 0.5) * 1.3, factor = random() < 0.5 ? 0.62 : 1.18 + random() * 0.4;
    for (let t = 0; t < length; t++) {
        const x = x0 + lean * t, y = Math.floor(y0 + t), cell = Math.floor(x), fade = 0.75 * (1 - t / length * 0.7);
        touch(data, size, cell, y, (1 - (x - cell)) * fade, factor);
        touch(data, size, cell + 1, y, (x - cell) * fade, factor);
    }
}

/** A half-buried stone, lit from the upper left, with a soft edge and a shadow to the lower right. */
function pebble(data: Float32Array, size: number, random: () => number): void {
    const x0 = random() * size, y0 = random() * size;
    const r = 0.9 + random() ** 4 * 2.6, squash = 0.7 + random() * 0.3, tone = 0.86 + random() * 0.24;
    const reach = Math.ceil(r) + 2;
    for (let j = -reach; j <= reach; j++) {
        for (let i = -reach; i <= reach; i++) {
            const x = Math.floor(x0) + i, y = Math.floor(y0) + j, dx = x - x0, dy = (y - y0) / squash;
            const shadow = Math.max(0, Math.min(1, r - Math.hypot(dx - 1, dy + 1) + 0.5));
            const cover = Math.max(0, Math.min(1, r - Math.hypot(dx, dy) + 0.5));
            if (shadow > 0) touch(data, size, x, y, shadow * 0.6, 0.72);
            if (cover > 0) touch(data, size, x, y, cover * 0.8, tone * (1 + (dy - dx) / r * 0.14), GRAVEL);
        }
    }
}

export function makeGroundMaterial({ turf, earth }: GroundTextures): THREE.MeshLambertMaterial {
    const material = new THREE.MeshLambertMaterial({ map: turf, vertexColors: true });
    material.onBeforeCompile = shader => {
        shader.uniforms.uEarth = { value: earth };
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <map_pars_fragment>', /* glsl */ `#include <map_pars_fragment>
            uniform sampler2D uEarth;
            // Every layer is turned against the others, so no two repeats ever line up
            vec2 turnedUv( vec2 uv ) { return vec2( uv.x * 0.8 + uv.y * 0.6, uv.y * 0.8 - uv.x * 0.6 ); }
            /** Noise at three scales: 40, 200 and 700 world units. */
            vec3 landform( vec2 uv ) {
                vec2 turned = turnedUv( uv );
                float fine = texture2D( map, turned * 0.49 ).a;
                // Bending the coordinates hides the square lattice the noise is built on
                vec2 bend = vec2( fine, texture2D( map, uv * 0.33 + 0.4 ).a ) - 0.5;
                return vec3( fine, texture2D( map, uv.yx * 0.089 + 0.57 + bend * 0.07 ).a, texture2D( map, turned * 0.0254 + 0.21 + bend * 0.03 ).a );
            }
            float bareness( vec3 form ) { return dot( form, vec3( 0.17, 0.4, 0.43 ) ); }`)
            .replace('#include <map_fragment>', /* glsl */ `
            vec2 turned = turnedUv( vMapUv ), sunward = vec2( -0.92, -0.39 );
            vec3 form = landform( vMapUv ), formSun = landform( vMapUv + sunward * 0.012 );
            float fine = form.x, middle = form.y, broad = form.z;
            vec4 turfNear = texture2D( map, vMapUv );
            vec3 turf = mix( turfNear.rgb, texture2D( map, turned * 0.61 + 0.4 ).rgb, 0.25 );
            // Lush hollows and sun-dried rises
            turf *= mix( vec3( 0.66, 0.92, 0.72 ), vec3( 1.42, 1.42, 1.0 ), smoothstep( 0.3, 0.7, middle * 0.55 + broad * 0.25 + fine * 0.2 ) );
            // Whole meadows gone to straw, big enough to steer by when zoomed out
            float meadow = smoothstep( 0.54, 0.6, texture2D( map, turned.yx * 0.047 + 0.83 ).a + ( fine - 0.5 ) * 0.14 );
            turf = mix( turf, vec3( dot( turf, vec3( 0.4, 0.5, 0.1 ) ) ) * vec3( 1.9, 1.62, 0.86 ), meadow * 0.5 );
            vec4 earth = texture2D( uEarth, vMapUv * ${(GROUND_TILE / EARTH_TILE).toFixed(1)} );
            earth.rgb = mix( earth.rgb, texture2D( uEarth, turned * 1.27 ).rgb, 0.2 ) * vec3( 1.2, 1.14, 1.04 ) * mix( 0.78, 1.24, fine ) * mix( 0.86, 1.16, middle );
            float ragged = ( fine - turfNear.a ) * 0.1 + ( turfNear.g - 0.09 ) * 0.5;
            float bare = bareness( form ) + ragged, bareSun = bareness( formSun ) + ragged;
            float cover = smoothstep( 0.56, 0.576, bare ), coverSun = smoothstep( 0.56, 0.576, bareSun );
            // Deep inside the bare ground the mud has dried out, paled and cracked
            float parched = smoothstep( 0.61, 0.68, bare );
            earth.rgb *= mix( vec3( 1.0 ), vec3( 1.34, 1.3, 1.22 ), parched ) * mix( 1.0, 0.5 + 0.5 * earth.a, parched );
            // Damp soil and a fringe of dead grass where the turf gives out
            earth.rgb *= mix( 0.72, 1.0, smoothstep( 0.565, 0.61, bare ) );
            turf = mix( turf, turf * vec3( 1.22, 1.1, 0.92 ), smoothstep( 0.525, 0.556, bare ) * 0.7 );
            vec3 ground = mix( turf, earth.rgb, cover );
            // The turf stands a little proud: its edge catches the sun on one side and throws a shadow on the other
            ground *= 1.0 - 0.42 * max( cover - coverSun, 0.0 ) + 0.4 * max( coverSun - cover, 0.0 );
            // Rolling ground, lit from the same side
            float slope = ( form.x - formSun.x ) * 1.8 + ( form.y - formSun.y ) * 4.2;
            ground *= 1.0 + clamp( slope, -0.3, 0.32 );
            diffuseColor.rgb *= ground;`);
    };
    return material;
}

/** Soft round falloff, for contact shade under vehicles and the light under hovering hulls. */
export function makeContactTexture(): THREE.Texture {
    const size = 64;
    const data = new Uint8Array(size * size * 4).fill(255);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const r = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
            data[(y * size + x) * 4 + 3] = 255 * step(0, 1, 1.25 * (1 - r));
        }
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

/** Trodden earth around a building: a soft-edged square with a ragged rim. */
export function makeFoundationTexture(): THREE.Texture {
    const size = 128;
    const data = new Uint8Array(size * size * 4).fill(255);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = Math.abs(x / size - 0.5) * 2, dy = Math.abs(y / size - 0.5) * 2;
            const edge = 1 - (dx ** 3.2 + dy ** 3.2) ** (1 / 3.2);
            const ragged = edge + (fractalNoise(x / size, y / size, 7, 4) - 0.5) * 0.3;
            data[(y * size + x) * 4 + 3] = 255 * step(0, 0.3, ragged) * step(0, 0.06, edge);
        }
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

/** Downwash under a hovering hull: a bright rippled skirt around it, and nothing where its shadow lies. */
export function makeHoverTexture(): THREE.Texture {
    const size = 128;
    const data = new Uint8Array(size * size * 4).fill(255);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = (x + 0.5) / size * 2 - 1, dy = (y + 0.5) / size * 2 - 1;
            const r = (Math.abs(dx) ** 2.6 + Math.abs(dy) ** 2.6) ** (1 / 2.6);
            const angle = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
            const spray = fractalNoise(angle, r * 0.3, 24, 2);
            const ripple = 0.7 + 0.3 * Math.sin(r * 34 + spray * 5);
            // Thrown back by the hull's way: a clean bow, and torn wisps streaming off the stern
            const aft = 0.3 + 0.7 * step(-0.75, 0.55, -dx), wisps = 0.25 + 0.75 * step(0.36, 0.62, fractalNoise(dx * 0.22 + 0.5, dy * 0.5 + 0.5, 9, 3));
            data[(y * size + x) * 4 + 3] = 255 * step(0.42, 0.62, r) * (1 - step(0.6, 0.86 + spray * 0.14, r)) * ripple * (0.55 + spray * 0.6) * aft * wisps;
        }
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

/** The blur of a turning rotor: a pale disc, streaked where the blades pass and brightest along their tips. */
export function makeRotorTexture(): THREE.Texture {
    const size = 128;
    const data = new Uint8Array(size * size * 4).fill(255);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = (x + 0.5) / size * 2 - 1, dy = (y + 0.5) / size * 2 - 1, r = Math.hypot(dx, dy);
            const streak = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * 4 + 0.6);
            const tips = step(0.8, 0.9, r) * (1 - step(0.93, 0.99, r));
            data[(y * size + x) * 4 + 3] = 255 * Math.min(1, (1 - step(0.93, 0.99, r)) * (0.2 + streak ** 3 * 0.3) + tips * 0.55);
        }
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

/** At most this many clumps of scatter, however large the map. */
const MAX_CLUMPS = 6000;

/** Grass tufts, low shrubs, stones and old tracks strewn over the map. All of it is lower than a foundation slab or a tank's track. */
export function makeScatter(mapWidth: number, mapHeight: number): THREE.InstancedMesh[] {
    const cell = Math.max(38, Math.sqrt(mapWidth * mapHeight / MAX_CLUMPS));
    const tufts: number[][] = [], stones: number[][] = [], scrub: number[][] = [], shrubs: number[][] = [], slabs: number[][] = [], ruts: number[][] = [], craters: number[][] = [];
    for (let row = 0; row * cell < mapHeight; row++) {
        for (let column = 0; column * cell < mapWidth; column++) {
            const pick = (n: number) => hash2(column * 1.7 + n * 13.1, row * 2.3 + n * 7.7);
            const x = (column + pick(1)) * cell, z = (row + pick(2)) * cell;
            const stony = valueNoise(x / 170 + 5, z / 170 + 9) > 0.56;
            // Thickets of darker scrub where the grass is lushest
            if (valueNoise(x / 210 + 31, z / 210 + 3) > 0.6 && pick(60) > 0.35) {
                for (let i = 0; i < 2; i++) scrub.push([x + pick(61 + i) * 15, z + pick(66 + i) * 15, pick(70 + i) * 6.3, 0.75 + pick(75 + i) * 0.7, pick(80 + i)]);
            }
            // Mid-sized landmarks, a few to a screen, and all of them flat enough to drive over
            if (!stony && pick(90) > 0.9) for (let i = 0; i < 3; i++) shrubs.push([x + pick(91 + i) * 15, z + pick(94 + i) * 15, pick(97 + i) * 6.3, 0.5 + pick(100 + i) ** 1.5 * 1.1, pick(103 + i)]);
            if (stony && pick(90) > 0.86) for (let i = 0; i < 3; i++) slabs.push([x + pick(91 + i) * 13, z + pick(94 + i) * 13, pick(97 + i) * 6.3, 0.5 + pick(100 + i) ** 2 * 0.9, pick(103 + i)]);
            if (pick(110) > 0.993) craters.push([x, z, 0, 0.55 + pick(111) * 0.6, 1]);
            if (pick(112) > 0.9945) {
                let rx = x, rz = z, yaw = pick(113) * 6.3;
                const bend = (pick(114) - 0.5) * 0.3;
                for (let i = 0; i < 9; i++) {
                    if (rx > 0 && rz > 0 && rx < mapWidth && rz < mapHeight) ruts.push([rx, rz, yaw, 1, 1]);
                    rx += Math.cos(yaw) * 26;
                    rz -= Math.sin(yaw) * 26;
                    yaw += bend;
                }
            }
            const count = Math.floor(pick(3) * (stony ? 4.4 : 5.4));
            for (let i = 0; i < count; i++) {
                const spread = 3 + i * 2.6, angle = pick(4 + i) * Math.PI * 2;
                (stony ? stones : tufts).push([x + Math.cos(angle) * spread, z + Math.sin(angle) * spread, pick(20 + i) * 6.3, 0.55 + pick(30 + i) ** 2 * 0.8, pick(40 + i)]);
            }
        }
    }
    return [
        decals(40, 18, makeRutTexture(), ruts),
        decals(44, 44, makeCraterTexture(), craters),
        strew(foliage(64, 6.4, 1.3, 1), shrubs, [0x475a29, 0x6b7a3c]),
        strew(lumps(3, 3.6, 3.4, 40, 0.42), slabs, [0x655e54, 0x90867a]),
        strew(tuftGeometry(), tufts, [0x5f6b34, 0x8f8f4c]),
        strew(foliage(30, 3.4, 1.1, 20), scrub, [0x5e5a2f, 0x7c7442]),
        strew(new THREE.IcosahedronGeometry(1.5, 0).scale(1.2, 0.62, 0.9), stones, [0x6f685c, 0x9c9180]),
    ];
}

function strew(geometry: THREE.BufferGeometry, spots: readonly number[][], [dark, light]: [number, number]): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: geometry.hasAttribute('color') }), Math.max(1, spots.length));
    const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color(), low = new THREE.Color(dark), high = new THREE.Color(light);
    spots.forEach(([x, z, yaw, scale, tone], i) => {
        matrix.compose(new THREE.Vector3(x, 0, z), turn.setFromAxisAngle(up, yaw), new THREE.Vector3(scale, scale, scale));
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.lerpColors(low, high, tone));
    });
    mesh.count = spots.length;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
}

/** Flat marks on the ground, `w` by `d` world units, drawn by darkening and lightening what is below. */
function decals(w: number, d: number, map: THREE.Texture, spots: readonly number[][]): THREE.InstancedMesh {
    const mesh = strew(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, 0.12, 0), spots, [0xffffff, 0xffffff]);
    (mesh.material as THREE.Material).dispose();
    const material = new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false });
    material.addEventListener('dispose', () => map.dispose());
    mesh.material = material;
    mesh.renderOrder = -0.5;
    return mesh;
}

function decalTexture(width: number, height: number, sample: (x: number, y: number) => readonly [tone: number, alpha: number]): THREE.DataTexture {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const [tone, alpha] = sample((x + 0.5) / width * 2 - 1, (y + 0.5) / height * 2 - 1);
            data.set([tone * 1.1, tone * 0.93, tone * 0.74, Math.max(0, Math.min(1, alpha)) * 255], (y * width + x) * 4);
        }
    }
    const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
}

/** Two ribbed ruts left by a tracked vehicle. The ends fade out, so segments can overlap along a bend. */
function makeRutTexture(): THREE.Texture {
    return decalTexture(256, 96, (x, y) => {
        const off = Math.abs(Math.abs(y) - 0.62), rut = 1 - step(0.18, 0.26, off), berm = step(0.2, 0.26, off) * (1 - step(0.26, 0.36, off));
        const rib = step(0.3, 0.6, Math.abs((x * 13 + 26) % 1 - 0.5) * 2);
        const patchy = 0.45 + 0.75 * step(0.3, 0.65, fractalNoise(x * 0.5 + 0.5, y * 0.2 + 0.5, 8, 3));
        return [rut > berm ? 38 + rib * 26 : 128, (rut * 0.46 + berm * 0.16) * patchy * (1 - step(0.62, 1, Math.abs(x)))];
    });
}

/** An old shell hole: dark bowl, lit far wall, a collar of thrown-up soil. */
function makeCraterTexture(): THREE.Texture {
    return decalTexture(128, 128, (x, y) => {
        const wobble = (fractalNoise(x * 0.5 + 0.5, y * 0.5 + 0.5, 4, 3) - 0.5) * 0.3, r = Math.hypot(x, y) + wobble;
        // The wall away from the sun is lit, the near one shaded; the collar is the other way round
        const facing = (x * 0.92 + y * 0.39) / Math.max(Math.hypot(x, y), 0.01);
        const bowl = 1 - step(0.3, 0.56, r), collar = 1 - step(0.5, 0.92, r);
        const inside = 74 + facing * 26 * step(0.05, 0.4, r), outside = 104 - facing * 24;
        return [outside + (inside - outside) * bowl, Math.max(bowl * 0.62, collar * 0.5)];
    });
}

/** A cluster of low faceted mounds: a bush seen from above, or, flatter, an outcrop. */
function lumps(count: number, spread: number, size: number, seed: number, flatness = 0.62): THREE.BufferGeometry {
    const positions: number[] = [];
    for (let i = 0; i < count; i++) {
        const angle = i * 2.4 + seed, reach = i === 0 ? 0 : spread * Math.sqrt(i / count) * (0.8 + hash2(i, seed) * 0.3), r = size * (i === 0 ? 1.15 : 0.62 + hash2(seed, i) * 0.4);
        const mound = new THREE.IcosahedronGeometry(r, 0).rotateY(i * 1.3).rotateX(hash2(i, seed + 5) * 0.8);
        const p = mound.getAttribute('position');
        for (let v = 0; v < p.count; v++) positions.push(p.getX(v) + Math.cos(angle) * reach, p.getY(v) * flatness + r * 0.1, p.getZ(v) + Math.sin(angle) * reach);
        mound.dispose();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return geometry;
}

/** A leafy bush: pointed leaves laid over a low mound like tiles, dark at the skirt and pale on top. */
function foliage(count: number, spread: number, height: number, seed: number): THREE.BufferGeometry {
    const positions: number[] = [], normals: number[] = [], colors: number[] = [];
    const point = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
        // Lowest leaves first, on a lopsided mound
        const t = 1 - i / count, angle = i * 2.4 + seed, r = Math.sqrt(t) * spread * (0.78 + hash2(i % 7, seed) * 0.34);
        point.set(Math.cos(angle) * r, height * (1 - t) ** 0.8 * (0.8 + hash2(i, seed + 2) * 0.4), Math.sin(angle) * r * 0.86);
        const turn = angle + (hash2(i, seed + 9) - 0.5) * 1.6, length = 1.5 + hash2(seed, i) * 1.1;
        out.set(Math.cos(turn), -0.25 - t * 0.35, Math.sin(turn)).normalize().multiplyScalar(length);
        side.crossVectors(out, up).normalize().multiplyScalar(length * 0.42);
        const tip = point.clone().add(out), middle = point.clone().addScaledVector(out, 0.4), root = point.clone().addScaledVector(out, -0.35);
        const left = middle.clone().sub(side), right = middle.clone().add(side);
        middle.y += 0.2;
        const tone = (0.42 + 0.75 * (1 - t)) * (0.82 + hash2(i, seed + 4) * 0.36);
        for (const [corner, shade] of [[root, 0.75], [right, 1], [middle, 1.05], [right, 1], [tip, 1.15], [middle, 1.05], [root, 0.75], [middle, 0.9], [left, 0.85], [middle, 0.9], [tip, 1], [left, 0.85]] as const) {
            positions.push(corner.x, corner.y, corner.z);
            colors.push(tone * shade, tone * shade, tone * shade * 0.92);
            normals.push(Math.cos(angle) * t * 0.5, 1, Math.sin(angle) * t * 0.5);
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
}

/** A dozen curved blades fanning out from one root. */
function tuftGeometry(): THREE.BufferGeometry {
    const positions: number[] = [], normals: number[] = [];
    for (let i = 0; i < 11; i++) {
        const angle = i * 2.4, reach = 1.1 + (i % 4) * 0.6, height = 2.2 - (i % 4) * 0.35;
        const dx = Math.cos(angle), dz = Math.sin(angle);
        const left = [-dz * 0.32, 0, dx * 0.32], right = [dz * 0.32, 0, -dx * 0.32], tip = [dx * reach, height, dz * reach];
        // Both faces are lit like the ground they grow from (a double-sided material would darken one)
        positions.push(...left, ...right, ...tip, ...right, ...left, ...tip);
        for (let v = 0; v < 6; v++) normals.push(0, 1, 0);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geometry;
}
