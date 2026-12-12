import { type BuildingEntity, type BuildingKey, type CombatUnit, type Entity, type GameState, type HarvesterUnit,
    type PlayerState, type Vector } from '../../../types.js';
import { type EntityCache } from '../../../perf.js';
import { type DifficultyModifiers } from '../../utils.js';

export type Commander = 'crosswind' | 'anchorage' | 'high_tide';

interface Opening {
    opening: BuildingKey[];
    collectors: number;
    attackGroup: number;
    screenLimit: (hulls: number) => number;
}

export const plans: Record<Commander, Opening> = {
    crosswind: {
        opening: ['power', 'refinery', 'barracks', 'factory', 'factory', 'turret', 'tech'],
        collectors: 2, attackGroup: 15, screenLimit: hulls => 2 + Math.floor(hulls / 3)
    },
    anchorage: {
        opening: ['power', 'refinery', 'barracks', 'turret', 'pillbox', 'factory', 'tech', 'turret', 'refinery', 'sam_site'],
        collectors: 2, attackGroup: 13, screenLimit: hulls => 3 + Math.floor(hulls / 2)
    },
    high_tide: {
        opening: ['power', 'refinery', 'refinery', 'barracks', 'airforce_command', 'factory', 'tech', 'sam_site', 'turret'],
        collectors: 3, attackGroup: 13, screenLimit: hulls => 2 + Math.floor(hulls / 3)
    }
};

export interface Fleet {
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
