import { describe, expect, it } from 'vitest';
import { RULES } from '../../src/data/schemas';
import { factionIds, getFaction } from '../../src/engine/factions';
import { createEntityCache } from '../../src/engine/perf';
import { calculatePower, createEntity, createPlayerState, INITIAL_STATE, update } from '../../src/engine/reducer';
import { getAirPads, updateProduction } from '../../src/engine/reducers/production';
import { createTestAirforceCommand, createTestHarrier } from '../../src/engine/test-utils';
import type { Entity, FactionId, GameState } from '../../src/engine/types';

function base(factionId: FactionId = 'default'): GameState {
    const player = createPlayerState(0, false, 'medium', undefined, undefined, null, factionId);
    // Owning every structure, including captured producers, must not grant foreign units.
    const entities: Record<string, Entity> = {};
    for (const [i, key] of Object.keys(RULES.buildings).entries()) {
        entities[key] = createEntity(300 + i * 120, 300, 0, 'BUILDING', key, INITIAL_STATE, key);
    }
    return { ...INITIAL_STATE, running: true, players: { 0: player }, entities };
}

function produce(state: GameState) {
    return updateProduction(state.players[0], state.entities, state, createEntityCache(state.entities));
}

describe.each(factionIds)('production as %s', factionId => {
    it('only queues and produces its own roster, even with captured producers', () => {
        const state = base(factionId);
        for (const [key, { type: category, cost }] of Object.entries(RULES.units)) {
            const payload = { playerId: 0, category, key };
            const start = update(state, { type: 'START_BUILD', payload });
            const queued = update(state, { type: 'QUEUE_UNIT', payload: { ...payload, count: 1 } });
            const allowed = getFaction(factionId).units.includes(key);
            expect(start.players[0].queues[category].current).toBe(allowed ? key : null);
            expect(queued.players[0].queues[category]).toEqual(start.players[0].queues[category]);

            // A save can contain a unit that is no longer available.
            const player = state.players[0];
            const queues = { ...player.queues, [category]: { current: key, progress: 100, invested: cost } };
            const result = produce({ ...state, players: { 0: { ...player, queues } } });
            expect(result.createdEntities.map(e => e.key)).toEqual(allowed ? [key] : []);
            expect(result.player.credits).toBe(player.credits + (allowed ? 0 : cost));
            expect(result.player.queues[category].current).toBeNull();
        }
    });

    it('grants the builder’s own collector on refinery placement', () => {
        const state = base(factionId);
        const players = { 0: { ...state.players[0], readyToPlace: 'refinery' } };
        const placed = update({ ...state, players }, {
            type: 'PLACE_BUILDING', payload: { playerId: 0, key: 'refinery', x: 300, y: 440 }
        });
        expect(Object.values(placed.entities).filter(e => e.type === 'UNIT')).toMatchObject([{
            key: getFaction(factionId).collector, owner: 0, harvester: { cargo: 0, manualMode: false }
        }]);
    });
});

it('keeps power calculations isolated across simulations at the same tick', () => {
    const { entities } = base();
    const empty = createEntityCache({});
    expect(calculatePower(0, createEntityCache(entities), 0).out).toBeGreaterThan(0);
    expect(calculatePower(0, empty, 0)).toEqual({ in: 0, out: 0 });
});

it('rejects malformed or unavailable production and placement commands', () => {
    const state = base();
    for (const [category, key] of [
        ['invalid', 'power'], ['__proto__', 'power'], ['infantry', 'constructor'],
        ['building', 'conyard'], ['building', 'induction_rig_deployed'], ['vehicle', 'rifle']
    ]) {
        const payload = { category, key, playerId: 0 };
        expect(update(state, { type: 'START_BUILD', payload })).toBe(state);
        expect(update(state, { type: 'QUEUE_UNIT', payload: { ...payload, count: 1 } })).toBe(state);
    }
    const stale = { ...state, players: { 0: { ...state.players[0], readyToPlace: 'conyard' } } };
    expect(update(stale, { type: 'PLACE_BUILDING', payload: { key: 'conyard', playerId: 0, x: 300, y: 440 } })).toBe(stale);
    expect(produce(stale).player.readyToPlace).toBeNull();
});

