import { RULES } from '../../../../data/schemas/index.js';
import { type Action, type AttackStance, type CombatUnit, type Entity, Vector } from '../../../types.js';
import { isBuilding, isHarvester, isUnit } from '../../../type-guards.js';
import { type Fleet, type Orders, nearest } from './state.js';

function setStance(actions: Action[], group: CombatUnit[], stance: AttackStance) {
    const unitIds = group.filter(u => (u.combat.stance ?? 'aggressive') !== stance).map(u => u.id);
    if (unitIds.length) actions.push({ type: 'SET_STANCE', payload: { unitIds, stance } });
}

function halt(actions: Action[], group: CombatUnit[]) {
    const unitIds = group.filter(u => u.movement.moveTarget || u.combat.attackMoveTarget).map(u => u.id);
    if (unitIds.length) actions.push({ type: 'COMMAND_STOP', payload: { unitIds } });
}

// Preserve current paths, firing and stable formation slots until the objective changes.
function advance(actions: Action[], group: CombatUnit[], goal: Vector, disengage = false) {
    const moving = group.filter(u => {
        if (u.combat.targetId && !disengage) return false;
        const dest = u.combat.attackMoveTarget ?? u.movement.finalDest ?? u.movement.moveTarget;
        return u.pos.dist(goal) > 65 && (!dest || dest.dist(goal) > 95 || (disengage && !!u.combat.attackMoveTarget));
    });
    if (!moving.length) return;
    if (disengage) halt(actions, moving);
    const unitIds = moving.map(u => u.id);
    actions.push({ type: disengage ? 'COMMAND_MOVE' : 'COMMAND_ATTACK_MOVE', payload: { unitIds, x: goal.x, y: goal.y } });
}

function focus(actions: Action[], group: CombatUnit[], target: Entity) {
    const air = isUnit(target) && RULES.units[target.key].fly;
    const unitIds = group.filter(u => {
        const aiming = RULES.weaponTargeting?.[RULES.units[u.key].weaponType ?? 'bullet'];
        return u.combat.targetId !== target.id && (air ? aiming?.canTargetAir : aiming?.canTargetGround !== false);
    }).map(u => u.id);
    if (unitIds.length) actions.push({ type: 'COMMAND_ATTACK', payload: { unitIds, targetId: target.id } });
}

function onMap(fleet: Fleet, pos: Vector) {
    const { width, height } = fleet.state.config;
    return new Vector(Math.max(85, Math.min(pos.x, width - 85)), Math.max(85, Math.min(pos.y, height - 85)));
}

// Split a fast wing from the main assault. Approach off-axis, pick a single
// exposed collector, then break contact and recharge before the next sortie.
function raid(fleet: Fleet, orders: Orders, force: CombatUnit[], rally: Vector, actions: Action[]): CombatUnit[] {
    const { home, enemies, state: { tick } } = fleet;
    const targets = enemies.filter(isHarvester);
    const fast = force.filter(u => u.key === 'skipjack');
    let wing = fast.filter(u => orders.raid?.members.has(u.id));
    if (!wing.length) {
        orders.raid = undefined;
        const target = nearest(home, targets);
        if (!target || fast.length < 2) return force;
        wing = fast.slice(0, 4);
        const dir = target.pos.sub(home).norm();
        const flank = new Vector(-dir.y, dir.x).scale(390);
        orders.raid = {
            members: new Set(wing.map(u => u.id)), phase: 'flank', since: tick,
            waypoint: onMap(fleet, target.pos.sub(dir.scale(400)).add(flank))
        };
    }
    const raid = orders.raid;
    if (!raid) return force;
    const target = nearest(wing[0].pos, targets);
    const elapsed = tick - raid.since;
    if (raid.phase === 'flank' && (elapsed > home.dist(raid.waypoint) / 3 + 120 ||
        wing.some(u => u.pos.dist(raid.waypoint) < 110))) {
        raid.phase = 'strike';
        raid.since = tick;
    } else if (raid.phase === 'strike' && (!target || elapsed > 520 || wing.every(u => u.hp < u.maxHp / 2))) {
        raid.phase = 'regroup';
        raid.since = tick;
    }
    if (raid.phase === 'regroup') {
        advance(actions, wing, rally, true);
        if (wing.every(u => u.pos.dist(rally) < 140) || elapsed > home.dist(raid.waypoint) / 3 + 450) orders.raid = undefined;
    } else if (raid.phase === 'strike' && target) focus(actions, wing, target);
    else advance(actions, wing, raid.waypoint, true);
    return force.filter(u => !raid.members.has(u.id));
}

