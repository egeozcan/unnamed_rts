import type rules from '../data/rules.json';
import {
    type MovementComponent,
    type CombatComponent,
    type HarvesterComponent,
    type EngineerComponent,
    type HijackerComponent,
    type BuildingStateComponent,
    type WellComponent,
    type AirUnitComponent,
    type AirBaseComponent,
    type InductionRigComponent,
    type DemoTruckComponent,
    type AttackStance
} from './components.js';

export type PlayerId = string;
export type EntityId = string;

export interface Position {
    readonly x: number;
    readonly y: number;
}

export class Vector {
    readonly x: number;
    readonly y: number;

    constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
    }

    add(v: Vector): Vector {
        return new Vector(this.x + v.x, this.y + v.y);
    }

    sub(v: Vector): Vector {
        return new Vector(this.x - v.x, this.y - v.y);
    }

    mag(): number {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }

    dot(other: Vector): number {
        return this.x * other.x + this.y * other.y;
    }

    norm(): Vector {
        const m = this.mag();
        return m === 0 ? new Vector(0, 0) : new Vector(this.x / m, this.y / m);
    }

    scale(s: number): Vector {
        return new Vector(this.x * s, this.y * s);
    }

    dist(v: Vector): number {
        return Math.sqrt(Math.pow(this.x - v.x, 2) + Math.pow(this.y - v.y, 2));
    }
}

// ============ KEY TYPES ============
// Type-safe keys for each entity category

export type FactionId = keyof typeof rules.meta.factions;
type UnitRules = typeof rules.units;
export type UnitKey = keyof UnitRules;
type KeysWith<Field extends string> = {
    [K in UnitKey]: Field extends keyof UnitRules[K] ? K : never
}[UnitKey];
export type CollectorKey = KeysWith<'capacity'>;
export type DockedAircraftKey = KeysWith<'ammo'>;
export type CombatUnitKey = Exclude<UnitKey, CollectorKey | DockedAircraftKey | 'demo_truck'>;

export type BuildingKey =
    | 'conyard' | 'power' | 'refinery' | 'barracks' | 'factory'
    | 'turret' | 'sam_site' | 'pillbox' | 'obelisk' | 'tech' | 'airforce_command' | 'service_depot'
    | 'induction_rig_deployed';

export type ResourceKey = 'ore';
export type RockKey = 'rock';
export type WellKey = 'well';

export type EntityType = 'UNIT' | 'BUILDING' | 'RESOURCE' | 'ROCK' | 'WELL';

// ============ BASE ENTITY ============
// Properties shared by all entity types

export interface BaseEntity {
    readonly id: EntityId;
    readonly owner: number; // 0-7 = players, -1 = neutral
    readonly pos: Vector;
    readonly prevPos: Vector;
    readonly hp: number;
    readonly maxHp: number;
    readonly w: number;
    readonly h: number;
    readonly radius: number;
    readonly dead: boolean;
}

// ============ UNIT ENTITIES ============

// Combat units (all units except harvester, harrier, and demo_truck which have their own interfaces)
export interface CombatUnit extends BaseEntity {
    readonly type: 'UNIT';
    readonly key: CombatUnitKey;
    readonly movement: MovementComponent;
    readonly combat: CombatComponent;
    readonly engineer?: EngineerComponent; // Only for engineer units
    readonly hijacker?: HijackerComponent; // Only for hijacker units
}

// Harvester units (special unit with harvesting capability)
export interface HarvesterUnit extends BaseEntity {
    readonly type: 'UNIT';
    readonly key: CollectorKey;
    readonly movement: MovementComponent;
    readonly combat: CombatComponent;
    readonly harvester: HarvesterComponent;
}

// Air units (harriers that dock and reload)
export interface AirUnit extends BaseEntity {
    readonly type: 'UNIT';
    readonly key: DockedAircraftKey;
    readonly movement: MovementComponent;
    readonly combat: CombatComponent;
    readonly airUnit: AirUnitComponent;
}

// Demo truck units (suicide vehicle that explodes on impact or death)
export interface DemoTruckUnit extends BaseEntity {
    readonly type: 'UNIT';
    readonly key: 'demo_truck';
    readonly movement: MovementComponent;
    readonly combat: CombatComponent;
    readonly demoTruck: DemoTruckComponent;
}

