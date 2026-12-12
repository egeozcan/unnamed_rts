import {
    type EntityId, type Entity, type Projectile, type CombatUnit, type AttackStance, Vector, type GameState
} from '../types';
import { RULES, isUnitData } from '../../data/schemas/index';
import { getRuleData, createProjectile } from './helpers';
import { getSpatialGrid, ownerBit } from '../spatial';
import { moveToward, trackMoveProgress, isMoveHopeless } from './movement';
import { isAlly, isEnemy } from '../teams';
import { isAimedAt } from '../inertia';
import { getTransportCapacity, getTransportPassengers, isGarrisonableTransport, isInfantryUnit, isTransportedUnit } from '../transport';
import type { StuckMover } from '../perf';

// Maximum distance a unit will pursue a target when on defensive stance or attack-move
const DEFENSIVE_PURSUIT_RANGE = 400;

// Units auto-acquire targets this far beyond their weapon range
const ACQUIRE_RANGE_SLACK = 50;

// Auto-picked targets are re-prioritized this often (staggered per unit), and only swapped for one
// scoring this many times higher, so units don't flip between similar targets
const RETARGET_INTERVAL = 20;
const RETARGET_HYSTERESIS = 1.3;

function retargetPhase(id: EntityId): number {
    return id.charCodeAt(id.length - 1) + id.length;
}

/**
 * How much a unit wants to shoot `other` (higher is better, always > 0):
 * - effectiveness: the weapon's damage modifier against the target's armor (counters first)
 * - threat: targets that can hurt this unit outrank harmless ones (harvesters, medics, rigs...)
 * - structures without weapons come last for everyone
 * - targets already within weapon range beat ones it would have to approach, nearer ones win ties
 */
function targetPriority(data: ReturnType<typeof getRuleData>, other: Entity, dist: number): number {
    if (!data || !isUnitData(data)) return 0;
    const modifiers = RULES.damageModifiers as Record<string, Record<string, number>> | undefined;
    const otherData = getRuleData(other.key);
    const effectiveness = Math.max(0.05, modifiers?.[data.weaponType || 'bullet']?.[otherData?.armor || 'none'] ?? 1);

    let threat = 0.6;
    const otherWeapon = otherData?.weaponType;
    if (otherWeapon && otherData && (otherData.damage ?? 0) > 0 && (other.type === 'UNIT' || ('combat' in other && !!other.combat))) {
        const targeting = RULES.weaponTargeting?.[otherWeapon] || { canTargetGround: true, canTargetAir: false };
        const canHitMe = data.fly === true ? targeting.canTargetAir : targeting.canTargetGround;
        const vsMe = modifiers?.[otherWeapon]?.[data.armor || 'none'] ?? 1;
        if (canHitMe && vsMe > 0) threat = 1;
    }
    const kind = other.type === 'BUILDING' && !other.combat ? 0.3 : 1;

    const range = data.range || 100;
    const acquireRange = range + ACQUIRE_RANGE_SLACK;
    const nearness = 1 - 0.25 * Math.min(1, dist / acquireRange);
    const reach = dist <= range + other.radius ? 1 : 0.5;
    return effectiveness * threat * kind * nearness * reach;
}

/**
 * Update combat unit behavior - handles auto-targeting and attacks.
 *
 * Respects attack stances:
 * - aggressive: auto-acquire and pursue indefinitely (default)
 * - defensive: auto-acquire, pursue up to DEFENSIVE_PURSUIT_RANGE, then return home
 * - hold_ground: never move, only attack targets in weapon range
 *
 * Also handles attack-move: move toward destination, engage enemies en route with limited pursuit.
 */
