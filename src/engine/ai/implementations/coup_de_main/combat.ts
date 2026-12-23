import { RULES } from '../../../../data/schemas/index.js';
import { type Action, type CombatUnit, type Entity, Vector } from '../../../types.js';
import { getRuleData } from '../../../reducers/helpers.js';
import { battleOdds, crossfire, damageRate } from './odds.js';
import { STRIKE_OVER, type Orders, type Situation, nearest } from './state.js';

/** Extra walking distance a capture is worth, in world units. */
const CAPTURE_VALUE: Readonly<Record<string, number>> = {
    conyard: 1500, barracks: 700, factory: 600, airforce_command: 300, refinery: 200, tech: 200
};

/** Guards follow a runner, so it stays exposed for longer than the straight line suggests. */
const CHASE = 1.4;

function advance(actions: Action[], group: CombatUnit[], goal: Vector, disengage = false) {
    const moving = group.filter(u => {
        if (u.combat.targetId && !disengage) return false;
        const dest = u.combat.attackMoveTarget ?? u.movement.finalDest ?? u.movement.moveTarget;
        return u.pos.dist(goal) > 70 && (!dest || dest.dist(goal) > 110 || (disengage && !!u.combat.attackMoveTarget));
    });
    if (!moving.length) return;
    actions.push({
        type: disengage ? 'COMMAND_MOVE' : 'COMMAND_ATTACK_MOVE',
        payload: { unitIds: moving.map(u => u.id), x: goal.x, y: goal.y }
    });
}

function centre(group: readonly Entity[]): Vector {
    let x = 0;
    let y = 0;
    for (const e of group) {
        x += e.pos.x;
        y += e.pos.y;
    }
    return new Vector(x / group.length, y / group.length);
}

/** Send each engineer to the best structure it can expect to reach alive. */
function commandEngineers(s: Situation, actions: Action[], muster: Vector) {
    const open = s.enemyBuildings.filter(b => RULES.buildings[b.key].capturable);
    const free = [...s.engineers];
    const cover = (shooter: Entity) => s.troops.filter(u => u.pos.dist(shooter.pos) < 220).length;
    const options = free.flatMap(unit => open.flatMap(target => {
        const damage = crossfire(unit, target.pos, s.armed, cover) * CHASE;
        // Losing the yard ends their construction, so accept a gamble there.
        if (damage > unit.hp * (target.key === 'conyard' ? 1.4 : 0.8)) return [];
        const cost = unit.pos.dist(target.pos) - (CAPTURE_VALUE[target.key] ?? 0) + damage * 4 -
            (unit.combat.targetId === target.id ? 200 : 0);
        return [{ unit, target, cost }];
    })).sort((a, b) => a.cost - b.cost);

    const claimed = new Set<string>();
    for (const { unit, target } of options) {
        if (claimed.has(target.id) || !free.includes(unit)) continue;
        claimed.add(target.id);
        free.splice(free.indexOf(unit), 1);
        if (unit.combat.targetId !== target.id) {
            actions.push({ type: 'COMMAND_ATTACK', payload: { unitIds: [unit.id], targetId: target.id } });
        }
    }
    if (free.length) advance(actions, free, muster, true);
}

/** Concentrate fire on whatever dies soonest for its price, without wasting shots on a doomed target. */
function focusFire(s: Situation, actions: Action[], group: CombatUnit[]) {
    const incoming = new Map<string, number>();
    const orders = new Map<string, string[]>();
    for (const u of group) {
        const { range, rate } = RULES.units[u.key];
        const hit = (e: Entity) => damageRate(u.key, e.key) * (rate || 30);
        const score = (e: Entity) => {
            const left = e.hp - (incoming.get(e.id) ?? 0);
            if (left <= 0) return 0;
            return damageRate(u.key, e.key) * (getRuleData(e.key)?.cost ?? 100) / (left + 40);
        };
        let best: Entity | undefined;
        let bestScore = 0;
        let current: Entity | undefined;
        for (const e of s.armed) {
            if (e.pos.dist(u.pos) > range) continue;
            if (e.id === u.combat.targetId) current = e;
            const value = score(e);
            if (value > bestScore) {
                best = e;
                bestScore = value;
            }
        }
        if (current && bestScore < 1.25 * score(current)) best = current;
        if (!best) continue;
        incoming.set(best.id, (incoming.get(best.id) ?? 0) + hit(best));
        if (best.id !== u.combat.targetId) orders.set(best.id, [...(orders.get(best.id) ?? []), u.id]);
    }
    for (const [targetId, unitIds] of orders) actions.push({ type: 'COMMAND_ATTACK', payload: { unitIds, targetId } });
}