export type UnitEntity = CombatUnit | HarvesterUnit | AirUnit | DemoTruckUnit;

// ============ BUILDING ENTITIES ============

export interface BuildingEntity extends BaseEntity {
    readonly type: 'BUILDING';
    readonly key: BuildingKey;
    readonly combat?: CombatComponent; // Only for defense buildings (turret, sam_site, etc.)
    readonly building: BuildingStateComponent;
    readonly airBase?: AirBaseComponent; // Only for airforce_command
    readonly inductionRig?: InductionRigComponent; // Only for induction_rig_deployed
}

// ============ STATIC ENTITIES ============

export interface ResourceEntity extends BaseEntity {
    readonly type: 'RESOURCE';
    readonly key: ResourceKey;
}

export interface RockEntity extends BaseEntity {
    readonly type: 'ROCK';
    readonly key: RockKey;
}

export interface WellEntity extends BaseEntity {
    readonly type: 'WELL';
    readonly key: WellKey;
    readonly well: WellComponent;
}

// ============ DISCRIMINATED UNION ============

export type Entity = UnitEntity | BuildingEntity | ResourceEntity | RockEntity | WellEntity;

// Re-export component types for convenience
export type {
    MovementComponent,
    CombatComponent,
    HarvesterComponent,
    EngineerComponent,
    HijackerComponent,
    BuildingStateComponent,
    WellComponent,
    AirUnitComponent,
    AirBaseComponent,
    AirUnitState,
    InductionRigComponent,
    DemoTruckComponent,
    AttackStance
} from './components.js';

export type ProjectileArchetype = 'hitscan' | 'rocket' | 'artillery' | 'missile' | 'ballistic' | 'grenade';

export interface Projectile {
    readonly ownerId: EntityId;
    readonly pos: Vector;
    readonly vel: Vector;
    readonly targetId: EntityId;
    readonly speed: number;
    readonly damage: number;
    readonly splash: number;
    readonly type: string;
    readonly weaponType?: string;
    readonly dead: boolean;
    readonly archetype: ProjectileArchetype;
    readonly hp: number;
    readonly maxHp: number;
    readonly arcHeight: number;
    readonly startPos: Vector;
    /** Ground point the shot was aimed at (target position at fire time) */
    readonly targetPos?: Vector;
    readonly trailPoints: readonly Vector[];
}

export interface Particle {
    readonly pos: Vector;
    readonly vel: Vector;
    readonly life: number;
    readonly color: string;
    readonly text?: string;
}

/**
 * Something the renderer should show an effect for. Emitted by the tick (never in headless mode) and
 * kept for VISUAL_EVENT_TTL ticks, so a renderer that only draws every few ticks still sees each one.
 */
export type VisualEvent =
    | {
        readonly kind: 'fire';
        readonly tick: number;
        readonly sourceId: EntityId;
        readonly targetId: EntityId;
        readonly weaponType: string;
        readonly archetype: ProjectileArchetype;
    }
    | {
        /** A projectile hit, burst on the ground, or was shot down ('intercepted') */
        readonly kind: 'impact';
        readonly tick: number;
        readonly x: number;
        readonly y: number;
        readonly weaponType: string;
        readonly archetype: ProjectileArchetype;
        readonly splash: number;
        readonly damage: number;
        /** The hit happened at aircraft altitude */
        readonly air: boolean;
        readonly intercepted?: boolean;
    }
    | {
        readonly kind: 'destroyed';
        readonly tick: number;
        readonly x: number;
        readonly y: number;
        readonly entityType: 'UNIT' | 'BUILDING';
        readonly key: string;
        readonly owner: number;
        readonly rotation: number;
        readonly radius: number;
        readonly air: boolean;
    };

export const VISUAL_EVENT_TTL = 30;

export interface ExplosionEvent {
    readonly pos: Vector;
    readonly damage: number;
    readonly radius: number;
    readonly ownerId: number;
    readonly sourceId: EntityId;
}

export interface ProductionQueue {
    readonly current: string | null;
    readonly progress: number;
    readonly invested: number;  // Credits already spent on this item
    readonly queued?: readonly string[];  // Queued items waiting to be built (max 99 total)
}

