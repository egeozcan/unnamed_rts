import { describe, expect, it } from 'vitest';
import { RULES, RulesSchema, type Rules } from '../../src/data/schemas';
import { computeAiActionsForPlayer } from '../../src/engine/ai/controller';
import { getAIImplementationOptions, registerAIImplementation } from '../../src/engine/ai/registry';
import { factionIds, getFaction, isRosterItem, resolveFactionId } from '../../src/engine/factions';
import { createEntity } from '../../src/engine/reducers/helpers';
import { createStartingBase } from '../../src/engine/starting-base';
import { createGameState, runGame, withSeededRandom } from '../../src/scripts/sim_runner';

function syntheticRules(): Rules {
    const rules = structuredClone(RULES);
    rules.units.barge = { ...rules.units.harvester, hp: 300 };
    rules.meta.factions.port = {
        name: 'Port', description: 'Mobile trade', collector: 'barge', units: ['barge'],
        buildings: ['power', 'refinery', 'barracks', 'factory']
    };
    return rules;
}

describe('faction catalogue', () => {
    it('supports asymmetric unit and building lists without named slots', () => {
        expect(RulesSchema.safeParse(syntheticRules()).success).toBe(true);
    });

    it.each<[string, (rules: Rules) => void]>([
        ['missing default', r => { delete r.meta.factions.default; }],
        ['description outside roster', r => { r.meta.factions.port.buildingDescriptions = { obelisk: 'Tower' }; }],
        ['unassigned unit', r => { delete r.meta.factions.port; }],
        ['overlap', r => r.meta.factions.port.units.push('rifle')],
        ['duplicate', r => r.meta.factions.port.units.push('barge')],
        ['unknown', r => r.meta.factions.port.units.push('unknown')],
        ['wrong collector', r => { r.meta.factions.port.collector = 'harvester'; }],
        ['hidden structure', r => r.meta.factions.port.buildings.push('conyard')],
        ['inherited building', r => r.meta.factions.port.buildings.push('constructor')],
        ['invalid aircraft producer', r => { r.productionBuildings.air = ['factory']; }],
        ['missing pads', r => { delete r.buildings.airforce_command.landingSlots; }],
        ['extra unknown producer', r => r.productionBuildings.vehicle.push('unknown')],
        ['cycle', r => r.buildings.power.prerequisites.push('refinery')],
        ['missing producer', r => { r.productionBuildings.vehicle = ['nonexistent']; }],
    ])('rejects %s', (_, mutate) => {
        const rules = syntheticRules();
        mutate(rules);
        expect(RulesSchema.safeParse(rules).success).toBe(false);
    });

    it('uses the original roster for old saves and untrusted input', () => {
        for (const id of [null, undefined, {}, 'constructor', '__proto__', 'retired']) {
            expect(resolveFactionId(id)).toBe('default');
            expect(isRosterItem(id, 'rifle', 'infantry')).toBe(true);
        }
        expect(isRosterItem('default', 'constructor', 'building')).toBe(false);
        expect(isRosterItem('default', 'rifle', 'vehicle')).toBe(false);
    });

    it.each(factionIds)('has a compatible AI and identical simulated and live starts for %s', id => {
        const options = getAIImplementationOptions(id);
        expect(options.length).toBeGreaterThan(0);
        const state = createGameState('classic', options[0].id, 'medium', 'small', 'medium', 'medium');
        const player = state.players[1];
        expect(player.factionId).toBe(id);
        const base = createStartingBase(player, [state.entities.cy_p0.pos, state.entities.cy_p1.pos], 1);
        expect(state.entities).toMatchObject(base);
        expect(base.harv_p1).toMatchObject({
            owner: 1, key: getFaction(id).collector, hp: RULES.units[getFaction(id).collector].hp,
            harvester: { cargo: 0 }
        });
    });
});

it('runs arrival deployment through the same TICK action in headless games', () => {
    let deployed = false;
    const id = 'deployment_probe';
    registerAIImplementation({
        id, name: id, computeActions({ state }) {
            if (state.tick === 1) deployed = Object.values(state.entities).some(e => e.key === 'induction_rig_deployed');
            return [];
        }
    });
    withSeededRandom(17, () => {
        const state = createGameState(id, id, 'easy', 'small', 'medium', 'medium');
        const well = Object.values(state.entities).find(e => e.type === 'WELL')!;
        const rig = createEntity(well.pos.x, well.pos.y, 0, 'UNIT', 'induction_rig', state);
        if (rig.type !== 'UNIT') throw new Error('Expected a mobile rig');
        const pending = { ...rig, movement: { ...rig.movement, deployWellId: well.id } };
        runGame({ ...state, entities: { ...state.entities, [rig.id]: pending } }, 2, false, 0, true);
    });
    expect(deployed).toBe(true);
});

it('drops stale actors after ownership changes and keeps legitimate targets and orders', () => {
    const id = 'ownership_probe';
    registerAIImplementation({
        id, name: id, computeActions: () => [
            { type: 'COMMAND_ATTACK', payload: { unitIds: ['harv_p0', 'harv_p1'], targetId: 'cy_p1' } },
            { type: 'DEPLOY_MCV', payload: { unitId: 'harv_p1' } },
            { type: 'SET_RALLY_POINT', payload: { buildingId: 'cy_p1', x: 50, y: 50 } },
            { type: 'SELL_BUILDING', payload: { buildingId: 'cy_p1', playerId: 0 } },
            { type: 'START_BUILD', payload: { key: 'power', category: 'building', playerId: 1 } },
            { type: 'TOGGLE_DEBUG' }
        ]
    });
    const state = createGameState(id, id, 'easy', 'small', 'medium', 'medium');
    const practice = { ...state, players: { ...state.players, 0: { ...state.players[0], difficulty: 'dummy' as const } } };
    expect(computeAiActionsForPlayer(practice, 0)).toEqual([]);
    expect(computeAiActionsForPlayer(state, 0)).toEqual([
        { type: 'COMMAND_ATTACK', payload: { unitIds: ['harv_p0'], targetId: 'cy_p1' } }
    ]);
});
