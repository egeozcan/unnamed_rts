import { type BuildingEntity, type CombatUnit, type Entity, type GameState, type HarvesterUnit,
    type PlayerState, type Vector } from '../../../types.js';
import { type EntityCache } from '../../../perf.js';
import { type DifficultyModifiers } from '../../utils.js';

export type Commander = 'crosswind' | 'anchorage' | 'high_tide';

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
