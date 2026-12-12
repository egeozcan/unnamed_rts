import {
    type GameState, type EntityId, type Entity, type BuildingEntity, type ResourceEntity, type WellEntity, Vector, type Projectile, type MapConfig, BUILD_RADIUS
} from '../types';
import { getFaction, isRosterItem } from '../factions';
import { RULES, isBuildingData, isUnitData } from '../../data/schemas/index';
import { createEntity, getRuleData, createProjectile, killPlayerEntities } from './helpers';
import { getSpatialGrid } from '../spatial';
import { isAlly, isEnemy } from '../teams';
import { isTransportedUnit } from '../transport';
import { isAimedAt } from '../inertia';

function rectOverlap(r1: { l: number; r: number; t: number; b: number }, r2: { l: number; r: number; t: number; b: number }): boolean {
    return !(r2.l > r1.r || r2.r < r1.l || r2.t > r1.b || r2.b < r1.t);
}

function overlapsPlacementBlocker(
    x: number,
    y: number,
    w: number,
    h: number,
    entities: Record<EntityId, Entity>
): boolean {
    const placementRect = {
        l: x - w / 2,
        r: x + w / 2,
        t: y - h / 2,
        b: y + h / 2
    };

    for (const entity of Object.values(entities)) {
        if (entity.dead) continue;
        if (entity.type !== 'BUILDING' && entity.type !== 'RESOURCE' && entity.type !== 'ROCK' && entity.type !== 'WELL') {
            continue;
        }

        const blockerRect = {
            l: entity.pos.x - entity.w / 2,
            r: entity.pos.x + entity.w / 2,
            t: entity.pos.y - entity.h / 2,
            b: entity.pos.y + entity.h / 2
        };

        if (rectOverlap(placementRect, blockerRect)) {
            return true;
        }
    }

    return false;
}

/**
 * Why a building can't be placed at (x, y), or null when the spot is valid.
 * Shared by the reducer and the placement ghost so the preview never disagrees with the result.
 */
export function getPlacementError(
    state: Pick<GameState, 'entities' | 'players'>,
    key: string,
    x: number,
    y: number,
    playerId: number
): string | null {
    const buildingData = RULES.buildings[key];
    if (!buildingData) return 'Unknown building';
    if (!isRosterItem(state.players[playerId]?.factionId, key, 'building')) return 'Building unavailable to this faction';

    // Building must be within BUILD_RADIUS of an existing allied building (defenses don't extend range)
    let hasAllyBuilding = false;
    let withinBuildRange = false;
    for (const id in state.entities) {
        const b = state.entities[id];
        if (b.type !== 'BUILDING' || b.dead || !isAlly(state as GameState, b.owner, playerId)) continue;
        hasAllyBuilding = true;
        if (RULES.buildings[b.key]?.isDefense) continue;
        if ((x - b.pos.x) ** 2 + (y - b.pos.y) ** 2 < BUILD_RADIUS * BUILD_RADIUS) {
            withinBuildRange = true;
            break;
        }
    }
    if (hasAllyBuilding && !withinBuildRange) return 'Cannot place: too far from your base';

    if (overlapsPlacementBlocker(x, y, buildingData.w, buildingData.h, state.entities)) {
        return 'Cannot place: location blocked';
    }
    return null;
}

export function placeBuilding(state: GameState, payload: { key: string; x: number; y: number; playerId: number }): GameState {
    const { key, x, y, playerId } = payload;
    const player = state.players[playerId];
    if (!player || player.readyToPlace !== key) return state;
    if (!isRosterItem(player.factionId, key, 'building')) return state;

    const placementError = getPlacementError(state, key, x, y, playerId);
    if (placementError) {
        // Only the human player uses placement mode; AI placements fail silently
        return player.isAi ? state : {
            ...state,
            notification: { text: placementError, type: 'error', tick: state.tick }
        };
    }

    const building = createEntity(x, y, playerId, 'BUILDING', key, state);

    const extraEntities: Record<EntityId, Entity> = {};
    if (key === 'refinery') {
        const harv = createEntity(x, y + 50, playerId, 'UNIT', getFaction(player.factionId).collector, state);
        extraEntities[harv.id] = harv;
    }

    // Only clear placingBuilding for human players.
    // AI players never use placement mode (they go directly to PLACE_BUILDING),
    // so their placements should not affect the human's placement UI.
    const shouldClearPlacing = !player.isAi;

    return {
        ...state,
        entities: { ...state.entities, [building.id]: building, ...extraEntities },
        players: {
            ...state.players,
            [playerId]: {
                ...player,
                readyToPlace: null
            }
        },
        placingBuilding: shouldClearPlacing ? null : state.placingBuilding
    };
}

