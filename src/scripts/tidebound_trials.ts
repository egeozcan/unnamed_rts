/** Reproduce the isolated economy and stance checks with npx tsx src/scripts/tidebound_trials.ts. */
import { createEntity, createPlayerState, INITIAL_STATE, update } from '../engine/reducer.js';
import { getFaction } from '../engine/factions.js';
import type { FactionId, GameState } from '../engine/types.js';
import { compFromBudget, runFight, type ArmySpec, type Comp } from './balance_sim.js';
import { withSeededRandom } from './seeds.js';

function income(faction: FactionId, distance: number) {
    const player = createPlayerState(0, false, 'medium', undefined, undefined, null, faction);
    const worker = createEntity(500, 600, 0, 'UNIT', getFaction(faction).collector, INITIAL_STATE, 'worker');
    const refinery = createEntity(500, 500, 0, 'BUILDING', 'refinery', INITIAL_STATE, 'refinery');
    const ore = { ...createEntity(500 + distance, 600, -1, 'RESOURCE', 'ore', INITIAL_STATE, 'ore'), hp: 50000, maxHp: 50000 };
    let state: GameState = {
        ...INITIAL_STATE, running: true, mode: 'menu', headless: true,
        players: { 0: player }, entities: { worker, refinery, ore }
    };
    for (let t = 0; t < 24000; t++) state = update(state, { type: 'TICK' });
    return state.players[0].credits - player.credits;
}

for (const distance of [150, 750]) {
    const [vanguard, tidebound] = (['default', 'tidebound'] as const).map(f => withSeededRandom(17, () => income(f, distance)));
    console.log({ distance, vanguard, tidebound, ratio: tidebound / vanguard });
}

function trial(fleet: ArmySpec, opponent: Comp, separation: number) {
    const enemy = { units: compFromBudget(opponent, 6000) };
    let wins = 0, losses = 0, margin = 0;
    for (const slot of [0, 1]) {
        for (let seed = 1; seed <= 5; seed++) {
            const [left, right] = slot ? [enemy, fleet] : [fleet, enemy];
            const result = runFight({ left, right, seed, separation });
            if (result.winner === slot) wins++;
            else if (result.winner !== null) losses++;
            margin += result.remaining[slot] - result.remaining[1 - slot];
        }
    }
    return { wins, losses, draws: 10 - wins - losses, margin: (margin / 10).toFixed(3) };
}

const wing = compFromBudget({ manta: 4, needle: 2, skipper: 1 }, 6000);
const screen = compFromBudget({ manta: 4, needle: 2, skipper: 1, tuner: 0.6 }, 6000);
const enemies: Record<string, Comp> = {
    mobile: { light: 4, rifle: 1, rocket: 2 },
    siege: { artillery: 2, heavy: 2, jeep: 1 }
};
for (const [name, enemy] of Object.entries(enemies)) {
    console.log(name, {
        contact: trial({ units: wing }, enemy, 170),
        charged: trial({ units: wing, charged: true }, enemy, 170),
        approach: trial({ units: wing }, enemy, 1050),
        hold: trial({ units: screen, standGround: true }, enemy, 500),
        holdCharged: trial({ units: screen, standGround: true, charged: true }, enemy, 500)
    });
}
