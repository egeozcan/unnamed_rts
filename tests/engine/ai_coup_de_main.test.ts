import { beforeEach, describe, expect, it } from 'vitest';
import { type Action, type Entity, type GameState, type PlayerState } from '../../src/engine/types.js';
import { createPlayerState, INITIAL_STATE } from '../../src/engine/reducer.js';
import { getAIImplementation, resetAIImplementations } from '../../src/engine/ai/registry.js';
import { runAiTick } from '../../src/engine/ai/turn.js';
import { battleOdds, crossfire, valueAgainst } from '../../src/engine/ai/implementations/coup_de_main/odds.js';
import { createTestBuilding, createTestCombatUnit, createTestHarvester } from '../../src/engine/test-utils.js';
import { createGameState, withSeededRandom } from '../../src/scripts/sim_runner.js';

const ME = 2;
const FOE = 4;

function game(units: Entity[], options: Partial<Omit<GameState, 'difficulty'>> & { credits?: number; difficulty?: PlayerState['difficulty'] } = {}): GameState {
    const { credits = 10000, difficulty = 'hard', ...rest } = options;
    const entities = [
        createTestBuilding({ id: 'yard', owner: ME }),
        createTestHarvester({ id: 'collector', owner: ME, x: 620 }),
        createTestBuilding({ id: 'enemy_yard', owner: FOE, x: 2400, y: 2400 }),
        ...units
    ];
    return {
        ...INITIAL_STATE, running: true, mode: 'game', headless: true,
        players: {
            [ME]: { ...createPlayerState(ME, true, difficulty, '#333', 'coup_de_main'), credits },
            [FOE]: createPlayerState(FOE, true, 'hard', '#666', 'classic')
        },
        entities: Object.fromEntries(entities.map(e => [e.id, e])),
        ...rest
    };
}

// Call the implementation directly, before the controller filters out illegal orders.
function decide(state: GameState): Action[] {
    return getAIImplementation('coup_de_main')!.computeActions({
        state, playerId: ME, difficulty: state.players[ME].difficulty
    });
}

function built(actions: Action[]): string[] {
    return actions.flatMap(a => a.type === 'START_BUILD' ? [a.payload.key] : []);
}

function ordersFor(actions: Action[], unitId: string): Action[] {
    return actions.filter(a => (a as { payload?: { unitIds?: string[] } }).payload?.unitIds?.includes(unitId));
}

function squad(owner: number, key: 'heavy' | 'grenadier' | 'rifle' | 'chime', count: number, x: number, y: number) {
    const hp = { heavy: 700, grenadier: 85, rifle: 80, chime: 225 }[key];
    return Array.from({ length: count }, (_, i) =>
        createTestCombatUnit({ id: `${key}_${owner}_${i}`, owner, key, x: x + i * 25, y, hp, maxHp: hp }));
}

const base = () => [
    createTestBuilding({ id: 'power', key: 'power', owner: ME, x: 400, y: 380 }),
    createTestBuilding({ id: 'barracks', key: 'barracks', owner: ME, x: 700, y: 700 }),
    createTestBuilding({ id: 'refinery', key: 'refinery', owner: ME, x: 300, y: 560 }),
    createTestBuilding({ id: 'factory', key: 'factory', owner: ME, x: 500, y: 300 })
];

beforeEach(() => resetAIImplementations());

