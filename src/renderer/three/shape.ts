import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Surface, surfaceOf } from './surfaces.js';

/**
 * A colour slot on a model. Team slots are resolved per player when the geometry is realised, so one
 * model definition produces correctly coloured geometry for every owner. 'teamCloth' is woven, the others painted.
 */
export type Paint = number | 'team' | 'teamDark' | 'teamLight' | 'teamCloth';

/** Per-vertex weight of the per-instance team colour in owner-independent geometry (Shape.realizeTeamless). */
export const TEAM_MIX_ATTRIBUTE = 'teamMix';
/** 'teamDark' is the team colour scaled by this. */
const TEAM_DARK = 0.55;
/** 'teamLight' is the team colour lerped this far toward white. */
const TEAM_LIGHT_WHITE = 0.35;

/** Faces of round primitives blend into each other up to this angle; their caps stay crisp. */
const ROUND_CREASE = (80 * Math.PI) / 180;
/** Flat-sided primitives: only (nearly) coplanar triangles belong together. */
const FLAT_CREASE = (12 * Math.PI) / 180;
/** Sides of a curved outline blend, the rim around its lid does not. */
export const CURVED_CREASE = (40 * Math.PI) / 180;
/** Triangle altitudes are packed as a fraction of this many world units. */
export const EDGE_RANGE = 128;

/** Faces pointing further down than this never face the camera, even when a hull leans out of a turn. */
const HIDDEN_BELOW = -0.78;

export type Outline = readonly (readonly [number, number])[];
type Point3 = readonly [number, number, number];

interface Primitive {
    geometry: THREE.BufferGeometry;
    paint: Paint;
    /** Neighbouring faces at a smaller angle than this are shaded as one smooth surface. */
    crease: number;
}

interface RodOptions {
    /** Elevation above the horizontal, radians. */
    pitch?: number;
    /** Heading in the ground plane, radians (0 = +X / forward, positive turns toward +Z). */
    yaw?: number;
    segments?: number;
    /** Leaves out the end caps, for ends that are buried in something. */
    open?: boolean;
    /** Radius at the far end (defaults to `radius`). */
    endRadius?: number;
}

/**
 * Tiny constructive-geometry builder for the low-poly unit and building models.
 *
 * Model space: +X is forward (the direction a unit faces at rotation 0), +Y is up, +Z is the unit's
 * right-hand side (south on the map at rotation 0). All sizes are world units.
 */
export class Shape {
    private readonly primitives: Primitive[] = [];
    private tumbles = false;

    /** Axis-aligned box centred on (x, z), standing on y0. */
    box(x: number, z: number, sx: number, sz: number, y0: number, sy: number, paint: Paint, yaw = 0): this {
        const geometry = new THREE.BoxGeometry(sx, sy, sz);
        if (yaw) geometry.rotateY(-yaw);
        geometry.translate(x, y0 + sy / 2, z);
        return this.push(geometry, paint);
    }

    /** Paint on a level surface: just the top face of a box, for markings. */
    mark(x: number, z: number, sx: number, sz: number, y: number, paint: Paint, yaw = 0): this {
        const geometry = new THREE.PlaneGeometry(sx, sz).rotateX(-Math.PI / 2);
        if (yaw) geometry.rotateY(-yaw);
        geometry.translate(x, y, z);
        return this.push(geometry, paint);
    }