export function commandArmy(s: Situation, orders: Orders, actions: Action[]) {
    const { troops, armed, home, front, enemyBuildings, player, state } = s;
    const field = armed.filter(e => e.type === 'UNIT');
    const outlook = battleOdds(troops, field);
    if (state.tick < STRIKE_OVER || outlook > 1.4) orders.regroup = false;
    else if (outlook < 1) orders.regroup = true;
    const core = s.buildings.filter(b => b.pos.dist(home) < 900);
    const intruders = orders.regroup ? s.intruders.filter(e => core.some(b => b.pos.dist(e.pos) < 420)) : s.intruders;

    // Buildings taken inside the enemy base are worth more as cash than as targets.
    const docks = s.buildings.filter(b => b.key === 'refinery').length;
    for (const b of s.buildings) {
        const foreign = b.pos.dist(front) < 600 && b.pos.dist(home) > 900 && b.key !== 'barracks' && b.key !== 'power';
        if (foreign && (b.key !== 'refinery' || docks > 1) && enemyBuildings.length && player.credits < 4000) {
            actions.push({ type: 'SELL_BUILDING', payload: { buildingId: b.id, playerId: player.id } });
        } else if (orders.regroup && b.key === 'barracks' && !core.includes(b) && field.some(e => e.pos.dist(b.pos) < 600)) {
            // An outpost we cannot hold would feed recruits to the enemy one at a time.
            actions.push({ type: 'SELL_BUILDING', payload: { buildingId: b.id, playerId: player.id } });
        }
    }

    let line = troops;
    if (intruders.length) {
        const target = nearest(home, intruders)!;
        const responders = [...troops].sort((a, b) => a.pos.dist(target.pos) - b.pos.dist(target.pos));
        let count = 0;
        while (count < responders.length && battleOdds(responders.slice(0, count), intruders) < 2) count++;
        const guard = responders.slice(0, count);
        if (s.difficulty.microEnabled) focusFire(s, actions, guard);
        advance(actions, guard, target.pos);
        line = troops.filter(u => !guard.includes(u));
    }

    const goal = nearest(home, enemyBuildings)?.pos ?? front;
    const outward = goal.sub(home).norm();
    const forward = nearest(goal, s.buildings.filter(b => b.key === 'barracks'))?.pos ?? home;
    const muster = orders.regroup ? home.add(outward.scale(300)) : forward.add(outward.scale(150));

    const vanguard = line.filter(u => u.pos.dist(goal) < muster.dist(goal) + 250);
    const lead = vanguard.length ? centre(vanguard) : muster;
    // Their whole army can converge on an attack, while static defenses only matter where we go.
    const opposition = armed.filter(e => e.type === 'UNIT' ? e.pos.dist(home) > 700 || e.pos.dist(lead) < 500
        : e.pos.dist(goal) < 500 || e.pos.dist(lead) < 400);
    const odds = battleOdds(vanguard, opposition);
    // The estimate matters more, and forgives less, once both sides have a real army at stake.
    const stake = vanguard.reduce((sum, u) => sum + RULES.units[u.key].cost, 0);
    const margin = stake > 4000 ? 1.8 : 1.4;
    if (odds > (orders.committed ? 0.7 : margin)) orders.committed = true;
    else orders.committed = false;
    if (state.tick > 30000) orders.committed = true;

    if (orders.committed) {
        if (s.difficulty.microEnabled) focusFire(s, actions, line);
        const contact = nearest(lead, opposition);
        advance(actions, line, contact?.pos ?? goal);
    } else {
        const engaged = line.filter(u => armed.some(e => e.pos.dist(u.pos) < 260));
        advance(actions, line, muster, engaged.length > 0 && lead.dist(muster) > 350);
    }
    commandEngineers(s, actions, orders.committed && vanguard.length ? lead.sub(outward.scale(140)) : muster);
}
