// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import markup from '../../index.html?raw';
import { RULES } from '../../src/data/schemas';
import { createPlayerState, INITIAL_STATE, update } from '../../src/engine/reducer';
import { createFogGrid } from '../../src/engine/reducers/fog';
import { WAKE_LOCK_TICKS } from '../../src/engine/reducers/wake';
import { createTestCombatUnit, createTestHarvester } from '../../src/engine/test-utils';
import type { GameState, UnitEntity } from '../../src/engine/types';
import { buildSelectionSummaryHtml, initCommandBar, initUI, updateCommandBar } from '../../src/ui';
import { showHelp } from '../../src/ui/pause-menu';

function selection(...units: UnitEntity[]): GameState {
    return {
        ...INITIAL_STATE,
        players: {
            0: createPlayerState(0, true),
            4: { ...createPlayerState(4, false), factionId: 'tidebound' }
        },
        entities: Object.fromEntries(units.map(unit => [unit.id, unit])),
        selection: units.map(unit => unit.id)
    };
}

beforeEach(() => {
    document.body.innerHTML = new DOMParser().parseFromString(markup, 'text/html').body.innerHTML;
});

describe('Tidebound command panel', () => {
    it('activates the beacon from the Stand Ground button for a lone Tuner in player slot five', () => {
        let state = selection(createTestCombatUnit({ owner: 4, key: 'tuner' }));
        initCommandBar(stance => {
            state = update(state, { type: 'SET_STANCE', payload: { unitIds: state.selection, stance } });
            updateCommandBar(state);
        }, vi.fn(), vi.fn());
        updateCommandBar(state);

        const hold = document.querySelector<HTMLButtonElement>('#stance-hold')!;
        expect(hold.closest('.hidden')).toBeNull();
        expect(document.querySelector('.sel-wake')?.textContent).toMatch(/Beacon idle.*Stand Ground/);
        hold.click();
        expect(hold.classList.contains('active')).toBe(true);
        expect(document.querySelector('.sel-wake')?.textContent).toMatch(/Beacon active.*10% Wake.*145/);
        document.getElementById('stance-defensive')!.click();
        expect(document.querySelector('.sel-wake')?.textContent).toContain('Beacon idle');
    });

    it('reserves the 100% label for a truly full bar and distinguishes travel lock and Careen', () => {
        const unit = createTestCombatUnit({ key: 'manta', owner: 4 });
        expect(buildSelectionSummaryHtml(selection(unit))).toContain('Wake 0%');
        const almost = { ...unit, combat: { ...unit.combat, wake: 0.9999 } };
        expect(buildSelectionSummaryHtml(selection(almost))).toContain('Wake 99%');
        const full = { ...unit, combat: { ...unit.combat, wake: 1, stance: 'hold_ground' as const } };
        expect(buildSelectionSummaryHtml(selection(full))).toMatch(/Wake 100%.*Careen.*12% HP.*90% HP/);

        const spent = selection({ ...unit, combat: { ...unit.combat, wakeEvent: { kind: 'volley', tick: 20 } } });
        expect(buildSelectionSummaryHtml({ ...spent, tick: 20 })).toContain('Travel charge paused');
        expect(buildSelectionSummaryHtml({ ...spent, tick: 20 + WAKE_LOCK_TICKS })).not.toContain('Travel charge paused');
    });

    it('counts only eligible units and excludes passengers, dead units and hidden inspections', () => {
        const unit = createTestCombatUnit({ key: 'needle', owner: 4 });
        const tuner = createTestCombatUnit({ key: 'tuner', owner: 4 });
        const dredger = createTestHarvester({ key: 'dredger', owner: 4 });
        const group = selection(
            { ...unit, combat: { ...unit.combat, wake: 1 } },
            { ...tuner, combat: { ...tuner.combat, stance: 'hold_ground' } },
            { ...unit, id: 'carried', movement: { ...unit.movement, transportId: 'apc' } },
            { ...unit, id: 'dead', dead: true }, dredger
        );
        expect(buildSelectionSummaryHtml(group)).toContain('Wake 1/1 full · Beacons 1/1 active');
        const delivery = buildSelectionSummaryHtml(selection(dredger));
        expect(delivery).toContain('Cargo 0/375');
        expect(delivery).toMatch(/Homecoming.*30% Wake/);

        const enemy = selection({ ...unit, owner: 0 });
        const hidden = {
            ...enemy, selection: [], inspectedId: unit.id,
            fogOfWar: { 4: createFogGrid(enemy.config.width, enemy.config.height) }
        };
        expect(buildSelectionSummaryHtml(hidden)).toBe('');
        const observed = buildSelectionSummaryHtml({ ...hidden, mode: 'demo' });
        expect(observed).toContain('Wake 0%');
        expect(observed).not.toContain('H to repair');
    });

    it('explains charge costs and stance effects on production buttons and in How to Play', () => {
        initUI(selection(), vi.fn(), vi.fn());
        const hint = (key: string) => {
            document.getElementById('btn-' + key)!.dispatchEvent(new MouseEvent('mouseenter'));
            return document.querySelector('.tooltip-wake')?.textContent;
        };
        const { bonus, distance } = RULES.units.manta.wake!;
        const text = hint('manta');
        expect(text).toContain(String(distance));
        expect(text).toContain('+' + Math.round(bonus * 100) + '%');
        expect(text).toContain('Stand Ground (H)');
        expect(hint('tuner')).toMatch(/Beacon.*10% Wake/);
        expect(hint('dredger')).toMatch(/Homecoming.*375.*30% Wake/);

        hint('refinery');
        expect(document.querySelector('.tooltip-desc')?.textContent).toContain('Dredger');
        hint('airforce_command');
        expect(document.querySelector('.tooltip-desc')?.textContent).toContain('Petrel');
        showHelp(vi.fn());
        document.querySelector<HTMLButtonElement>('.help-tab[data-tab="tips"]')!.click();
        expect(document.getElementById('help-content')?.textContent).toMatch(/Tidebound[\s\S]*Wake[\s\S]*Careen[\s\S]*Tuner[\s\S]*Homecoming/);
    });
});