export interface Camera {
    readonly x: number;
    readonly y: number;
    readonly shakeIntensity?: number;
    readonly shakeDuration?: number;
}

export type GameMode = 'menu' | 'game' | 'demo' | 'paused';

// Player type for skirmish configuration
export type PlayerType = 'human' | 'dummy' | 'easy' | 'medium' | 'hard' | 'none';

export type AIImplementationId = string;

// Skirmish configuration for game setup
export interface SkirmishConfig {
    readonly players: Array<{
        slot: number;
        type: PlayerType;
        color: string;
        aiImplementationId?: AIImplementationId;
        factionId?: FactionId;
        team?: 'A' | 'B' | 'C' | 'D' | null;
    }>;
    readonly mapSize: 'small' | 'medium' | 'large' | 'huge';
    readonly resourceDensity: 'low' | 'medium' | 'high';
    readonly rockDensity: 'low' | 'medium' | 'high';
    readonly fogOfWarEnabled?: boolean;
}

export interface PlayerState {
    readonly id: number; // Changed to number to match owner
    readonly isAi: boolean;
    readonly difficulty: 'dummy' | 'easy' | 'medium' | 'hard';
    readonly aiImplementationId?: AIImplementationId;
    readonly factionId?: FactionId;
    readonly color: string;
    readonly credits: number;
    readonly maxPower: number;
    readonly usedPower: number;
    readonly queues: {
        building: ProductionQueue;
        infantry: ProductionQueue;
        vehicle: ProductionQueue;
        air: ProductionQueue;
    };
    readonly readyToPlace: string | null;
    readonly primaryBuildings?: {
        infantry: EntityId | null;  // Primary barracks
        vehicle: EntityId | null;   // Primary factory
    };
    readonly team: 'A' | 'B' | 'C' | 'D' | null;
}

export interface MapConfig {
    readonly width: number;
    readonly height: number;
    readonly resourceDensity: 'low' | 'medium' | 'high';
    readonly rockDensity: 'low' | 'medium' | 'high';
}

export interface Power {
    readonly in: number;  // consumption
    readonly out: number; // production
}

export interface CommandIndicator {
    readonly pos: Vector;
    readonly type: 'move' | 'attack' | 'attack_move';
    readonly startTick: number;
}

export interface GameState {
    readonly running: boolean;
    readonly mode: GameMode;
    readonly sellMode: boolean;
    readonly repairMode: boolean;
    readonly difficulty: 'easy' | 'hard';
    readonly tick: number;

    readonly camera: Camera;
    readonly zoom: number;

    readonly entities: Record<EntityId, Entity>; // Changed to Record for easier ID lookup
    readonly projectiles: Projectile[];
    readonly particles: Particle[];
    /** Recent fire / impact / destruction events for visual effects (see VisualEvent) */
    readonly visualEvents?: readonly VisualEvent[];
    readonly selection: EntityId[]; // Store IDs
    // A non-own entity clicked for inspection (shown in the selection panel, never commanded)
    readonly inspectedId?: EntityId | null;

    readonly placingBuilding: string | null;

    readonly players: Record<number, PlayerState>; // Replaces money/power/production

    readonly winner: number | null;
    readonly config: MapConfig;

    readonly debugMode: boolean;
    readonly showMinimap: boolean;
    readonly showBirdsEye: boolean;
    readonly notification?: { text: string; type: 'info' | 'error'; tick: number } | null;
    readonly attackMoveMode: boolean;
    readonly commandIndicator?: CommandIndicator | null;
    readonly headless?: boolean;
    readonly fogOfWar: Record<number, Uint8Array>;
}

