import { RULES } from '../../../../data/schemas/index.js';
import { type Action, type BuildingKey, type PlayerState, type UnitKey } from '../../../types.js';
import { calculatePower, canBuild, getRuleData } from '../../../reducers/helpers.js';
import { analyzeEnemyComposition, type EnemyComposition } from '../../counters.js';
import { handleBuildingPlacement } from '../../action_economy.js';
import { buildingRefund } from '../../../reducers/buildings.js';
import { plans, type Fleet } from './state.js';

type Lane = keyof PlayerState['queues'];

function nextBuilding(fleet: Fleet, enemy: EnemyComposition): BuildingKey | undefined {
    const { buildings, player, cache, commander, threats } = fleet;
    const power = calculatePower(player.id, cache);
    if (power.out < power.in) return 'power';

    // Replaying the opening against surviving counts also replaces lost structures.
    const counts = new Map<string, number>();
    for (const b of buildings) counts.set(b.key, (counts.get(b.key) ?? 0) + 1);
    const order = [...plans[commander].opening];
    if (enemy.airCount >= 2) order.splice(5, 0, 'sam_site');
    // Interrupt even a multi-refinery opening with the prerequisites in order.
    // Avoid duplicating an existing defensive job when we resume the opening.
    if (threats.length && counts.has('refinery') && !counts.has('factory')) {
        const urgent: BuildingKey[] = ['power', 'barracks'];
        if (threats.length >= 3) urgent.push('pillbox');
        for (const key of urgent) {
            const index = order.indexOf(key);
            if (index >= 0) order.splice(index, 1);
        }
        order.unshift(...urgent);
    }
    if (player.credits > 3600) order.push('factory', 'barracks', 'refinery');
    if (player.credits > 4500) order.push('turret', 'factory', 'barracks');
    for (const key of order) {
        const n = counts.get(key) ?? 0;
        if (n > 0) counts.set(key, n - 1);
        else if (power.in + (RULES.buildings[key].drain ?? 0) > power.out) return 'power';
        else return key;
    }
}

function chooseTroops(fleet: Fleet, enemy: EnemyComposition) {
    const { troops, commander, buildings } = fleet;
    const count = (key: UnitKey) => troops.filter(u => u.key === key).length;
    const tech = buildings.some(b => b.key === 'tech');
    const armor = enemy.armorShares.medium + enemy.armorShares.heavy;
    const massed = enemy.armorShares.infantry + enemy.armorShares.light > 0.55;
    const siege = enemy.defenseCount >= 2;
    const anchor = commander === 'anchorage';
    const rush = commander === 'crosswind';

    // Replace losses in the most underrepresented role. Cost-weighted enemy
    // shares let several light crews and one heavy vehicle call for different counters.
    function mix(weights: Partial<Record<UnitKey, number>>): UnitKey {
        let best: UnitKey = 'skipper';
        let score = -1;
        for (const [key, weight] of Object.entries(weights)) {
            const priority = weight / (count(key as UnitKey) + 1);
            if (priority > score) {
                best = key as UnitKey;
                score = priority;
            }
        }
        return best;
    }

    const beacon = anchor && troops.length >= 2 && count('tuner') < (troops.length >= 14 ? 2 : 1);
    const infantry = beacon ? 'tuner' : mix({
        skipper: rush ? 4 : 2,
        needle: armor >= 0.35 || enemy.airCount ? 7 : rush ? 3 : 4,
        censer: massed ? 5 : 2,
        lancer: tech ? (anchor ? 4 : 3) : 0
    });
    const vehicle = count('veil') < Math.ceil(enemy.airCount / 3) ? 'veil' : mix({
        skipjack: rush ? 6 : 1,
        manta: rush ? 3 : 4,
        chime: tech ? (anchor ? 7 : siege || massed ? 4 : 1) : 0,
        breaker: tech ? (commander === 'high_tide' ? 6 : armor >= 0.35 ? 4 : 2) : 0
    });
    const investInAir = commander === 'high_tide' && count('petrel') < (armor > 0.35 ? 6 : 3);
    const firstVehicle = (anchor && vehicle === 'chime' && !count('chime')) ||
        (commander === 'high_tide' && vehicle === 'breaker' && count('petrel') > count('breaker'));
    return { infantry, vehicle, investInAir, firstVehicle };
}

