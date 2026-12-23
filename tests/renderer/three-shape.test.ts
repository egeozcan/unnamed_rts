import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Shape } from '../../src/renderer/three/shape.js';
import { C } from '../../src/renderer/three/palette.js';

const triangles = (shape: Shape) => shape.realize(new THREE.Color(1, 0, 0)).getAttribute('position').count / 3;
const cube = () => new Shape().box(0, 0, 10, 10, 0, 10, C.armor);

describe('faces nobody can see', () => {
    it('leaves out what lies wholly inside another solid', () => {
        expect(triangles(cube().box(0, 0, 4, 4, 3, 4, C.armor))).toBe(triangles(cube()));
    });

    it('drops an end that rests against another solid, but keeps the part standing clear of it', () => {
        const alone = triangles(new Shape().rod(5, 5, 0, 1, 6, C.steel, { segments: 6 }));
        expect(triangles(cube().rod(5, 5, 0, 1, 6, C.steel, { segments: 6 })) - triangles(cube())).toBeLessThan(alone);
        expect(triangles(cube().box(0, 0, 4, 4, 10, 4, C.armor))).toBe(triangles(cube()) * 2);
    });

    it('keeps markings laid on a surface and faces that merely cross a solid', () => {
        expect(triangles(cube().mark(0, 0, 4, 4, 10.1, C.white))).toBe(triangles(cube()) + 2);
        expect(triangles(cube().box(0, 0, 4, 14, 3, 4, C.armor))).toBe(triangles(cube()) * 2);
    });

    it('does not hide things in open or hollow shapes, or in flames', () => {
        const inside = (outer: Shape) => {
            const bare = triangles(outer);
            return triangles(outer.box(0, 0, 1, 1, 4, 1, C.armor)) - bare;
        };
        expect(inside(new Shape().rod(-6, 4.5, 0, 4, 12, C.steel, { open: true }))).toBe(10);
        expect(inside(new Shape().box(0, 0, 10, 10, 0, 10, C.flame))).toBe(10);
    });
});
