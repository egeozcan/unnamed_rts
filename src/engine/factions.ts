import { RULES, type Faction } from '../data/schemas/index.js';
import type { CollectorKey, DockedAircraftKey, FactionId } from './types.js';

const factions = RULES.meta.factions;
export const DEFAULT_FACTION_ID: FactionId = 'default';
export const factionIds = Object.keys(factions) as FactionId[];

/** Storage, old game states and CLI inputs may contain removed or malformed IDs. */
export function resolveFactionId(value: unknown): FactionId {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(factions, value)
        ? value as FactionId : DEFAULT_FACTION_ID;
}

export function getFaction(value: unknown): Faction {
    return factions[resolveFactionId(value)];
}

export function isRosterItem(factionId: unknown, key: string, category: string): boolean {
    const roster = getFaction(factionId);
    return category === 'building'
        ? roster.buildings.includes(key)
        : roster.units.includes(key) && RULES.units[key].type === category;
}

export function isCollectorKey(key: string): key is CollectorKey {
    return RULES.units[key]?.capacity !== undefined;
}

export function isDockedAircraftKey(key: string): key is DockedAircraftKey {
    return RULES.units[key]?.ammo !== undefined;
}
