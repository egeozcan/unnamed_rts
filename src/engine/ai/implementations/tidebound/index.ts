import { type Action } from '../../../types.js';
import { createEntityCache, getBuildingsForOwner, getUnitsForOwner } from '../../../perf.js';
import { isHiddenByFog } from '../../../picking.js';
import { isBuilding, isCombatUnit, isHarvester, isUnit } from '../../../type-guards.js';
import { type AIImplementation, type AIImplementationContext } from '../../contracts.js';
import { getEnemiesOfMemo } from '../../tick_memo.js';
import { getDifficultyModifiers } from '../../utils.js';
import { type Commander, type Fleet, type Orders, chooseOpening } from './state.js';
import { runEconomy } from './economy.js';
import { commandFleet } from './combat.js';

function plan(context: AIImplementationContext, commander: Commander, orders: Orders): Action[] {
    const { state, playerId, difficulty } = context;
    const player = state.players[playerId];
    if (!player?.isAi || player.factionId !== 'tidebound') return [];
    const cache = context.entityCache ?? createEntityCache(state.entities);
    const buildings = getBuildingsForOwner(cache, playerId).filter(isBuilding);
    if (!buildings.length) return [];
    const home = (buildings.find(b => b.key === 'conyard') ?? buildings[0]).pos;
    const units = getUnitsForOwner(cache, playerId);
    const collectors = units.filter(isHarvester);
    const troops = units.filter(isCombatUnit);
    const modifiers = getDifficultyModifiers(difficulty);
    const enemies = getEnemiesOfMemo(cache, playerId, state).filter(e => !isHiddenByFog(state, e, playerId));
    const radius = 420 * modifiers.threatDetectionMultiplier;
    const threats = enemies.filter(e => isUnit(e) && !isHarvester(e) && (
        e.pos.dist(home) < radius + 180 ||
        buildings.some(b => e.pos.dist(b.pos) < radius) ||
        collectors.some(c => e.pos.dist(c.pos) < radius * 0.6 && c.pos.dist(home) < 800)
    ));
    const opening = chooseOpening(commander, buildings, enemies, home);
    const fleet: Fleet = { opening, commander, state, player, difficulty: modifiers, cache,
        buildings, collectors, troops, enemies, threats, home };

    const actions = runEconomy(fleet);
    if (difficulty !== 'dummy') commandFleet(fleet, orders, actions);
    return actions;
}

function commanderAI(id: Commander, name: string, description: string): AIImplementation {
    const plans = new Map<number, Orders>();
    return {
        id, name, description, factionId: 'tidebound',
        computeActions(context) {
            const { state: { tick }, playerId, difficulty } = context;
            const interval = difficulty === 'easy' ? 45 : difficulty === 'medium' ? 24 : 12;
            let orders = plans.get(playerId);
            if (orders && tick > orders.lastTick && tick - orders.lastTick < interval) return [];
            if (!orders || tick <= orders.lastTick) {
                orders = { lastTick: tick, pushing: false };
                plans.set(playerId, orders);
            }
            orders.lastTick = tick;
            return plan(context, id, orders);
        },
        reset(playerId) {
            if (playerId === undefined) plans.clear();
            else plans.delete(playerId);
        }
    };
}

export const crosswind = commanderAI('crosswind', 'Crosswind',
    'Sends fast crews ahead of a flanking raid on ore collectors.');
export const anchorage = commanderAI('anchorage', 'Anchorage',
    'Holds a Tuner line and advances with screened Chime mortars.');
export const highTide = commanderAI('high_tide', 'High Tide',
    'Rushes technology for Breakers and Petrel strikes before a second refinery.');
