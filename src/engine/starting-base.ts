import { getFaction } from './factions.js';
import { createEntity } from './reducers/helpers.js';
import type { Entity, EntityId, PlayerState, Vector } from './types.js';

/** Stable IDs keep browser, replay and simulation starts identical without consuming map RNG. */
export function createStartingBase(player: PlayerState, pos: Vector): Record<EntityId, Entity> {
    const { id, factionId } = player;
    const yard = createEntity(pos.x, pos.y, id, 'BUILDING', 'conyard', { tick: 0 }, `cy_p${id}`);
    const collector = createEntity(pos.x + 80, pos.y + 50, id, 'UNIT', getFaction(factionId).collector,
        { tick: 0 }, `harv_p${id}`);
    return { [yard.id]: yard, [collector.id]: collector };
}