export function updateCombatUnitBehavior(
    combatUnit: CombatUnit,
    allEntities: Record<EntityId, Entity>,
    entityList: Entity[],
    state?: GameState,
    stuckMoversByOwner?: ReadonlyMap<number, readonly StuckMover[]>
): { entity: CombatUnit, projectile?: Projectile | null } {

    let nextEntity: CombatUnit = { ...combatUnit };
    let projectile: Projectile | null = null;

    if (nextEntity.movement.transportId) {
        return {
            entity: {
                ...nextEntity,
                combat: { ...nextEntity.combat, targetId: null, attackMoveTarget: null, stanceHomePos: null },
                movement: {
                    ...nextEntity.movement,
                    vel: new Vector(0, 0),
                    moveTarget: null,
                    path: null,
                    pathIdx: 0,
                    finalDest: null
                }
            },
            projectile: null
        };
    }

    const data = getRuleData(nextEntity.key);
    if (!data || !isUnitData(data)) {
        return { entity: nextEntity, projectile: null };
    }

    const spatialGrid = getSpatialGrid();
    const isEngineer = !!(data.canCaptureEnemyBuildings || data.canRepairFriendlyBuildings);
    const isHijacker = !!data.canHijackVehicles;
    const stance: AttackStance = nextEntity.combat.stance || 'aggressive';
    const range = data.range || 100;

    // Check if we're in attack-move mode
    const isAttackMove = !!nextEntity.combat.attackMoveTarget;
    // A regular move must remain a retreat or fly-by. Do not assign a pursuit
    // target. Attack-move deliberately stops to fight and resumes after combat.
    const fireOnMove = data.canAttackWhileMoving && nextEntity.movement.moveTarget && !isAttackMove;

    // Auto-acquire target based on stance
    if (!fireOnMove && !nextEntity.combat.targetId && (data.damage || isEngineer || isHijacker)) {
        const shouldAutoAcquire = shouldAutoAcquireTarget(nextEntity, stance, isAttackMove);

        if (shouldAutoAcquire) {
            // For hold_ground, only search within weapon range
            const searchRange = stance === 'hold_ground' ? range : undefined;
            const result = findCombatTarget(nextEntity, data, spatialGrid, searchRange, state);

            if (result) {
                // Record home position when first acquiring target (for defensive/attack-move)
                const shouldRecordHome = (stance === 'defensive' || isAttackMove) && !nextEntity.combat.stanceHomePos;
                nextEntity = {
                    ...nextEntity,
                    combat: {
                        ...nextEntity.combat,
                        targetId: result.id,
                        autoTargetId: result.id,
                        stanceHomePos: shouldRecordHome ? nextEntity.pos : nextEntity.combat.stanceHomePos
                    }
                };
            }
        }
    } else if (
        nextEntity.combat.targetId &&
        nextEntity.combat.targetId === nextEntity.combat.autoTargetId &&
        state && (state.tick + retargetPhase(nextEntity.id)) % RETARGET_INTERVAL === 0
    ) {
        // Every so often, swap an auto-picked target for a clearly better one in range
        // (never one the player ordered, which leaves autoTargetId unset)
        const current = allEntities[nextEntity.combat.targetId];
        const searchRange = stance === 'hold_ground' ? range : undefined;
        const best = current && !current.dead ? findCombatTarget(nextEntity, data, spatialGrid, searchRange, state) : null;
        if (best && best.id !== current.id) {
            const currentScore = targetPriority(data, current, nextEntity.pos.dist(current.pos));
            if (best.score > currentScore * RETARGET_HYSTERESIS) {
                nextEntity = {
                    ...nextEntity,
                    combat: { ...nextEntity.combat, targetId: best.id, autoTargetId: best.id }
                };
            }
        }
    }

    // Handle targeting and attacking
    const isHealer = data.damage < 0;
    if (nextEntity.combat.targetId) {
        const target = allEntities[nextEntity.combat.targetId];
        // Clear target if: dead, gone, or healer's target is fully healed
        const shouldClearTarget = !target ||
            target.dead ||
            (target.type === 'UNIT' && isTransportedUnit(target)) ||
            (isHealer && target.hp >= target.maxHp) ||
            (target ? !isTargetStillValidForUnit(nextEntity, target, data, isEngineer, isHijacker, state) : false);
        if (target && !shouldClearTarget) {
            // Check if we should give up pursuit (defensive/attack-move distance limit)
            if (shouldGiveUpPursuit(nextEntity, target, stance, isAttackMove)) {
                nextEntity = clearTargetAndReturnHome(nextEntity, isAttackMove);
            } else {
                const result = handleCombatTarget(nextEntity, target, allEntities, data, entityList, isEngineer, isHijacker, stance, state);
                nextEntity = result.entity;
                projectile = result.projectile;
            }
        } else {
            // Target dead, gone, or fully healed - handle return behavior
            nextEntity = clearTargetAndReturnHome(nextEntity, isAttackMove);
        }
    } else if (nextEntity.movement.moveTarget) {
        if (fireOnMove) {
            const found = findCombatTarget(nextEntity, data, spatialGrid, range, state);
            const target = found && allEntities[found.id];
            nextEntity = { ...nextEntity, combat: { ...nextEntity.combat, autoTargetId: target?.id ?? null } };
            if (target && !target.dead) {
                const result = fireIfReady(nextEntity, target, data.rate);
                nextEntity = result.entity;
                projectile = result.projectile;
            }
        }
        // Follow the order even on the tick we fire.
        nextEntity = moveToward(nextEntity, nextEntity.movement.moveTarget!, entityList);
        nextEntity = trackMoveProgress(nextEntity);
        const givenUp = isMoveHopeless(nextEntity);
        if (givenUp || nextEntity.pos.dist(nextEntity.movement.moveTarget!) < 10) {
            // Reached intermediate waypoint - check if we still need to reach finalDest
            const finalDest = nextEntity.movement.finalDest;
            const distToFinal = finalDest ? nextEntity.pos.dist(finalDest) : 0;

            if (finalDest && distToFinal > 15 && !givenUp) {
                // Still far from final destination - continue moving toward it
                // This prevents units from getting stuck when collision pushes them away
                nextEntity = {
                    ...nextEntity,
                    movement: {
                        ...nextEntity.movement,
                        moveTarget: finalDest,
                        path: null,  // Clear path to trigger re-pathing
                        pathIdx: 0
                    }
                };
            } else {
                // Reached final destination - clear all movement state including unstuck
                nextEntity = {
                    ...nextEntity,
                    movement: {
                        ...nextEntity.movement,
                        moveTarget: null,
                        finalDest: null,
                        stuckTimer: 0,
                        unstuckTimer: 0,
                        unstuckDir: null,
                        avgVel: undefined,
                        lastDistToMoveTarget: undefined,
                        bestDistToMoveTarget: undefined,
                        moveTargetNoProgressTicks: undefined
                    },
                    combat: {
                        ...nextEntity.combat,
                        attackMoveTarget: null,  // Clear attack-move destination
                        stanceHomePos: null      // Clear home position
                    }
                };
            }
        }
    } else if (nextEntity.movement.unstuckTimer && nextEntity.movement.unstuckTimer > 0) {
        // Unit is idle but still has stale unstuck state - clear it
        nextEntity = {
            ...nextEntity,
            movement: {
                ...nextEntity.movement,
                stuckTimer: 0,
                unstuckTimer: 0,
                unstuckDir: null,
                avgVel: undefined
            }
        };
    } else {
        // Unit is truly idle - check if we're blocking a moving ally and should scatter
        const scatterResult = checkAndScatterForAlly(nextEntity, spatialGrid, stuckMoversByOwner);
        if (scatterResult) {
            nextEntity = scatterResult;
        }
    }

    if (stance === 'defensive' && nextEntity.combat.stanceHomePos) {
        // Defensive stance: return to home position when idle
        const homePos = nextEntity.combat.stanceHomePos;
        if (nextEntity.pos.dist(homePos) > 20) {
            nextEntity = moveToward(nextEntity, homePos, entityList);
        } else {
            // Close enough to home, clear it
            nextEntity = {
                ...nextEntity,
                combat: { ...nextEntity.combat, stanceHomePos: null }
            };
        }
    }

    return { entity: nextEntity, projectile };
}

