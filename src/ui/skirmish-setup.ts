/**
 * Skirmish setup screen polish: accessible names for the per-slot selects, tooltips, and a
 * one-line description of the focused slot's difficulty and AI personality.
 */
import type { AIImplementationOption } from '../engine/ai/contracts.js';
import { getAIImplementationOptions } from '../engine/ai/registry.js';
import { factionIds, getFaction, resolveFactionId } from '../engine/factions.js';

/** Rebuild the personality list before applying a saved choice or persisting a change. */
export function setSlotFaction(slot: Element, factionId: unknown, requestedAi?: string): void {
    const id = resolveFactionId(factionId);
    const faction = slot.querySelector<HTMLSelectElement>('.player-faction');
    if (faction) faction.value = id;
    const ai = slot.querySelector<HTMLSelectElement>('.ai-implementation');
    if (!ai) return;

    const preferred = requestedAi ?? ai.value;
    const choices = getAIImplementationOptions(id);
    ai.replaceChildren(...choices.map(choice => {
        const option = new Option(choice.name, choice.id);
        option.title = choice.description ?? '';
        return option;
    }));
    if (choices.some(choice => choice.id === preferred)) ai.value = preferred;
}

export function populateSkirmishChoices(signal?: AbortSignal): void {
    document.querySelectorAll('.player-slot').forEach(slot => {
        const faction = slot.querySelector<HTMLSelectElement>('.player-faction');
        if (!faction) return;
        const current = faction.value;
        faction.replaceChildren(...factionIds.map(id => {
            const data = getFaction(id);
            const option = new Option(data.name, id);
            option.title = data.description;
            return option;
        }));
        setSlotFaction(slot, current);
        faction.addEventListener('change', () => setSlotFaction(slot, faction.value), { signal });
    });
}

export const DIFFICULTY_DESCRIPTIONS: Record<string, string> = {
    human: 'You command this army.',
    dummy: 'Dummy AI: builds a base but never attacks - for practice.',
    easy: 'Easy AI: slower build-up and smaller attacks.',
    medium: 'Medium AI: a balanced opponent.',
    hard: 'Hard AI: fastest economy, attacks early and often.',
    none: 'Closed: nobody plays in this slot.'
};

/** One line describing a slot: "Medium AI: a balanced opponent. Classic: Current built-in RTS AI behavior." */
export function describeSlot(type: string, implementation: AIImplementationOption | undefined): string {
    const base = DIFFICULTY_DESCRIPTIONS[type] ?? '';
    const isAi = type !== 'human' && type !== 'none';
    if (!isAi || !implementation) return base;
    const personality = implementation.description
        ? `${implementation.name}: ${implementation.description}`
        : implementation.name;
    return `${base} ${personality}`;
}

/** Label the slot selects and keep the description line in sync with the slot being edited. */
export function enhanceSkirmishSetup(aiOptions: readonly AIImplementationOption[], signal?: AbortSignal): void {
    const optionById = new Map(aiOptions.map(o => [o.id, o]));
    const description = document.getElementById('setup-description');

    document.querySelectorAll<HTMLElement>('.player-slot').forEach((slot, index) => {
        const n = index + 1;
        const team = slot.querySelector<HTMLSelectElement>('.player-team');
        const type = slot.querySelector<HTMLSelectElement>('.player-type');
        const ai = slot.querySelector<HTMLSelectElement>('.ai-implementation');
        const faction = slot.querySelector<HTMLSelectElement>('.player-faction');

        if (team) {
            team.setAttribute('aria-label', `Player ${n} team`);
            team.title = 'Team: players on the same team are allies. FFA = free-for-all';
        }
        if (type) type.setAttribute('aria-label', `Player ${n}: human, AI difficulty or closed`);
        if (faction) faction.setAttribute('aria-label', `Player ${n} faction`);
        if (ai) ai.setAttribute('aria-label', `Player ${n} AI personality`);

        const refresh = () => {
            const typeValue = type?.value ?? 'none';
            const impl = ai ? optionById.get(ai.value) : undefined;
            const text = describeSlot(typeValue, impl);
            if (type) type.title = DIFFICULTY_DESCRIPTIONS[typeValue] ?? '';
            if (ai) ai.title = impl ? (impl.description ? `${impl.name}: ${impl.description}` : impl.name) : '';
            const data = getFaction(faction?.value);
            if (faction) faction.title = data.description;
            const playstyle = faction && typeValue !== 'none' ? `${data.name} · ${data.description} ` : '';
            return `Player ${n} - ${playstyle}${text}`;
        };
        const show = () => {
            if (description) description.textContent = refresh();
        };

        if (index === 0) show();
        else refresh();
        for (const el of [team, type, faction, ai]) {
            el?.addEventListener('focus', show, { signal });
            el?.addEventListener('change', show, { signal });
        }
        slot.addEventListener('mouseenter', show, { signal });
    });
}