export function buildingRefund(building: BuildingEntity): number {
    const sellPercentage = RULES.economy?.sellBuildingReturnPercentage || 0.5;
    return Math.floor(RULES.buildings[building.key].cost * sellPercentage * (building.hp / building.maxHp));
}

export function sellBuilding(state: GameState, payload: { buildingId: EntityId; playerId: number }): GameState {
    const { buildingId, playerId } = payload;
    const building = state.entities[buildingId];
    if (!building || building.owner !== playerId || building.type !== 'BUILDING' || building.dead) {
        return state;
    }

    const player = state.players[playerId];
    if (!player) return state;

    if (!RULES.buildings[building.key]) return state;
    const refund = buildingRefund(building);

    const nextEntities = { ...state.entities };
    delete nextEntities[buildingId];

    // Also clear from selection if it was selected
    const nextSelection = state.selection.filter(id => id !== buildingId);

    // Clear primary building status if this was the primary
    let updatedPrimaryBuildings = player.primaryBuildings;
    if (updatedPrimaryBuildings) {
        if (updatedPrimaryBuildings.infantry === buildingId) {
            updatedPrimaryBuildings = { ...updatedPrimaryBuildings, infantry: null };
        }
        if (updatedPrimaryBuildings.vehicle === buildingId) {
            updatedPrimaryBuildings = { ...updatedPrimaryBuildings, vehicle: null };
        }
    }

    const newState = {
        ...state,
        entities: nextEntities,
        selection: nextSelection,
        players: {
            ...state.players,
            [playerId]: {
                ...player,
                credits: player.credits + refund,
                primaryBuildings: updatedPrimaryBuildings
            }
        }
    };

    // Check for win/loss immediately
    if (newState.mode === 'game' || newState.mode === 'demo') {
        const buildingCounts: Record<number, number> = {};
        const mcvCounts: Record<number, number> = {};

        // Count just for this check
        for (const id in newState.entities) {
            const ent = newState.entities[id];
            if (!ent.dead) {
                if (ent.type === 'BUILDING') {
                    buildingCounts[ent.owner] = (buildingCounts[ent.owner] || 0) + 1;
                } else if (ent.type === 'UNIT' && ent.key === 'mcv') {
                    mcvCounts[ent.owner] = (mcvCounts[ent.owner] || 0) + 1;
                }
            }
        }

        const alivePlayers = Object.keys(newState.players)
            .map(Number)
            .filter(pid => (buildingCounts[pid] || 0) > 0 || (mcvCounts[pid] || 0) > 0);

        let winner: number | null = null;
        if (alivePlayers.length === 1) {
            winner = alivePlayers[0];
        } else if (alivePlayers.length > 1) {
            const firstTeam = newState.players[alivePlayers[0]]?.team;
            if (firstTeam != null) {
                const allSameTeam = alivePlayers.every(pid => newState.players[pid]?.team === firstTeam);
                if (allSameTeam) {
                    winner = alivePlayers[0];
                }
            }
        } else if (alivePlayers.length === 0 && Object.keys(newState.players).length > 0) {
            winner = -1;
        }

        if (winner !== null) {
            const losers = Object.keys(newState.players).map(Number).filter(id => {
                if (winner === -1) return true; // draw: kill all
                const winnerTeam = newState.players[winner!]?.team;
                if (winnerTeam != null) {
                    return newState.players[id]?.team !== winnerTeam;
                }
                return id !== winner;
            });
            let finalEntities = { ...newState.entities };
            for (const loserId of losers) {
                finalEntities = killPlayerEntities(finalEntities, loserId);
            }
            return {
                ...newState,
                entities: finalEntities,
                winner,
                running: false
            };
        }
    }

    return newState;
}

