import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { INITIAL_STATE } from '../../src/engine/reducer';
import { createTestBuilding } from '../../src/engine/test-utils';
import { PLAYER_COLORS } from '../../src/engine/types';
import { OCCLUSION_LAYER } from '../../src/renderer/three/occlusion';
import { getModelDef } from '../../src/renderer/three/models';
import { Scene3D } from '../../src/renderer/three/scene';

// Capture the real scene at the WebGL boundary. jsdom has no GPU or canvas drawing context.
const gpu = vi.hoisted(() => ({ maxAttributes: 16, render: vi.fn() }));
vi.mock('three', async importOriginal => ({
    ...await importOriginal<typeof import('three')>(),
    WebGLRenderer: class {
        capabilities = { maxAttributes: gpu.maxAttributes };
        shadowMap = {};
        setPixelRatio() {}
        getPixelRatio() { return 1; }
        setClearColor() {}
        setSize() {}
        render = gpu.render;
        dispose() {}
        forceContextLoss() {}
    }
}));

afterEach(() => {
    vi.restoreAllMocks();
    gpu.render.mockClear();
});

function renderYards(maxAttributes: number): THREE.InstancedMesh[] {
    gpu.maxAttributes = maxAttributes;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        createRadialGradient: () => ({ addColorStop() {} }),
        beginPath() {}, arc() {}, ellipse() {}, fill() {}, fillRect() {}
    } as unknown as CanvasRenderingContext2D);

    const container = document.createElement('div');
    const view = new Scene3D(container, container.appendChild(document.createElement('canvas')));
    const entities = [0, 1, 0].map((owner, i) =>
        createTestBuilding({ id: 'yard' + i, key: 'conyard', x: 100 + 150 * i, y: 200, owner }));
    try {
        view.render({
            state: INITIAL_STATE, entities, camera: { x: 0, y: 0 }, zoom: 1, width: 640, height: 480,
            fogGrid: undefined, localPlayerId: null, placement: null
        });
        const scene: THREE.Scene = gpu.render.mock.calls[0][0];
        // Model colours carry the surface in a fourth channel. The bushes on the map have plain RGB
        return scene.children.filter((mesh): mesh is THREE.InstancedMesh =>
            mesh instanceof THREE.InstancedMesh && mesh.count > 0 && mesh.geometry.getAttribute('color')?.itemSize === 4);
    } finally {
        view.dispose();
    }
}

describe('3D model colour attributes', () => {
    it.each([8, 9, 10])('fits both owners’ colours into %i reported vertex attributes', maxAttributes => {
        const meshes = renderYards(maxAttributes);
        expect(meshes.map(mesh => mesh.count)).toEqual([2, 1]);
        meshes.forEach((mesh, owner) => {
            // The instance matrix and tint take five more attribute locations.
            expect(Object.keys(mesh.geometry.attributes).length + 5).toBeLessThanOrEqual(maxAttributes);
            expect(mesh.material).toHaveProperty('index0AttributeName', 'color');
            const expected = getModelDef('conyard').parts[0].shape.realize(new THREE.Color(PLAYER_COLORS[owner]));
            // Alpha also carries the number of the model's occlusion map, on top of the surface data
            const drawn = mesh.geometry.getAttribute('color'), plain = expected.getAttribute('color');
            expect(drawn.count).toBe(plain.count);
            for (let v = 0; v < plain.count; v++) {
                expect([drawn.getX(v), drawn.getY(v), drawn.getZ(v)]).toEqual([plain.getX(v), plain.getY(v), plain.getZ(v)]);
                expect(drawn.getW(v) % OCCLUSION_LAYER).toBeCloseTo(plain.getW(v), 2);
            }
            expected.dispose();
        });
    });

    it.each([11, 16])('shares one instanced draw across owners with %i attribute slots', maxAttributes => {
        const meshes = renderYards(maxAttributes);
        expect(meshes.map(mesh => mesh.count)).toEqual([3]);
        const teams = meshes[0].geometry.getAttribute('instanceTeam');
        expect([0, 1, 2].map(i => new THREE.Color().fromBufferAttribute(teams, i).getHexString()))
            .toEqual([0, 1, 0].map(owner => PLAYER_COLORS[owner].slice(1)));
    });
});