// No deliveries are possible until the missing dock or collector is replaced.
// Cancel competing spend and sell surplus structures only if the refund can save the economy.
function restoreIncome(fleet: Fleet, key: 'refinery' | 'dredger' | 'power'): Action[] | undefined {
    const { player, buildings } = fleet;
    const playerId = player.id;
    const actions: Action[] = [];
    for (const b of buildings) {
        if (b.building.isRepairing) actions.push({ type: 'STOP_REPAIR', payload: { buildingId: b.id, playerId } });
    }
    let funds = player.credits;
    const cost = getRuleData(key)!.cost;
    for (const category of Object.keys(player.queues) as Lane[]) {
        const q = player.queues[category];
        funds += q.invested;
        if (q.current && q.current !== key) actions.push({ type: 'CANCEL_BUILD', payload: { category, playerId } });
    }
    if (funds + 1e-8 < cost) {
        const required = new Set(getRuleData(key)!.prerequisites);
        // Keep the least valuable copy of each prerequisite. A damaged dock
        // still works, while selling it might leave the recovery underfunded.
        const byRefund = [...buildings].sort((a, b) => buildingRefund(a) - buildingRefund(b));
        const surplus = byRefund.filter(b => b.key !== 'conyard' && !required.delete(b.key) && buildingRefund(b) > 0);
        surplus.reverse();
        for (const b of surplus) {
            funds += buildingRefund(b);
            actions.push({ type: 'SELL_BUILDING', payload: { buildingId: b.id, playerId } });
            if (funds >= cost) break;
        }
    }
    if (funds + 1e-8 < cost) return undefined;
    const category = key === 'dredger' ? 'vehicle' : 'building';
    if (player.queues[category].current !== key) actions.push({ type: 'START_BUILD', payload: { category, key, playerId } });
    return actions;
}

export function runEconomy(fleet: Fleet): Action[] {
    const { state, player, buildings, collectors, cache, commander, threats } = fleet;
    const playerId = player.id;
    if (player.readyToPlace) return handleBuildingPlacement(state, playerId, buildings, player);

    const refineries = buildings.filter(b => b.key === 'refinery').length;
    const allowed = (key: string, category: Lane) => canBuild(key, category, playerId, cache, player.factionId);
    // Keep the first refinery affordable even if the opening is interrupted.
    const lostIncome = !refineries || !collectors.length;
    if (lostIncome) {
        if (refineries && allowed('dredger', 'vehicle')) {
            const direct = restoreIncome(fleet, 'dredger');
            if (direct) return direct; // Includes an already funded Dredger in production.
        }
        // A new dock includes its collector and can be funded by selling
        // the factory and old dock if producing the vehicle was unaffordable.
        const structure = buildings.some(b => b.key === 'power') ? 'refinery' : 'power';
        if (allowed(structure, 'building')) return restoreIncome(fleet, structure) ?? [];
    }

    const actions: Action[] = [];
    const enemy = analyzeEnemyComposition(fleet.enemies);
    const plan = chooseTroops(fleet, enemy);
    // Costs are billed over time. Subtract unfinished jobs before opening another
    // lane, with a small allowance for the next delivery when the docks are live.
    let budget = player.credits + (lostIncome ? 0 : RULES.units.dredger.capacity!);
    for (const q of Object.values(player.queues)) {
        if (q.current) budget -= (getRuleData(q.current)?.cost ?? 0) - q.invested;
    }
    function start(category: Lane, key: string, saveFor = false) {
        if (player.queues[category].current || !allowed(key, category)) return;
        const cost = getRuleData(key)!.cost;
        if (budget >= cost) {
            actions.push({ type: 'START_BUILD', payload: { category, key, playerId } });
            budget -= cost;
        } else if (saveFor) {
            // Avoid spending every new delivery on cheap crews when a more
            // expensive hull or structure is holding up the next attack.
            budget = 0;
        }
    }

    const building = nextBuilding(fleet, enemy);
    if (building && (!threats.length || !refineries || player.credits > 3000 || building === 'power' ||
        building === 'barracks' || building === 'pillbox' || building === 'sam_site')) {
        start('building', building, building === 'airforce_command' || building === 'factory' || building === 'barracks');
    }
    // Keep the dock clear and invest surplus in escorts before scaling up.
    const desired = plans[commander].collectors;
    const expand = collectors.length < Math.min(desired, refineries + 1) && !threats.length;
    // Keep crews proportional to their escorts. Preserve credits for the
    // opening's signature hulls instead of filling every lane with infantry.
    const crew = fleet.troops.filter(u => RULES.units[u.key].type === 'infantry').length;
    const hulls = fleet.troops.length - crew;
    const screenLimit = plans[commander].screenLimit(hulls);
    const screenFirst = threats.length > 0 && crew < screenLimit + threats.length;
    if (screenFirst) start('infantry', plan.infantry);
    if (expand) start('vehicle', 'dredger', true);
    else if (plan.firstVehicle) start('vehicle', plan.vehicle, !threats.length);
    if (plan.investInAir) start('air', 'petrel', !threats.length && !enemy.airCount);
    if (!expand && !plan.firstVehicle) start('vehicle', plan.vehicle);
    if (!screenFirst && crew < screenLimit) start('infantry', plan.infantry);

    if (budget > 150 && player.credits > 0) {
        for (const b of buildings) {
            if (b.hp < b.maxHp * 0.95 && !b.building.isRepairing) {
                actions.push({ type: 'START_REPAIR', payload: { playerId, buildingId: b.id } });
            }
        }
    }
    return actions;
}
