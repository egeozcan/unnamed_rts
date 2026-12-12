import { describe, expect, it } from 'vitest';
import { RULES } from '../../src/data/schemas';
import { createEntity, INITIAL_STATE, update } from '../../src/engine/reducer';
import { isUnit } from '../../src/engine/type-guards';
import { updateWake } from '../../src/engine/reducers/wake';
import { createTestBuilding } from '../../src/engine/test-utils';
import type { Entity, GameState, UnitEntity, UnitKey } from '../../src/engine/types';

function unit(key: UnitKey, id = 'crew', x = 500, owner = 0): UnitEntity {
    const e = createEntity(x, 500, owner, 'UNIT', key, INITIAL_STATE, id);
    if (!isUnit(e)) throw new Error('Expected unit');
    return e;
}

function hold(u: UnitEntity): UnitEntity {
    return { ...u, combat: { ...u.combat, stance: 'hold_ground' } };
}

function game(...actors: Entity[]): GameState {
    const entities = {
        a: createTestBuilding({ id: 'a', key: 'conyard', x: 150, y: 150 }),
        b: createTestBuilding({ id: 'b', key: 'conyard', owner: 1, x: 1800, y: 1800 }),
        ...Object.fromEntries(actors.map(e => [e.id, e]))
    };
    return { ...INITIAL_STATE, entities, running: true, headless: true };
}

const tick = (state: GameState) => update(state, { type: 'TICK' });
const beacon = () => hold(unit('tuner', 'source', 565));

