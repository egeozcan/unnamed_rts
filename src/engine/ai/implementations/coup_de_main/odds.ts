import { RULES } from '../../../../data/schemas/index.js';
import { type Entity, type Vector } from '../../../types.js';
import { getRuleData } from '../../../reducers/helpers.js';

interface Weapon { damage: number; rate: number; type: string; range: number }

function weaponOf(key: string): Weapon | null {
    const data = RULES.units[key] ?? RULES.buildings[key];
    const damage = data?.damage ?? 0;
    if (damage <= 0) return null;
    return { damage, rate: data.rate || 30, type: data.weaponType ?? 'bullet', range: data.range ?? 100 };
}

export function canHit(key: string, target: string): boolean {
    const targeting = RULES.weaponTargeting?.[weaponOf(key)?.type ?? 'bullet'];
    return RULES.units[target]?.fly ? targeting?.canTargetAir === true : targeting?.canTargetGround !== false;
}

/** Damage per tick one `key` deals to one `target`. Overkill on small targets is wasted. */
export function damageRate(key: string, target: string): number {
    const weapon = weaponOf(key);
    if (!weapon || !canHit(key, target)) return 0;
    const modifiers = RULES.damageModifiers as Record<string, Record<string, number>>;
    const victim = getRuleData(target);
    const hit = weapon.damage * (modifiers[weapon.type]?.[victim?.armor ?? 'none'] ?? 1);
    return Math.min(hit, victim?.hp ?? hit) / weapon.rate;
}

/** Average damage per tick of `key` over an enemy group, weighted by its remaining health. */
function rateAgainst(key: string, group: readonly Entity[]): number {
    // A blast also catches the neighbours of its target once infantry bunches up.
    const crowd = Math.min(15, group.filter(e => RULES.units[e.key]?.armor === 'infantry').length) / 15;
    const blast = 1 + crowd * (RULES.units[key]?.splash ?? 0) / 50;
    let health = 0;
    let rate = 0;
    for (const e of group) {
        health += e.hp;
        rate += e.hp * damageRate(key, e.key) * (RULES.units[e.key]?.armor === 'infantry' ? blast : 1);
    }
    return health > 0 ? rate / health : 0;
}

/**
 * Short weapons spend most of a fight walking under fire. Long ones shoot before the lines meet.
 * The curve is fitted to the equal-budget matrix from `npm run balance:sim`, where these
 * estimates name the winner of 97% of the clear ground matchups.
 */
function reach(key: string): number {
    return Math.max(0.1, Math.min(3, ((weaponOf(key)?.range ?? 0) / 200) ** 1.25));
}

function strength(side: readonly Entity[], against: readonly Entity[]): number {
    const rates = new Map<string, number>();
    let damage = 0;
    let health = 0;
    for (const e of side) {
        let rate = rates.get(e.key);
        if (rate === undefined) {
            rate = rateAgainst(e.key, against) * reach(e.key);
            rates.set(e.key, rate);
        }
        damage += rate;
        health += e.hp;
    }
    return damage * health;
}

/**
 * Damage a walker would take crossing `from` to `to`, if every weapon in reach kept firing at it.
 * `cover` returns how many other targets each shooter has to choose from.
 */
export function crossfire(unit: Entity, to: Vector, shooters: readonly Entity[], cover: (shooter: Entity) => number): number {
    const speed = RULES.units[unit.key]?.speed ?? 1;
    const path = to.sub(unit.pos);
    const length = path.mag();
    const dir = path.norm();
    let total = 0;
    for (const e of shooters) {
        const rate = damageRate(e.key, unit.key);
        const range = (weaponOf(e.key)?.range ?? 0) + 20;
        if (rate <= 0) continue;
        const offset = e.pos.sub(unit.pos);
        const along = offset.x * dir.x + offset.y * dir.y;
        const aside = Math.abs(offset.x * dir.y - offset.y * dir.x);
        if (aside >= range) continue;
        const half = Math.sqrt(range * range - aside * aside);
        const exposed = Math.min(length, along + half) - Math.max(0, along - half);
        if (exposed > 0) total += rate * exposed / speed / (1 + cover(e));
    }
    return total;
}

/** Lanchester estimate: above 1 the first group should win a straight fight. */
export function battleOdds(ours: readonly Entity[], theirs: readonly Entity[]): number {
    if (!theirs.length) return Infinity;
    if (!ours.length) return 0;
    const enemy = strength(theirs, ours);
    return enemy > 0 ? strength(ours, theirs) / enemy : Infinity;
}

/**
 * How well a unit's price converts into fighting power against this particular army.
 * `price` is credits when money is tight and queue time when it is not.
 * `crowd` is how much infantry it would walk among, from 0 (alone) to 1 (a dense mob).
 */
export function valueAgainst(key: string, enemies: readonly Entity[], price: number, crowd: number): number {
    const unit = RULES.units[key];
    const dealt = rateAgainst(key, enemies) * reach(key);
    let taken = 0;
    let weight = 0;
    for (const e of enemies) {
        const blast = unit.armor === 'infantry' ? 1 + crowd * (RULES.units[e.key]?.splash ?? 0) / 50 : 1;
        taken += damageRate(e.key, key) * reach(e.key) * blast;
        weight += getRuleData(e.key)?.cost ?? 0;
    }
    const exposure = weight > 0 ? taken / weight : 0;
    return dealt * unit.hp / ((exposure + 1e-5) * price * price);
}
