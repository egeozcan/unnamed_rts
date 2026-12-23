import { RULES } from '../../data/schemas/index.js';
import { createEntity, INITIAL_STATE } from '../../engine/reducer.js';
import { factionIds, getFaction } from '../../engine/factions.js';
import { type Entity, type FactionId, type GameState, Vector } from '../../engine/types.js';
import { isAirUnit } from '../../engine/entity-helpers.js';
import { isUnit } from '../../engine/type-guards.js';
import { Scene3D } from '../../renderer/three/scene.js';
import { heightToScreenLift } from '../../renderer/three/projection.js';

/**
 * Page-side half of capture.mjs: poses units and buildings in the real game scene (Scene3D), so that
 * models, materials, lighting and ground can be judged exactly as the player sees them.
 */

const MAP = 3000;
/** Three-quarter heading (nose toward the lower right), so the camera sees front, side and top. */
const HERO = Math.PI / 4;

interface Shot {
    readonly entities: readonly Entity[];
    readonly labels?: readonly { x: number; y: number; text: string }[];
    readonly x: number;
    readonly y: number;
    readonly zoom: number;
    readonly width: number;
    readonly height: number;
    /** Players that field the Tidebound (their structures wear its livery). */
    readonly tidebound?: readonly number[];
}

let nextId = 0;
function place(key: string, x: number, y: number, owner: number, heading = HERO, aim = heading): Entity {
    const type = RULES.units[key] ? 'UNIT' : RULES.buildings[key] ? 'BUILDING' : 'RESOURCE';
    const entity = createEntity(x, y, owner, type, key, INITIAL_STATE, `review_${nextId++}`);
    if (isUnit(entity)) {
        const posed = {
            ...entity, movement: { ...entity.movement, rotation: heading },
            ...(entity.combat && { combat: { ...entity.combat, turretAngle: aim } }),
            ...(isAirUnit(entity) && { airUnit: { ...entity.airUnit, state: 'flying' } }),
        };
        return posed as Entity;
    }
    if (entity.type === 'BUILDING' && entity.combat) {
        return { ...entity, combat: { ...entity.combat, turretAngle: aim + Math.PI / 2 } } as Entity;
    }
    return entity;
}

const unitsOf = (faction: FactionId, infantry: boolean): string[] =>
    getFaction(faction).units.filter(key => (RULES.units[key].type === 'infantry') === infantry);

/** Labelled grid of models. */
function sheet(keys: readonly string[], owner: number, columns: number, cell: number, zoom: number, heading = HERO): Shot {
    // Headroom for tall models, whose height is drawn up the screen, and a caption line below
    const x0 = 600, y0 = 600, row = cell * 1.3;
    const entities: Entity[] = [], labels: { x: number; y: number; text: string }[] = [];
    keys.forEach((key, i) => {
        const x = x0 + (i % columns + 0.5) * cell, y = y0 + (Math.floor(i / columns) + 0.66) * row;
        entities.push(place(key, x, y, owner, heading));
        labels.push({ x, y: y + row * 0.27, text: (RULES.units[key] ?? RULES.buildings[key]).name });
    });
    const rows = Math.ceil(keys.length / columns);
    return { entities, labels, x: x0, y: y0, zoom, width: columns * cell * zoom, height: Math.round(rows * row * zoom) };
}

/** Same key at eight headings: checks that a silhouette holds up from every side. */
function turntable(keys: readonly string[], owner: number, cell: number, zoom: number): Shot {
    const x0 = 600, y0 = 600;
    const entities = keys.flatMap((key, r) => Array.from({ length: 8 }, (_, i) =>
        place(key, x0 + (i + 0.5) * cell, y0 + (r + 0.55) * cell, owner, i * Math.PI / 4)));
    const labels = keys.map((key, r) => ({ x: x0 + 18, y: y0 + (r + 0.95) * cell, text: RULES.units[key].name }));
    return { entities, labels, x: x0, y: y0, zoom, width: 8 * cell * zoom, height: keys.length * cell * zoom };
}

