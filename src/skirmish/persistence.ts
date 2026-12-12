import { DEFAULT_AI_IMPLEMENTATION_ID } from '../engine/ai/index.js';
import { type FactionId, type PlayerState, type PlayerType } from '../engine/types.js';
import { resolveFactionId } from '../engine/factions.js';
import { setSlotFaction } from '../ui/skirmish-setup.js';

type MapSize = 'small' | 'medium' | 'large' | 'huge';
type Density = 'low' | 'medium' | 'high';

export interface PersistedSkirmishPlayerSlot {
    type: PlayerType;
    aiImplementationId: string;
    factionId?: FactionId;
    team?: PlayerState['team'];
}

export interface PersistedSkirmishSettings {
    version: 1;
    players: PersistedSkirmishPlayerSlot[];
    mapSize: MapSize;
    resourceDensity: Density;
    rockDensity: Density;
    fogOfWarEnabled: boolean;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const PLAYER_TYPES: readonly PlayerType[] = ['human', 'dummy', 'easy', 'medium', 'hard', 'none'];
const MAP_SIZES: readonly MapSize[] = ['small', 'medium', 'large', 'huge'];
const DENSITY_OPTIONS: readonly Density[] = ['low', 'medium', 'high'];

export const SKIRMISH_SETTINGS_STORAGE_KEY = 'unnamed_rts.skirmish_settings.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function asPlayerType(value: unknown): PlayerType | null {
    if (typeof value !== 'string') return null;
    return PLAYER_TYPES.includes(value as PlayerType) ? (value as PlayerType) : null;
}

function asTeam(value: unknown): PlayerState['team'] {
    return value === 'A' || value === 'B' || value === 'C' || value === 'D' ? value : null;
}

function asMapSize(value: unknown): MapSize | null {
    if (typeof value !== 'string') return null;
    return MAP_SIZES.includes(value as MapSize) ? (value as MapSize) : null;
}

function asDensity(value: unknown): Density | null {
    if (typeof value !== 'string') return null;
    return DENSITY_OPTIONS.includes(value as Density) ? (value as Density) : null;
}

function asFogOfWarEnabled(value: unknown): boolean | null {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
        if (value === 'on') return true;
        if (value === 'off') return false;
    }
    return null;
}

function defaultPlayerTypeForSlot(index: number): PlayerType {
    if (index === 0) return 'human';
    if (index === 1) return 'medium';
    return 'none';
}

function hasOption(select: HTMLSelectElement, value: string): boolean {
    return Array.from(select.options).some(option => option.value === value);
}

export function collectSkirmishSettingsFromUI(root: ParentNode = document): PersistedSkirmishSettings {
    const playerSlots = Array.from(root.querySelectorAll('.player-slot'));

    const players: PersistedSkirmishPlayerSlot[] = playerSlots.map((slot, index) => {
        const typeSelect = slot.querySelector('.player-type') as HTMLSelectElement | null;
        const aiSelect = slot.querySelector('.ai-implementation') as HTMLSelectElement | null;
        const teamSelect = slot.querySelector('.player-team') as HTMLSelectElement | null;

        const type = asPlayerType(typeSelect?.value) ?? defaultPlayerTypeForSlot(index);
        const aiImplementationId = (aiSelect?.value || '').trim() || DEFAULT_AI_IMPLEMENTATION_ID;
        const factionId = resolveFactionId(slot.querySelector<HTMLSelectElement>('.player-faction')?.value);
        return { type, aiImplementationId, factionId, team: asTeam(teamSelect?.value) };
    });

    const mapSizeSelect = root.querySelector('#map-size') as HTMLSelectElement | null;
    const resourceDensitySelect = root.querySelector('#resource-density') as HTMLSelectElement | null;
    const rockDensitySelect = root.querySelector('#rock-density') as HTMLSelectElement | null;
    const fogOfWarSelect = root.querySelector('#fog-of-war') as HTMLSelectElement | null;

    return {
        version: 1,
        players,
        mapSize: asMapSize(mapSizeSelect?.value) ?? 'medium',
        resourceDensity: asDensity(resourceDensitySelect?.value) ?? 'medium',
        rockDensity: asDensity(rockDensitySelect?.value) ?? 'medium',
        fogOfWarEnabled: asFogOfWarEnabled(fogOfWarSelect?.value) ?? true
    };
}

