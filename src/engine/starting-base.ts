import { getFaction } from './factions.js';
import { createEntity } from './reducers/helpers.js';
import type { Entity, EntityId, PlayerState, Vector } from './types.js';

/** Stable IDs keep browser, replay and simulation starts identical without consuming map RNG. */
export function createStartingBase(player: PlayerState, positions: readonly Vector[], index: number): Record<EntityId, Entity> {
    const { id, factionId } = player;
    const pos = positions[index];
    // Use the physical position, independent of the player's slot in the lobby.
    const offsetX = positions.length === 2 && index === 1 ? -80 : 80;
    const yard = createEntity(pos.x, pos.y, id, 'BUILDING', 'conyard', { tick: 0 }, `cy_p${id}`);
    const collector = createEntity(pos.x + offsetX, pos.y + 50, id, 'UNIT', getFaction(factionId).collector,
        { tick: 0 }, `harv_p${id}`);
    return { [yard.id]: yard, [collector.id]: collector };
}
