// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import markup from '../../index.html?raw';
import { RULES } from '../../src/data/schemas';
import { getAIImplementationOptions } from '../../src/engine/ai/registry';
import { DEFAULT_FACTION_ID, factionIds, getFaction } from '../../src/engine/factions';
import { createPlayerState, INITIAL_STATE } from '../../src/engine/reducer';
import { createStartingBase } from '../../src/engine/starting-base';
import { Vector } from '../../src/engine/types';
import {
    applySkirmishSettingsToUI, collectSkirmishSettingsFromUI, normalizePersistedSkirmishSettings
} from '../../src/skirmish/persistence';
import { buildSelectionSummaryHtml, initUI, setTab, updateButtons } from '../../src/ui';
import { enhanceSkirmishSetup, populateSkirmishChoices } from '../../src/ui/skirmish-setup';

beforeEach(() => {
    document.body.innerHTML = new DOMParser().parseFromString(markup, 'text/html').body.innerHTML;
});

describe('Skirmish factions', () => {
    it('updates the correct personality list before settings are collected or restored', () => {
        populateSkirmishChoices();
        enhanceSkirmishSetup(getAIImplementationOptions());
        const slots = document.querySelectorAll('.player-slot');
        const factions = document.querySelectorAll<HTMLSelectElement>('.player-faction');
        expect(factions.length).toBe(8);
        expect(factions[1].getAttribute('aria-label')).toBe('Player 2 faction');

        const ai = slots[1].querySelector<HTMLSelectElement>('.ai-implementation')!;
        for (const id of factionIds) {
            factions[1].value = id;
            factions[1].dispatchEvent(new Event('change'));
            const options = getAIImplementationOptions(id);
            expect(Array.from(ai.options, option => option.value)).toEqual(options.map(o => o.id));
            expect(document.getElementById('setup-description')?.textContent).toContain(getFaction(id).description);

            const preferred = options[options.length - 1].id;
            ai.value = preferred;
            const saved = collectSkirmishSettingsFromUI();
            expect(saved.players[1]).toMatchObject({ factionId: id, aiImplementationId: preferred });
            expect(saved.players[0].factionId).toBe(DEFAULT_FACTION_ID);

            factions[1].value = DEFAULT_FACTION_ID;
            factions[1].dispatchEvent(new Event('change'));
            ai.selectedIndex = 0;
            applySkirmishSettingsToUI(normalizePersistedSkirmishSettings(saved, 8)!);
            expect(factions[1].value).toBe(id);
            expect(ai.value).toBe(preferred);
        }
    });

    it('upgrades old and unknown faction choices and drops incompatible personalities', () => {
        populateSkirmishChoices();
        const slots = [{ type: 'human' }, { type: 'medium', factionId: 'constructor', aiImplementationId: 'retired' }];
        const settings = normalizePersistedSkirmishSettings({ players: slots }, 8)!;
        applySkirmishSettingsToUI(settings);
        expect(collectSkirmishSettingsFromUI().players.slice(0, 2)).toMatchObject([
            { type: 'human', factionId: DEFAULT_FACTION_ID },
            { type: 'medium', factionId: DEFAULT_FACTION_ID, aiImplementationId: 'classic' }
        ]);
    });

    it('builds only the local roster in catalogue order, including after loading a different faction', () => {
        const build = vi.fn();
        const ai = createPlayerState(0, true);
        for (const [index, id] of factionIds.entries()) {
            const faction = getFaction(id);
            const player = { ...createPlayerState(4, false), factionId: id };
            const entities = createStartingBase(player, [new Vector(300, 300)], 0);
            const state = { ...INITIAL_STATE, players: { 0: ai, 4: player }, entities };
            if (index === 0) initUI(state, build, vi.fn());
            updateButtons(entities, player.queues, null, null, player.id, player.credits, id);
            const expected = {
                buildings: faction.buildings.filter(key => !RULES.buildings[key].isDefense),
                defense: faction.buildings.filter(key => RULES.buildings[key].isDefense),
                infantry: faction.units.filter(key => RULES.units[key].type === 'infantry'),
                vehicles: faction.units.filter(key => RULES.units[key].type === 'vehicle'),
                air: faction.units.filter(key => RULES.units[key].type === 'air')
            };
            for (const [tab, keys] of Object.entries(expected)) {
                const buttons = document.querySelectorAll(`#tab-${tab} .build-btn`);
                expect(Array.from(buttons, b => b.id)).toEqual(keys.map(key => 'btn-' + key));
                expect(document.querySelector<HTMLElement>(`.tab[data-tab="${tab}"]`)?.hidden).toBe(!keys.length);
                setTab(tab);
                expect(document.getElementById('tab-' + tab)?.classList.contains('active')).toBe(!!keys.length);
            }
            document.getElementById('btn-' + faction.collector)!.click();
            expect(build).not.toHaveBeenCalled(); // Missing factory
            const summary = buildSelectionSummaryHtml({ ...state, selection: ['harv_p4'] });
            expect(summary).toContain(RULES.units[faction.collector].name);
            expect(summary).toContain('Cargo 0/' + RULES.units[faction.collector].capacity);
        }
    });
});