/**
 * Determine if unit should auto-acquire a new target based on stance
 */
function shouldAutoAcquireTarget(unit: CombatUnit, stance: AttackStance, isAttackMove: boolean): boolean {
    // Attack-move: always actively looking for targets while moving toward destination
    // Check this FIRST since it overrides normal stance behavior
    if (isAttackMove) {
        return true;
    }

    // Hold ground auto-acquires but never moves, so we look for in-range targets
    if (stance === 'hold_ground') {
        return true;
    }

    // Aggressive and defensive: auto-acquire when idle (no movement target)
    return !unit.movement.moveTarget;
}

/**
 * Check if unit should give up pursuit and return home (defensive/attack-move)
 */
function shouldGiveUpPursuit(unit: CombatUnit, _target: Entity, stance: AttackStance, isAttackMove: boolean): boolean {
    // Aggressive never gives up
    if (stance === 'aggressive' && !isAttackMove) {
        return false;
    }

    // Hold ground doesn't pursue at all (handled elsewhere)
    if (stance === 'hold_ground') {
        return false;
    }

    // Check distance from home position
    const homePos = unit.combat.stanceHomePos;
    if (!homePos) {
        return false;  // No home recorded, don't give up
    }

    const distFromHome = unit.pos.dist(homePos);
    return distFromHome > DEFENSIVE_PURSUIT_RANGE;
}

