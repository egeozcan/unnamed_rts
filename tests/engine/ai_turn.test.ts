import { describe, expect, it } from 'vitest';
import { firstMover, runAiFrame } from '../../src/engine/ai/turn';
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