export function startRepair(state: GameState, payload: { buildingId: EntityId; playerId: number }): GameState {
    const { buildingId, playerId } = payload;
    const building = state.entities[buildingId];

    // Validate building exists, is owned by player, is a building, not dead
    if (!building || building.owner !== playerId || building.type !== 'BUILDING' || building.dead) {
        return state;
    }

    // Can't repair if already at full HP
    if (building.hp >= building.maxHp) {
        return state;
    }

    // Can't repair if already repairing (toggle off instead)
    if (building.building.isRepairing) {
        return stopRepair(state, payload);
    }

    const player = state.players[playerId];
    if (!player) return state;

    // Check if player has any credits
    if (player.credits <= 0) {
        return state;
    }

    return {
        ...state,
        entities: {
            ...state.entities,
            [buildingId]: {
                ...building,
                building: { ...building.building, isRepairing: true }
            }
        }
    };
}

export function stopRepair(state: GameState, payload: { buildingId: EntityId; playerId: number }): GameState {
    const { buildingId, playerId } = payload;
    const building = state.entities[buildingId];

    if (!building || building.owner !== playerId || building.type !== 'BUILDING') {
        return state;
    }

    if (!building.building.isRepairing) {
        return state;
    }

    return {
        ...state,
        entities: {
            ...state.entities,
            [buildingId]: {
                ...building,
                building: { ...building.building, isRepairing: false }
            }
        }
    };
}

export function updateBuilding(entity: BuildingEntity, allEntities: Record<EntityId, Entity>, _entityList: Entity[], state?: GameState): { entity: BuildingEntity, projectile?: Projectile | null } {
    let nextEntity: BuildingEntity = { ...entity };
    const data = getRuleData(nextEntity.key);
    let projectile = null;
    const spatialGrid = getSpatialGrid();

    // Only process defense buildings (buildings with isDefense flag and combat component)
    if (data && isBuildingData(data) && data.isDefense && nextEntity.combat) {
        if (!nextEntity.combat.targetId) {
            const range = data.range || 200;
            let bestTargetId: EntityId | null = null;

            // Get weapon targeting capabilities from rules
            const weaponType = data.weaponType || 'bullet';
            const targeting = RULES.weaponTargeting?.[weaponType] || { canTargetGround: true, canTargetAir: false };

            // Use spatial grid to query enemies in range
            const enemiesInRange = spatialGrid.queryEnemiesInRadius(entity.pos.x, entity.pos.y, range, entity.owner)
                .filter(e => !state || isEnemy(state, entity.owner, e.owner));

            for (const other of enemiesInRange) {
                if (other.dead) continue;
                // Double check specific distance
                if (entity.pos.dist(other.pos) > range) continue;

                const otherData = getRuleData(other.key);
                const isAir = otherData && isUnitData(otherData) && otherData.fly === true;

                // Check if weapon can target this unit type
                if (isAir && !targeting.canTargetAir) continue;
                if (!isAir && !targeting.canTargetGround) continue;

                // Take first valid target
                bestTargetId = other.id;
                break;
            }

            if (bestTargetId) {
                nextEntity = {
                    ...nextEntity,
                    combat: { ...nextEntity.combat!, targetId: bestTargetId }
                };
            }
        }

        if (nextEntity.combat!.targetId) {
            const target = allEntities[nextEntity.combat!.targetId];
            const targetIsTransported = target && target.type === 'UNIT' && isTransportedUnit(target);
            const targetIsEnemy = target ? (!state || isEnemy(state, entity.owner, target.owner)) : false;
            if (target && !target.dead && !targetIsTransported && targetIsEnemy && entity.pos.dist(target.pos) <= (data.range || 200)) {
                if (nextEntity.combat!.cooldown <= 0 && isAimedAt(nextEntity, nextEntity.combat!.turretAngle, target.pos)) {
                    projectile = createProjectile(nextEntity, target);
                    nextEntity = {
                        ...nextEntity,
                        combat: { ...nextEntity.combat!, cooldown: data.rate || 30 }
                    };
                }
            } else {
                nextEntity = {
                    ...nextEntity,
                    combat: { ...nextEntity.combat!, targetId: null }
                };
            }
        }
    }

    return { entity: nextEntity, projectile };
}