describe('Wake', () => {
    it('requires 120 capped movement ticks even when reversing, and locks after discharge', () => {
        let u = unit('skipjack');
        for (let t = 1; t <= 120; t++) {
            u = updateWake({ ...u, movement: { ...u.movement, currentSpeed: 4.5, rotation: Math.PI * (t % 2) } }, t);
            if (t < 120) expect(u.combat.wake).toBeLessThan(1);
        }
        expect(u.combat.wake).toBe(1);
        const spent = { ...u, combat: { ...u.combat, wake: 0, wakeEvent: { kind: 'volley' as const, tick: 120 } } };
        expect(updateWake(spent, 209).combat.wake).toBe(0);
        expect(updateWake(spent, 210).combat.wake).toBeGreaterThan(0);
    });

    it('charges only under propulsion in both rendered and headless simulation', () => {
        const idle = game(unit('skipper'));
        expect(tick(idle).entities.crew).not.toHaveProperty('combat.wake');
        const ordered = update(idle, { type: 'COMMAND_MOVE', payload: { unitIds: ['crew'], x: 1400, y: 500 } });
        const headless = tick(ordered);
        const live = tick({ ...ordered, headless: false });
        expect(headless.entities.crew).toMatchObject({ combat: { wake: 1 / 120 } });
        expect(live.entities.crew).toEqual(headless.entities.crew);
    });

    it('does not charge a Petrel pinned against a map edge', () => {
        const craft = unit('petrel', 'crew', 13);
        let state = update(game(craft), { type: 'COMMAND_MOVE', payload: { unitIds: ['crew'], x: 0, y: 500 } });
        for (let t = 0; t < 120; t++) state = tick(state);
        expect(state.entities.crew.pos).toEqual(craft.pos);
        expect(state.entities.crew).not.toHaveProperty('combat.wake');
    });

    it.each(['skipjack', 'petrel', 'light'] as const)('fires from a moving %s without pursuing or losing the route', key => {
        const target = createTestBuilding({ owner: 1, id: 'target', key: 'power', x: 575, y: 575 });
        const crew = unit(key);
        const old = update(game(crew, target), { type: 'COMMAND_ATTACK_MOVE', payload: { unitIds: ['crew'], x: 50, y: 500 } });
        let state = update(old, { type: 'COMMAND_MOVE', payload: { unitIds: ['crew'], x: 1200, y: 500 } });
        let shot = false;
        for (let t = 0; t < 22; t++) {
            const x = state.entities.crew.pos.x;
            state = tick(state);
            expect(state.entities.crew.pos.x).toBeGreaterThan(x);
            expect(state.entities.crew).toMatchObject({ combat: { targetId: null, attackMoveTarget: null } });
            if (state.projectiles.some(p => p.ownerId === 'crew') || state.entities.target.hp < target.hp) shot = true;
        }
        expect(shot).toBe(true);
        if (key !== 'light') expect(state.entities.crew).toMatchObject({ combat: { wake: expect.any(Number) } });
    });

    it('preserves the human attack-move cursor until their order is issued', () => {
        const state = { ...game(unit('rifle'), unit('skipper', 'bot', 800, 1)),
            selection: ['crew'], headless: false, attackMoveMode: true };
        const next = update(state, { type: 'COMMAND_ATTACK_MOVE', payload: { unitIds: ['bot'], x: 250, y: 300 } });
        expect(next.attackMoveMode).toBe(true);
        expect(update(next, { type: 'COMMAND_ATTACK_MOVE', payload: { unitIds: ['crew'], x: 500, y: 100 } }).attackMoveMode).toBe(false);
    });

    it('spends once on launch, preserving a regular shot in Stand Ground', () => {
        const u = unit('needle');
        const charged = { ...u, combat: { ...u.combat, wake: 1 } };
        const target = unit('heavy', 'target', 705, 1);
        const data = RULES.units.needle;
        const fired = tick(game(charged, target));
        const first = fired.projectiles.find(p => p.ownerId === 'crew')!;
        expect(first.damage).toBeCloseTo(data.damage * (1 + data.wake!.bonus));
        expect(fired.entities.crew).toMatchObject({ combat: { wake: 0, wakeEvent: { kind: 'volley', tick: 1 } } });
        expect(charged.combat.wake).toBe(1);
        const reserved = tick(game(hold(charged), target));
        expect(reserved.projectiles.find(p => p.ownerId === 'crew')?.damage).toBe(data.damage);
        expect(reserved.entities.crew).toMatchObject({ combat: { wake: 1 } });
    });

    it('repairs only a stationary damaged holder, once and capped at max HP', () => {
        const u = hold(unit('manta'));
        const ready = { ...u, hp: u.maxHp / 2, combat: { ...u.combat, wake: 1 } };
        const repaired = tick(game(ready));
        expect(repaired.entities.crew).toMatchObject({
            hp: ready.hp + Math.round(u.maxHp * 0.12), combat: { wake: 0, wakeEvent: { kind: 'careen', tick: 1 } }
        });
        expect(tick(repaired).entities.crew.hp).toBe(repaired.entities.crew.hp);
        expect(updateWake({ ...ready, hp: Math.floor(ready.maxHp * 0.9) }, 1).hp).toBe(ready.maxHp);
        expect(updateWake({ ...ready, hp: ready.maxHp - 1 }, 1).combat.wake).toBe(1);
        expect(updateWake({ ...ready, movement: { ...u.movement, currentSpeed: 1 } }, 1).hp).toBe(ready.hp);
    });

    it('applies exactly ten pulses, independent of order and overlapping sources', () => {
        const a = beacon();
        const b = hold(unit('tuner', 'other', 435));
        for (const actors of [[a, unit('skipper'), b], [unit('skipper'), b, a]]) {
            let state = game(...actors);
            expect(tick(state).entities.crew).not.toHaveProperty('combat.wake');
            for (let pulse = 1; pulse <= 10; pulse++) {
                state = tick({ ...state, tick: 60 * pulse - 1 });
                expect(state.entities.crew).toMatchObject({ combat: { wake: expect.closeTo(pulse / 10) } });
            }
            expect(state.entities.crew).toMatchObject({ combat: { wake: 1 } });
        }
    });

    it('excludes allied and distant recipients, dead, moving or transported sources and passengers', () => {
        const source = beacon();
        const state = game(source, unit('manta', 'far', 800), unit('lancer', 'ally', 630, 1));
        const players = { 0: { ...state.players[0], team: 'A' as const }, 1: { ...state.players[1], team: 'A' as const } };
        const after = tick({ ...state, players, tick: 59 });
        for (const id of ['far', 'ally', 'source']) expect(after.entities[id]).not.toHaveProperty('combat.wake');
        for (const inactive of [
            { ...source, dead: true }, { ...source, movement: { ...source.movement, currentSpeed: 1 } },
            { ...source, movement: { ...source.movement, transportId: 'apc' } }
        ]) {
            expect(tick({ ...game(inactive, unit('skipper')), tick: 59 }).entities.crew).not.toHaveProperty('combat.wake');
        }
        const u = unit('needle');
        const rider = { ...u, movement: { ...u.movement, transportId: 'apc' } };
        expect(tick({ ...game(source, rider, unit('apc', 'apc', 450)), tick: 59 }).entities.crew).not.toHaveProperty('combat.wake');
    });

    it.each([374, 375])('only a full delivery beats a simultaneous beacon pulse (%i cargo)', cargo => {
        const dock = createTestBuilding({ key: 'refinery', id: 'dock', x: 500, y: 400 });
        const ship = unit('dredger', 'ship');
        if (!('harvester' in ship)) throw new Error('Expected a collector');
        const state = game(dock, { ...ship, harvester: { ...ship.harvester, cargo, baseTargetId: 'dock' } },
            beacon(), unit('manta', 'crew', 615));
        const next = tick({ ...state, tick: 59 });
        expect(next.entities.crew).toMatchObject({ combat: { wake: cargo === 375 ? 0.3 : 0.1 } });
        expect(next.players[0].credits - state.players[0].credits).toBe(cargo);
        if (cargo === 375) expect(next.entities.ship).toMatchObject({ combat: { wakeEvent: { kind: 'homecoming', tick: 60 } } });
    });

    it('cancels the former owner’s pulse on a same-tick hijack', () => {
        const thief = unit('hijacker', 'thief', 485, 1);
        const guard = unit('manta');
        const state = game(beacon(), { ...guard, combat: { ...guard.combat, wake: 0.4 } },
            { ...thief, combat: { ...thief.combat, targetId: 'crew' } });
        const after = tick({ ...state, tick: 59 });
        expect(after.entities.crew).toMatchObject({ owner: 1, combat: { wake: 0.4 } });
        expect(after.entities.thief).toBeUndefined();
    });

    it('delivers stolen ore and Homecoming only to the new owner', () => {
        const ship = unit('dredger', 'ship');
        if (!('harvester' in ship)) throw new Error('Expected a collector');
        const thief = unit('hijacker', 'thief', 485, 1);
        const dock = createTestBuilding({ owner: 1, key: 'refinery', id: 'dock', x: 500, y: 400 });
        const state = game(dock, { ...ship, harvester: { ...ship.harvester, cargo: 375 } },
            { ...thief, combat: { ...thief.combat, targetId: 'ship' } },
            hold(unit('manta', 'former', 615)), unit('skipper', 'new', 385, 1));
        const stolen = tick(state);
        expect(stolen.entities.ship).toMatchObject({ owner: 1, harvester: { cargo: 375 } });
        const next = tick(stolen);
        expect(next.entities.new).toMatchObject({ combat: { wake: 0.3 } });
        expect(next.entities.former).not.toHaveProperty('combat.wake');
        expect(next.players[1].credits - state.players[1].credits).toBe(375);
        expect(next.players[0].credits).toBe(state.players[0].credits);
    });

    it('keeps the human placement preview when an AI cancels the same item', () => {
        const state = game();
        const next = update({
            ...state, placingBuilding: 'power',
            players: { ...state.players, 1: { ...state.players[1], readyToPlace: 'power' } }
        }, { type: 'CANCEL_BUILD', payload: { playerId: 1, category: 'building' } });
        expect(next.placingBuilding).toBe('power');
        expect(next.players[1].readyToPlace).toBeNull();
    });
});
