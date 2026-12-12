import { resolveFactionId } from '../factions.js';
import { type Action, type GameState } from '../types.js';
import { type EntityCache } from '../perf.js';
import { getAIFaction, getAIImplementation, getAIImplementationOptions, DEFAULT_AI_IMPLEMENTATION_ID } from './registry.js';

const warnedUnknownImplementationIds = new Set<string>();

export function resolveAIImplementationId(state: GameState, playerId: number): string {
    const player = state.players[playerId];
    if (!player?.isAi) {
        return DEFAULT_AI_IMPLEMENTATION_ID;
    }

    const configuredId = player.aiImplementationId || DEFAULT_AI_IMPLEMENTATION_ID;
    const factionId = resolveFactionId(player.factionId);
    if (getAIImplementation(configuredId) && getAIFaction(configuredId) === factionId) {
        return configuredId;
    }

    const fallback = getAIImplementationOptions(factionId)[0];
    if (!fallback) throw new Error(`No AI registered for faction ${factionId}`);
    if (!warnedUnknownImplementationIds.has(configuredId)) {
        console.warn(`[AI] Unavailable implementation "${configuredId}" for player ${playerId}. Falling back to "${fallback.id}".`);
        warnedUnknownImplementationIds.add(configuredId);
    }

    return fallback.id;
}

export function computeAiActionsForPlayer(state: GameState, playerId: number, sharedCache?: EntityCache): Action[] {
    const player = state.players[playerId];
    if (!player) {
        return [];
    }

    const implementationId = resolveAIImplementationId(state, playerId);
    const implementation = getAIImplementation(implementationId);
    if (!implementation) {
        return [];
    }

    const actions = implementation.computeActions({
        state,
        playerId,
        difficulty: player.difficulty,
        entityCache: sharedCache
    });
    if (!actions.length) return actions;

    // Remembered groups may outlive capture or hijacking. Check the actors against
    // this snapshot, preserving valid orders for the rest of a mixed group.
    const owns = (id: string) => {
        const entity = state.entities[id];
        return entity && !entity.dead && entity.owner === playerId;
    };
    const accepted: Action[] = [];
    for (const action of actions) {
        if (!('payload' in action)) continue;
        // Practice opponents produce and repair a base but issue no offensive orders,
        // even if the chosen personality normally rushes at tick zero.
        if (player.difficulty === 'dummy' &&
            (action.type === 'COMMAND_ATTACK' || action.type === 'COMMAND_ATTACK_MOVE' ||
             action.type === 'COMMAND_MOVE' || action.type === 'SET_RALLY_POINT')) continue;
        const payload = action.payload;
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) continue;
        if ('playerId' in payload && payload.playerId !== playerId) continue;
        if ('buildingId' in payload && !owns(payload.buildingId)) continue;
        if ('unitId' in payload && !owns(payload.unitId)) continue;

        switch (action.type) {
            case 'COMMAND_MOVE':
            case 'COMMAND_ATTACK':
            case 'COMMAND_ATTACK_MOVE':
            case 'COMMAND_UNGARRISON':
            case 'COMMAND_STOP':
            case 'SET_STANCE': {
                const unitIds = action.payload.unitIds.filter(owns);
                if (unitIds.length) accepted.push({ ...action, payload: { ...action.payload, unitIds } } as Action);
                break;
            }
            default:
                accepted.push(action);
        }
    }
    return accepted;
}