/**
 * Update ore wells - spawn new ore around wells and grow existing ore.
 * Also handles induction rig income generation.
 */
export function updateWells(
    entities: Record<EntityId, Entity>,
    tick: number,
    config: MapConfig,
    _players: Record<number, import('../types').PlayerState>,
    entitiesOwned = false
): { entities: Record<EntityId, Entity>; playerCredits: Record<number, number> } {
    const wellConfig = RULES.wells?.well;
    if (!wellConfig) return { entities, playerCredits: {} };

    // Track credits earned by each player from induction rigs
    const playerCredits: Record<number, number> = {};

    // Calculate the base credit value per tick that a well produces
    // Well spawns ore at spawnRateTicksMin-Max, each ore has initialOreAmount value
    // Average spawn rate: (spawnRateTicksMin + spawnRateTicksMax) / 2
    // Value per tick = initialOreAmount / avgSpawnRate
    const avgSpawnRate = (wellConfig.spawnRateTicksMin + wellConfig.spawnRateTicksMax) / 2;
    const baseValuePerTick = wellConfig.initialOreAmount / avgSpawnRate;

    // Induction efficiency (80% as per spec)
    // Note: Using hardcoded 0.8 as the typed schema doesn't include custom building properties
    const inductionEfficiency = 0.8;

    // Use Spatial Grid to find nearby ores optimistically
    const spatialGrid = getSpatialGrid();

    // Copy-on-write: most ticks nothing about the wells changes, so avoid cloning the whole
    // entity map (thousands of entries on big maps) until the first real write. When the caller
    // already owns `entities` (e.g. production wrote to it this tick), it is updated in place.
    let nextEntities = entities;
    let owned = entitiesOwned;
    const own = () => {
        if (!owned) {
            nextEntities = { ...entities };
            owned = true;
        }
    };

    // Index deployed induction rigs by well in a single pass instead of rescanning every
    // entity for every well. The first rig found per well wins (matches the old scan order).
    // The same pass collects the live wells (in map order) so the processing loop below doesn't
    // rescan every entity (and is unaffected by entries added while processing).
    const rigIdByWell = new Map<EntityId, EntityId>();
    const wellIds: EntityId[] = [];
    for (const id in entities) {
        const entity = entities[id];
        if (entity.type === 'WELL') {
            if (!entity.dead) wellIds.push(id);
        } else if (entity.type === 'BUILDING' && entity.key === 'induction_rig_deployed' && !entity.dead) {
            const wellId = entity.inductionRig?.wellId;
            if (wellId !== undefined && !rigIdByWell.has(wellId)) rigIdByWell.set(wellId, id);
        }
    }

    // Process each well
    for (const id of wellIds) {
        const entity = nextEntities[id];
        if (entity.type !== 'WELL' || entity.dead) continue;

        const well = entity as WellEntity;

        // Check if there's an induction rig deployed on this well
        const rigId = rigIdByWell.get(id);
        const inductionRig = rigId !== undefined ? nextEntities[rigId] as BuildingEntity : null;
        if (inductionRig) {
            // Induction rig is active - generate credits instead of ore
            const creditsPerTick = baseValuePerTick * inductionEfficiency;
            const currentAccumulated = inductionRig.inductionRig!.accumulatedCredits + creditsPerTick;

            // Pay out whole credits
            const wholeCreditsPayout = Math.floor(currentAccumulated);
            const remainingFraction = currentAccumulated - wholeCreditsPayout;

            if (wholeCreditsPayout > 0) {
                playerCredits[inductionRig.owner] = (playerCredits[inductionRig.owner] || 0) + wholeCreditsPayout;
            }

            // Update the rig with remaining fractional credits
            own();
            nextEntities[inductionRig.id] = {
                ...inductionRig,
                inductionRig: {
                    ...inductionRig.inductionRig!,
                    accumulatedCredits: remainingFraction
                }
            };

            // Mark well as blocked (by induction rig) but don't spawn ore
            if (!well.well.isBlocked) {
                own();
                nextEntities[id] = {
                    ...well,
                    well: {
                        ...well.well,
                        isBlocked: true  // Blocked by induction rig
                    }
                };
            }

            continue; // Skip normal ore spawning for this well
        }

        // Group nearby ores
        const nearbyOres: ResourceEntity[] = [];
        const fillableOres: ResourceEntity[] = [];

        // OPTIMIZATION: Query specifically for RESOURCE type near the well
        const candidates = spatialGrid.queryRadiusByType(well.pos.x, well.pos.y, wellConfig.oreSpawnRadius + 20, 'RESOURCE');

        for (const other of candidates) {
            if (!other.dead) {
                if (well.pos.dist(other.pos) <= wellConfig.oreSpawnRadius) {
                    nearbyOres.push(other as ResourceEntity);
                    if (other.hp < other.maxHp) {
                        fillableOres.push(other as ResourceEntity);
                    }
                }
            }
        }

        // Logic: Grow one fillable ore if exists, otherwise try to spawn
        if (fillableOres.length > 0) {
            // Pick one to grow (first one found)
            const targetOre = fillableOres[0];

            own();

            nextEntities[targetOre.id] = {
                ...targetOre,
                hp: Math.min(targetOre.maxHp, targetOre.hp + wellConfig.oreGrowthRate)
            };

            // Update well tracking - well is actively growing, so not blocked
            own();
            nextEntities[id] = {
                ...well,
                well: {
                    ...well.well,
                    currentOreCount: nearbyOres.length,
                    isBlocked: false
                }
            };

        } else {
            // Check if should spawn new ore
            const shouldSpawn = tick >= well.well.nextSpawnTick &&
                nearbyOres.length < wellConfig.maxOrePerWell;

            if (shouldSpawn) {
                // Try to find a valid spawn position (avoid units and buildings)
                const oreRadius = 12;
                const maxAttempts = 8;
                let foundValidPosition = false;
                let finalX = 0;
                let finalY = 0;

                for (let attempt = 0; attempt < maxAttempts; attempt++) {
                    // Try evenly distributed angles with some randomness
                    const baseAngle = (attempt / maxAttempts) * Math.PI * 2;
                    const angle = baseAngle + (Math.random() - 0.5) * (Math.PI / maxAttempts);
                    const dist = 30 + Math.random() * (wellConfig.oreSpawnRadius - 30);
                    const spawnX = well.pos.x + Math.cos(angle) * dist;
                    const spawnY = well.pos.y + Math.sin(angle) * dist;

                    // Clamp to map bounds
                    const testX = Math.max(50, Math.min(config.width - 50, spawnX));
                    const testY = Math.max(50, Math.min(config.height - 50, spawnY));
                    const testPos = new Vector(testX, testY);

                    // Check collision with all units and buildings
                    // OPTIMIZATION: Use spatial grid to check ONLY nearby blockers
                    const blockers = spatialGrid.queryRadius(testPos.x, testPos.y, oreRadius + 60);
                    let collides = false;
                    for (const blocker of blockers) {
                        if (blocker.dead) continue;
                        if (blocker.type === 'UNIT' || blocker.type === 'BUILDING') {
                            const dist = testPos.dist(blocker.pos);
                            if (dist < oreRadius + blocker.radius) {
                                collides = true;
                                break;
                            }
                        }
                    }

                    if (!collides) {
                        foundValidPosition = true;
                        finalX = testX;
                        finalY = testY;
                        break;
                    }
                }

                if (foundValidPosition) {
                    // Create new ore entity
                    const oreId = `ore_well_${id}_${tick}`;
                    const newOre: ResourceEntity = {
                        id: oreId,
                        owner: -1,
                        type: 'RESOURCE',
                        key: 'ore',
                        pos: new Vector(finalX, finalY),
                        prevPos: new Vector(finalX, finalY),
                        hp: wellConfig.initialOreAmount,
                        maxHp: wellConfig.maxOreAmount,
                        w: 25,
                        h: 25,
                        radius: oreRadius,
                        dead: false
                    };
                    own();
                    nextEntities[oreId] = newOre;

                    // Calculate next spawn tick (random interval)
                    const nextSpawnDelay = wellConfig.spawnRateTicksMin +
                        Math.random() * (wellConfig.spawnRateTicksMax - wellConfig.spawnRateTicksMin);

                    // Update well state - successfully spawned, not blocked
                    own();
                    nextEntities[id] = {
                        ...well,
                        well: {
                            ...well.well,
                            nextSpawnTick: tick + nextSpawnDelay,
                            currentOreCount: nearbyOres.length + 1,
                            totalSpawned: well.well.totalSpawned + 1,
                            isBlocked: false
                        }
                    };
                } else {
                    // No valid spawn position found - mark well as blocked
                    own();
                    nextEntities[id] = {
                        ...well,
                        well: {
                            ...well.well,
                            currentOreCount: nearbyOres.length,
                            isBlocked: true
                        }
                    };
                }
            } else {
                // Not time to spawn yet or at max ore - check if still blocked
                // If we're at max ore, not blocked. If not time yet, preserve previous blocked state.
                const isAtMaxOre = nearbyOres.length >= wellConfig.maxOrePerWell;
                const nextBlocked = isAtMaxOre ? false : well.well.isBlocked;
                // Only allocate a new well when something actually changed
                if (well.well.currentOreCount !== nearbyOres.length || well.well.isBlocked !== nextBlocked) {
                    own();
                    nextEntities[id] = {
                        ...well,
                        well: {
                            ...well.well,
                            currentOreCount: nearbyOres.length,
                            isBlocked: nextBlocked
                        }
                    };
                }
            }
        }
    }

    return { entities: nextEntities, playerCredits };
}