/**
 * Clear target and set up return behavior
 */
function clearTargetAndReturnHome(unit: CombatUnit, isAttackMove: boolean): CombatUnit {
    // Clear stale movement state when changing targets/destinations
    const clearedMovement = {
        ...unit.movement,
        stuckTimer: 0,
        unstuckTimer: 0,
        unstuckDir: null
    };

    if (isAttackMove && unit.combat.attackMoveTarget) {
        // Resume attack-move toward original destination
        return {
            ...unit,
            movement: { ...clearedMovement, moveTarget: unit.combat.attackMoveTarget, path: null },
            combat: {
                ...unit.combat,
                targetId: null,
                stanceHomePos: null  // Will be set fresh when new target acquired
            }
        };
    } else if (unit.combat.stanceHomePos) {
        // Defensive: return to home position
        return {
            ...unit,
            movement: { ...clearedMovement, moveTarget: unit.combat.stanceHomePos, path: null },
            combat: { ...unit.combat, targetId: null }
        };
    } else {
        // Just clear target and movement state
        return {
            ...unit,
            movement: clearedMovement,
            combat: { ...unit.combat, targetId: null }
        };
    }
}

/** Whether a unit of `radius` at `p` would overlap no building or rock. */
function isClearOfObstacles(p: Vector, radius: number, spatialGrid: ReturnType<typeof getSpatialGrid>): boolean {
    let clear = true;
    spatialGrid.forEachInRadius(p.x, p.y, 150, (e) => {
        if (e.dead || (e.type !== 'BUILDING' && e.type !== 'ROCK')) return;
        if (Math.abs(p.x - e.pos.x) < e.w / 2 + radius && Math.abs(p.y - e.pos.y) < e.h / 2 + radius) {
            clear = false;
            return false;
        }
    });
    return clear;
}

const SCATTER_PREFILTER_DIST_SQ = 46 * 46;

/**
 * Check if this idle unit is blocking a moving ally that is STUCK, and if so, scatter out of the way.
 * Only triggers when the moving ally is actually stuck - not just passing by.
 * Returns the updated unit with a scatter target, or null if no scatter needed.
 */
