import { describe, expect, it, vi } from 'vitest';
import { handleHarass } from '../../src/engine/ai/action_combat';
import { analyzeEnemyComposition } from '../../src/engine/ai/counters';
import { getAIState } from '../../src/engine/ai/state';
import { createEntityCache } from '../../src/engine/perf';
import { createEntity, INITIAL_STATE, update } from '../../src/engine/reducer';
import { isHarvester } from '../../src/engine/type-guards';
import {
    createTestAirforceCommand, createTestBuilding, createTestCombatUnit,
    createTestHarrier, createTestHarvester, createTestResource
} from '../../src/engine/test-utils';

// Exercise a future collector with a different key and a capacity that isn't a multiple
// of one mining action. Keep the fixture local to this suite.
vi.mock('../../src/data/schemas/index', async importOriginal => {
    const schemas = await importOriginal<typeof import('../../src/data/schemas/index')>();
    const { RULES } = schemas;
    const probe = { ...RULES.units.harvester, capacity: 63, damage: 0 };
    return { ...schemas, RULES: { ...RULES, units: { ...RULES.units, probe } } };
});

function collector(owner: number, cargo = 0) {
    const unit = createEntity(500, 500, owner, 'UNIT', 'probe', INITIAL_STATE, 'collector');
    if (!isHarvester(unit)) throw new Error('Missing collector capability');
    return { ...unit, harvester: { ...unit.harvester, cargo } };
}

const base = createTestBuilding({ id: 'base', key: 'refinery', y: 400 });
const enemyBase = createTestBuilding({ id: 'enemyBase', owner: 1, x: 1800 });

describe('Faction-specific collectors', () => {
    it('counts the real cargo and leaves the excess ore for the next collector', () => {
        const unit = collector(0, 50);
        const ore = createTestResource({ id: 'ore', x: 530, hp: 100 });
        const state = {
            ...INITIAL_STATE, running: true,
            entities: { base, enemyBase, collector: unit, ore }
        };
        const full = update(state, { type: 'TICK' });
        expect(full.entities.collector).toMatchObject({ key: 'probe', harvester: { cargo: 63 } });
        expect(full.entities.ore.hp).toBe(87);
        const unloaded = update(full, { type: 'TICK' });
        expect(unloaded.players[0].credits - state.players[0].credits).toBe(63);
        expect(unloaded.entities.collector).toMatchObject({ harvester: { cargo: 0 } });
        expect(unit.harvester.cargo).toBe(50);
    });

    it('delivers a partial load on command even beside a live ore field', () => {
        const ore = createTestResource({ id: 'ore', x: 530, hp: 100 });
        const ordered = update({
            ...INITIAL_STATE, running: true,
            entities: { base, enemyBase, collector: collector(0, 20), ore }
        }, { type: 'COMMAND_ATTACK', payload: { unitIds: ['collector'], targetId: base.id } });
        const delivered = update(ordered, { type: 'TICK' });
        expect(delivered.players[0].credits - ordered.players[0].credits).toBe(20);
        expect(delivered.entities.ore.hp).toBe(100);
        expect(delivered.entities.collector).toMatchObject({ harvester: { cargo: 0, baseTargetId: null } });
    });

    it('cannot pay twice for the same final load mined on a shared tick', () => {
        const ore = createTestResource({ id: 'ore', hp: 10 });
        const other = createTestHarvester({ id: 'other', owner: 1, x: 530 });
        const next = update({
            ...INITIAL_STATE, running: true,
            entities: { base, enemyBase, collector: collector(0), other, ore }
        }, { type: 'TICK' });
        expect(next.entities.collector).toMatchObject({ harvester: { cargo: 10 } });
        expect(next.entities.other).toMatchObject({ harvester: { cargo: 0 } });
    });

    it('rejects a stale docking order after a refinery changes hands', () => {
        const loaded = collector(0, 63);
        const next = update({
            ...INITIAL_STATE, running: true,
            entities: {
                base: { ...base, owner: 1 }, enemyBase: { ...enemyBase, owner: 0 },
                collector: { ...loaded, harvester: { ...loaded.harvester, baseTargetId: base.id } }
            }
        }, { type: 'TICK' });
        expect(next.entities.collector).toMatchObject({ harvester: { cargo: 63, baseTargetId: null } });
        expect(next.players[0].credits).toBe(INITIAL_STATE.players[0].credits);
    });

    it('does not fire on allies or follow a stale attack order against one', () => {
        const ally = createTestCombatUnit({ id: 'ally', owner: 1, x: 550 });
        const armed = createTestHarvester({ id: 'armed', targetId: ally.id });
        const next = update({
            ...INITIAL_STATE, running: true,
            players: { 0: { ...INITIAL_STATE.players[0], team: 'A' }, 1: { ...INITIAL_STATE.players[1], team: 'A' } },
            entities: { base, enemyBase, armed, ally }
        }, { type: 'TICK' });
        expect(next.entities.armed).toMatchObject({ combat: { cooldown: 0, targetId: null } });
        expect(next.entities.ally.hp).toBe(ally.hp);
    });

    it('lets shared AI raid a distant collector ahead of a nearby combat unit', () => {
        const worker = collector(1);
        const closer = createTestCombatUnit({ id: 'closer', owner: 1, x: 125 });
        const a = createTestCombatUnit({ id: 'a', x: 100 });
        const b = createTestCombatUnit({ id: 'b', x: 110 });
        const state = { ...INITIAL_STATE, entities: { collector: worker, a, b, closer } };
        expect(createEntityCache(state.entities).harvesters).toEqual([worker]);
        expect(analyzeEnemyComposition([worker]).armyValue).toBe(0);
        const ai = { ...getAIState(0), harassGroup: [closer.id] };
        expect(handleHarass(state, 0, ai, [a, b], [closer, worker])).toEqual([
            { type: 'COMMAND_ATTACK', payload: { unitIds: ['a', 'b'], targetId: worker.id } }
        ]);
    });
});

