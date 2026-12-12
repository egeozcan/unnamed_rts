/**
 * Air Unit State Machine
 * Handles harrier-type air units that dock at Air-Force Command buildings.
 *
 * States:
 * - docked: Unit is at base, invisible, being reloaded
 * - flying: Unit is moving toward target
 * - attacking: Unit is in range and firing
 * - returning: Unit is heading back to base after firing
 */

import {
    type Entity, type EntityId, type BuildingEntity, type AirUnit, Vector, type Projectile, type GameState
} from '../types';
import { RULES } from '../../data/schemas/index';
import { getRuleData, createProjectile } from './helpers';
import { isAirBase, isAirUnit, updateAirUnit } from '../entity-helpers';
import { moveToward } from './units';
import { isEnemy } from '../teams';

/**
 * Update an air unit's state machine.
 * Called from the game loop for harrier units.
 */
export function updateAirUnitState(
    entity: AirUnit,
    allEntities: Record<EntityId, Entity>,
    entityList: Entity[],
    state?: GameState
): { entity: AirUnit, projectile?: Projectile | null, modifiedEntities?: Record<EntityId, Entity> } {
    const data = getRuleData(entity.key);
    let nextEntity = entity;
    let projectile: Projectile | null = null;

    switch (entity.airUnit.state) {
        case 'docked': {
            // A captured, sold or destroyed base can no longer service these aircraft.
            const home = entity.airUnit.homeBaseId && allEntities[entity.airUnit.homeBaseId];
            if (!home || home.dead || home.owner !== entity.owner || !isAirBase(home)) {
                nextEntity = findNewHomeBase(entity, allEntities);
            } else {
                // Older saves can have a docked fighter missing from the base's slots.
                // Repair the aircraft's own record instead of scanning the map at every base.
                const slot = home.airBase.slots.indexOf(entity.id);
                if (slot < 0) return dockAtBase(entity, home, allEntities);
                if (slot !== entity.airUnit.dockedSlot) nextEntity = updateAirUnit(entity, { dockedSlot: slot });
            }
            break;
        }

        case 'flying':
            // Flying toward target
            if (entity.combat.targetId) {
                const target = allEntities[entity.combat.targetId];
                const targetIsEnemy = target ? (state ? isEnemy(state, entity.owner, target.owner) : target.owner !== entity.owner) : false;
                if (target && !target.dead && targetIsEnemy) {
                    const dist = entity.pos.dist(target.pos);
                    const range = data?.range || 200;

                    if (dist <= range) {
                        // In range, switch to attacking state
                        nextEntity = updateAirUnit(nextEntity, { state: 'attacking' });
                    } else {
                        // Move toward target
                        nextEntity = moveToward(nextEntity, target.pos, entityList) as AirUnit;
                    }
                } else {
                    // Target dead or gone, return to base
                    nextEntity = {
                        ...nextEntity,
                        combat: { ...nextEntity.combat, targetId: null },
                        airUnit: { ...nextEntity.airUnit, state: 'returning' }
                    };
                }
            } else {
                // No target, return to base
                nextEntity = updateAirUnit(nextEntity, { state: 'returning' });
            }
            break;

        case 'attacking':
            // In attack position, fire when ready
            if (entity.airUnit.ammo > 0 && entity.combat.cooldown <= 0) {
                const target = allEntities[entity.combat.targetId!];
                const targetIsEnemy = target ? (state ? isEnemy(state, entity.owner, target.owner) : target.owner !== entity.owner) : false;
                if (target && !target.dead && targetIsEnemy) {
                    // Fire missile
                    projectile = createProjectile(entity, target);
                    nextEntity = {
                        ...nextEntity,
                        combat: { ...nextEntity.combat, cooldown: data?.rate || 60 },
                        airUnit: {
                            ...nextEntity.airUnit,
                            ammo: nextEntity.airUnit.ammo - 1,
                            state: 'returning'  // Auto-return after firing
                        }
                    };
                } else {
                    // Target gone, return
                    nextEntity = {
                        ...nextEntity,
                        combat: { ...nextEntity.combat, targetId: null },
                        airUnit: { ...nextEntity.airUnit, state: 'returning' }
                    };
                }
            } else if (entity.airUnit.ammo <= 0) {
                // Out of ammo, return to base
                nextEntity = {
                    ...nextEntity,
                    combat: { ...nextEntity.combat, targetId: null },
                    airUnit: { ...nextEntity.airUnit, state: 'returning' }
                };
            }
            break;

        case 'returning': {
            // Head back to home base
            const homeBase = entity.airUnit.homeBaseId && allEntities[entity.airUnit.homeBaseId];

            if (homeBase && !homeBase.dead && homeBase.owner === entity.owner && isAirBase(homeBase)) {
                const dist = entity.pos.dist(homeBase.pos);
                if (dist < 50) return dockAtBase(entity, homeBase, allEntities);
                nextEntity = moveToward(nextEntity, homeBase.pos, entityList) as AirUnit;
            } else {
                // Base destroyed - find a new base
                nextEntity = findNewHomeBase(nextEntity, allEntities);
            }
            break;
        }
    }

    return { entity: nextEntity, projectile };
}