function checkAndScatterForAlly(
    unit: CombatUnit,
    spatialGrid: ReturnType<typeof getSpatialGrid>,
    stuckMoversByOwner?: ReadonlyMap<number, readonly StuckMover[]>
): CombatUnit | null {
    // Only scatter if truly idle - no movement target, no combat target
    if (unit.movement.moveTarget || unit.combat.targetId) {
        return null;
    }

    // Fast reject: only a stuck same-owner mover within 45px can make us scatter. The per-tick
    // list is a superset of what the spatial query below can find (1px margin for rounding).
    if (stuckMoversByOwner) {
        const movers = stuckMoversByOwner.get(unit.owner);
        if (!movers) return null;
        const ux = unit.pos.x, uy = unit.pos.y;
        let anyClose = false;
        for (const m of movers) {
            const dx = ux - m.x, dy = uy - m.y;
            if (dx * dx + dy * dy <= SCATTER_PREFILTER_DIST_SQ) {
                anyClose = true;
                break;
            }
        }
        if (!anyClose) return null;
    }

    // Find nearby moving allies (visitor form avoids allocating a candidate array per idle unit per tick)
    let scatter: CombatUnit | null = null;
    spatialGrid.forEachInRadius(unit.pos.x, unit.pos.y, 50, (other) => {
        if (other.id === unit.id || other.dead || other.type !== 'UNIT') return;
        if (other.owner !== unit.owner) return; // Only scatter for allies

        // Check if other unit is trying to move and we're in their path
        const otherUnit = other as CombatUnit;
        const otherMoveTarget = otherUnit.movement.moveTarget;

        // Only consider units that have an explicit move target (not combat targets)
        // This prevents scattering for units that are just attacking nearby targets
        if (!otherMoveTarget) return;

        // CRITICAL: Only scatter if the moving unit is actually STUCK
        // This prevents unnecessary scattering when there's room to go around
        const stuckTimer = otherUnit.movement.stuckTimer || 0;
        if (stuckTimer < 15) return; // Not stuck enough to warrant scatter

        // Check if we're blocking their path
        const dirToTarget = otherMoveTarget.sub(otherUnit.pos).norm();
        const toUs = unit.pos.sub(otherUnit.pos);
        const distToUs = toUs.mag();

        if (distToUs > 45) return; // Too far to be blocking

        // Project our position onto their movement line
        const projDist = toUs.x * dirToTarget.x + toUs.y * dirToTarget.y;

        // If we're in front of them (positive projection) and close
        if (projDist > 0 && projDist < 50) {
            // Calculate perpendicular distance to their movement line
            const perpDist = Math.abs(toUs.x * (-dirToTarget.y) + toUs.y * dirToTarget.x);

            // If we're directly in their collision corridor (tight check)
            if (perpDist < unit.radius + otherUnit.radius) {
                // Scatter perpendicular to their movement
                // Use "keep right" convention: move to the right side of their path
                // (or the left side if a building or rock is in the way; stay put if both are)
                const keepRight = new Vector(-dirToTarget.y, dirToTarget.x);
                const scatterDist = 35 + Math.random() * 15; // Random scatter distance
                const scatterTarget = [keepRight, keepRight.scale(-1)]
                    .map(dir => unit.pos.add(dir.scale(scatterDist)))
                    .find(p => isClearOfObstacles(p, unit.radius, spatialGrid));
                if (!scatterTarget) return;

                scatter = {
                    ...unit,
                    movement: {
                        ...unit.movement,
                        moveTarget: scatterTarget,
                        finalDest: null,  // Don't head on to an old order's destination afterwards
                        path: null,
                        pathIdx: 0
                    }
                };
                return false; // first blocking ally wins
            }
        }
    });

    return scatter;
}

function isTargetStillValidForUnit(
    unit: CombatUnit,
    target: Entity,
    data: ReturnType<typeof getRuleData>,
    isEngineer: boolean,
    isHijacker: boolean,
    state?: GameState
): boolean {
    if (!data || !isUnitData(data)) return false;

    const targetData = getRuleData(target.key);
    const targetType = targetData && isUnitData(targetData) ? targetData.type : null;
    const isHealer = data.damage < 0;
    const targetIsEnemy = state ? isEnemy(state, unit.owner, target.owner) : unit.owner !== target.owner;
    const targetIsAlly = state ? isAlly(state, unit.owner, target.owner) : unit.owner === target.owner;

    // Infantry can keep a friendly transport target to enter/garrison.
    if (target.type === 'UNIT' && isGarrisonableTransport(target) && isInfantryUnit(unit) && targetIsAlly) {
        return true;
    }

    if (isHealer) {
        return target.type === 'UNIT' &&
            target.id !== unit.id &&
            targetType === 'infantry' &&
            targetIsAlly &&
            target.hp < target.maxHp;
    }

    if (isEngineer) {
        if (target.type !== 'BUILDING') return false;
        const targetBuildingData = RULES.buildings[target.key];
        const isCapturable = targetBuildingData?.capturable === true;
        if (targetIsEnemy && data.canCaptureEnemyBuildings && isCapturable) return true;
        if (targetIsAlly && data.canRepairFriendlyBuildings && target.hp < target.maxHp) return true;
        return false;
    }

    if (isHijacker) {
        return target.type === 'UNIT' && targetIsEnemy && targetType === 'vehicle';
    }

    return targetIsEnemy;
}