describe('aircraft capacity', () => {
    it('reserves separate slots for simultaneous returns and a stale dock record', () => {
        const state = base();
        const home = createTestAirforceCommand({ id: 'home', slots: [null, null, null] });
        const first = createTestHarrier({ id: 'first', state: 'returning', homeBaseId: home.id });
        const second = createTestHarrier({ id: 'second', state: 'returning', homeBaseId: home.id });
        const stale = createTestHarrier({ id: 'stale', state: 'docked', homeBaseId: home.id, dockedSlot: 0 });
        const next = update({ ...state, entities: { home, first, second, stale } }, { type: 'TICK' });
        expect(next.entities.home).toMatchObject({ airBase: { slots: ['first', 'second', 'stale'] } });
        expect(next.entities.stale).toMatchObject({ airUnit: { dockedSlot: 2 } });
        expect(home.airBase?.slots).toEqual([null, null, null]);
    });

    it('reserves pads for flights and batches, never for free-flying helicopters', () => {
        const state = base();
        const entities = {
            ...state.entities,
            flight: createTestHarrier({ id: 'flight', state: 'flying', homeBaseId: 'airforce_command' })
        };
        const heli = update({ ...state, entities }, { type: 'START_BUILD', payload: { playerId: 0, category: 'air', key: 'heli' } });
        const queued = update(heli, { type: 'QUEUE_UNIT', payload: { playerId: 0, category: 'air', key: 'harrier', count: 99 } });
        const air = queued.players[0].queues.air;
        expect(air.current).toBe('heli');
        expect(air.queued).toHaveLength(5);
        expect(getAirPads(entities, 0, air)).toEqual({ total: 6, used: 6 });
        const ready = { ...air, progress: 100, invested: RULES.units.heli.cost };
        const queues = { ...queued.players[0].queues, air: ready };
        const result = produce({ ...queued, players: { 0: { ...queued.players[0], queues } } });
        expect(result.createdEntities[0]).not.toHaveProperty('airUnit');
        expect(result.createdEntities[0].pos.dist(state.entities.airforce_command.pos)).toBeLessThan(80);
        expect(result.player.queues.air.current).toBe('harrier');
    });

    it.each(['returning', 'docked'] as const)('reserves the last pad before completing a paid aircraft (%s)', status => {
        const state = base();
        const entities = {
            ...state.entities,
            airforce_command: createTestAirforceCommand({ id: 'airforce_command', slots: [null] }),
            flight: createTestHarrier({ id: 'flight', state: status, homeBaseId: 'airforce_command' })
        };
        const air = { current: 'harrier', progress: 100, invested: RULES.units.harrier.cost };
        const player = { ...state.players[0], queues: { ...state.players[0].queues, air } };
        const blocked = produce({ ...state, entities, players: { 0: player } });
        expect(blocked.createdEntities).toHaveLength(0);
        const next = update({ ...state, entities, players: { 0: player } }, { type: 'TICK' });
        expect(next.entities.flight).toMatchObject({ dead: false, airUnit: { state: 'docked' } });
        expect(next.entities.airforce_command).toMatchObject({ airBase: { slots: ['flight'] } });
        expect(next.players[0].queues.air.current).toBe('harrier');
        expect(blocked.player.credits).toBe(player.credits);
        const released = produce({ ...state, players: { 0: { ...blocked.player, credits: 0 } } });
        expect(released.createdEntities[0]).toMatchObject({ airUnit: { state: 'docked', homeBaseId: 'airforce_command' } });
        expect(released.modifiedEntities.airforce_command).toMatchObject({ airBase: { slots: [released.createdEntities[0].id, null, null, null, null, null] } });
    });

    it('releases foreign aircraft after a base changes hands', () => {
        const state = base();
        const captured = createTestAirforceCommand({ id: 'captured', owner: 1, slots: ['old'] });
        const old = createTestHarrier({ id: 'old', owner: 0, homeBaseId: captured.id, dockedSlot: 0 });
        const entities = { ...state.entities, captured, old };
        const players = { ...state.players, 1: createPlayerState(1, false) };
        const next = update({ ...state, players, entities }, { type: 'TICK' });
        expect(next.entities.captured).toMatchObject({ airBase: { slots: [null] } });
        expect(next.entities.old).toMatchObject({ owner: 0, airUnit: { state: 'returning', homeBaseId: 'airforce_command' } });
    });
});
