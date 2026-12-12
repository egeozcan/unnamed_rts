import {
    type GameState, type Entity, type EntityId, type PlayerState, Vector, PLAYER_COLORS,
    type CombatUnitKey, type BuildingKey, type Projectile, type ProjectileArchetype, type FactionId
} from '../types';
import { isCollectorKey, isDockedAircraftKey, isRosterItem, resolveFactionId } from '../factions';
import { RULES, type Building, type Unit, isBuildingData, isUnitData } from '../../data/schemas/index';
import { createDefaultMovement, createDefaultCombat, createDefaultHarvester, createDefaultBuildingState, createDefaultAirUnit, createDefaultAirBase, createDefaultDemoTruck } from '../entity-helpers';
import { type EntityCache } from '../perf';

/**
 * Check if prerequisites are met for a building or unit.
 * Prerequisites are defined on the unit/building data objects.
 */
function checkPrerequisites(key: string, playerBuildings: Entity[]): boolean {
    const unitData = RULES.units[key];
    const buildingData = RULES.buildings[key];
    const prereqs = unitData?.prerequisites || buildingData?.prerequisites || [];
    return prereqs.every((req: string) => playerBuildings.some(b => b.key === req && !b.dead));
}

/**
 * Check if a player has the required production building for a category.
 * Production building requirements are defined in RULES.productionBuildings.
 * Each category can have multiple valid production buildings (for faction support).
 */
function hasProductionBuilding(category: string, playerBuildings: Entity[]): boolean {
    const validBuildings: string[] = RULES.productionBuildings?.[category] || [];
    if (validBuildings.length === 0) return false;
    return playerBuildings.some(b => validBuildings.includes(b.key) && !b.dead);
}

/**
 * Check if a player can build a specific item (has prerequisites and production building).
 * Accepts EntityCache for optimized lookups.
 */
export function canBuild(
    key: string, category: string, playerId: number,
    entities: Record<EntityId, Entity> | EntityCache, factionId?: FactionId
): boolean {
    if (!isRosterItem(factionId, key, category)) return false;

    // Support both EntityCache and entities record for backward compatibility
    const isEntityCache = 'buildingsByOwner' in entities && entities.buildingsByOwner instanceof Map;
    const playerBuildings = isEntityCache
        ? (entities.buildingsByOwner.get(playerId) || [])
        : Object.values(entities as Record<EntityId, Entity>).filter(e => e.owner === playerId && e.type === 'BUILDING' && !e.dead);

    // Check production building requirement
    if (!hasProductionBuilding(category, playerBuildings)) {
        return false;
    }

    // Check prerequisites
    if (!checkPrerequisites(key, playerBuildings)) {
        return false;
    }

    // Check maxCount limit
    const unitData = RULES.units[key];
    const buildingData = RULES.buildings[key];
    const maxCount = unitData?.maxCount || buildingData?.maxCount;
    if (maxCount !== undefined) {
        // Count existing entities of this type
        let existingCount: number;
        if (isEntityCache) {
            const cache = entities as EntityCache;
            const buildings = cache.buildingsByOwner.get(playerId) || [];
            const units = cache.unitsByOwner.get(playerId) || [];
            existingCount = [...buildings, ...units].filter(e => e.key === key).length;
        } else {
            existingCount = Object.values(entities as Record<EntityId, Entity>)
                .filter(e => e.owner === playerId && !e.dead && e.key === key).length;
        }
        if (existingCount >= maxCount) {
            return false;
        }
    }

    return true;
}

export function createPlayerState(
    id: number,
    isAi: boolean,
    difficulty: 'easy' | 'medium' | 'hard' | 'dummy' = 'medium',
    color: string = PLAYER_COLORS[id] || '#888888',
    aiImplementationId: string = 'classic',
    team: 'A' | 'B' | 'C' | 'D' | null = null,
    factionId?: FactionId
): PlayerState {
    return {
        id,
        isAi,
        difficulty,
        aiImplementationId,
        factionId: resolveFactionId(factionId),
        color,
        credits: isAi ? 10000 : 3000,
        maxPower: 0,
        usedPower: 0,
        queues: {
            building: { current: null, progress: 0, invested: 0, queued: [] },
            infantry: { current: null, progress: 0, invested: 0, queued: [] },
            vehicle: { current: null, progress: 0, invested: 0, queued: [] },
            air: { current: null, progress: 0, invested: 0, queued: [] }
        },
        readyToPlace: null,
        primaryBuildings: { infantry: null, vehicle: null },
        team
    };
}