    /**
     * Box whose top face is a different size from its bottom face (sloped armour, roofs, tents).
     * `topShiftX` slides the top face forward/backward for leaning shapes.
     */
    taper(
        x: number, z: number,
        sxBottom: number, szBottom: number,
        sxTop: number, szTop: number,
        y0: number, sy: number,
        paint: Paint,
        topShiftX = 0
    ): this {
        const bx = sxBottom / 2, bz = szBottom / 2, tx = sxTop / 2, tz = szTop / 2;
        const b = [[-bx, 0, -bz], [bx, 0, -bz], [bx, 0, bz], [-bx, 0, bz]];
        const t = [[-tx + topShiftX, sy, -tz], [tx + topShiftX, sy, -tz], [tx + topShiftX, sy, tz], [-tx + topShiftX, sy, tz]];
        const quads: number[][][] = [
            [b[0], b[1], b[2], b[3]],
            [t[0], t[1], t[2], t[3]],
            [b[0], b[1], t[1], t[0]],
            [b[1], b[2], t[2], t[1]],
            [b[2], b[3], t[3], t[2]],
            [b[3], b[0], t[0], t[3]],
        ];
        // The solid is convex, so a triangle faces outward when its normal points away from the centre.
        const centre = [topShiftX / 2, sy / 2, 0];
        const positions: number[] = [];
        const pushTriangle = (p0: number[], p1: number[], p2: number[]) => {
            const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
            const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
            const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            if (nx * nx + ny * ny + nz * nz < 1e-9) return; // degenerate (e.g. a ridge with zero width)
            const cx = (p0[0] + p1[0] + p2[0]) / 3 - centre[0];
            const cy = (p0[1] + p1[1] + p2[1]) / 3 - centre[1];
            const cz = (p0[2] + p1[2] + p2[2]) / 3 - centre[2];
            if (nx * cx + ny * cy + nz * cz >= 0) positions.push(...p0, ...p1, ...p2);
            else positions.push(...p0, ...p2, ...p1);
        };
        for (const [p0, p1, p2, p3] of quads) {
            pushTriangle(p0, p1, p2);
            pushTriangle(p0, p2, p3);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.translate(x, y0, z);
        return this.push(geometry, paint);
    }

    /**
     * Convex plan outline (x, z) rising from y0 to `top`: either another outline with as many points, or a
     * scale about the origin (then slid by `topShiftX`). Cast turrets, sloped cabs, hulls with cut corners.
     * Raise `crease` for curved outlines, whose sides should blend into each other.
     */
    loft(outline: Outline, y0: number, height: number, top: Outline | number, paint: Paint, topShiftX = 0, crease = FLAT_CREASE): this {
        const n = outline.length;
        const bottom = outline.map(([x, z]) => [x, y0, z]);
        const upper = typeof top === 'number' ? outline.map(([x, z]) => [x * top + topShiftX, z * top] as const) : top;
        const lid = upper.map(([x, z]) => [x, y0 + height, z]);
        const cx = outline.reduce((sum, [x]) => sum + x, 0) / n, cz = outline.reduce((sum, [, z]) => sum + z, 0) / n;
        let area = 0;
        for (let i = 0; i < n; i++) {
            const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % n];
            area += (ax - cx) * (bz - cz) - (bx - cx) * (az - cz);
        }
        const positions: number[] = [];
        const triangle = (a: number[], b: number[], c: number[]) => {
            if (area > 0) positions.push(...a, ...c, ...b);
            else positions.push(...a, ...b, ...c);
        };
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            triangle(bottom[i], bottom[j], lid[j]);
            triangle(bottom[i], lid[j], lid[i]);
            if (i > 0 && j > 0) {
                triangle(lid[0], lid[i], lid[j]);
                triangle(bottom[0], bottom[j], bottom[i]);
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        return this.push(geometry, paint, crease);
    }

    /** Box centred on (x, y, z), pitched (nose up, around Z) and then yawed (launcher boxes, tilted plates). */
    obox(x: number, y: number, z: number, sx: number, sy: number, sz: number, paint: Paint, pitch = 0, yaw = 0): this {
        const geometry = new THREE.BoxGeometry(sx, sy, sz);
        if (pitch) geometry.rotateZ(pitch);
        if (yaw) geometry.rotateY(-yaw);
        geometry.translate(x, y, z);
        return this.push(geometry, paint);
    }

    /** Extrude a side (x,y) or plan (x,z) outline along the remaining axis, starting at offset. */
    profile(plane: 'xy' | 'xz', outline: [number, number][], offset: number, depth: number, paint: Paint, crease = FLAT_CREASE): this {
        const path = new THREE.Shape(outline.map(([x, v]) => new THREE.Vector2(x, plane === 'xy' ? v : -v)));
        const geometry = new THREE.ExtrudeGeometry(path, { depth, bevelEnabled: false });
        geometry.translate(0, 0, offset);
        if (plane === 'xz') geometry.rotateX(-Math.PI / 2);
        return this.push(geometry, paint, crease);
    }

    /** A thin triangular panel, with outward normals on both sides for sails and swept wings. */
    facet(a: [number, number, number], b: [number, number, number], c: [number, number, number], paint: Paint): this {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...c, ...b, ...a], 3));
        return this.push(geometry, paint);
    }

    /** A curved two-sided sheet stretched between two edges with as many points (sails, bent wings). */
    ribbon(a: readonly Point3[], b: readonly Point3[], paint: Paint): this {
        const positions: number[] = [];
        for (let i = 0; i + 1 < a.length; i++) {
            for (const [p, q, r] of [[a[i], a[i + 1], b[i]], [a[i + 1], b[i + 1], b[i]]]) {
                positions.push(...p, ...q, ...r, ...r, ...q, ...p);
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        return this.push(geometry, paint, CURVED_CREASE);
    }

    /** Flat hub detail on the outside of a wheel or track. No hidden backs or side walls. */
    hub(x: number, y: number, z: number, radius: number, paint: Paint): this {
        const geometry = new THREE.CircleGeometry(radius, 8);
        if (z < 0) geometry.rotateY(Math.PI);
        geometry.translate(x, y, z);
        return this.push(geometry, paint);
    }

    /** Vertical cylinder (or cone frustum) centred on (x, z), standing on y0. */
    cyl(x: number, z: number, radiusTop: number, radiusBottom: number, y0: number, sy: number, paint: Paint, segments = 10): this {
        const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, sy, segments);
        geometry.translate(x, y0 + sy / 2, z);
        return this.push(geometry, paint, ROUND_CREASE);
    }

    /** Hemisphere dome centred on (x, z), sitting on y0. `squash` scales its height. */
    dome(x: number, z: number, y0: number, radius: number, paint: Paint, squash = 1, segments = 12): this {
        const geometry = new THREE.SphereGeometry(radius, segments, Math.max(3, segments >> 1), 0, Math.PI * 2, 0, Math.PI / 2);
        geometry.scale(1, squash, 1);
        geometry.translate(x, y0, z);
        return this.push(geometry, paint, ROUND_CREASE);
    }

    sphere(x: number, y: number, z: number, radius: number, paint: Paint, scale: [number, number, number] = [1, 1, 1], segments = 10): this {
        const geometry = new THREE.SphereGeometry(radius, segments, Math.max(4, segments >> 1));
        geometry.scale(scale[0], scale[1], scale[2]);
        geometry.translate(x, y, z);
        return this.push(geometry, paint, ROUND_CREASE);
    }

    /** Low-poly faceted crystal / rock. */
    gem(x: number, y: number, z: number, radius: number, paint: Paint, scale: [number, number, number] = [1, 1, 1], yaw = 0, detail = 0): this {
        const geometry = new THREE.IcosahedronGeometry(radius, detail);
        geometry.scale(scale[0], scale[1], scale[2]);
        if (yaw) geometry.rotateY(yaw);
        geometry.translate(x, y, z);
        return this.push(geometry, paint);
    }

    /** Cylinder starting at (x, y, z) and extending `length` along its heading (barrels, struts, booms). */
    rod(x: number, y: number, z: number, radius: number, length: number, paint: Paint, options: RodOptions = {}): this {
        const { pitch = 0, yaw = 0, segments = 8, endRadius = radius, open = false } = options;
        const geometry = new THREE.CylinderGeometry(endRadius, radius, length, segments, 1, open);
        geometry.rotateZ(-Math.PI / 2);      // along +X, centred
        geometry.translate(length / 2, 0, 0); // starts at origin
        if (pitch) geometry.rotateZ(pitch);
        if (yaw) geometry.rotateY(-yaw);
        geometry.translate(x, y, z);
        // A square or triangular rod is a prism, not a badly tessellated tube
        return this.push(geometry, paint, segments > 4 ? ROUND_CREASE : FLAT_CREASE);
    }

    /** For aircraft, which bank steeply: keeps the undersides that are otherwise left out. */
    tumbling(): this {
        this.tumbles = true;
        return this;
    }

    /** Scales everything added so far about the origin. */
    scale(x: number, y = x, z = x): this {
        for (const { geometry } of this.primitives) geometry.scale(x, y, z);
        return this;
    }

    /** Turn everything so far about the vertical axis; a quarter turn takes +z to +x. */
    turn(yaw: number): this {
        for (const { geometry } of this.primitives) geometry.rotateY(yaw);
        return this;
    }

    /**
     * A closed skin drawn over cross-sections, each a ring of the same number of points: limbs that bend without
     * a joint, torsos, robes. `base` false leaves the first ring open, where something else covers it.
     */
    skin(rings: readonly (readonly Point3[])[], paint: Paint, crease = ROUND_CREASE, base = true): this {
        const n = rings[0].length;
        const faces: Point3[][] = [];
        for (let r = 0; r + 1 < rings.length; r++) {
            for (let i = 0; i < n; i++) {
                const j = (i + 1) % n;
                faces.push([rings[r][i], rings[r][j], rings[r + 1][j]], [rings[r][i], rings[r + 1][j], rings[r + 1][i]]);
            }
        }
        const last = rings[rings.length - 1];
        for (let i = 1; i + 1 < n; i++) {
            faces.push([last[0], last[i], last[i + 1]]);
            if (base) faces.push([rings[0][0], rings[0][i + 1], rings[0][i]]);
        }
        // Rings may run either way round: the volume's sign says whether the faces look outward
        const [ox, oy, oz] = rings[0][0];
        let volume = 0;
        for (const [a, b, c] of faces) {
            const [ax, ay, az, bx, by, bz, cx, cy, cz] = [a[0] - ox, a[1] - oy, a[2] - oz, b[0] - ox, b[1] - oy, b[2] - oz, c[0] - ox, c[1] - oy, c[2] - oz];
            volume += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap(([a, b, c]) => volume > 0 ? [...a, ...b, ...c] : [...a, ...c, ...b]), 3));
        return this.push(geometry, paint, crease);
    }

    /** Tips everything so far back about a line across the model at height y, the bow going up. */
    tilt(pitch: number, y: number): this {
        for (const { geometry } of this.primitives) geometry.translate(0, -y, 0).rotateZ(pitch).translate(0, y, 0);
        return this;
    }

    /** Moves everything added so far. */
    move(x: number, y: number, z: number): this {
        for (const { geometry } of this.primitives) geometry.translate(x, y, z);
        return this;
    }

    /** Takes over every primitive of `other`, which must not be used afterwards. */
    absorb(other: Shape): this {
        this.primitives.push(...other.primitives);
        return this;
    }

    /** Copies every primitive of another shape, mirrored across the X axis (z -> -z). */
    mirrorZ(): this {
        const count = this.primitives.length;
        for (let i = 0; i < count; i++) {
            const { geometry, paint, crease } = this.primitives[i];
            const mirrored = geometry.clone();
            mirrored.scale(1, 1, -1);
            flipWinding(mirrored);
            this.primitives.push({ geometry: mirrored, paint, crease });
        }
        return this;
    }

    get isEmpty(): boolean {
        return this.primitives.length === 0;
    }

    private push(geometry: THREE.BufferGeometry, paint: Paint, crease = FLAT_CREASE): this {
        this.primitives.push({ geometry, paint, crease });
        return this;
    }

    /**
     * Merge all primitives into one vertex-coloured geometry for the given team colour. The fourth colour
     * component carries surface data for the model shader (see packSurface). `livery` swaps palette colours,
     * so shared structures can wear their owner's faction finish.
     */
    realize(team: THREE.Color, livery?: Livery): THREE.BufferGeometry {
        const teamDark = team.clone().multiplyScalar(TEAM_DARK);
        const teamLight = team.clone().lerp(new THREE.Color(1, 1, 1), TEAM_LIGHT_WHITE);
        const scratch = new THREE.Color();
        return this.merge(paint => {
            if (paint === 'team' || paint === 'teamCloth') return team;
            if (paint === 'teamDark') return teamDark;
            if (paint === 'teamLight') return teamLight;
            return scratch.setHex(paint);
        }, null, livery);
    }

    /**
     * Owner-independent geometry: one copy serves every player. Each vertex's colour is
     * `color + teamMix * teamColour`, with the team colour supplied per instance by the shader (see
     * TEAM_MIX_ATTRIBUTE). Fixed paints have teamMix 0; 'team' is color 0 / teamMix 1, 'teamDark'
     * 0 / 0.55 and 'teamLight' (the team colour lerped 35% toward white) 0.35 / 0.65: the same
     * colours `realize` bakes in.
     */
    realizeTeamless(livery?: Livery): THREE.BufferGeometry {
        const black = new THREE.Color(0, 0, 0);
        const light = new THREE.Color(TEAM_LIGHT_WHITE, TEAM_LIGHT_WHITE, TEAM_LIGHT_WHITE);
        const scratch = new THREE.Color();
        return this.merge(
            paint => paint === 'teamLight' ? light : typeof paint === 'string' ? black : scratch.setHex(paint),
            paint => paint === 'team' || paint === 'teamCloth' ? 1 : paint === 'teamDark' ? TEAM_DARK : paint === 'teamLight' ? 1 - TEAM_LIGHT_WHITE : 0,
            livery
        );
    }

    private merge(
        colorOf: (paint: Paint) => THREE.Color, teamMixOf: ((paint: Paint) => number) | null, livery: Livery | undefined
    ): THREE.BufferGeometry {
        const solids = this.primitives.map(({ geometry, paint }) =>
            // Flames are ragged: what stands in them shows
            typeof paint === 'number' && surfaceOf(paint) === Surface.Flame ? null : convexSolid(geometry));
        const parts = this.primitives.map(({ geometry, paint: original, crease }, index) => {
            const paint = typeof original === 'number' ? livery?.get(original) ?? original : original;
            const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
            flat.deleteAttribute('uv');
            const shaded = shadeFaces(flat.getAttribute('position'), crease, typeof paint === 'number' ? surfaceOf(paint) : paint === 'teamCloth' ? Surface.Cloth : Surface.Paint);
            const outer = withoutBuried(shaded, solids.filter((solid, i): solid is Solid => i !== index && solid !== null));
            const { positions, normals, surface } = this.tumbles ? outer : withoutUndersides(outer);
            flat.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            flat.setAttribute('normal', new THREE.BufferAttribute(normals, 3));

            const color = colorOf(paint);
            const vertexCount = flat.getAttribute('position').count;
            const colors = new Float32Array(vertexCount * 4);
            for (let v = 0; v < vertexCount; v++) {
                colors[v * 4] = color.r;
                colors[v * 4 + 1] = color.g;
                colors[v * 4 + 2] = color.b;
                colors[v * 4 + 3] = surface[v];
            }
            flat.setAttribute('color', new THREE.BufferAttribute(colors, 4));
            if (teamMixOf) {
                const mix = new Float32Array(vertexCount).fill(teamMixOf(paint));
                flat.setAttribute(TEAM_MIX_ATTRIBUTE, new THREE.BufferAttribute(mix, 1));
            }
            return flat;
        });

        const merged = mergeGeometries(parts.filter(p => p.getAttribute('position').count > 0), false);
        for (const part of parts) part.dispose();
        if (!merged) throw new Error('Failed to merge model geometry');
        merged.computeBoundingSphere();
        return merged;
    }
}