/** Two armies facing off, with a base behind each, at the zoom people play at. */
function battle(owners: readonly [number, number], zoom: number, width: number, height: number, base: boolean): Shot {
    const x0 = 500, y0 = 500, w = width / zoom, h = height / zoom;
    const entities: Entity[] = [];
    factionIds.slice(0, 2).forEach((faction, side) => {
        const direction = side === 0 ? 1 : -1;
        const front = x0 + w / 2 - direction * 55;
        const heading = side === 0 ? 0 : Math.PI;
        const crew = unitsOf(faction, true), armor = unitsOf(faction, false);
        const columns: { keys: string[]; step: number; gap: number }[] = [
            { keys: [...crew, ...crew].slice(0, Math.floor(h / 44)), step: 44, gap: 0 },
            { keys: armor.slice(0, Math.ceil(armor.length / 2)), step: 62, gap: 58 },
            { keys: armor.slice(Math.ceil(armor.length / 2)), step: 62, gap: 128 },
        ];
        for (const { keys, step, gap } of columns) {
            keys.forEach((key, i) => entities.push(place(key, front - direction * gap,
                y0 + h / 2 + (i - (keys.length - 1) / 2) * step + side * 8, owners[side], heading + Math.sin(i * 2.4) * 0.35, heading + Math.sin(i * 1.7) * 0.5)));
        }
        if (base) {
            const buildings = getFaction(faction).buildings;
            buildings.slice(0, 8).forEach((key, i) => entities.push(place(key, front - direction * (235 + Math.floor(i / 4) * 125), y0 + h / 2 + (i % 4 - 1.5) * 125, owners[side], heading)));
        }
    });
    for (let i = 0; i < 9; i++) entities.push(place('ore', x0 + w / 2 + (i % 3 - 1) * 26, y0 + h - 150 / zoom + Math.floor(i / 3) * 24, -1));
    return { entities, x: x0, y: y0, zoom, width, height, tidebound: owners[0] === owners[1] ? [] : [owners[1]] };
}

const shots: Record<string, () => Shot> = {
    vanguard_vehicles: () => sheet(unitsOf('default', false), 0, 5, 76, 5),
    tidebound_vehicles: () => sheet(unitsOf('tidebound', false), 0, 4, 76, 5),
    vanguard_infantry: () => sheet(unitsOf('default', true), 0, 5, 34, 10),
    tidebound_infantry: () => sheet(unitsOf('tidebound', true), 0, 5, 34, 10),
    buildings: () => sheet(['conyard', ...getFaction('default').buildings, 'induction_rig_deployed'], 0, 5, 140, 2.6),
    buildings_tidebound: () => ({ ...sheet(['conyard', ...getFaction('tidebound').buildings], 0, 5, 140, 2.6), tidebound: [0] }),
    battle_same_color: () => battle([0, 0], 2, 1600, 1000, false),
    battle_play: () => battle([0, 1], 1.4, 1600, 1000, true),
    battle_far: () => battle([3, 5], 0.8, 1600, 1000, true),
    turn_vanguard: () => turntable(['light', 'heavy', 'mammoth', 'stealth', 'jeep', 'harvester'], 1, 56, 3.4),
    turn_tidebound: () => turntable(['skipjack', 'manta', 'veil', 'breaker', 'chime', 'dredger'], 1, 56, 3.4),
};

const view = document.getElementById('view') as HTMLElement;
const overlay = document.getElementById('overlay') as HTMLCanvasElement;
const scene = new Scene3D(view, overlay);
let tick = 0;

function show(name: string): { width: number; height: number } {
    const shot = shots[name]();
    const width = Math.round(shot.width), height = Math.round(shot.height);
    const config = { ...INITIAL_STATE.config, width: MAP, height: MAP };
    const entities = Object.fromEntries(shot.entities.map(e => [e.id, e]));
    const players = Object.fromEntries(Array.from({ length: 8 }, (_, id) =>
        [id, { ...INITIAL_STATE.players[0], id, factionId: shot.tidebound?.includes(id) ? 'tidebound' as const : 'default' as const }]));
    const dpr = window.devicePixelRatio;
    view.style.width = `${width}px`;
    view.style.height = `${height}px`;
    overlay.width = width * dpr;
    overlay.height = height * dpr;
    overlay.style.width = `${width}px`;
    overlay.style.height = `${height}px`;
    scene.setSize(width, height);
    // Two frames: the first builds the models, the second settles the per-entity animation
    for (let i = 0; i < 2; i++) {
        const state: GameState = { ...INITIAL_STATE, tick: ++tick, config, entities, players };
        scene.render({
            state, entities: shot.entities, camera: new Vector(shot.x, shot.y), zoom: shot.zoom, width, height,
            fogGrid: undefined, localPlayerId: null, placement: null,
        });
    }
    const ctx = overlay.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillStyle = '#fff';
    for (const label of shot.labels ?? []) {
        const x = (label.x - shot.x) * shot.zoom, y = (label.y - shot.y) * shot.zoom - heightToScreenLift(0, shot.zoom);
        ctx.strokeText(label.text, x, y);
        ctx.fillText(label.text, x, y);
    }
    return { width, height };
}

declare global {
    interface Window { review: { names: string[]; show: typeof show } }
}
window.review = { names: Object.keys(shots), show };