// Discriminated union for all game actions
export type Action =
    | { type: 'TICK' }
    | { type: 'COMMAND_MOVE'; payload: { unitIds: EntityId[]; x: number; y: number } }
    | { type: 'COMMAND_ATTACK'; payload: { unitIds: EntityId[]; targetId: EntityId; x?: number; y?: number } }
    | { type: 'START_BUILD'; payload: { category: string; key: string; playerId: number } }
    | { type: 'PLACE_BUILDING'; payload: { key: string; x: number; y: number; playerId: number } }
    | { type: 'CANCEL_BUILD'; payload: { category: string; playerId: number } }
    | { type: 'CANCEL_PLACEMENT' }
    | { type: 'SELECT_UNITS'; payload: EntityId[] }
    | { type: 'SELL_BUILDING'; payload: { buildingId: EntityId; playerId: number } }
    | { type: 'TOGGLE_SELL_MODE' }
    | { type: 'TOGGLE_REPAIR_MODE' }
    | { type: 'START_REPAIR'; payload: { buildingId: EntityId; playerId: number } }
    | { type: 'STOP_REPAIR'; payload: { buildingId: EntityId; playerId: number } }
    | { type: 'TOGGLE_DEBUG' }
    | { type: 'TOGGLE_MINIMAP' }
    | { type: 'TOGGLE_BIRDS_EYE' }
    | { type: 'DEPLOY_MCV'; payload: { unitId: EntityId } }
    | { type: 'DEPLOY_INDUCTION_RIG'; payload: { unitId: EntityId; wellId: EntityId } }
    | { type: 'COMMAND_DEPLOY_RIG'; payload: { unitId: EntityId; wellId: EntityId } }
    | { type: 'INSPECT_ENTITY'; payload: EntityId | null }
    | { type: 'QUEUE_UNIT'; payload: { category: string; key: string; playerId: number; count: number } }
    | { type: 'DEQUEUE_UNIT'; payload: { category: string; key: string; playerId: number; count: number } }
    | { type: 'COMMAND_ATTACK_MOVE'; payload: { unitIds: EntityId[]; x: number; y: number } }
    | { type: 'COMMAND_UNGARRISON'; payload: { unitIds: EntityId[] } }
    | { type: 'COMMAND_STOP'; payload: { unitIds: EntityId[] } }
    | { type: 'SET_STANCE'; payload: { unitIds: EntityId[]; stance: AttackStance } }
    | { type: 'TOGGLE_ATTACK_MOVE_MODE' }
    | { type: 'SET_RALLY_POINT'; payload: { buildingId: EntityId; x: number; y: number } }
    | { type: 'SET_PRIMARY_BUILDING'; payload: { buildingId: EntityId; category: 'infantry' | 'vehicle'; playerId: number } };

// Helper type to extract action type strings
export type ActionType = Action['type'];

// Helper type to extract payload from a specific action type
export type ActionPayload<T extends ActionType> = Extract<Action, { type: T }> extends { payload: infer P } ? P : never;

// Type guard to narrow action type and access payload safely
export function isActionType<T extends ActionType>(action: Action, type: T): action is Extract<Action, { type: T }> {
    return action.type === type;
}

// Constants
export const MAP_WIDTH = 3000;
export const MAP_HEIGHT = 3000;
export const TILE_SIZE = 40;
export const GRID_W = Math.ceil(MAP_WIDTH / TILE_SIZE);
export const GRID_H = Math.ceil(MAP_HEIGHT / TILE_SIZE);
export const BUILD_RADIUS = 400;

// Maximum players supported
export const MAX_PLAYERS = 8;

// Player colors for up to 8 players
export const PLAYER_COLORS = [
    '#4488ff', // Blue
    '#ff4444', // Red
    '#44ff88', // Green
    '#ffcc44', // Yellow
    '#ff44ff', // Magenta
    '#44ffff', // Cyan
    '#ff8844', // Orange
    '#8844ff', // Purple
];

// Map size presets
export const MAP_SIZES = {
    small: { width: 2000, height: 2000 },      // 2 players
    medium: { width: 3000, height: 3000 },     // 2-4 players
    large: { width: 4000, height: 4000 },      // 4-6 players
    huge: { width: 5000, height: 5000 }        // 6-8 players
};

// Density settings
export const DENSITY_SETTINGS = {
    low: { resources: 80, rocks: 15 },
    medium: { resources: 150, rocks: 30 },
    high: { resources: 250, rocks: 50 }
};

// Well density settings
export const WELL_DENSITY_SETTINGS = {
    none: 0,
    low: 2,
    medium: 4,
    high: 6
};

// Legacy colors for backwards compatibility
export const PLAYER_COLOR = PLAYER_COLORS[0];
export const ENEMY_COLOR = PLAYER_COLORS[1];