/** Palette swaps: original colour -> replacement. */
export type Livery = ReadonlyMap<number, number>;

interface ShadedFaces {
    positions: Float32Array;
    normals: Float32Array;
    surface: Float32Array;
}

/**
 * Normals and per-vertex surface data of a triangle soup.
 *
 * Triangles that meet at less than `crease` share smooth normals. Every other edge is a real corner of the
 * solid, which the shader bevels and wears. For that it needs to know how far a fragment is from the
 * triangle's hard edges, without barycentric attributes (some devices are short of attribute slots): vertex
 * i carries its distance to the opposite edge, and gl_VertexID tells the shader which vertex it is.
 * Packed as surface * 8 + hard-edge bits + altitude / EDGE_RANGE (always below 1).
 */
function shadeFaces(
    position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, crease: number, kind: Surface
): ShadedFaces {
    const count = position.count, triangles = count / 3;
    const p = (v: number) => [position.getX(v), position.getY(v), position.getZ(v)] as const;
    const ids = new Map<string, number>();
    const id = new Int32Array(count);
    for (let v = 0; v < count; v++) {
        const key = p(v).map(c => Math.round(c * 1000)).join();
        let index = ids.get(key);
        if (index === undefined) ids.set(key, index = ids.size);
        id[v] = index;
    }

    // Area-weighted face normals, and the triangles around each corner and edge
    const face = new Float32Array(triangles * 3), area = new Float32Array(triangles);
    const corners = new Map<number, number[]>(), edges = new Map<string, number[]>();
    const edgeKey = (a: number, b: number) => a < b ? `${a},${b}` : `${b},${a}`;
    const add = <K>(map: Map<K, number[]>, key: K, t: number) => {
        const list = map.get(key);
        if (list) list.push(t);
        else map.set(key, [t]);
    };
    for (let t = 0; t < triangles; t++) {
        const [a, b, c] = [p(t * 3), p(t * 3 + 1), p(t * 3 + 2)];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const length = Math.hypot(nx, ny, nz);
        area[t] = length;
        if (length > 0) face.set([nx / length, ny / length, nz / length], t * 3);
        else face[t * 3 + 1] = 1;
        for (let i = 0; i < 3; i++) {
            add(corners, id[t * 3 + i], t);
            add(edges, edgeKey(id[t * 3 + (i + 1) % 3], id[t * 3 + (i + 2) % 3]), t);
        }
    }

    const limit = Math.cos(crease);
    const joined = (s: number, t: number) =>
        face[s * 3] * face[t * 3] + face[s * 3 + 1] * face[t * 3 + 1] + face[s * 3 + 2] * face[t * 3 + 2] >= limit;
    const normals = new Float32Array(count * 3), surface = new Float32Array(count);
    for (let t = 0; t < triangles; t++) {
        let hard = 0;
        for (let i = 0; i < 3; i++) {
            const around = edges.get(edgeKey(id[t * 3 + (i + 1) % 3], id[t * 3 + (i + 2) % 3]))!;
            if (!around.some(s => s !== t && joined(s, t))) hard |= 1 << i;
        }
        for (let i = 0; i < 3; i++) {
            const v = t * 3 + i;
            let nx = 0, ny = 0, nz = 0;
            for (const s of corners.get(id[v])!) {
                if (s !== t && !joined(s, t)) continue;
                nx += face[s * 3] * area[s];
                ny += face[s * 3 + 1] * area[s];
                nz += face[s * 3 + 2] * area[s];
            }
            const length = Math.hypot(nx, ny, nz) || 1;
            normals.set([nx / length, ny / length, nz / length], v * 3);

            const a = p(t * 3 + (i + 1) % 3), b = p(t * 3 + (i + 2) % 3);
            const base = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
            surface[v] = kind * 8 + hard + Math.min(area[t] / base / EDGE_RANGE, 0.999);
        }
    }
    const positions = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) positions.set(p(v), v * 3);
    return { positions, normals, surface };
}