describe('Coup de Main', () => {
    it('is registered for the default faction', () => {
        expect(getAIImplementation('coup_de_main')?.name).toBe('Coup de Main');
    });

    it('only ever orders its own entities and its own player in a full match', () => {
        withSeededRandom(4711, () => {
            let state = createGameState('coup_de_main', 'classic', 'hard', 'small', 'medium', 'medium');
            const ai = getAIImplementation('coup_de_main')!;
            let issued = 0;
            while (state.running && state.tick < 2600) {
                // Clear the think timer on both sides so the match itself also gets a decision.
                ai.reset!(0);
                for (const action of ai.computeActions({ state, playerId: 0, difficulty: 'hard' })) {
                    issued++;
                    if (!('payload' in action)) continue;
                    const { type, payload } = action;
                    const p = payload as { playerId?: number; unitIds?: string[]; buildingId?: string; targetId?: string };
                    if (p.playerId !== undefined) expect(p.playerId).toBe(0);
                    const own = [...(p.unitIds ?? []), ...(p.buildingId ? [p.buildingId] : [])];
                    for (const id of own) expect(state.entities[id].owner, type).toBe(0);
                    if (p.targetId) expect(state.entities[p.targetId].owner, type).toBe(1);
                }
                ai.reset!(0);
                state = runAiTick(state, [0, 1]);
            }
            expect(issued).toBeGreaterThan(20);
        });
    });

    it('plays the same against every opponent implementation', () => {
        const state = game([...base(), ...squad(FOE, 'rifle', 3, 2300, 2300)]);
        const expected = decide(state);
        expect(expected.length).toBeGreaterThan(0);
        for (const aiImplementationId of ['anchorage', 'nemesis', undefined]) {
            resetAIImplementations();
            const players = { ...state.players, [FOE]: { ...state.players[FOE], aiImplementationId } };
            expect(decide({ ...state, players })).toEqual(expected);
        }
    });

    it('opens with power, then two barracks', () => {
        expect(built(decide(game([])))).toEqual(['power']);
        resetAIImplementations();
        const [power, barracks] = base();
        expect(built(decide(game([power])))).toContain('barracks');
        resetAIImplementations();
        expect(built(decide(game([power, barracks])))).toEqual(['barracks', 'engineer', 'rifle']);
    });

    it('sends an engineer at an open construction yard but not into a wall of guns', () => {
        const runner = createTestCombatUnit({ id: 'eng', owner: ME, key: 'engineer', x: 2000, y: 2000 });
        expect(ordersFor(decide(game([...base(), runner])), 'eng')).toContainEqual({
            type: 'COMMAND_ATTACK', payload: { unitIds: ['eng'], targetId: 'enemy_yard' }
        });
        resetAIImplementations();
        const guarded = decide(game([...base(), runner, ...squad(FOE, 'rifle', 12, 2150, 2250)]));
        expect(ordersFor(guarded, 'eng').some(a => a.type === 'COMMAND_ATTACK')).toBe(false);
    });

    it('attacks when it is ahead and regroups at home when outmatched after the opening', () => {
        const destination = (enemies: number) => {
            resetAIImplementations();
            const army = squad(ME, 'heavy', 3, 1600, 1600);
            const actions = decide(game([...base(), ...army, ...squad(FOE, 'heavy', enemies, 2300, 2300)], { tick: 6000 }));
            const order = ordersFor(actions, army[0].id).find(a => a.type === 'COMMAND_ATTACK_MOVE' || a.type === 'COMMAND_MOVE');
            return (order as { payload: { x: number } }).payload.x;
        };
        expect(destination(1)).toBeGreaterThan(2000);
        expect(destination(9)).toBeLessThan(1000);
    });

    it('saves for a second refinery instead of more troops once the opening is over', () => {
        const state = game([...base(), createTestHarvester({ id: 'second', owner: ME })], { tick: 5000, credits: 1300 });
        expect(built(decide(state))).toEqual([]);
        resetAIImplementations();
        expect(built(decide(game(base(), { tick: 5000, credits: 2100 })))).toContain('refinery');
    });

    it('never sells its only refinery', () => {
        const captured = createTestBuilding({ id: 'dock', key: 'refinery', owner: ME, x: 2200, y: 2200 });
        const sold = (extra: Entity[]) => {
            resetAIImplementations();
            return decide(game([captured, ...extra], { tick: 3500, credits: 100 }))
                .some(a => a.type === 'SELL_BUILDING' && a.payload.buildingId === 'dock');
        };
        expect(sold([])).toBe(false);
        expect(sold([createTestBuilding({ id: 'refinery', key: 'refinery', owner: ME, x: 300, y: 560 })])).toBe(true);
    });

    it('thinks at the pace of its difficulty and forgets a finished game', () => {
        const state = game(base(), { difficulty: 'medium', tick: 100 });
        expect(decide(state).length).toBeGreaterThan(0);
        expect(decide({ ...state, tick: 110 })).toEqual([]);
        expect(decide({ ...state, tick: 124 }).length).toBeGreaterThan(0);
        getAIImplementation('coup_de_main')!.reset!(ME);
        expect(decide({ ...state, tick: 125 }).length).toBeGreaterThan(0);
    });

    it('never attacks on dummy difficulty', () => {
        const actions = decide(game([...base(), ...squad(ME, 'heavy', 6, 1600, 1600)], { difficulty: 'dummy' }));
        expect(actions.some(a => a.type.startsWith('COMMAND_'))).toBe(false);
    });
});

describe('Coup de Main odds', () => {
    it('favours numbers and is antisymmetric', () => {
        const [big, small] = [squad(ME, 'heavy', 4, 0, 0), squad(FOE, 'heavy', 2, 0, 0)];
        expect(battleOdds(big, small)).toBeCloseTo(4);
        expect(battleOdds(small, big)).toBeCloseTo(0.25);
        expect(battleOdds(big, [])).toBe(Infinity);
        expect(battleOdds([], small)).toBe(0);
    });

    it('values tanks over a mob of grenadiers against splash weapons', () => {
        const guns = squad(FOE, 'chime', 3, 0, 0);
        const mob = valueAgainst('grenadier', guns, 250, 1);
        expect(mob).toBeLessThan(valueAgainst('grenadier', guns, 250, 0));
        expect(valueAgainst('heavy', guns, 1400, 1)).toBeGreaterThan(mob);
    });

    it('charges a runner only for guns that reach its path', () => {
        const runner = createTestCombatUnit({ owner: ME, key: 'engineer', x: 0, y: 0 });
        const goal = createTestBuilding({ x: 1000, y: 0 }).pos;
        const near = squad(FOE, 'rifle', 1, 500, 40);
        const far = squad(FOE, 'rifle', 1, 500, 900);
        expect(crossfire(runner, goal, far, () => 0)).toBe(0);
        const alone = crossfire(runner, goal, near, () => 0);
        expect(alone).toBeGreaterThan(0);
        expect(crossfire(runner, goal, near, () => 3)).toBeCloseTo(alone / 4);
    });
});