// Called once per player per tick. The per-tick cache already indexes their buildings.
// A global cache keyed by tick would erroneously share power across rematches and simulations.
export function calculatePower(playerId: number, entities: Record<EntityId, Entity> | EntityCache, _tick?: number): { in: number, out: number } {
    const p = { in: 0, out: 0 };

    // Support both EntityCache and entities record
    if ('buildingsByOwner' in entities) {
        // Using EntityCache - much faster
        const cache = entities as EntityCache;
        const buildings = cache.buildingsByOwner.get(playerId) || [];
        for (const e of buildings) {
            const data = RULES.buildings[e.key];
            if (data) {
                if (data.power) p.out += data.power;
                if (data.drain) p.in += data.drain;
            }
        }
    } else {
        // Fallback to entities record
        for (const id in entities) {
            const e = entities[id];
            if (e.owner === playerId && !e.dead) {
                const data = RULES.buildings[e.key];
                if (data) {
                    if (data.power) p.out += data.power;
                    if (data.drain) p.in += data.drain;
                }
            }
        }
    }

    return p;
}

// Returns rule data for a building or unit key.
export function getRuleData(key: string): Building | Unit | null {
    if (RULES.buildings[key]) return RULES.buildings[key];
    if (RULES.units[key]) return RULES.units[key];
    return null;
}

/** Base build time for structures (10s at 60 ticks/s). */
export const BUILDING_BUILD_TICKS = 600;

/**
 * Base build time in ticks for one production building at full power, before
 * multi-building / low-power / AI difficulty multipliers.
 * Units scale with cost - clamp(120 + 0.3 * cost, 180, 900) - so cheap counters
 * arrive quickly while expensive units still spend credits faster per building.
 * Structures keep a flat build time.
 */
export function getBuildTicks(key: string): number {
    const data = getRuleData(key);
    if (!data || isBuildingData(data)) return BUILDING_BUILD_TICKS;
    return Math.min(900, Math.max(180, 120 + 0.3 * data.cost));
}

export function createEntity(
    x: number, y: number, owner: number, type: 'UNIT' | 'BUILDING' | 'RESOURCE', key: string,
    state: Pick<GameState, 'tick'>, id = 'e_' + state.tick + '_' + Math.floor(Math.random() * 100000)
): Entity {
    const data = getRuleData(key);
    const isResource = type === 'RESOURCE';

    // Resource entities have fixed stats, others use rules data
    const hp = isResource ? 1000 : (data?.hp || 100);
    const w = isResource ? 25 : (data?.w || 20);
    const h = isResource ? 25 : ((data && isBuildingData(data)) ? data.h : (data?.w || 20));

    const baseProps = {
        id,
        owner,
        pos: new Vector(x, y),
        prevPos: new Vector(x, y),
        hp,
        maxHp: hp,
        w,
        h,
        radius: w / 2,
        dead: false
    };

    if (type === 'UNIT') {
        if (isCollectorKey(key)) {
            return {
                ...baseProps,
                type: 'UNIT' as const,
                key,
                movement: createDefaultMovement(),
                combat: createDefaultCombat(),
                harvester: createDefaultHarvester()
            };
        } else if (isDockedAircraftKey(key)) {
            // Production assigns the home base and slot when it reserves a pad.
            return {
                ...baseProps,
                type: 'UNIT' as const,
                key,
                movement: createDefaultMovement(),
                combat: createDefaultCombat(),
                airUnit: createDefaultAirUnit(null, null, RULES.units[key].ammo)
            };
        } else if (key === 'demo_truck') {
            return {
                ...baseProps,
                type: 'UNIT' as const,
                key: 'demo_truck' as const,
                movement: createDefaultMovement(),
                combat: createDefaultCombat(),
                demoTruck: createDefaultDemoTruck()
            };
        } else {
            return {
                ...baseProps,
                type: 'UNIT' as const,
                key: key as CombatUnitKey,
                movement: createDefaultMovement(),
                combat: createDefaultCombat(),
                engineer: key === 'engineer' ? { captureTargetId: null, repairTargetId: null } : undefined,
                hijacker: key === 'hijacker' ? { hijackTargetId: null } : undefined
            };
        }
    } else if (type === 'BUILDING') {
        const { isDefense, landingSlots } = RULES.buildings[key] ?? {};
        return {
            ...baseProps,
            type: 'BUILDING' as const,
            key: key as BuildingKey,
            combat: isDefense ? createDefaultCombat() : undefined,
            building: {
                ...createDefaultBuildingState(),
                placedTick: state.tick
            },
            airBase: landingSlots ? createDefaultAirBase(landingSlots) : undefined
        };
    } else {
        // RESOURCE
        return {
            ...baseProps,
            type: 'RESOURCE' as const,
            key: 'ore' as const
        };
    }
}

