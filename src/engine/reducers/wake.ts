import { RULES } from '../../data/schemas/index.js';
import { getSpatialGrid } from '../spatial.js';
import { isTransportedUnit } from '../transport.js';
import { isUnit } from '../type-guards.js';
import type { Entity, EntityId, Projectile, UnitEntity, Vector } from '../types.js';

export const CAREEN_THRESHOLD = 0.1;
export const CAREEN_HEAL = 0.12;
export const BEACON_INTERVAL = 60;
export const BEACON_CHARGE = 0.1;
export const HOMECOMING_CHARGE = 0.3;
export const WAKE_LOCK_TICKS = 90;
const MIN_TRAVEL_TICKS = 120;

function charge(unit: UnitEntity, amount: number): UnitEntity {
    const current = unit.combat.wake ?? 0;
    if (current >= 1 || amount <= 0) return unit;
    const value = current + amount;
    // Ten pulses and 120 capped movement ticks must each fill an empty meter.
    return { ...unit, combat: { ...unit.combat, wake: value >= 1 - 1e-9 ? 1 : value } };
}

function spend(unit: UnitEntity, tick: number, kind: 'volley' | 'careen'): UnitEntity {
    return { ...unit, combat: { ...unit.combat, wake: 0, wakeEvent: { kind, tick } } };
}

/** Pay on launch so a miss or interception still consumes the charge. */
export function launchVolley(unit: UnitEntity, shot: Projectile, tick: number) {
    const rule = RULES.units[unit.key]?.wake;
    if (!rule || unit.combat.wake !== 1 || unit.combat.stance === 'hold_ground' || shot.damage <= 0) {
        return { unit, shot };
    }
    return {
        unit: spend(unit, tick, 'volley'),
        shot: { ...shot, damage: shot.damage * (1 + rule.bonus) }
    };
}

/** Project actual displacement onto propulsion and cap it at the integrated speed. */
export function updateWake(unit: UnitEntity, tick: number, start?: Vector): UnitEntity {
    const rule = RULES.units[unit.key]?.wake;
    if (!rule || unit.dead || isTransportedUnit(unit)) return unit;
    const { wake, stance, wakeEvent } = unit.combat;
    const speed = unit.movement.currentSpeed ?? 0;
    if (speed > 0) {
        if (wakeEvent && tick - wakeEvent.tick < WAKE_LOCK_TICKS) return unit;
        const velocity = unit.movement.lastVel;
        const forward = start && velocity
            ? ((unit.pos.x - start.x) * velocity.x + (unit.pos.y - start.y) * velocity.y) / speed
            : speed;
        return charge(unit, Math.min(1 / MIN_TRAVEL_TICKS, Math.min(speed, forward) / rule.distance));
    }
    if (wake === 1 && stance === 'hold_ground' && unit.hp <= unit.maxHp * (1 - CAREEN_THRESHOLD)) {
        const hp = Math.min(unit.maxHp, unit.hp + Math.round(unit.maxHp * CAREEN_HEAL));
        return spend({ ...unit, hp }, tick, 'careen');
    }
    return unit;
}

export function isBeaconActive(unit: UnitEntity): boolean {
    return !!RULES.units[unit.key]?.beaconRadius && !unit.dead && !isTransportedUnit(unit) &&
        unit.combat.stance === 'hold_ground' && !unit.movement.currentSpeed && !unit.movement.moveTarget;
}

export function markDelivery(unit: UnitEntity, delivered: number, tick: number): UnitEntity {
    const data = RULES.units[unit.key];
    if (!data.deliveryRadius || delivered < (data.capacity ?? Infinity)) return unit;
    return { ...unit, combat: { ...unit.combat, wakeEvent: { kind: 'homecoming', tick } } };
}

/** Tick-local maxima. The grid still holds the start positions of every recipient. */
export type WakePulses = Map<EntityId, { owner: number; amount: number }>;

export function collectPulse(pulses: WakePulses, start: UnitEntity, end: UnitEntity, tick: number): void {
    const rule = RULES.units[start.key];
    const event = end.combat.wakeEvent;
    const delivery = event?.kind === 'homecoming' && event.tick === tick;
    const radius = delivery ? rule.deliveryRadius : rule.beaconRadius;
    if (!radius || end.dead || isTransportedUnit(end)) return;
    if (!delivery && (tick % BEACON_INTERVAL || !isBeaconActive(start) || !isBeaconActive(end))) return;

    const amount = delivery ? HOMECOMING_CHARGE : BEACON_CHARGE;
    getSpatialGrid().forEachInRadius(start.pos.x, start.pos.y, radius, other => {
        if (other.owner !== start.owner || other.dead || !isUnit(other) || isTransportedUnit(other) ||
            !RULES.units[other.key]?.wake || other.pos.dist(start.pos) > radius) return;
        if ((pulses.get(other.id)?.amount ?? 0) < amount) pulses.set(other.id, { owner: start.owner, amount });
    });
}

/** Apply only to the tick's private working copy after takeovers. */
export function applyPulses(pulses: WakePulses, next: Record<EntityId, Entity>): void {
    for (const [id, { amount, owner }] of pulses) {
        const unit = next[id];
        if (unit && !unit.dead && unit.owner === owner && isUnit(unit) && !isTransportedUnit(unit)) {
            next[id] = charge(unit, amount);
        }
    }
}
