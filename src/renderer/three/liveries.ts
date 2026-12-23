import { RULES } from '../../data/schemas/index.js';
import { getFaction, factionIds } from '../../engine/factions.js';
import type { FactionId } from '../../engine/types.js';
import type { Finish } from './materials.js';
import { C } from './palette.js';
import type { Livery } from './shape.js';
import { harbour } from './harbour.js';
import { TIDE } from './tidebound.js';

const FINISH_BY_FACTION: Partial<Record<FactionId, Finish>> = { default: 'vanguard', tidebound: 'tidebound' };

const unitFinishes = new Map<string, Finish>(factionIds.flatMap(faction =>
    getFaction(faction).units.map(key => [key, FINISH_BY_FACTION[faction] ?? 'vanguard'] as const)));

/** Buildings without a harbour version (captured, or added later) are clad in shell, brass and sea glass instead. */
const TIDEBOUND_STRUCTURES: Livery = new Map<number, number>([
    [C.concrete, TIDE.ivory],
    [C.concreteDark, TIDE.slate],
    [C.slab, TIDE.quay],
    [C.armor, TIDE.ivory],
    [C.armorLight, TIDE.ivory],
    [C.armorDark, TIDE.slate],
    [C.camo, TIDE.silk],
    [C.webbing, TIDE.quay],
    [C.steel, TIDE.ivoryShade],
    [C.steelDark, TIDE.slate],
    [C.gunmetal, TIDE.keel],
    [C.obsidian, TIDE.keel],
    [C.tarmac, TIDE.slate],
    [C.tarmacLight, TIDE.quay],
    [C.hazard, TIDE.brass],
    [C.orange, TIDE.brass],
    [C.olive, TIDE.ivory],
    [C.sand, TIDE.ivoryShade],
    [C.dirt, TIDE.quay],
    [C.white, TIDE.ivory],
    [C.glass, TIDE.sea],
    [C.energyGreen, TIDE.sea],
    [C.energyBlue, TIDE.sea],
    [C.amber, TIDE.ember],
]);

/** Units keep the finish of the faction that designed them, even when captured. Structures follow their owner. */
export function finishOf(key: string, owner: FactionId | undefined): Finish {
    const unit = unitFinishes.get(key);
    if (unit) return unit;
    if (!RULES.buildings[key]) return 'neutral';
    return owner === 'tidebound' ? 'tidebound' : 'structure';
}

export function liveryOf(key: string, owner: FactionId | undefined): Livery | undefined {
    return RULES.buildings[key] && !harbour[key] && owner === 'tidebound' ? TIDEBOUND_STRUCTURES : undefined;
}
