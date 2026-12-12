import { afterEach, describe, expect, it, vi } from 'vitest';
import { RULES } from '../../src/data/schemas';
import { setPickLift } from '../../src/engine/picking';
import { INITIAL_STATE } from '../../src/engine/reducer';
import { createFogGrid } from '../../src/engine/reducers/fog';
import { getSpatialGrid } from '../../src/engine/spatial';
import { createTestCombatUnit, createTestHarvester } from '../../src/engine/test-utils';
import type { GameState, UnitEntity } from '../../src/engine/types';
import * as graphics from '../../src/renderer/graphics-mode';
import { Renderer } from '../../src/renderer';

// Only the canvas overlays are under test. Exercise both render paths without a WebGL context.
vi.mock('../../src/renderer/assets.js', () => ({ getAssetBitmap: () => null, initGraphics() {} }));
const drawScene = vi.hoisted(() => vi.fn());
vi.mock('../../src/renderer/three/scene.js', () => ({
    Scene3D: class {
        canvas = document.createElement('canvas');
        render = drawScene;
        setSize() {}
        dispose() {}
    }
}));

let renderer: Renderer;
afterEach(() => {
    renderer?.dispose();
    getSpatialGrid().clear();
    setPickLift(null);
    vi.restoreAllMocks();
    drawScene.mockClear();
});

async function view(mode: graphics.GraphicsMode) {
    const ctx = {
        setTransform() {}, save() {}, restore() {}, rotate() {}, scale() {}, translate() {},
        beginPath() {}, moveTo() {}, lineTo() {}, roundRect() {}, fill() {}, clearRect() {}, strokeRect() {},
        measureText: (s: string) => ({ width: s.length * 6 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        fillText: vi.fn(), fillRect: vi.fn(), stroke: vi.fn(), arc: vi.fn(), setLineDash: vi.fn(),
        quadraticCurveTo: vi.fn()
    };
    vi.spyOn(graphics, 'loadGraphicsMode').mockReturnValue(mode);
    vi.spyOn(graphics, 'isWebGLAvailable').mockReturnValue(true);
    const canvas = document.createElement('div').appendChild(document.createElement('canvas'));
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    renderer = new Renderer(canvas);
    await vi.dynamicImportSettled();

    function draw(unit: UnitEntity, overrides: Partial<GameState> = {}) {
        vi.clearAllMocks();
        const state = { ...INITIAL_STATE, entities: { [unit.id]: unit }, tick: 100, ...overrides };
        getSpatialGrid().rebuild(state.entities);
        renderer.render(state, null, unit.pos, 0);
        expect(drawScene).toHaveBeenCalledTimes(mode === '3d' ? 1 : 0);
    }
    return { ctx, draw };
}

describe.each(['2d', '3d'] as const)('Wake overlays in %s', mode => {
    const pos = { x: 200, y: 180, owner: 1 };

    it('shows numeric charge and a proportional meter only for visible units', async () => {
        const { ctx, draw } = await view(mode);
        const unit = createTestCombatUnit({ ...pos, key: 'manta' });
        const half = { ...unit, combat: { ...unit.combat, wake: 0.5 } };
        draw(half);
        expect(ctx.fillRect).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 15, 3);
        expect(ctx.fillText).toHaveBeenCalledWith(expect.stringContaining('Wake 50%'), expect.any(Number), expect.any(Number));
        draw(half, { fogOfWar: { 0: createFogGrid(INITIAL_STATE.config.width, INITIAL_STATE.config.height) } });
        expect(ctx.fillRect).not.toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 15, 3);
        expect(ctx.fillText).not.toHaveBeenCalled();
    });

    it('grounds the Tuner radius and exposes the active beacon even without selection', async () => {
        const { ctx, draw } = await view(mode);
        const tuner = createTestCombatUnit({ ...pos, key: 'tuner' });
        draw(tuner, { inspectedId: tuner.id, zoom: 2 });
        expect(ctx.arc).toHaveBeenCalledWith(400, 360, RULES.units.tuner.beaconRadius! * 2, 0, Math.PI * 2);
        expect(ctx.quadraticCurveTo).not.toHaveBeenCalled();
        draw({ ...tuner, combat: { ...tuner.combat, stance: 'hold_ground' } });
        expect(ctx.quadraticCurveTo).toHaveBeenCalledTimes(2);
    });

    it('shows a brief volley or repair badge and an expanding delivery ring that expires', async () => {
        const { ctx, draw } = await view(mode);
        const unit = createTestCombatUnit({ ...pos, key: 'needle' });
        for (const kind of ['volley', 'careen'] as const) {
            const spent = { ...unit, combat: { ...unit.combat, wakeEvent: { kind, tick: 100 } } };
            draw(spent, { inspectedId: unit.id });
            const flashes = ctx.stroke.mock.calls.length;
            draw(spent, { inspectedId: unit.id, tick: 150 });
            expect(ctx.stroke.mock.calls.length).toBeLessThan(flashes);
        }

        const ship = createTestHarvester({ ...pos, key: 'dredger' });
        const docked = { ...ship, combat: { ...ship.combat, wakeEvent: { kind: 'homecoming' as const, tick: 100 } } };
        const radius = (tick: number) => {
            draw(docked, { tick });
            return ctx.arc.mock.calls.find(([x, y]) => x === pos.x && y === pos.y)?.[2];
        };
        const start = radius(102);
        const end = radius(135);
        expect(end).toBeGreaterThan(start);
        expect(end).toBeLessThanOrEqual(RULES.units.dredger.deliveryRadius!);
        expect(radius(160)).toBeUndefined();
    });
});
