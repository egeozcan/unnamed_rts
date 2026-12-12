import { createEntityCache } from '../perf.js';
import { update } from '../reducer.js';
import type { Action, GameState } from '../types.js';
import { computeAiActions } from './index.js';

/**
 * Stepping by the golden ratio spreads first moves across seats even when both
 * commanders only issue orders every 12 or 24 ticks. No mutable cursor or map
 * randomness is needed for saved games, fast-forward or mirrored simulations.
 */
export function firstMover(tick: number, seats: number, turnIndex = 0): number {
    const fraction = (Math.imul(tick, 0x9E3779B1) >>> 0) / 0x100000000;
    return (Math.floor(fraction * seats) + turnIndex) % seats;
}

/** Decide against the same snapshot, then interleave one order per active commander. */
export function runAiTick(state: GameState, aiIds: readonly number[], turnIndex = 0): GameState {
    if (!aiIds.length) return update(state, { type: 'TICK' });
    const cache = createEntityCache(state.entities);
    const orders: Action[][] = [];
    let longest = 0;
    for (const id of aiIds) {
        const actions = computeAiActions(state, id, cache);
        if (!actions.length) continue;
        orders.push(actions);
        longest = Math.max(longest, actions.length);
    }
    if (orders.length > 0) {
        const start = firstMover(state.tick, orders.length, turnIndex);
        for (let i = 0; i < longest; i++) {
            for (let seat = 0; seat < orders.length; seat++) {
                const action = orders[(start + seat) % orders.length][i];
                if (action) state = update(state, action);
            }
        }
    }
    return update(state, { type: 'TICK' });
}

export function runAiFrame(state: GameState, ticks: number, withinBudget: () => boolean): GameState {
    const aiIds = Object.values(state.players).filter(p => p.isAi).map(p => p.id);
    for (let i = 0; i < ticks && state.running; i++) {
        if (i > 0 && !withinBudget()) break;
        state = runAiTick(state, aiIds);
    }
    return state;
}