/** A closed convex primitive: its bounds, and the planes (normal, offset) it lies behind. */
interface Solid {
    box: THREE.Box3;
    planes: number[][];
}

/** How far inside a solid a face has to be to count as buried, in world units. */
const BURIED = 0.02;

/** The primitive as a convex solid, or null if it is open or has hollows. */
function convexSolid(geometry: THREE.BufferGeometry): Solid | null {
    const position = geometry.getAttribute('position'), index = geometry.index;
    const count = index?.count ?? position.count;
    const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i);
    const edges = new Map<string, number>();
    const planes = new Map<string, number[]>();
    for (let t = 0; t < count; t += 3) {
        const corners = [vertex(t), vertex(t + 1), vertex(t + 2)];
        const normal = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0]));
        if (normal.length() < 1e-6) continue;
        normal.normalize();
        const plane = [normal.x, normal.y, normal.z, normal.dot(corners[0])];
        planes.set(plane.map(v => Math.round(v * 1000)).join(), plane);
        const ids = corners.map(c => c.toArray().map(v => Math.round(v * 1000)).join());
        for (let i = 0; i < 3; i++) {
            // Each edge has to be walked once in either direction
            const [a, b] = [ids[i], ids[(i + 1) % 3]];
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
        }
    }
    if (planes.size < 4 || [...edges.values()].some(balance => balance !== 0)) return null;
    const box = new THREE.Box3();
    for (let v = 0; v < position.count; v++) {
        const x = position.getX(v), y = position.getY(v), z = position.getZ(v);
        for (const [nx, ny, nz, d] of planes.values()) if (nx * x + ny * y + nz * z - d > BURIED) return null;
        box.expandByPoint(new THREE.Vector3(x, y, z));
    }
    return { box, planes: [...planes.values()] };
}