function supportLine(fleet: Fleet, actions: Action[], group: CombatUnit[], objective: Vector, pushing: boolean) {
    const tuners = group.filter(u => u.key === 'tuner');
    setStance(actions, tuners, 'hold_ground');
    const mortars = group.filter(u => u.key === 'chime');
    const lead = nearest(objective, mortars);
    const direction = objective.sub(fleet.home).norm();
    // Set up just behind the leading gun. A second Tuner maintains the home line.
    for (const [i, tuner] of tuners.entries()) {
        const goal = pushing && lead && i === 0 ? lead.pos.sub(direction.scale(45))
            : fleet.home.add(direction.scale(145));
        if (tuner.pos.dist(goal) < 85) halt(actions, [tuner]);
        else advance(actions, [tuner], onMap(fleet, goal), true);
    }
    const line = group.filter(u => u.key !== 'tuner');
    if (!pushing) {
        advance(actions, line, objective);
        return;
    }
    advance(actions, mortars, objective);
    // Keep the faster screen a short distance ahead until the mortars enter range.
    const screen = line.filter(u => u.key !== 'chime');
    const waypoint = lead && lead.pos.dist(objective) > 500 ? lead.pos.add(direction.scale(230)) : objective;
    advance(actions, screen, onMap(fleet, waypoint));
}

export function commandFleet(fleet: Fleet, orders: Orders, actions: Action[]) {
    const { home, state, troops, threats, enemies, commander, difficulty } = fleet;
    if (!troops.length) {
        orders.pushing = false;
        orders.raid = undefined;
        return;
    }

    const structures = enemies.filter(isBuilding);
    const base = nearest(home, structures.filter(b => b.key === 'refinery' || b.key === 'factory'))
        ?? nearest(home, structures) ?? nearest(home, enemies);
    const goal = base?.pos ?? new Vector(state.config.width - home.x, state.config.height - home.y);
    const direction = goal.sub(home).norm();
    const dock = nearest(home, fleet.buildings.filter(b => b.key === 'refinery'));
    const rally = onMap(fleet, dock && dock.pos.dist(home) < 360
        ? dock.pos.add(direction.scale(100)) : home.add(direction.scale(195)));

    if (!threats.length) orders.threatSince = undefined;
    else orders.threatSince ??= state.tick;
    const defending = orders.threatSince !== undefined && state.tick - orders.threatSince >= difficulty.reactionDelay;
    const threshold = commander === 'crosswind' ? 13 : commander === 'anchorage' ? 15 : 14;
    const ready = commander === 'crosswind' || (commander === 'anchorage'
        ? troops.filter(u => u.key === 'chime').length >= 3
        : troops.some(u => u.key === 'breaker') && troops.some(u => u.key === 'petrel'));
    if (troops.length >= threshold * difficulty.attackGroupSizeMultiplier && (ready || state.tick > 11000)) {
        orders.pushing = true;
    }
    if (troops.length < threshold / 2) orders.pushing = false;
    if (state.tick > 18000 || (!fleet.collectors.length && fleet.player.credits < 100)) orders.pushing = true;

    const careening = new Set(troops.filter(u => difficulty.microEnabled && u.key !== 'tuner' &&
        u.hp <= 0.9 * u.maxHp && (u.combat.wake ?? 0) >= 1 && (commander === 'anchorage' || u.hp < 0.6 * u.maxHp)));
    halt(actions, [...careening]);
    setStance(actions, [...careening], 'hold_ground');
    let line = troops.filter(u => !careening.has(u));
    setStance(actions, line.filter(u => u.key !== 'tuner'), 'aggressive');

    if (defending) {
        orders.raid = undefined;
        const urgent = threats.filter(u => u.key === 'engineer' || u.key === 'demo_truck' || u.key === 'hijacker');
        const intruder = nearest(home, urgent) ?? nearest(home, threats)!;
        const responders = line.filter(u => u.key !== 'tuner').sort((a, b) =>
            a.pos.dist(intruder.pos) - b.pos.dist(intruder.pos)).slice(0, 3 + threats.length * 2);
        if (difficulty.microEnabled && (urgent.length || threats.length <= 2)) focus(actions, responders, intruder);
        else advance(actions, responders, intruder.pos);
        line = line.filter(u => !responders.includes(u));
    }
    if (commander === 'crosswind' && difficulty.microEnabled && !defending) {
        line = raid(fleet, orders, line, rally, actions);
    }
    // Protect a delivery point from counter-raids even while committed.
    if (orders.pushing && !defending && dock && state.tick < 18000) {
        const guard = line.filter(u => u.key === 'needle' || u.key === 'skipper' || u.key === 'censer')
            .sort((a, b) => a.pos.dist(rally) - b.pos.dist(rally))
            .slice(0, Math.min(commander === 'crosswind' ? 2 : 4, Math.floor(line.length / 3)));
        advance(actions, guard, rally);
        line = line.filter(u => !guard.includes(u));
    }
    const objective = orders.pushing ? goal : rally;
    if (commander === 'anchorage') {
        supportLine(fleet, actions, line, objective, orders.pushing);
        return;
    }
    if (commander === 'high_tide' && orders.pushing) {
        const air = line.filter(u => u.key === 'petrel');
        const armor = enemies.filter(e => isUnit(e) && RULES.units[e.key].type === 'vehicle');
        const target = nearest(air[0]?.pos ?? goal, armor);
        if (target) {
            focus(actions, air, target);
            line = line.filter(u => u.key !== 'petrel');
        }
    }
    advance(actions, line, objective);
}
