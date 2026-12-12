import { beforeEach, describe, expect, it } from 'vitest';
import { RULES } from '../../src/data/schemas/index.js';
import { type Action, type Entity, type GameState, type PlayerState, Vector } from '../../src/engine/types.js';
import { createPlayerState, INITIAL_STATE, update } from '../../src/engine/reducer.js';
import { computeAiActionsForPlayer } from '../../src/engine/ai/controller.js';
import { getAIImplementation, getAIImplementationOptions, resetAIImplementations } from '../../src/engine/ai/registry.js';
import { createTestBuilding, createTestCombatUnit, createTestHarvester, createTestResource } from '../../src/engine/test-utils.js';
import { createFogGrid } from '../../src/engine/reducers/fog.js';
import { withSeededRandom } from '../../src/scripts/seeds.js';

const commanders = ['crosswind', 'anchorage', 'high_tide'];

function game(id: string, units: Entity[] = [], difficulty: PlayerState['difficulty'] = 'hard'): GameState {
    const player = createPlayerState(3, true, difficulty, '#333', id, 'A', 'tidebound');
    const entities = [
        createTestBuilding({ id: 'yard', owner: 3 }),
        createTestHarvester({ id: 'dredger', owner: 3, key: 'dredger', x: 585 }),
        createTestBuilding({ id: 'enemy', owner: 5, x: 2400, y: 2400 }),
        ...units
    ];
    return {
        ...INITIAL_STATE, running: true, mode: 'game', headless: true,
        players: {
            1: createPlayerState(1, false, 'medium', '#666', 'classic', 'A'),
            3: player,
            5: createPlayerState(5, true, 'hard')
        },
        entities: Object.fromEntries(entities.map(e => [e.id, e]))
    };
}

// Exercise implementation ownership directly, before the controller's safety filter.
function decide(state: GameState) {
    const { aiImplementationId, difficulty } = state.players[3];
    return getAIImplementation(aiImplementationId!)!.computeActions({ state, playerId: 3, difficulty });
}

function production(actions: Action[]) {
    return actions.flatMap(a => a.type === 'START_BUILD' ? [a.payload.key] : []);
}

function factories() {
    return [
        createTestBuilding({ key: 'power', owner: 3 }),
        createTestBuilding({ key: 'refinery', owner: 3 }),
        createTestBuilding({ key: 'barracks', owner: 3 }),
        createTestBuilding({ key: 'factory', owner: 3 }),
        createTestHarvester({ owner: 3, key: 'dredger' }),
        createTestHarvester({ owner: 3, key: 'dredger' })
    ];
}

beforeEach(() => resetAIImplementations());

