import { RULES } from '../data/schemas/index.js';
import type { UnitEntity } from '../engine/types.js';
import {
    BEACON_CHARGE, CAREEN_HEAL, CAREEN_THRESHOLD,
    HOMECOMING_CHARGE, WAKE_LOCK_TICKS, isBeaconActive
} from '../engine/reducers/wake.js';

const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;
const beaconRate = `+${percent(BEACON_CHARGE)} Wake per pulse`;
const careenEffect = `+${percent(CAREEN_HEAL)} HP at ≤${percent(1 - CAREEN_THRESHOLD)} HP`;

/** Shared by the selection panel and the battlefield tooltip. */
export function wakeStatus(unit: UnitEntity, tick: number, own: boolean): { label: string; detail: string } | null {
    const data = RULES.units[unit.key];
    if (data?.wake) {
        const { stance, wake = 0, wakeEvent } = unit.combat;
        // A nearly full meter must never promise the next shot is charged.
        const charge = wake >= 1 ? 100 : Math.min(99, Math.round(wake * 100));
        const label = `Wake ${charge}%`;
        if (wakeEvent && tick >= wakeEvent.tick && tick - wakeEvent.tick < WAKE_LOCK_TICKS) {
            const spent = wakeEvent.kind === 'careen' ? 'Careen' : 'Volley';
            return { label, detail: `${spent} · Travel charge paused` };
        }
        if (stance === 'hold_ground') {
            return { label, detail: `Careen · ${own ? 'Stop for ' : ''}${careenEffect}` };
        }
        const shot = wake >= 1 ? 'next shot' : 'shot at full';
        return { label, detail: `+${percent(data.wake.bonus)} ${shot}${own ? ' · H to repair' : ''}` };
    }
    if (data?.beaconRadius) {
        const active = isBeaconActive(unit);
        return {
            label: active ? 'Beacon active' : 'Beacon idle',
            detail: !active && own
                ? 'Stand Ground (H) and stop to activate'
                : `+${percent(BEACON_CHARGE)} Wake · Range ${data.beaconRadius}`
        };
    }
    if (data?.deliveryRadius) {
        return {
            label: 'Homecoming',
            detail: `Full load grants +${percent(HOMECOMING_CHARGE)} Wake within ${data.deliveryRadius}`
        };
    }
    return null;
}

export function wakeBuildHint(key: string): string {
    const data = RULES.units[key];
    if (data?.wake) {
        return `Travel ${data.wake.distance}+ units to fill Wake. Next shot +${percent(data.wake.bonus)} damage. Stand Ground (H) to Careen instead for ${careenEffect} while still.`;
    }
    if (data?.beaconRadius) {
        return `Beacon · ${beaconRate} within ${data.beaconRadius}. Overlap gives no extra charge.`;
    }
    if (data?.deliveryRadius) {
        return `Homecoming · Deliver ${data.capacity} ore for +${percent(HOMECOMING_CHARGE)} Wake within ${data.deliveryRadius}.`;
    }
    return '';
}
