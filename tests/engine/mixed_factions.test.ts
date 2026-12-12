import { describe, expect, it, vi } from 'vitest';
import { saveRematchConfig, takeRematchConfig } from '../../src/game-utils';
import { getAIImplementationOptions, registerAIImplementation } from '../../src/engine/ai/registry';
import { computeAiActionsForPlayer, resolveAIImplementationId } from '../../src/engine/ai/controller';
import { createGameState } from '../../src/scripts/sim_runner';
import { createEntity, update } from '../../src/engine/reducer';
import type { FactionId } from '../../src/engine/types';

vi.mock('../../src/data/schemas/index', async importOriginal => {
    const schemas = await importOriginal<typeof import('../../src/data/schemas/index')>();
    const rules = structuredClone(schemas.RULES);
    rules.units.barge = { ...rules.units.harvester, hp: 300 };
    rules.meta.factions.port = {
        name: 'Port', description: 'Mobile trade', collector: 'barge', units: ['barge'],
        buildings: ['power', 'refinery', 'barracks', 'factory']
    };
    return { ...schemas, RULES: schemas.RulesSchema.parse(rules) };
});

describe('adding a faction without changing existing implementations', () => {
    it('round-trips mixed slots, falls back within faction and enforces disjoint production', () => {
        const factionId = 'port' as FactionId;
        registerAIImplementation({
            id: 'skipper', name: 'Skipper', factionId,
            computeActions: ({ playerId }) => [
                { type: 'START_BUILD', payload: { category: 'vehicle', key: 'barge', playerId } }
            ]
        });
        expect(getAIImplementationOptions(factionId).map(o => o.id)).toEqual(['skipper']);
        let saved = '';
        const players = [
            { slot: 0, type: 'human' as const, color: 'blue', factionId: 'default' as const },
            { slot: 1, type: 'hard' as const, color: 'red', factionId, aiImplementationId: 'skipper' }
        ];
        saveRematchConfig({ setItem: (_, value) => saved = value }, {
            players, mapSize: 'small', resourceDensity: 'medium', rockDensity: 'medium'
        });
        const config = takeRematchConfig({ getItem: () => saved, removeItem: () => saved = '' })!;
        expect(config.players).toEqual(players);
        const state = createGameState('classic', config.players[1].aiImplementationId!, 'hard', 'small', 'medium', 'medium');
        expect(state.entities.harv_p0.key).toBe('harvester');
        expect(state.entities.harv_p1).toMatchObject({ key: 'barge', hp: 300 });
        const test = {
            ...state, players: { ...state.players, 1: { ...state.players[1], aiImplementationId: 'classic' } },
            entities: {
                ...state.entities,
                factory: createEntity(600, 500, 1, 'BUILDING', 'factory', state, 'factory'),
                refinery: createEntity(750, 500, 1, 'BUILDING', 'refinery', state, 'refinery')
            }
        };
        expect(resolveAIImplementationId(test, 1)).toBe('skipper');
        expect(update(test, { type: 'START_BUILD', payload: { playerId: 1, key: 'harvester', category: 'vehicle' } })).toBe(test);
        expect(update(test, computeAiActionsForPlayer(test, 1)[0]).players[1].queues.vehicle.current).toBe('barge');
    });
});
