import { describe, it, expect } from 'vitest';
import { INITIAL_STATE, update } from '../../src/engine/reducer';
import { getAirPads } from '../../src/engine/reducers/production';
import { createTestAirforceCommand, createTestHarrier } from '../../src/engine/test-utils';

describe('recovery of stale air base slots', () => {
    it.each([true, false])('allows a replacement only if the unlisted fighter is dead (%s)', dead => {
        const home = createTestAirforceCommand({ id: 'home', slots: [null] });
        const plane = createTestHarrier({ id: 'plane', state: 'docked', homeBaseId: home.id, dockedSlot: 0 });
        const entities = { home, plane: { ...plane, dead } };
        const state = { ...INITIAL_STATE, running: true, entities };
        const payload = { playerId: 0, category: 'air', key: 'harrier' };
        expect(getAirPads(entities, 0, state.players[0].queues.air)).toEqual({ total: 1, used: dead ? 0 : 1 });
        const started = update(state, { type: 'START_BUILD', payload });
        const queued = update(state, { type: 'QUEUE_UNIT', payload: { ...payload, count: 4 } });
        expect(queued.players[0].queues.air).toEqual(started.players[0].queues.air);
        expect(queued.players[0].queues.air.current).toBe(dead ? 'harrier' : null);
        if (!dead) {
            const next = update(queued, { type: 'TICK' });
            expect(next.entities.home).toMatchObject({ airBase: { slots: [plane.id] } });
            expect(next.players[0].credits).toBe(state.players[0].credits);
        }
    });
});
