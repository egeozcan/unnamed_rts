import { type GameState, type PlayerState, type Entity, type EntityId, Vector, type BuildingEntity, type UnitEntity, type ProductionQueue } from '../types';
import { RULES } from '../../data/schemas/index';
import { canBuild, calculatePower, getRuleData, createEntity, getBuildTicks } from './helpers';
import { getDifficultyModifiers } from '../ai/utils';
import { type EntityCache } from '../perf';
import { isAirBase, isAirUnit } from '../entity-helpers';
import { isBuilding, isHarvester, isUnit } from '../type-guards';
import { isDockedAircraftKey, isRosterItem } from '../factions';
import { DebugEvents } from '../debug/events';

/**
 * Requests and tooltips may queue against a stale slot in a loaded game.
 * Before spawning, reserve a pad for every living aircraft, including any
 * waiting for the air unit phase to repair its dock record or find a new base.
 */
export function getAirPads(
    entities: Record<EntityId, Entity>, playerId: number,
    airQueue?: Pick<ProductionQueue, 'current' | 'queued'> | null
): { total: number; used: number } {
    let total = 0;
    let used = 0;
    for (const id in entities) {
        const entity = entities[id];
        if (entity.dead || entity.owner !== playerId) continue;
        if (isAirBase(entity)) {
            total += entity.airBase.slots.length;
        } else if (isAirUnit(entity)) {
            if (airQueue && entity.airUnit.state === 'docked' && entity.airUnit.homeBaseId) {
                const home = entities[entity.airUnit.homeBaseId];
                if (!home || home.dead || home.owner !== playerId || !isAirBase(home) || !home.airBase.slots.includes(id)) continue;
            }
            used++;
        }
    }
    if (airQueue?.current && isDockedAircraftKey(airQueue.current)) used++;
    for (const key of airQueue?.queued ?? []) {
        if (isDockedAircraftKey(key)) used++;
    }
    return { total, used };
}

