import { RULES } from '../../../../data/schemas/index.js';
import { type Action, Vector } from '../../../types.js';
import { createEntityCache, getBuildingsForOwner, getUnitsForOwner } from '../../../perf.js';
import { isHiddenByFog } from '../../../picking.js';
import { isBuilding, isCombatUnit, isHarvester, isUnit } from '../../../type-guards.js';
import { type AIImplementation, type AIImplementationContext } from '../../contracts.js';
import { getEnemiesOfMemo } from '../../tick_memo.js';
import { getDifficultyModifiers } from '../../utils.js';
import { commandArmy } from './combat.js';
import { runEconomy } from './economy.js';
import { type Orders, type Situation, nearest } from './state.js';

const INFILTRATORS = new Set(['engineer', 'hijacker', 'demo_truck']);

function assess({ state, playerId, difficulty, entityCache }: AIImplementationContext): Situation | undefined {
    const player = state.players[playerId];
    const cache = entityCache ?? createEntityCache(state.entities);
    const buildings = getBuildingsForOwner(cache, playerId).filter(isBuilding);
    if (!player?.isAi || !buildings.length) return undefined;
    const units = getUnitsForOwner(cache, playerId);
    const modifiers = getDifficultyModifiers(difficulty);
    const home = (buildings.find(b => b.key === 'conyard') ?? buildings[0]).pos;
    const enemies = getEnemiesOfMemo(cache, playerId, state).filter(e => !isHiddenByFog(state, e, playerId));
    const enemyBuildings = enemies.filter(isBuilding);
    const armed = enemies.filter(e => {
        if (isHarvester(e)) return false;
        const data = isUnit(e) ? RULES.units[e.key] : isBuilding(e) ? RULES.buildings[e.key] : undefined;
        return (data?.damage ?? 0) > 0;
    });
    const radius = 420 * modifiers.threatDetectionMultiplier;
    const intruders = enemies.filter(e => isUnit(e) && !isHarvester(e) &&
        (armed.includes(e) || INFILTRATORS.has(e.key)) && buildings.some(b => e.pos.dist(b.pos) < radius));
    const troops = units.filter(isCombatUnit).filter(u => (RULES.units[u.key]?.damage ?? 0) > 0);
    const { width, height } = state.config;
    return {
        state, player, cache, buildings, enemies, enemyBuildings, armed, intruders, troops, home,
        difficulty: modifiers,
        collectors: units.filter(isHarvester),
        engineers: units.filter(isCombatUnit).filter(u => u.key === 'engineer'),
        front: nearest(home, enemyBuildings)?.pos ?? new Vector(width - home.x, height - home.y)
    };
}

const plans = new Map<number, Orders>();

export function computeCoupDeMainAiActions(context: AIImplementationContext): Action[] {
    const { state: { tick }, playerId, difficulty } = context;
    const interval = difficulty === 'easy' ? 45 : difficulty === 'medium' ? 24 : 6;
    let orders = plans.get(playerId);
    if (orders && tick > orders.lastTick && tick - orders.lastTick < interval) return [];
    if (!orders || tick <= orders.lastTick) {
        orders = { lastTick: tick, committed: false, regroup: false };
        plans.set(playerId, orders);
    }
    orders.lastTick = tick;
    const situation = assess(context);
    if (!situation) return [];
    const actions = runEconomy(situation);
    if (difficulty !== 'dummy') commandArmy(situation, orders, actions);
    return actions;
}

export const CoupDeMainAIImplementation: AIImplementation = {
    id: 'coup_de_main',
    name: 'Coup de Main',
    description: 'Forward barracks, escorted engineers and constant pressure before the enemy can arm.',
    computeActions: computeCoupDeMainAiActions,
    reset(playerId) {
        if (playerId === undefined) plans.clear();
        else plans.delete(playerId);
    }
};