describe('Tidebound command', () => {
    it('registers three options for Tidebound only', () => {
        expect(getAIImplementationOptions('tidebound').map(ai => ai.id)).toEqual(commanders);
        expect(getAIImplementationOptions('default').some(ai => commanders.includes(ai.id))).toBe(false);
    });

    it.each([
        ['crosswind', ['power', 'refinery', 'barracks', 'factory', 'factory'], 'skipper'],
        ['anchorage', ['power', 'refinery', 'barracks', 'turret'], 'tuner'],
        ['high_tide', ['power', 'refinery', 'barracks', 'factory', 'tech', 'airforce_command'], 'needle']
    ] as const)('plays the %s opening through the reducer', (id, opening, signature) => {
        withSeededRandom(321, () => {
            let state = game(id, [createTestResource({ x: 750, y: 525, hp: 10000 })]);
            const placed: string[] = [];
            while (state.tick < 6000) {
                for (const action of computeAiActionsForPlayer(state, 3)) {
                    const next = update(state, action);
                    if (action.type === 'PLACE_BUILDING') {
                        expect(next.players[3].readyToPlace).toBeNull();
                        placed.push(action.payload.key);
                    }
                    if (action.type === 'START_BUILD') expect(next).not.toBe(state);
                    state = next;
                }
                state = update(state, { type: 'TICK' });
            }
            expect(placed.slice(0, opening.length)).toEqual(opening);
            expect(Object.values(state.entities).some(u => u.owner === 3 && u.key === signature)).toBe(true);
        });
    });

    it.each(commanders)('%s counters visible air, armor, and clustered infantry', id => {
        for (const [key, answer] of [['heli', 'veil'], ['heavy', 'needle'], ['rifle', 'censer']] as const) {
            const foe = createTestCombatUnit({ owner: 5, key, x: 2100 });
            const state = game(id, [...factories(), foe]);
            expect(production(decide(state))).toContain(answer);
            if (key === 'heli') {
                const fogOfWar = { 3: createFogGrid(3000, 3000) };
                expect(production(decide({ ...state, fogOfWar }))).not.toContain('veil');
                const ally = { ...foe, owner: 1 };
                expect(production(decide(game(id, [...factories(), ally])))).not.toContain('veil');
            }
        }
    });

    it.each(commanders)('%s protects the yard, repairs damage, and respects practice mode', id => {
        const units = [
            createTestCombatUnit({ owner: 1, key: 'engineer', id: 'ally' }),
            createTestCombatUnit({ owner: 5, key: 'engineer', id: 'intruder', x: 640 }),
            createTestCombatUnit({ owner: 3, key: 'skipper', id: 'guard' }),
            createTestBuilding({ owner: 3, key: 'refinery', id: 'working-dock' }),
            createTestBuilding({ owner: 3, key: 'power', id: 'hurt', hp: 450 }),
            createTestBuilding({ owner: 1, key: 'power', id: 'ally-power', hp: 100 })
        ];
        const actions = decide(game(id, units));
        expect(actions.filter(a => a.type === 'COMMAND_ATTACK')).toEqual([
            { type: 'COMMAND_ATTACK', payload: { unitIds: ['guard'], targetId: 'intruder' } }
        ]);
        expect(actions.filter(a => a.type === 'START_REPAIR')).toEqual([
            { type: 'START_REPAIR', payload: { buildingId: 'hurt', playerId: 3 } }
        ]);
        const dummy = decide(game(id, units, 'dummy'));
        expect(dummy.length).toBeGreaterThan(0);
        expect(dummy.every(a => a.type === 'START_BUILD' || a.type === 'START_REPAIR')).toBe(true);
        expect(decide(game(id, units, 'easy')).some(a => a.type === 'COMMAND_ATTACK')).toBe(false);
    });

    it.each([2500, 10000])('High Tide interrupts expansion under pressure at %i credits', credits => {
        const state = game('high_tide', [
            createTestBuilding({ owner: 3, key: 'power' }),
            createTestBuilding({ owner: 3, key: 'refinery' }),
            createTestBuilding({ owner: 3, key: 'refinery' }),
            ...[600, 650, 700].map(x => createTestCombatUnit({ owner: 5, key: 'rifle', x }))
        ]);
        const raided = { ...state, players: { ...state.players, 3: { ...state.players[3], credits } } };
        expect(decide(raided).reduce(update, raided).players[3].queues.building.current).toBe('barracks');
    });

    it.each(commanders)('%s keeps one producer and funds recovery with surplus docks', id => {
        const state = game(id, [...factories().filter(e => e.type === 'BUILDING'),
            createTestBuilding({ owner: 3, key: 'refinery' }), createTestBuilding({ owner: 3, key: 'refinery', hp: 100 })]);
        const { dredger: _lost, ...entities } = state.entities;
        const empty = { ...state, entities, players: { ...state.players, 3: { ...state.players[3], credits: 0 } } };
        const restored = decide(empty).reduce(update, empty);
        expect(restored.players[3].queues.vehicle.current).toBe('dredger');
        expect(restored.players[3].credits).toBeGreaterThanOrEqual(RULES.units.dredger.cost);
        expect(Object.values(restored.entities).filter(e => !e.dead && e.key === 'refinery')).toHaveLength(1);
    });

    it.each(['repair', 'rebuild'])('recovers all the way to a collector with limited funds (%s)', route => {
        withSeededRandom(321, () => {
            const start = game('anchorage', factories().filter(e => e.type === 'BUILDING'));
            const { dredger: _lost, ...entities } = start.entities;
            const ref = Object.values(entities).find(e => e.key === 'refinery');
            if (ref?.type !== 'BUILDING') throw new Error('Missing refinery');
            const repair = route === 'repair';
            if (repair) {
                entities[ref.id] = { ...ref, hp: 200, building: { ...ref.building, isRepairing: true } };
            }
            const player = { ...start.players[3], credits: repair ? RULES.units.dredger.cost : 0 };
            let state: GameState = { ...start, entities, players: { ...start.players, 3: player } };
            const hasCollector = () => Object.values(state.entities).some(e => e.owner === 3 && e.key === 'dredger');
            while (!hasCollector() && state.tick < 2500) {
                const orders = computeAiActionsForPlayer(state, 3);
                if (!state.tick) {
                    expect(production(orders)).toEqual([repair ? 'dredger' : 'refinery']);
                    if (repair) expect(orders).toContainEqual({ type: 'STOP_REPAIR', payload: { playerId: 3, buildingId: ref.id } });
                }
                state = update(orders.reduce(update, state), { type: 'TICK' });
            }
            expect(hasCollector()).toBe(true);
        });
    });

    it('protects the full dock budget when the collector survives and the power plant is repairing', () => {
        withSeededRandom(321, () => {
            const power = createTestBuilding({ owner: 3, key: 'power', hp: 400 });
            const start = game('high_tide', [{ ...power, building: { ...power.building, isRepairing: true } }]);
            const player = { ...start.players[3], credits: RULES.buildings.refinery.cost };
            let state: GameState = { ...start, players: { ...start.players, 3: player } };
            const hasDock = () => Object.values(state.entities).some(e => e.owner === 3 && e.key === 'refinery');
            while (!hasDock() && state.tick < 1500) {
                const orders = computeAiActionsForPlayer(state, 3);
                if (!state.tick) expect(orders).toContainEqual({ type: 'STOP_REPAIR', payload: { buildingId: power.id, playerId: 3 } });
                state = update(orders.reduce(update, state), { type: 'TICK' });
            }
            expect(hasDock()).toBe(true);
        });
    });

    it('sells only spare power to fund a missing refinery', () => {
        const state = game('high_tide', [createTestBuilding({ owner: 3, key: 'power' }),
            createTestBuilding({ owner: 3, key: 'power' })]);
        const short = { ...state, players: { ...state.players, 3: { ...state.players[3], credits: 1850 } } };
        const next = decide(short).reduce(update, short);
        expect(next.players[3].queues.building.current).toBe('refinery');
        expect(next.players[3].credits).toBeGreaterThanOrEqual(RULES.buildings.refinery.cost);
        expect(Object.values(next.entities).filter(e => e.key === 'power')).toHaveLength(1);
    });

    it('restores power before ordering a new dock when the factory is gone', () => {
        const state = game('high_tide', [createTestBuilding({ owner: 3, key: 'barracks' }),
            ...Array.from({ length: 3 }, () => createTestBuilding({ owner: 3, key: 'refinery' }))]);
        const { dredger: _lost, ...entities } = state.entities;
        const empty = { ...state, entities, players: { ...state.players, 3: { ...state.players[3], credits: 0 } } };
        const next = decide(empty).reduce(update, empty);
        expect(next.players[3].queues.building.current).toBe('power');
        expect(next.players[3].credits).toBeGreaterThanOrEqual(RULES.buildings.power.cost);
    });

    it('funds a replacement collector before reopening combat production', () => {
        const state = game('high_tide', [...factories().filter(e => e.type === 'BUILDING'),
            createTestBuilding({ key: 'airforce_command', id: 'hangar', owner: 3 })]);
        const { dredger: _lost, ...entities } = state.entities;
        const player = { ...state.players[3], credits: 500 };
        const empty = { ...state, players: { ...state.players, 3: player }, entities };
        const actions = decide(empty);
        expect(production(actions)).toEqual(['dredger']);
        const next = actions.reduce(update, empty);
        expect(next.players[3].queues.vehicle.current).toBe('dredger');
        expect(next.players[3].credits).toBeGreaterThanOrEqual(RULES.units.dredger.cost);
    });

    it('Crosswind invests in a second dock when all visible routes of the nearest owner are guarded', () => {
        const dock = createTestBuilding({ owner: 5, key: 'refinery', x: 2200 });
        const guard = createTestCombatUnit({ owner: 5, key: 'rifle', x: 2150 });
        const build = (...units: Entity[]) => production(decide(game('crosswind', [...factories(), dock, ...units])))[0];
        expect(build()).toBe('factory');
        expect(build(guard)).toBe('refinery');
        expect(build(createTestBuilding({ owner: 5, key: 'sam_site', x: 2150 }))).toBe('factory');
        expect(build(createTestCombatUnit({ owner: 5, key: 'veil', x: 2150 }))).toBe('factory');
        expect(build({ ...guard, owner: 1 })).toBe('factory');
        expect(build({ ...guard, pos: new Vector(1300, 1700) })).toBe('factory');
        const alternative = createTestBuilding({ owner: 5, key: 'refinery', x: 2750 });
        expect(build(guard, alternative)).toBe('factory');
        expect(build(guard, alternative, createTestBuilding({ owner: 5, key: 'turret', x: 2700 }))).toBe('refinery');
        expect(build(guard, { ...alternative, owner: 1 })).toBe('refinery');
        expect(build(guard, createTestBuilding({ owner: 3, key: 'factory' }))).toBe('turret');
    });

    it('Crosswind can fund a longer campaign against a distant economy even with an exposed route', () => {
        const build = (...distances: number[]) => {
            const docks = distances.map(d => createTestBuilding({ owner: 5, key: 'refinery', x: 500 + d }));
            return production(decide(game('crosswind', [...factories(), ...docks])))[0];
        };
        expect(build(2100, 2250)).toBe('factory');
        expect(build(2100, 2250, 2400)).toBe('refinery');
        expect(build(1200, 2100, 2250)).toBe('factory');
    });

    it('Crosswind flanks, excludes a captured escort, and regroups after the pass', () => {
        const state = game('crosswind', [
            createTestCombatUnit({ owner: 3, key: 'skipjack', id: 'a' }),
            createTestCombatUnit({ owner: 3, key: 'skipjack', id: 'b' }),
            createTestHarvester({ owner: 5, id: 'prey', x: 1800, y: 500 })
        ]);
        const flank = decide(state).find(a => a.type === 'COMMAND_MOVE');
        expect(flank?.payload.y).toBeGreaterThan(500);
        const entities = { ...state.entities, a: { ...state.entities.a, owner: 5, pos: new Vector(2100, 2200) } };
        expect(decide({ ...state, tick: 840, entities })).toContainEqual({
            type: 'COMMAND_ATTACK', payload: { unitIds: ['b'], targetId: 'prey' }
        });
        expect(decide({ ...state, tick: 1500, entities }).find(a => a.type === 'COMMAND_MOVE')?.payload.unitIds).toEqual(['b']);
    });

    it('Anchorage stops a damaged, charged screen to Careen and activates the Tuner', () => {
        const guard = createTestCombatUnit({ owner: 3, key: 'manta', id: 'screen', hp: 250, maxHp: 390, moveTarget: new Vector(720, 600) });
        const state = game('anchorage', [
            { ...guard, combat: { ...guard.combat, wake: 1 } },
            createTestCombatUnit({ owner: 3, key: 'tuner', id: 'beacon' })
        ]);
        const next = decide(state).reduce(update, state);
        expect(next.entities.screen).toMatchObject({ movement: { moveTarget: null }, combat: { stance: 'hold_ground' } });
        expect(next.entities.beacon).toMatchObject({ combat: { stance: 'hold_ground' } });
        expect(update(next, { type: 'TICK' }).entities.screen.hp).toBeGreaterThan(guard.hp);
    });

    it('limits emergency crew purchases to one reinforcement per intruder', () => {
        const threat = createTestCombatUnit({ owner: 5, key: 'rifle', x: 700 });
        const crew = Array.from({ length: 3 }, () => createTestCombatUnit({ owner: 3, key: 'skipper' }));
        const buy = (n: number) => production(decide(game('crosswind', [...factories(), threat, ...crew.slice(0, n)])));
        expect(buy(2)).toContain('censer');
        expect(buy(3)).not.toContain('censer');
    });

    it('saves for the first Petrel unless hostile aircraft require an immediate screen', () => {
        const opening = [...factories(), createTestBuilding({ owner: 3, key: 'power' }),
            createTestBuilding({ owner: 3, key: 'tech' }),
            createTestBuilding({ owner: 3, key: 'refinery' }),
            createTestBuilding({ owner: 3, key: 'airforce_command' })];
        function buy(enemy: Entity[]) {
            const state = game('high_tide', [...opening, ...enemy]);
            const player = { ...state.players[3], credits: 550 };
            return production(decide({ ...state, players: { ...state.players, 3: player } }));
        }
        expect(buy([])).toEqual([]);
        expect(buy([createTestCombatUnit({ owner: 5, key: 'heli', x: 2400 })])).toContain('veil');
    });

    it('High Tide saves for a Breaker after a Petrel joins the fleet', () => {
        const state = game('high_tide', [...factories(),
            createTestHarvester({ owner: 3, key: 'dredger' }),
            createTestHarvester({ owner: 3, key: 'dredger' }),
            createTestBuilding({ key: 'power', owner: 3 }),
            createTestBuilding({ key: 'refinery', owner: 3 }),
            createTestBuilding({ key: 'tech', owner: 3 }),
            createTestBuilding({ key: 'airforce_command', owner: 3 }),
            createTestCombatUnit({ key: 'petrel', owner: 3 })
        ]);
        const player = { ...state.players[3], credits: 1000 };
        const waiting = { ...state, players: { ...state.players, 3: player } };
        expect(production(decide(waiting))).not.toContain('petrel');
        expect(production(decide(state))).toContain('breaker');
    });
});
