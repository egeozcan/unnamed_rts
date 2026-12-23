import { RULES } from '../../../../data/schemas/index.js';
import { type Action, Vector } from '../../../types.js';
import { getAIEntityIndex } from '../../tick_memo.js';
import { isValidPlacement } from '../../utils.js';
import { STRIKE_OVER, type Situation, nearest } from './state.js';

const RINGS = [90, 130, 170, 210, 250, 290, 330, 370, 395];
const SPOKES = 20;

function score(s: Situation, key: string, spot: Vector): number {
    const { home, front, state } = s;
    if (key === 'refinery') {
        // Short hauls beat everything else. Skip fields next to an existing dock.
        const { aliveOre, aliveRefineries } = getAIEntityIndex(state);
        let ore = 0;
        for (const o of aliveOre) {
            const d = o.pos.dist(new Vector(spot.x, spot.y + 60));
            if (d > 420) continue;
            const shared = aliveRefineries.some(r => r.pos.dist(o.pos) < 260);
            ore += (shared ? 0.3 : 1) * (1 - d / 480);
        }
        return ore * 100 - spot.dist(home) * 0.12;
    }
    if (key === 'barracks' || key === 'power') {
        // Leapfrog toward the enemy so crews spend less time walking.
        const early = state.tick < STRIKE_OVER && s.buildings.filter(b => b.key === key).length < (key === 'barracks' ? 2 : 1);
        if (early) return -spot.dist(front);
        return -spot.dist(home);
    }
    if (RULES.buildings[key].isDefense) {
        const guarded = nearest(front, s.buildings.filter(b => !RULES.buildings[b.key].isDefense))?.pos ?? home;
        return -spot.dist(guarded);
    }
    return -spot.dist(home) - Math.max(0, 500 - spot.dist(front));
}

export function placeBuilding(s: Situation): Action[] {
    const { player, buildings, state } = s;
    const key = player.readyToPlace;
    if (!key) return [];
    const data = RULES.buildings[key];
    let best: Vector | undefined;
    let bestScore = -Infinity;
    for (const b of buildings) {
        if (RULES.buildings[b.key].isDefense) continue;
        for (const radius of RINGS) {
            for (let i = 0; i < SPOKES; i++) {
                const angle = Math.PI * 2 * (i + (radius % 80) / 80) / SPOKES;
                const spot = new Vector(b.pos.x + Math.cos(angle) * radius, b.pos.y + Math.sin(angle) * radius);
                const value = score(s, key, spot);
                if (value <= bestScore) continue;
                if (!isValidPlacement(spot.x, spot.y, data.w, data.h, state, buildings, key)) continue;
                best = spot;
                bestScore = value;
            }
        }
    }
    const playerId = player.id;
    return best
        ? [{ type: 'PLACE_BUILDING', payload: { key, x: best.x, y: best.y, playerId } }]
        : [{ type: 'CANCEL_BUILD', payload: { category: 'building', playerId } }];
}