function dockAtBase(
    entity: AirUnit,
    base: BuildingEntity & { airBase: NonNullable<BuildingEntity['airBase']> },
    allEntities: Record<EntityId, Entity>
) {
    const dockedSlot = base.airBase.slots.indexOf(null);
    if (dockedSlot < 0) return { entity: findNewHomeBase(entity, allEntities), projectile: null };

    const slots = [...base.airBase.slots];
    slots[dockedSlot] = entity.id;
    const docked: AirUnit = {
        ...entity,
        airUnit: { ...entity.airUnit, state: 'docked', dockedSlot },
        combat: { ...entity.combat, targetId: null },
        movement: { ...entity.movement, vel: new Vector(0, 0), moveTarget: null }
    };
    return {
        entity: docked, projectile: null,
        modifiedEntities: { [base.id]: { ...base, airBase: { ...base.airBase, slots } } }
    };
}

/**
 * Find a new home base for a stranded harrier.
 * If no base with available slots exists, the harrier crashes (dies).
 */
function findNewHomeBase(entity: AirUnit, allEntities: Record<EntityId, Entity>): AirUnit {
    // Find another Air-Force Command owned by same player with available slot
    for (const id in allEntities) {
        const e = allEntities[id];
        if (isAirBase(e) && e.owner === entity.owner && !e.dead) {
            // Check for available slot
            const availableSlot = e.airBase.slots.findIndex(s => s === null);
            if (availableSlot !== -1) {
                // Found a new home - head there
                return {
                    ...entity,
                    airUnit: {
                        ...entity.airUnit,
                        homeBaseId: e.id,
                        dockedSlot: null,
                        state: 'returning'
                    }
                };
            }
        }
    }

    // No base with available slot found - harrier crashes (out of fuel)
    // This applies to both AI and human players
    return {
        ...entity,
        dead: true,
        hp: 0,
        movement: {
            ...entity.movement,
            vel: new Vector(0, 0)
        }
    };
}

/**
 * Update Air-Force Command building - handles harrier reload.
 * Returns updated harriers that need their ammo restored.
 */