describe('Aircraft ownership and landing', () => {
    const pad = createTestAirforceCommand({ id: 'pad' });
    it('ignores a former owner’s aircraft when giving orders to a captured pad', () => {
        const plane = createTestHarrier({ id: 'plane', owner: 1, homeBaseId: pad.id, state: 'flying' });
        const target = createTestBuilding({ id: 'target', owner: 2 });
        const next = update({ ...INITIAL_STATE, entities: { pad, plane, target } }, {
            type: 'COMMAND_ATTACK', payload: { unitIds: [pad.id], targetId: target.id }
        });
        expect(next.entities.plane).toMatchObject({ combat: { targetId: null } });
    });

    it('reserves distinct slots for simultaneous landings', () => {
        const a = createTestHarrier({ id: 'a', homeBaseId: pad.id, state: 'returning' });
        const b = createTestHarrier({ id: 'b', homeBaseId: pad.id, state: 'returning' });
        const next = update({ ...INITIAL_STATE, running: true, entities: { pad, enemyBase, a, b } }, { type: 'TICK' });
        expect(next.entities.pad).toMatchObject({ airBase: { slots: ['a', 'b', null, null, null, null] } });
        expect(next.entities.a).toMatchObject({ airUnit: { dockedSlot: 0 } });
        expect(next.entities.b).toMatchObject({ airUnit: { dockedSlot: 1 } });
    });
});

it('retries the last blocked ore field and keeps delivering after unloading', () => {
    const worker = createEntity(500, 600, 0, 'UNIT', 'harvester', INITIAL_STATE, 'worker');
    if (!isHarvester(worker)) throw new Error('Expected collector');
    const refinery = createTestBuilding({ id: 'refinery', x: 500, y: 500, key: 'refinery' });
    const ore = createTestResource({ id: 'ore', x: 650, y: 600, hp: 10000 });
    const blocked = { ...worker, harvester: { ...worker.harvester, blockedOreId: 'ore', blockedOreTimer: 2 } };
    let state: typeof INITIAL_STATE = {
        ...INITIAL_STATE, running: true, mode: 'menu', headless: true,
        entities: { worker: blocked, ore, refinery }
    };
    const credits = state.players[0].credits;
    state = update(state, { type: 'TICK' });
    expect(state.entities.worker).toMatchObject({ harvester: { blockedOreTimer: 1 } });
    state = update(state, { type: 'TICK' });
    expect(state.entities.worker).toMatchObject({ harvester: { blockedOreId: null } });
    for (let t = 0; t < 2000; t++) state = update(state, { type: 'TICK' });
    expect(state.players[0].credits - credits).toBeGreaterThanOrEqual(1000);
});
