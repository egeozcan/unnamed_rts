import { RULES } from '../../../../data/schemas/index.js';
import { isBuilding, isCombatUnit } from '../../../type-guards.js';
import { type BuildingEntity, type BuildingKey, type CombatUnit, type Entity, type GameState, type HarvesterUnit,
    type PlayerState, type Vector } from '../../../types.js';
import { type EntityCache } from '../../../perf.js';
import { type DifficultyModifiers } from '../../utils.js';

export type Commander = 'crosswind' | 'anchorage' | 'high_tide';

interface Opening {
    buildOrder: BuildingKey[];
    collectors: number;
    attackGroup: number;
    screenLimit: (hulls: number) => number;
}

const plans: Record<Commander, Opening> = {
    crosswind: {
        buildOrder: ['power', 'refinery', 'barracks', 'factory', 'factory', 'turret', 'tech'],
        collectors: 2, attackGroup: 15, screenLimit: hulls => 2 + Math.floor(hulls / 3)
    },
    anchorage: {
        buildOrder: ['power', 'refinery', 'barracks', 'turret', 'pillbox', 'factory', 'tech', 'turret', 'refinery', 'sam_site'],
        collectors: 2, attackGroup: 13, screenLimit: hulls => 3 + Math.floor(hulls / 2)
    },
    high_tide: {
        buildOrder: ['power', 'refinery', 'barracks', 'factory', 'tech', 'airforce_command', 'refinery', 'sam_site', 'turret'],
        collectors: 3, attackGroup: 10, screenLimit: hulls => 1 + Math.floor(hulls / 3)
    }
};

const expandBehindRaid: Opening = {
    buildOrder: ['power', 'refinery', 'barracks', 'factory', 'refinery', 'tech', 'factory', 'turret'],
    collectors: 3, attackGroup: 11, screenLimit: hulls => 2 + Math.floor(hulls / 2)
};

// Finance a second wave when every visible route is guarded, or when
// raiders would spend most of a sortie just reaching a large ore network.
// Stick to the investment once the second dock or factory is in place.
export function chooseOpening(commander: Commander, buildings: BuildingEntity[], enemies: Entity[], home: Vector): Opening {
    if (commander !== 'crosswind') return plans[commander];
    if (buildings.filter(b => b.key === 'refinery').length > 1) return expandBehindRaid;
    if (buildings.filter(b => b.key === 'factory').length !== 1) return plans.crosswind;
    const docks = enemies.filter(isBuilding).filter(b => b.key === 'refinery');
    const target = nearest(home, docks);
    if (!target) return plans.crosswind;
    const routes = docks.filter(b => b.owner === target.owner);
    if (routes.length >= 3 && home.dist(target.pos) > RULES.units.skipjack.speed * 450) return expandBehindRaid;
    const guards = enemies.filter(e => {
        if (e.owner !== target.owner) return false;
        const weapon = isCombatUnit(e) ? RULES.units[e.key]
            : isBuilding(e) && RULES.buildings[e.key].isDefense ? RULES.buildings[e.key] : undefined;
        if (!weapon || (weapon.damage ?? 0) <= 0) return false;
        return RULES.weaponTargeting?.[weapon.weaponType ?? 'bullet']?.canTargetGround !== false;
    });
    const guarded = routes.every(dock => guards.some(g => g.pos.dist(dock.pos) < 510));
    return guarded ? expandBehindRaid : plans.crosswind;
}

export interface Fleet {
    opening: Opening;
    commander: Commander;
    state: GameState;
    player: PlayerState;
    difficulty: DifficultyModifiers;
    cache: EntityCache;
    buildings: BuildingEntity[];
    collectors: HarvesterUnit[];
    troops: CombatUnit[];
    enemies: Entity[];
    threats: Entity[];
    home: Vector;
}

export interface Orders {
    lastTick: number;
    threatSince?: number;
    pushing: boolean;
    raid?: {
        members: Set<string>;
        phase: 'flank' | 'strike' | 'regroup';
        since: number;
        waypoint: Vector;
    };
}

export function nearest<T extends Entity>(from: Vector, candidates: T[]): T | undefined {
    let best: T | undefined;
    let distance = Infinity;
    for (const candidate of candidates) {
        const d = from.dist(candidate.pos);
        if (d < distance) {
            best = candidate;
            distance = d;
        }
    }
    return best;
}