export function killPlayerEntities(entities: Record<EntityId, Entity>, playerId: number): Record<EntityId, Entity> {
    const nextEntities = { ...entities };
    for (const id in nextEntities) {
        const ent = nextEntities[id];
        if (ent.owner === playerId && !ent.dead) {
            if (ent.type === 'UNIT') {
                nextEntities[id] = {
                    ...ent,
                    dead: true,
                    hp: 0,
                    combat: { ...ent.combat, flash: 10 }
                };
            } else if (ent.type === 'BUILDING' && ent.combat) {
                nextEntities[id] = {
                    ...ent,
                    dead: true,
                    hp: 0,
                    combat: { ...ent.combat, flash: 10 }
                };
            } else {
                nextEntities[id] = { ...ent, dead: true, hp: 0 };
            }
        }
    }
    return nextEntities;
}

export function createProjectile(source: Entity, target: Entity): Projectile {
    const data = getRuleData(source.key);
    const weaponType = data?.weaponType || 'bullet';

    // Get archetype config from rules
    const archetypeConfig = RULES.weaponArchetypes?.[weaponType] || {
        archetype: 'hitscan',
        interceptable: false
    };
    const archetype = archetypeConfig.archetype as ProjectileArchetype;

    // Speed by archetype
    let speed: number;
    switch (archetype) {
        case 'hitscan': speed = 50; break;
        case 'rocket': speed = 9; break;
        case 'artillery': speed = 6; break;
        case 'missile': speed = 28; break;
        case 'ballistic': speed = 14; break;
        case 'grenade': speed = 8; break;
        default: speed = 18;
    }

    // HP for interceptable projectiles
    const hp = archetypeConfig.interceptable ? (archetypeConfig.hp || 0) : 0;

    // Calculate distance for arc height
    const distance = source.pos.dist(target.pos);

    // Arc multiplier by archetype
    let arcMultiplier: number;
    switch (archetype) {
        case 'artillery': arcMultiplier = 0.4; break;
        case 'grenade': arcMultiplier = 0.6; break;
        case 'ballistic': arcMultiplier = 0.1; break;
        default: arcMultiplier = 0;
    }
    const arcHeight = distance * arcMultiplier;

    return {
        ownerId: source.id,
        pos: source.pos,
        vel: target.pos.sub(source.pos).norm().scale(speed),
        targetId: target.id,
        speed,
        damage: data?.damage || 10,
        splash: (data && isUnitData(data)) ? (data.splash || 0) : 0,
        type: weaponType,
        weaponType,
        dead: false,
        archetype,
        hp,
        maxHp: hp,
        arcHeight,
        startPos: source.pos,
        targetPos: target.pos,
        trailPoints: []
    };
}