/** Drops triangles that lie wholly inside another solid of the model, such as the root of a barrel in its mantlet. */
function withoutBuried(faces: ShadedFaces, solids: Solid[]): ShadedFaces {
    const { positions } = faces;
    const bounds = new THREE.Box3().setFromArray(positions).expandByScalar(BURIED);
    const near = solids.filter(solid => solid.box.intersectsBox(bounds));
    if (near.length === 0) return faces;
    return filterFaces(faces, t => {
        const p = positions.subarray(t * 3, t * 3 + 9);
        const [ux, uy, uz, vx, vy, vz] = [p[3] - p[0], p[4] - p[1], p[5] - p[2], p[6] - p[0], p[7] - p[1], p[8] - p[2]];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, area = Math.hypot(nx, ny, nz) || 1;
        return !near.some(({ planes }) => planes.every(([x, y, z, d]) => {
            // Lying against the solid's own surface only counts when facing into it
            const limit = (nx * x + ny * y + nz * z) / area < -0.99 ? BURIED : -BURIED;
            for (let v = 0; v < 9; v += 3) if (p[v] * x + p[v + 1] * y + p[v + 2] * z - d > limit) return false;
            return true;
        }));
    });
}

/** Drops degenerate triangles and those that face the ground. The camera never sees them. */
function withoutUndersides(faces: ShadedFaces): ShadedFaces {
    const { positions } = faces;
    return filterFaces(faces, t => {
        const at = (v: number, axis: number) => positions[(t + v) * 3 + axis];
        const ux = at(1, 0) - at(0, 0), uy = at(1, 1) - at(0, 1), uz = at(1, 2) - at(0, 2);
        const vx = at(2, 0) - at(0, 0), vy = at(2, 1) - at(0, 1), vz = at(2, 2) - at(0, 2);
        const ny = uz * vx - ux * vz, area = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
        return area >= 1e-6 && ny / area >= HIDDEN_BELOW;
    });
}

