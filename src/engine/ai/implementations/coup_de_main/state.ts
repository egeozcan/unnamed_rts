import { type BuildingEntity, type CombatUnit, type Entity, type GameState, type HarvesterUnit,
    type PlayerState, type Vector } from '../../../types.js';
import { type EntityCache } from '../../../perf.js';
import { type DifficultyModifiers } from '../../utils.js';

/** Everything the planners need about this tick. Enemy lists only hold what the player may see. */
export interface Situation {
    state: GameState;
    player: PlayerState;
    difficulty: DifficultyModifiers;
    cache: EntityCache;
    buildings: BuildingEntity[];
    collectors: HarvesterUnit[];
    engineers: CombatUnit[];
    /** Armed units, excluding collectors. */
    troops: CombatUnit[];
    enemies: Entity[];
    enemyBuildings: BuildingEntity[];
    /** Enemy units and defenses that can shoot, excluding collectors. */
    armed: Entity[];
    /** Armed enemies or infiltrators close to our structures. */
    intruders: Entity[];
    home: Vector;
    /** Nearest enemy structure, or the mirrored start position before we have seen one. */
    front: Vector;
}

/** By this tick the opening strike has either broken the enemy or been repelled. */
export const STRIKE_OVER = 4200;

/** Orders that have to outlive a single decision. */
export interface Orders {
    lastTick: number;
    committed: boolean;
    /** The opening strike was repelled, so fight close to our own factories. */
    regroup: boolean;
}

export function nearest<T extends Entity>(from: Vector, candidates: readonly T[]): T | undefined {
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