function spawnUnit(
    key: string, player: PlayerState, producers: BuildingEntity[], state: GameState, createdEntities: Entity[]
): { unit: UnitEntity; base?: BuildingEntity } | null {
    if (isDockedAircraftKey(key)) {
        // A base could have been lost since queueing. Reserve pads for returning aircraft.
        const { used, total } = getAirPads(state.entities, player.id);
        if (used >= total) return null;
        for (const base of producers) {
            if (!isAirBase(base)) continue;
            const dockedSlot = base.airBase.slots.indexOf(null);
            if (dockedSlot < 0) continue;
            const unit = createEntity(base.pos.x, base.pos.y, player.id, 'UNIT', key, state);
            if (!isAirUnit(unit)) throw new Error(`Missing aircraft state for ${key}`);
            const slots = [...base.airBase.slots];
            slots[dockedSlot] = unit.id;
            return {
                unit: { ...unit, airUnit: { ...unit.airUnit, homeBaseId: base.id, dockedSlot } },
                base: { ...base, airBase: { ...base.airBase, slots } }
            };
        }
        return null;
    }

    // Ground units and free-flying aircraft leave the producer under their own control.
    const category = RULES.units[key].type;
    const primaryId = category === 'air' ? null : player.primaryBuildings?.[category];
    const factory = producers.find(b => b.id === primaryId) ?? producers[0];
    const door = factory.pos.add(new Vector(0, factory.h / 2 + 20));
    const unit = createEntity(door.x, door.y, player.id, 'UNIT', key, state);
    if (!isUnit(unit)) throw new Error(`Expected a unit for ${key}`);
    const offset = new Vector((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    // Without a rally point collectors head off to ore and other units clear the door.
    const rally = factory.building.rallyPoint ??
        (isHarvester(unit) ? null : findFreeExitSlot(factory, unit.radius, state, createdEntities));
    return {
        unit: {
            ...unit, pos: door.add(offset),
            movement: rally ? { ...unit.movement, moveTarget: rally, finalDest: rally } : unit.movement
        }
    };
}

export function updateProduction(player: PlayerState, _entities: Record<EntityId, Entity>, state: GameState, cache: EntityCache): { player: PlayerState, createdEntities: Entity[], modifiedEntities: Record<EntityId, Entity> } {
    let nextPlayer = { ...player, queues: { ...player.queues } };
    const createdEntities: Entity[] = [];
    const modifiedEntities: Record<EntityId, Entity> = {};

    // Check if player is eliminated (no buildings AND no MCV)
    // This matches the win condition check in tick()
    // Eliminated players cannot produce anything
    const playerBuildings = cache.buildingsByOwner.get(player.id) || [];
    const hasMCV = cache.mcvs.some(e => e.owner === player.id);

    // If player is eliminated (no buildings AND no MCV), cancel all their production queues
    if (playerBuildings.length === 0 && !hasMCV) {
        // Cancel any pending builds silently (no refund since player is eliminated)
        nextPlayer = {
            ...nextPlayer,
            queues: {
                building: { current: null, progress: 0, invested: 0, queued: [] },
                infantry: { current: null, progress: 0, invested: 0, queued: [] },
                vehicle: { current: null, progress: 0, invested: 0, queued: [] },
                air: { current: null, progress: 0, invested: 0, queued: [] }
            },
            readyToPlace: null
        };
        return { player: nextPlayer, createdEntities, modifiedEntities };
    }

    if (player.readyToPlace && !isRosterItem(player.factionId, player.readyToPlace, 'building')) {
        const stale = RULES.buildings[player.readyToPlace];
        nextPlayer = {
            ...nextPlayer,
            readyToPlace: null,
            credits: nextPlayer.credits + (stale && !stale.hidden ? stale.cost ?? 0 : 0)
        };
    }

    const power = calculatePower(player.id, cache);
    const speedFactor = power.out < power.in ? 0.25 : 1;
    const difficultySpeed = player.isAi ? getDifficultyModifiers(player.difficulty).buildSpeedBonus : 1;

    for (const cat of ['building', 'infantry', 'vehicle', 'air'] as const) {
        const q = nextPlayer.queues[cat];
        if (!q.current) continue;

        // Revalidate after losing production buildings, or loading obsolete queues.
        const data = getRuleData(q.current);
        if (!data || !canBuild(q.current, cat, player.id, cache, player.factionId)) {
            nextPlayer = {
                ...nextPlayer,
                credits: nextPlayer.credits + (q.invested || 0),
                queues: { ...nextPlayer.queues, [cat]: { current: null, progress: 0, invested: 0, queued: [] } }
            };
            continue;
        }

        // Each additional producer increases speed by 50%.
        const validBuildings = RULES.productionBuildings[cat];
        const producers = playerBuildings.filter((b): b is BuildingEntity => isBuilding(b) && validBuildings.includes(b.key));
        const speed = (1 + (producers.length - 1) * 0.5) * speedFactor * difficultySpeed;
        const costPerTick = data.cost / getBuildTicks(q.current) * speed;
        const invested = q.invested ?? 0;
        // A completed aircraft may have to wait for a pad. Never bill it a second time.
        const remaining = Math.max(0, data.cost - invested);
        const spent = q.progress >= 100 ? 0 : Math.min(costPerTick, remaining, nextPlayer.credits);
        const complete = q.progress >= 100 || remaining - spent < 1e-8;
        if (!complete && spent <= 0) continue;
        const progress = complete ? 100 : q.progress + spent / data.cost * 100;
        nextPlayer = {
            ...nextPlayer,
            credits: nextPlayer.credits - spent,
            queues: { ...nextPlayer.queues, [cat]: { ...q, progress, invested: invested + spent } }
        };
        if (!complete) continue;

        let entityId: EntityId | undefined;
        if (cat === 'building') {
            nextPlayer = { ...nextPlayer, readyToPlace: q.current };
        } else {
            const result = spawnUnit(q.current, player, producers, state, createdEntities);
            if (!result) continue;
            createdEntities.push(result.unit);
            entityId = result.unit.id;
            if (result.base) modifiedEntities[result.base.id] = result.base;
        }

        const [current = null, ...queued] = q.queued ?? [];
        nextPlayer = {
            ...nextPlayer,
            queues: { ...nextPlayer.queues, [cat]: { current, progress: 0, invested: 0, queued } }
        };
        if (import.meta.env?.DEV) {
            DebugEvents.emit('production', {
                tick: state.tick, playerId: player.id, entityId,
                data: { action: 'completed', category: cat, key: q.current, queueLength: queued.length }
            });
        }
    }
    return { player: nextPlayer, createdEntities, modifiedEntities };
}

export function startBuild(state: GameState, payload: { category: string; key: string; playerId: number }): GameState {
    const { category, key, playerId } = payload;
    const player = state.players[playerId];
    if (!player) return state;

    // For units (infantry/vehicle/air), use the queue system (AI compatibility)
    if (category === 'infantry' || category === 'vehicle' || category === 'air') {
        return queueUnit(state, { category, key, playerId, count: 1 });
    }

    if (category !== 'building' || player.queues.building.current || player.readyToPlace) return state;
    if (!canBuild(key, category, playerId, state.entities, player.factionId)) return state;

    // Emit production started event
    if (import.meta.env?.DEV) {
        DebugEvents.emit('production', {
            tick: state.tick,
            playerId,
            data: {
                action: 'started',
                category,
                key,
                queueLength: 0
            }
        });
    }

    return {
        ...state,
        players: {
            ...state.players,
            [playerId]: {
                ...player,
                queues: {
                    ...player.queues,
                    [category]: { current: key, progress: 0, invested: 0, queued: [] }
                }
            }
        }
    };
}

export function queueUnit(state: GameState, payload: { category: string; key: string; playerId: number; count: number }): GameState {
    const { category, key, playerId, count } = payload;
    const player = state.players[playerId];
    if (!player) return state;

    // Only infantry, vehicle, and air can be queued
    if (category !== 'infantry' && category !== 'vehicle' && category !== 'air') return state;

    if (!Number.isInteger(count) || count <= 0) return state;
    if (!canBuild(key, category, playerId, state.entities, player.factionId)) return state;

    const q = player.queues[category];
    const existingQueued = q.queued ?? [];
    const currentTotal = (q.current ? 1 : 0) + existingQueued.length;
    let addCount = Math.min(count, 99 - currentTotal);
    if (isDockedAircraftKey(key)) {
        const { total, used } = getAirPads(state.entities, playerId, q);
        addCount = Math.min(addCount, total - used);
    }
    if (addCount <= 0) return state;

    // Create array of items to add
    const itemsToAdd = Array(addCount).fill(key);

    // If nothing is currently building, start the first one
    if (!q.current) {
        // Emit production started event
        if (import.meta.env?.DEV) {
            DebugEvents.emit('production', {
                tick: state.tick,
                playerId,
                data: {
                    action: 'started',
                    category,
                    key: itemsToAdd[0],
                    queueLength: itemsToAdd.length - 1
                }
            });
        }
        return {
            ...state,
            players: {
                ...state.players,
                [playerId]: {
                    ...player,
                    queues: {
                        ...player.queues,
                        [category]: {
                            current: itemsToAdd[0],
                            progress: 0,
                            invested: 0,
                            queued: itemsToAdd.slice(1)
                        }
                    }
                }
            }
        };
    }

    // Otherwise just add to queue
    return {
        ...state,
        players: {
            ...state.players,
            [playerId]: {
                ...player,
                queues: {
                    ...player.queues,
                    [category]: {
                        ...q,
                        queued: [...existingQueued, ...itemsToAdd]
                    }
                }
            }
        }
    };
}

export function dequeueUnit(state: GameState, payload: { category: string; key: string; playerId: number; count: number }): GameState {
    const { category, key, playerId, count } = payload;
    const player = state.players[playerId];
    if (!player) return state;

    // Only infantry, vehicle, and air can be dequeued
    if (category !== 'infantry' && category !== 'vehicle' && category !== 'air') return state;

    const q = player.queues[category as keyof typeof player.queues];
    const existingQueued = q.queued || [];

    // Nothing to dequeue
    if (!q.current && existingQueued.length === 0) return state;

    let toRemove = count;
    const newQueued = [...existingQueued];

    // Remove from end of queue first (LIFO for same item type)
    for (let i = newQueued.length - 1; i >= 0 && toRemove > 0; i--) {
        if (newQueued[i] === key) {
            newQueued.splice(i, 1);
            toRemove--;
        }
    }

    // If we still need to remove more and current item matches
    if (toRemove > 0 && q.current === key) {
        // Cancel current build - refund invested
        if (newQueued.length === 0) {
            // No more items in queue, clear everything
            return {
                ...state,
                players: {
                    ...state.players,
                    [playerId]: {
                        ...player,
                        credits: player.credits + (q.invested || 0),
                        queues: {
                            ...player.queues,
                            [category]: { current: null, progress: 0, invested: 0, queued: [] }
                        }
                    }
                }
            };
        } else {
            // Start next item in queue, refund current invested
            const nextItem = newQueued.shift()!;
            return {
                ...state,
                players: {
                    ...state.players,
                    [playerId]: {
                        ...player,
                        credits: player.credits + (q.invested || 0),
                        queues: {
                            ...player.queues,
                            [category]: {
                                current: nextItem,
                                progress: 0,
                                invested: 0,
                                queued: newQueued
                            }
                        }
                    }
                }
            };
        }
    }

    // Just update the queue (removed items from queue only)
    return {
        ...state,
        players: {
            ...state.players,
            [playerId]: {
                ...player,
                queues: {
                    ...player.queues,
                    [category]: { ...q, queued: newQueued }
                }
            }
        }
    };
}

export function cancelBuild(state: GameState, payload: { category: string; playerId: number }): GameState {
    const { category, playerId } = payload;
    const player = state.players[playerId];
    if (!player) return state;

    if (category !== 'building' && category !== 'infantry' && category !== 'vehicle' && category !== 'air') return state;
    let refund = 0;
    let newQueue = { ...player.queues[category] };
    let newReadyToPlace = player.readyToPlace;
    let newPlacingBuilding = state.placingBuilding;

    if (category === 'building' && player.readyToPlace) {
        const data = RULES.buildings[player.readyToPlace];
        if (data) refund = data.cost;
        newReadyToPlace = null;
        // Also clear placement mode if we're canceling the building being placed
        if (state.placingBuilding === player.readyToPlace) {
            newPlacingBuilding = null;
        }
    } else if (newQueue.current) {
        const data = getRuleData(newQueue.current);
        if (data) {
            // Refund the actual invested credits
            refund = newQueue.invested || 0;
        }
        newQueue = { current: null, progress: 0, invested: 0, queued: [] };
    }

    return {
        ...state,
        players: {
            ...state.players,
            [playerId]: {
                ...player,
                credits: player.credits + refund,
                queues: {
                    ...player.queues,
                    [category]: newQueue
                },
                readyToPlace: newReadyToPlace
            }
        },
        placingBuilding: newPlacingBuilding
    };
}

/**
 * Find a free spot in front of a factory's door for a newly produced unit.
 * Slots fill row by row, centre first, skipping anything occupied by a unit
 * (or a unit already heading there), a building or a rock.
 */
function findFreeExitSlot(
    factory: BuildingEntity,
    radius: number,
    state: GameState,
    createdEntities: Entity[]
): Vector | null {
    const spacing = radius * 2 + 6;
    const firstRowY = factory.pos.y + factory.h / 2 + 20 + spacing;
    const doorX = factory.pos.x;
    const { width, height } = state.config;

    const near: Entity[] = [];
    const reach = Math.max(factory.w, factory.h) + spacing * 6;
    const consider = (e: Entity) => {
        if (e.dead || e.type === 'RESOURCE') return;
        const extent = Math.max(e.radius, (e.w || 0) / 2, (e.h || 0) / 2);
        if (Math.abs(e.pos.x - doorX) > reach + extent || Math.abs(e.pos.y - firstRowY) > reach + extent) {
            // Still consider units heading into the area
            if (!(e.type === 'UNIT' && 'movement' in e && e.movement.moveTarget)) return;
        }
        near.push(e);
    };
    for (const id in state.entities) consider(state.entities[id]);
    for (const e of createdEntities) consider(e);

    const isFree = (p: Vector): boolean => {
        if (p.x < radius || p.y < radius || p.x > width - radius || p.y > height - radius) return false;
        for (const e of near) {
            if (e.type === 'BUILDING' || e.type === 'ROCK') {
                const hw = (e.w || e.radius * 2) / 2 + radius;
                const hh = (e.h || e.radius * 2) / 2 + radius;
                if (Math.abs(p.x - e.pos.x) < hw && Math.abs(p.y - e.pos.y) < hh) return false;
                continue;
            }
            const minDist = e.radius + radius;
            if (e.pos.dist(p) < minDist) return false;
            const mt = e.type === 'UNIT' && 'movement' in e ? e.movement.moveTarget : null;
            if (mt && Math.hypot(mt.x - p.x, mt.y - p.y) < minDist) return false;
        }
        return true;
    };

    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 7; col++) {
            // 0, +1, -1, +2, -2, ...
            const offset = col === 0 ? 0 : (col % 2 === 1 ? 1 : -1) * Math.ceil(col / 2);
            const p = new Vector(doorX + offset * spacing, firstRowY + row * spacing);
            if (isFree(p)) return p;
        }
    }
    // The area in front of the door is taken (e.g. another building): try rings round the factory
    for (let ring = 1; ring <= 4; ring++) {
        const r = Math.max(factory.w, factory.h) / 2 + 20 + ring * spacing;
        const steps = Math.ceil((2 * Math.PI * r) / spacing);
        for (let i = 0; i < steps; i++) {
            // Start below the door and alternate sides
            const k = i === 0 ? 0 : (i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2);
            const angle = Math.PI / 2 + (k * 2 * Math.PI) / steps;
            const p = new Vector(factory.pos.x + Math.cos(angle) * r, factory.pos.y + Math.sin(angle) * r);
            if (isFree(p)) return p;
        }
    }
    return null;
}