export function normalizePersistedSkirmishSettings(
    value: unknown,
    slotCount: number
): PersistedSkirmishSettings | null {
    if (!isRecord(value)) return null;

    const hasRelevantField = 'players' in value || 'mapSize' in value || 'resourceDensity' in value || 'rockDensity' in value || 'fogOfWarEnabled' in value;
    if (!hasRelevantField) return null;

    const rawPlayers = Array.isArray(value.players) ? value.players : [];

    const players: PersistedSkirmishPlayerSlot[] = Array.from({ length: slotCount }, (_, index) => {
        const rawSlot = rawPlayers[index];
        const defaultType = defaultPlayerTypeForSlot(index);

        if (!isRecord(rawSlot)) {
            return {
                type: defaultType,
                factionId: resolveFactionId(undefined),
                aiImplementationId: DEFAULT_AI_IMPLEMENTATION_ID,
                team: null
            };
        }

        return {
            type: asPlayerType(rawSlot.type) ?? defaultType,
            aiImplementationId: typeof rawSlot.aiImplementationId === 'string' && rawSlot.aiImplementationId.trim().length > 0
                ? rawSlot.aiImplementationId
                : DEFAULT_AI_IMPLEMENTATION_ID,
            factionId: resolveFactionId(rawSlot.factionId),
            team: asTeam(rawSlot.team)
        };
    });

    return {
        version: 1,
        players,
        mapSize: asMapSize(value.mapSize) ?? 'medium',
        resourceDensity: asDensity(value.resourceDensity) ?? 'medium',
        rockDensity: asDensity(value.rockDensity) ?? 'medium',
        fogOfWarEnabled: asFogOfWarEnabled(value.fogOfWarEnabled) ?? true
    };
}

export function applySkirmishSettingsToUI(
    settings: PersistedSkirmishSettings,
    root: ParentNode = document
): void {
    const slots = Array.from(root.querySelectorAll('.player-slot'));

    slots.forEach((slot, index) => {
        const typeSelect = slot.querySelector('.player-type') as HTMLSelectElement | null;
        const slotSettings = settings.players[index];

        if (!slotSettings) return;

        if (typeSelect && hasOption(typeSelect, slotSettings.type)) {
            typeSelect.value = slotSettings.type;
        }

        setSlotFaction(slot, slotSettings.factionId, slotSettings.aiImplementationId);

        const teamSelect = slot.querySelector('.player-team') as HTMLSelectElement | null;
        if (teamSelect && slotSettings.team && hasOption(teamSelect, slotSettings.team)) {
            teamSelect.value = slotSettings.team;
        } else if (teamSelect) {
            teamSelect.value = '';
        }
    });

    const mapSizeSelect = root.querySelector('#map-size') as HTMLSelectElement | null;
    if (mapSizeSelect && hasOption(mapSizeSelect, settings.mapSize)) {
        mapSizeSelect.value = settings.mapSize;
    }

    const resourceDensitySelect = root.querySelector('#resource-density') as HTMLSelectElement | null;
    if (resourceDensitySelect && hasOption(resourceDensitySelect, settings.resourceDensity)) {
        resourceDensitySelect.value = settings.resourceDensity;
    }

    const rockDensitySelect = root.querySelector('#rock-density') as HTMLSelectElement | null;
    if (rockDensitySelect && hasOption(rockDensitySelect, settings.rockDensity)) {
        rockDensitySelect.value = settings.rockDensity;
    }

    const fogOfWarSelect = root.querySelector('#fog-of-war') as HTMLSelectElement | null;
    if (fogOfWarSelect) {
        fogOfWarSelect.value = settings.fogOfWarEnabled ? 'on' : 'off';
    }
}

export function loadSkirmishSettingsFromStorage(
    storage: StorageLike,
    slotCount: number
): PersistedSkirmishSettings | null {
    try {
        const raw = storage.getItem(SKIRMISH_SETTINGS_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as unknown;
        return normalizePersistedSkirmishSettings(parsed, slotCount);
    } catch {
        return null;
    }
}

export function saveSkirmishSettingsToStorage(
    storage: StorageLike,
    settings: PersistedSkirmishSettings
): void {
    try {
        storage.setItem(SKIRMISH_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
        // Best-effort persistence; ignore quota/security failures.
    }
}
