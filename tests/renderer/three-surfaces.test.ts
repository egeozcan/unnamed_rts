import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { C } from '../../src/renderer/three/palette';
import { getModelDef } from '../../src/renderer/three/models';
import { finishOf, liveryOf } from '../../src/renderer/three/liveries';
import { EDGE_RANGE, Shape } from '../../src/renderer/three/shape';
import { Surface } from '../../src/renderer/three/surfaces';

/** Reverses the packing the way the vertex shader does (materials.ts). */
function unpack(value: number) {
    const surface = Math.floor(value / 8);
    return { surface, edges: Math.floor(value - surface * 8), altitude: (value % 1) * EDGE_RANGE };
}

function packed(shape: Shape): number[] {
    const colors = shape.realizeTeamless().getAttribute('color');
    return Array.from({ length: colors.count }, (_, i) => colors.getW(i));
}

describe('surface data packed into the vertex colour', () => {
    it.each([['paint', 'team', Surface.Paint], ['metal', C.steel, Surface.Metal], ['lamp', C.lamp, Surface.Lamp]] as const)(
        'keeps the surface of %s', (_, paint, surface) => {
            for (const value of packed(new Shape().box(0, 0, 4, 4, 0, 4, paint))) expect(unpack(value).surface).toBe(surface);
        });

    it('marks the two real edges of each box triangle, but not the diagonal across the face', () => {
        for (const value of packed(new Shape().box(0, 0, 4, 4, 0, 4, 'team'))) {
            const { edges } = unpack(value);
            expect([1, 2, 4].filter(bit => edges & bit)).toHaveLength(2);
        }
    });

    it('measures how far a corner is from the opposite edge', () => {
        const altitudes = packed(new Shape().box(0, 0, 4, 4, 0, 4, 'team')).map(value => unpack(value).altitude);
        // A 4 x 4 square cut along its diagonal
        for (const altitude of altitudes) expect([4, Math.SQRT2 * 2].some(a => Math.abs(a - altitude) < 0.01)).toBe(true);
    });
});

describe('undersides', () => {
    const lowest = (shape: Shape) => {
        const normals = shape.realizeTeamless().getAttribute('normal');
        return Math.min(...Array.from({ length: normals.count }, (_, i) => normals.getY(i)));
    };

    it('are left out of ground units and buildings, which are only seen from above', () => {
        expect(lowest(new Shape().box(0, 0, 4, 4, 0, 4, 'team'))).toBeCloseTo(0);
    });

    it('are kept on aircraft, which bank', () => {
        for (const key of ['heli', 'harrier', 'petrel']) expect(lowest(getModelDef(key).parts[0].shape), key).toBeLessThan(-0.95);
    });
});

describe('faction architecture', () => {
    it('gives Tidebound owners their own buildings and leaves units alone', () => {
        expect(getModelDef('conyard', 'tidebound')).not.toBe(getModelDef('conyard', 'default'));
        expect(getModelDef('light', 'tidebound')).toBe(getModelDef('light', 'default'));
    });

    it('finishes units by who designed them and buildings by who owns them', () => {
        expect(finishOf('light', 'tidebound')).toBe('vanguard');
        expect(finishOf('manta', 'default')).toBe('tidebound');
        expect(finishOf('conyard', 'default')).toBe('structure');
        expect(finishOf('conyard', 'tidebound')).toBe('tidebound');
    });

    it('repaints only captured buildings that have no Tidebound design', () => {
        expect(liveryOf('conyard', 'tidebound')).toBeUndefined();
        expect(liveryOf('service_depot', 'tidebound')).toBeDefined();
        expect(liveryOf('service_depot', 'default')).toBeUndefined();
        const paints = new THREE.Color();
        const depot = getModelDef('service_depot').parts[0].shape;
        const plain = depot.realize(paints).getAttribute('color').array, repainted = depot.realize(paints, liveryOf('service_depot', 'tidebound')).getAttribute('color').array;
        expect(repainted).not.toEqual(plain);
    });
});