// Buildings that can have rally points
const RALLY_POINT_BUILDINGS = ['barracks', 'factory'];

// Buildings that can be set as primary for production
const PRIMARY_BUILDING_CATEGORIES: Record<string, 'infantry' | 'vehicle'> = {
    'barracks': 'infantry',
    'factory': 'vehicle'
};

export function setRallyPoint(state: GameState, payload: { buildingId: EntityId; x: number; y: number }): GameState {
    const { buildingId, x, y } = payload;
    const building = state.entities[buildingId];

    // Validate building exists and is a building
    if (!building || building.type !== 'BUILDING' || building.dead) {
        return state;
    }

    // Only barracks and factory can have rally points
    if (!RALLY_POINT_BUILDINGS.includes(building.key)) {
        return state;
    }

    return {
        ...state,
        entities: {
            ...state.entities,
            [buildingId]: {
                ...building,
                building: {
                    ...building.building,
                    rallyPoint: new Vector(x, y)
                }
            }
        }
    };
}

export function setPrimaryBuilding(state: GameState, payload: { buildingId: EntityId; category: 'infantry' | 'vehicle'; playerId: number }): GameState {
    const { buildingId, category, playerId } = payload;
    const building = state.entities[buildingId];
    const player = state.players[playerId];

    // Validate building exists, is owned by player, is a production building
    if (!building || building.owner !== playerId || building.type !== 'BUILDING' || building.dead) {
        return state;
    }

    if (!player) return state;

    // Validate building is correct type for category
    const buildingCategory = PRIMARY_BUILDING_CATEGORIES[building.key];
    if (!buildingCategory || buildingCategory !== category) {
        return state;
    }

    // Ensure we have proper default values for primaryBuildings
    const currentPrimary = player.primaryBuildings || { infantry: null, vehicle: null };

    return {
        ...state,
        players: {
            ...state.players,
            [playerId]: {
                ...player,
                primaryBuildings: {
                    infantry: currentPrimary.infantry,
                    vehicle: currentPrimary.vehicle,
                    [category]: buildingId
                }
            }
        }
    };
}