/**
 * Find a combat target using spatial grid search
 * @param maxRange - Optional max range override (used for hold_ground to limit to weapon range)
 */
function findCombatTarget(
    unit: CombatUnit,
    data: ReturnType<typeof getRuleData>,
    spatialGrid: ReturnType<typeof getSpatialGrid>,
    maxRange?: number,
    state?: GameState
): { id: EntityId; score: number } | null {

    if (!data || !isUnitData(data)) return null;

    const isHealer = data.damage < 0;
    const isEngineer = data.canCaptureEnemyBuildings || data.canRepairFriendlyBuildings;
    const isHijacker = data.canHijackVehicles;
    const range = maxRange ?? ((data.range || 100) + (isHealer ? 100 : ACQUIRE_RANGE_SLACK));

    const weaponType = data.weaponType || 'bullet';
    const targeting = RULES.weaponTargeting?.[weaponType] || { canTargetGround: true, canTargetAir: false };

    const generic = !isHealer && !isEngineer && !isHijacker;

    const predicate = (other: Entity) => {
        if (other.dead || other.owner === -1) return false;

        // Cheap relationship check first. For ordinary attackers (the vast majority of
        // candidates are friendly units) this rejects before any rules lookup happens.
        const targetIsEnemy = state ? isEnemy(state, unit.owner, other.owner) : unit.owner !== other.owner;
        if (generic && !targetIsEnemy) return false;

        if (other.type === 'UNIT' && isTransportedUnit(other)) return false;

        // Check weapon targeting capabilities (air vs ground)
        const otherData = getRuleData(other.key);
        const isTargetAir = otherData && isUnitData(otherData) && otherData.fly === true;
        if (isTargetAir && !targeting.canTargetAir) return false;
        if (!isTargetAir && !targeting.canTargetGround) return false;

        const targetIsAlly = state ? isAlly(state, unit.owner, other.owner) : unit.owner === other.owner;

        if (isHealer) {
            // Medics can only heal infantry units
            const targetType = otherData && isUnitData(otherData) ? otherData.type : null;
            return targetIsAlly && other.hp < other.maxHp && other.type === 'UNIT' && other.id !== unit.id && targetType === 'infantry';
        } else if (isEngineer) {
            if (other.type !== 'BUILDING') return false;
            const targetBuildingData = RULES.buildings[other.key];
            const isCapturable = targetBuildingData?.capturable === true;
            if (targetIsEnemy && data.canCaptureEnemyBuildings && isCapturable) return true;
            if (targetIsAlly && other.hp < other.maxHp && data.canRepairFriendlyBuildings) return true;
            return false;
        } else if (isHijacker) {
            // Hijackers can only target enemy vehicles
            if (other.type !== 'UNIT' || targetIsAlly) return false;
            const targetType = otherData && isUnitData(otherData) ? otherData.type : null;
            return targetType === 'vehicle';
        } else {
            return targetIsEnemy;
        }
    };

    const searchRadius = Math.max(range, 200);

    // Ordinary attackers can only ever pick enemies, so grid cells that hold nothing but
    // allied (or neutral) entities are skipped outright instead of testing every unit in them.
    // (Owner ids >= 31 share a mask bit, so pruning is disabled for them to stay exact.)
    let alliedMask = -1;
    if (generic && unit.owner < 31) {
        alliedMask = ownerBit(unit.owner);
        if (state) {
            for (const pidStr in state.players) {
                const pid = Number(pidStr);
                if (!isAlly(state, unit.owner, pid)) continue;
                if (pid >= 31) { alliedMask = -1; break; }
                alliedMask |= ownerBit(pid);
            }
        }
    }
    if (generic) {
        // Ordinary attackers pick the best target in range, not just the nearest
        const best = spatialGrid.findBest(unit.pos.x, unit.pos.y, range, predicate,
            (e, dist) => targetPriority(data, e, dist), alliedMask);
        return best ? { id: best.entity.id, score: best.score } : null;
    }

    const found = spatialGrid.findNearest(unit.pos.x, unit.pos.y, searchRadius, predicate, alliedMask);

    if (found && found.pos.dist(unit.pos) <= range) {
        return { id: found.id, score: 1 };
    }

    return null;
}