/** Keeps the triangles that pass; `t` is a triangle's first vertex. Works in place, so each is tested before it moves. */
function filterFaces({ positions, normals, surface }: ShadedFaces, keep: (t: number) => boolean): ShadedFaces {
    let kept = 0;
    for (let t = 0; t < surface.length; t += 3) {
        if (!keep(t)) continue;
        positions.copyWithin(kept * 3, t * 3, t * 3 + 9);
        normals.copyWithin(kept * 3, t * 3, t * 3 + 9);
        surface.copyWithin(kept, t, t + 3);
        kept += 3;
    }
    return { positions: positions.slice(0, kept * 3), normals: normals.slice(0, kept * 3), surface: surface.slice(0, kept) };
}

function flipWinding(geometry: THREE.BufferGeometry): void {
    if (geometry.index) {
        const index = geometry.index;
        for (let i = 0; i < index.count; i += 3) {
            const a = index.getX(i + 1);
            index.setX(i + 1, index.getX(i + 2));
            index.setX(i + 2, a);
        }
        index.needsUpdate = true;
        return;
    }
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i += 3) {
        const x = position.getX(i + 1), y = position.getY(i + 1), z = position.getZ(i + 1);
        position.setXYZ(i + 1, position.getX(i + 2), position.getY(i + 2), position.getZ(i + 2));
        position.setXYZ(i + 2, x, y, z);
    }
    position.needsUpdate = true;
}