export function updateAirBase(
    entity: BuildingEntity,
    allEntities: Record<EntityId, Entity>,
    _currentTick: number
): { entity: BuildingEntity, updatedHarriers: Record<EntityId, AirUnit> } {
    if (!entity.airBase || entity.key !== 'airforce_command') {
        return { entity, updatedHarriers: {} };
    }

    // Drop stale pad references after capture or destruction before checking for launches.
    const slots = entity.airBase.slots.map(id => {
        const unit = id && allEntities[id];
        return unit && !unit.dead && unit.owner === entity.owner && isAirUnit(unit)
            && unit.airUnit.homeBaseId === entity.id && unit.airUnit.state === 'docked' ? id : null;
    });
    const airBase = { ...entity.airBase, slots };
    let nextAirBase = airBase;
    const updatedHarriers: Record<EntityId, AirUnit> = {};
    const reloadTicks = RULES.buildings[entity.key].reloadTicks ?? 120;

    // Healing - Repair all docked harriers slowly (independent of reload)
    if (_currentTick % 5 === 0) {
        for (const slotId of airBase.slots) {
            if (!slotId) continue;
            const harrier = allEntities[slotId];
            if (!harrier || harrier.dead || !isAirUnit(harrier)) continue;

            if (harrier.airUnit.state === 'docked' && harrier.hp < harrier.maxHp) {
                updatedHarriers[harrier.id] = {
                    ...harrier,
                    hp: Math.min(harrier.maxHp, harrier.hp + 2)
                };
            }
        }
    }

    // Process reload - find a docked harrier that needs ammo
    let foundHarrierNeedingReload = false;

    for (const slotId of airBase.slots) {
        if (!slotId) continue;

        const harrier = allEntities[slotId];
        if (!harrier || harrier.dead || !isAirUnit(harrier)) continue;

        if (harrier.airUnit.state === 'docked' && harrier.airUnit.ammo < harrier.airUnit.maxAmmo) {
            foundHarrierNeedingReload = true;

            // Decrement reload progress
            const newProgress = nextAirBase.reloadProgress - 1;

            if (newProgress <= 0) {
                // Reload complete - restore ammo
                const prev = updatedHarriers[harrier.id] || harrier;
                updatedHarriers[harrier.id] = {
                    ...prev,
                    airUnit: {
                        ...prev.airUnit,
                        ammo: prev.airUnit.maxAmmo
                    }
                };

                // Reset reload progress for next harrier
                nextAirBase = {
                    ...nextAirBase,
                    reloadProgress: reloadTicks
                };
            } else {
                nextAirBase = {
                    ...nextAirBase,
                    reloadProgress: newProgress
                };
            }

            break; // Only process one harrier at a time
        }
    }

    // If no harrier needs reload, reset progress
    if (!foundHarrierNeedingReload && nextAirBase.reloadProgress !== reloadTicks) {
        nextAirBase = {
            ...nextAirBase,
            reloadProgress: reloadTicks
        };
    }

    // Process Launching (Staggered)
    const currentTick = _currentTick;
    const lastLaunch = nextAirBase.lastLaunchTick || 0;
    const launchDelay = 15; // 15 ticks = 250ms at 60fps

    if (currentTick - lastLaunch >= launchDelay) {
        // Find a docked harrier that wants to launch (has a target)
        // Check slots in order 0-5
        for (let i = 0; i < nextAirBase.slots.length; i++) {
            const slotId = nextAirBase.slots[i];
            if (!slotId) continue;

            const harrier = allEntities[slotId];
            if (!harrier || harrier.dead || !isAirUnit(harrier)) continue;

            // Check if harrier wants to launch (has target and ammo)
            if (harrier.airUnit.state === 'docked' && harrier.combat.targetId && harrier.airUnit.ammo > 0) {
                // Determine launch position based on slot
                // Slot positions relative to center
                const slotPositions = [
                    { x: -30, y: -20 }, { x: 0, y: -20 }, { x: 30, y: -20 },
                    { x: -30, y: 10 }, { x: 0, y: 10 }, { x: 30, y: 10 }
                ];
                const offset = slotPositions[i] || { x: 0, y: 0 };
                // Rotate offset by building rotation if necessary (assuming valid rotation is 0 for now)

                const launchPos = entity.pos.add(new Vector(offset.x, offset.y));

                // Launch this harrier!
                updatedHarriers[harrier.id] = {
                    ...(updatedHarriers[harrier.id] ?? harrier),
                    pos: launchPos, // Set physical position to slot
                    airUnit: {
                        ...harrier.airUnit,
                        state: 'flying', // Take off!
                        dockedSlot: null
                    },
                    // combat target is already set by commandAttack
                };

                // Clear slot
                const newSlots = [...nextAirBase.slots];
                newSlots[i] = null;

                nextAirBase = {
                    ...nextAirBase,
                    slots: newSlots,
                    lastLaunchTick: currentTick
                };

                // Only launch one per check
                break;
            }
        }
    }

    const nextEntity: BuildingEntity = {
        ...entity,
        airBase: nextAirBase
    };

    return { entity: nextEntity, updatedHarriers };
}
