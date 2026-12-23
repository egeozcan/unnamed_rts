import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { getModelDef, type ModelDef } from '../../src/renderer/three/models';
import { OCCLUSION_LAYER, OcclusionAtlas } from '../../src/renderer/three/occlusion';
import { Shape } from '../../src/renderer/three/shape';
import { RULES } from '../../src/data/schemas/index';

const layersOf = (geometry: THREE.BufferGeometry) => {
    const color = geometry.getAttribute('color');
    return new Set(Array.from({ length: color.count }, (_, i) => Math.floor(color.getW(i) / OCCLUSION_LAYER)));
};
const realize = (def: ModelDef) => def.parts.map(({ shape }) => shape.realizeTeamless());

/** Height and openness (0..1) the shader would read above world position (x, z). */
function sample(atlas: OcclusionAtlas, layer: number, x: number, z: number) {
    const { data, width } = atlas.maps.image as { data: Uint8Array; width: number };
    const [cx, cz, scale, top] = (atlas.frames.image.data as Float32Array).slice(layer * 4);
    const u = Math.floor(((x - cx) * scale + 0.5) * width), v = Math.floor(((z - cz) * scale + 0.5) * width);
    const i = ((layer * width + v) * width + u) * 2;
    return { height: data[i] / 255 * top, openness: data[i + 1] / 255 };
}

describe('baked ambient occlusion', () => {
    it('darkens the foot of a tower but not the open deck or the roof', () => {
        const def: ModelDef = { parts: [{ shape: new Shape().box(0, 0, 60, 60, 0, 2, 'team').box(0, 0, 12, 12, 2, 20, 'team'), mode: 'body', material: 'lit' }] };
        const atlas = new OcclusionAtlas();
        const geometries = realize(def);
        atlas.apply(def, geometries);
        const [layer] = layersOf(geometries[0]);
        const roof = sample(atlas, layer, 0, 0), foot = sample(atlas, layer, 7.5, 0), deck = sample(atlas, layer, 22, 0);
        expect(roof.height).toBeCloseTo(22, 0);
        expect(deck.height).toBeCloseTo(2, 0);
        expect(roof.openness).toBe(1);
        expect(deck.openness).toBe(1);
        expect(foot.openness).toBeLessThan(0.75);
        atlas.dispose();
    });

    it('keeps the surface data under the layer number intact', () => {
        const def = getModelDef('heavy'), plain = realize(def), stamped = realize(def);
        const atlas = new OcclusionAtlas();
        atlas.apply(def, stamped);
        plain.forEach((geometry, i) => {
            const before = geometry.getAttribute('color'), after = stamped[i].getAttribute('color');
            for (let v = 0; v < before.count; v++) expect(after.getW(v) % OCCLUSION_LAYER).toBeCloseTo(before.getW(v), 2);
        });
        atlas.dispose();
    });

    it('has room for every model in the game, however many players share them', () => {
        const atlas = new OcclusionAtlas(), used = new Set<number>();
        const defs = [
            ...Object.keys(RULES.units).map(key => getModelDef(key)),
            ...Object.keys(RULES.buildings).flatMap(key => [getModelDef(key), getModelDef(key, 'tidebound')]),
        ];
        for (let player = 0; player < 2; player++) {
            for (const def of new Set(defs)) {
                const geometries = realize(def);
                atlas.apply(def, geometries);
                const layers = geometries.flatMap(geometry => [...layersOf(geometry)]);
                expect(Math.max(...layers)).toBeGreaterThan(0);
                for (const layer of layers) if (layer) {
                    if (player === 0) used.add(layer);
                    else expect(used.has(layer)).toBe(true);
                }
            }
        }
        expect(used.size).toBeLessThan(110);
        atlas.dispose();
    });
});
