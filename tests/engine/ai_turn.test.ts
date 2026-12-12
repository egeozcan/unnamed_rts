import { describe, expect, it, vi } from 'vitest';
import { firstMover, runAiFrame, runAiTick } from '../../src/engine/ai/turn';
import * as ai from '../../src/engine/ai';
import * as reducer from '../../src/engine/reducer';
import { resetAIImplementations, resetAIState } from '../../src/engine/ai';
import { createGameState, withSeededRandom } from '../../src/scripts/sim_runner';

describe('AI initiative and accelerated frames', () => {
    it.each([12, 24, 45])('shares priority over %i-tick decision intervals', interval => {
        for (const seats of [2, 3, 8]) {
            const counts = Array<number>(seats).fill(0);
            for (let tick = 0; tick < 40000; tick += interval) {
                const seat = firstMover(tick, seats);
                counts[seat]++;
                if (seats === 2) expect(firstMover(tick, seats, 1)).toBe(1 - seat);
            }
            // Over a tournament game each seat should be within 5% of its fair share.
            const share = Math.ceil(40000 / interval) / seats;
            for (const count of counts) expect(Math.abs(count - share)).toBeLessThan(share * 0.05);
        }
    });

    it('interleaves unequal order lists from one snapshot and then advances the simulation', () => {
        const state = createGameState('crosswind', 'classic', 'hard', 'small', 'low', 'low');
        const decisions = vi.spyOn(ai, 'computeAiActions').mockImplementation((snapshot, id) => {
            expect(snapshot).toBe(state);
            return Array.from({ length: id === 0 ? 3 : 2 }, () => ({
                type: 'COMMAND_STOP' as const, payload: { unitIds: [`harv_p${id}`] }
            }));
        });
        const dispatch = vi.spyOn(reducer, 'update');
        try {
            runAiTick(state, [0, 1], 1);
            const order = dispatch.mock.calls.map(([, action]) =>
                action.type === 'COMMAND_STOP' ? action.payload.unitIds[0] : action.type);
            expect(order).toEqual(['harv_p1', 'harv_p0', 'harv_p1', 'harv_p0', 'harv_p0', 'TICK']);
        } finally {
            dispatch.mockRestore();
            decisions.mockRestore();
        }
    });

    it('replays the same orders whether a frame advances one or eight ticks', () => {
        const play = (step: number) => withSeededRandom(7654, () => {
            resetAIState();
            resetAIImplementations();
            let state = createGameState('crosswind', 'high_tide', 'hard', 'small', 'low', 'low');
            for (let i = 0; i < 480; i += step) state = runAiFrame(state, step, () => true);
            return state;
        });
        expect(play(8)).toEqual(play(1));
    });

    it('stops at the first finished tick and never acts again on a completed game', () => {
        const state = createGameState('anchorage', 'classic', 'hard', 'small', 'low', 'low');
        const { cy_p1: _lost, ...entities } = state.entities;
        const result = runAiFrame({ ...state, entities }, 8, () => true);
        expect(result).toMatchObject({ running: false, tick: 1, winner: 0 });
        expect(runAiFrame(result, 8, () => true)).toBe(result);
    });

    it('always advances once but honors the frame budget before the second tick', () => {
        const state = createGameState('anchorage', 'classic', 'hard', 'small', 'low', 'low');
        expect(runAiFrame(state, 8, () => false).tick).toBe(1);
    });
});