/**
 * Handle attacking or interacting with a combat target
 */
function handleCombatTarget(
    unit: CombatUnit,
    target: Entity,
    allEntities: Record<EntityId, Entity>,
    data: ReturnType<typeof getRuleData>,
    entityList: Entity[],
    isEngineer: boolean,
    isHijacker: boolean,
    stance: AttackStance,
    state?: GameState
): { entity: CombatUnit, projectile: Projectile | null } {

    if (!data || !isUnitData(data)) {
        return { entity: unit, projectile: null };
    }

    if (target.type === 'UNIT' && isGarrisonableTransport(target) && isInfantryUnit(unit) && target.owner === unit.owner) {
        const distToTransport = unit.pos.dist(target.pos);
        const entryRange = target.radius + unit.radius + 10;

        if (distToTransport <= entryRange) {
            const passengers = getTransportPassengers(allEntities, target.id);
            const capacity = getTransportCapacity(target);
            const hasRoom = passengers.length < capacity;

            if (hasRoom) {
                return {
                    entity: {
                        ...unit,
                        movement: {
                            ...unit.movement,
                            transportId: target.id,
                            vel: new Vector(0, 0),
                            moveTarget: null,
                            path: null,
                            pathIdx: 0,
                            finalDest: null,
                            stuckTimer: 0,
                            unstuckDir: null,
                            unstuckTimer: 0,
                            avgVel: undefined
                        },
                        combat: {
                            ...unit.combat,
                            targetId: null,
                            attackMoveTarget: null,
                            stanceHomePos: null
                        }
                    },
                    projectile: null
                };
            }

            return {
                entity: {
                    ...unit,
                    combat: { ...unit.combat, targetId: null },
                    movement: { ...unit.movement, moveTarget: null, path: null, pathIdx: 0 }
                },
                projectile: null
            };
        }

        return { entity: moveToward(unit, target.pos, entityList), projectile: null };
    }

    // Check if this unit can actually attack the target type (air vs ground)
    const targetData = getRuleData(target.key);
    const isTargetAir = targetData && isUnitData(targetData) && targetData.fly === true;
    const weaponType = data.weaponType || 'bullet';
    const targeting = RULES.weaponTargeting?.[weaponType] || { canTargetGround: true, canTargetAir: false };

    if (isTargetAir && !targeting.canTargetAir) {
        // Can't attack air targets - clear target and stop chasing
        return {
            entity: {
                ...unit,
                combat: { ...unit.combat, targetId: null },
                movement: { ...unit.movement, moveTarget: null, path: null, pathIdx: 0 }
            },
            projectile: null
        };
    }
    if (!isTargetAir && !targeting.canTargetGround) {
        // Can't attack ground targets - clear target
        return {
            entity: {
                ...unit,
                combat: { ...unit.combat, targetId: null },
                movement: { ...unit.movement, moveTarget: null, path: null, pathIdx: 0 }
            },
            projectile: null
        };
    }

    const dist = unit.pos.dist(target.pos);
    const range = data.range || 100;

    // Units never chase air units across the map: they only step in on aircraft within the
    // auto-acquire distance, and drop anything further. (Dropping everything out of weapon range would
    // freeze the unit: it re-acquires the same aircraft next tick and drops it again without moving.)
    if (isTargetAir && dist > range + ACQUIRE_RANGE_SLACK) {
        return {
            entity: {
                ...unit,
                combat: { ...unit.combat, targetId: null }
                // Don't clear moveTarget - let unit continue to original destination
            },
            projectile: null
        };
    }

    // Hold ground stance: if target is out of range, clear it (don't pursue)
    if (stance === 'hold_ground' && dist > range) {
        return {
            entity: {
                ...unit,
                combat: { ...unit.combat, targetId: null }
            },
            projectile: null
        };
    }

    let nextUnit = unit;

    // Engineer special behavior
    if (isEngineer && target.type === 'BUILDING') {
        // Entry distance based on building bounds (not radius) - allows entry from any direction
        const halfW = target.w / 2;
        const halfH = target.h / 2;
        const dx = Math.abs(unit.pos.x - target.pos.x);
        const dy = Math.abs(unit.pos.y - target.pos.y);
        const entryBuffer = 30; // pixels from building edge
        const canEnter = dx < halfW + entryBuffer && dy < halfH + entryBuffer;
        if (canEnter) {
            nextUnit = {
                ...nextUnit,
                movement: { ...nextUnit.movement, moveTarget: null }
            };

            const targetBuildingData = RULES.buildings[target.key];
            const isCapturable = targetBuildingData?.capturable === true;
            const targetIsEnemy = state ? isEnemy(state, unit.owner, target.owner) : unit.owner !== target.owner;
            const targetIsAlly = state ? isAlly(state, unit.owner, target.owner) : unit.owner === target.owner;
            if (targetIsEnemy && data.canCaptureEnemyBuildings && isCapturable) {
                // Capture enemy building - engineer is consumed
                nextUnit = {
                    ...nextUnit,
                    dead: true,
                    engineer: { ...nextUnit.engineer, captureTargetId: target.id }
                };
            } else if (targetIsAlly && data.canRepairFriendlyBuildings && target.hp < target.maxHp) {
                // Repair friendly building - engineer enters and is consumed, building fully healed
                nextUnit = {
                    ...nextUnit,
                    dead: true,
                    engineer: { ...nextUnit.engineer, repairTargetId: target.id }
                };
            }
            return { entity: nextUnit, projectile: null };
        } else {
            // Move to building
            return { entity: moveToward(unit, target.pos, entityList), projectile: null };
        }
    }

    // Hijacker special behavior - steal enemy vehicles
    if (isHijacker && target.type === 'UNIT') {
        const targetUnitData = getRuleData(target.key);
        const isVehicle = targetUnitData && isUnitData(targetUnitData) && targetUnitData.type === 'vehicle';

        const targetIsEnemy = state ? isEnemy(state, unit.owner, target.owner) : unit.owner !== target.owner;
        if (isVehicle && targetIsEnemy) {
            // Entry distance - need to be very close to vehicle
            const entryRange = 30;
            if (dist <= entryRange + target.radius) {
                // Close enough - hijack the vehicle
                nextUnit = {
                    ...nextUnit,
                    dead: true,
                    movement: { ...nextUnit.movement, moveTarget: null },
                    hijacker: { ...nextUnit.hijacker, hijackTargetId: target.id }
                };
                return { entity: nextUnit, projectile: null };
            } else {
                // Move to vehicle
                return { entity: moveToward(unit, target.pos, entityList), projectile: null };
            }
        }
    }

    // Normal combat behavior
    if (dist <= range) {
        // In range - attack
        // Only stop moving if this unit cannot attack while moving
        const canAttackWhileMoving = data.canAttackWhileMoving === true;
        if (!canAttackWhileMoving) {
            nextUnit = {
                ...nextUnit,
                movement: { ...nextUnit.movement, moveTarget: null }
            };
        }

        return fireIfReady(nextUnit, target, data.rate);
    } else {
        // Move toward target
        nextUnit = moveToward(unit, target.pos, entityList);
    }

    return { entity: nextUnit, projectile: null };
}

function fireIfReady(unit: CombatUnit, target: Entity, rate?: number) {
    if (unit.combat.cooldown > 0 || !isAimedAt(unit, unit.combat.turretAngle, target.pos)) {
        return { entity: unit, projectile: null };
    }
    return {
        entity: { ...unit, combat: { ...unit.combat, cooldown: rate || 30 } },
        projectile: createProjectile(unit, target)
    };
}
