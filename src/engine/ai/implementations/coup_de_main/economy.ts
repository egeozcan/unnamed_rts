import { RULES } from '../../../../data/schemas/index.js';
import { type Action, type BuildingKey, type PlayerState } from '../../../types.js';
import { calculatePower, canBuild, getBuildTicks, getRuleData } from '../../../reducers/helpers.js';
import { buildingRefund } from '../../../reducers/buildings.js';
import { battleOdds, valueAgainst } from './odds.js';
import { placeBuilding } from './placement.js';
import { STRIKE_OVER, type Situation } from './state.js';

type Lane = keyof PlayerState['queues'];

const OPENING: BuildingKey[] = ['power', 'barracks', 'barracks', 'refinery', 'factory', 'refinery', 'barracks', 'factory', 'refinery', 'tech'];
/** What to grow into once the opening strike has not settled the game. */
const LONG_GAME: BuildingKey[] = ['power', 'barracks', 'refinery', 'factory', 'refinery', 'tech', 'factory', 'refinery', 'barracks'];
const INFANTRY = ['rifle', 'rocket', 'grenadier', 'flamer'];
const VEHICLES = ['artillery', 'light', 'heavy', 'flame_tank', 'stealth', 'mammoth', 'jeep', 'apc'];

function nextBuilding(s: Situation): BuildingKey | undefined {
    const { buildings, player, cache } = s;
    const power = calculatePower(player.id, cache);
    if (power.out < power.in) return 'power';
    const counts = new Map<string, number>();
    for (const b of buildings) counts.set(b.key, (counts.get(b.key) ?? 0) + 1);
    const order = [...(s.state.tick > STRIKE_OVER ? LONG_GAME : OPENING)];
    if (s.state.tick > 3000 && !counts.has('refinery')) order.splice(1, 0, 'refinery');
    if (player.credits > 5000) order.push('factory', 'refinery', 'barracks');
    for (const key of order) {
        const n = counts.get(key) ?? 0;
        if (n > 0) counts.set(key, n - 1);
        else if (power.in + (RULES.buildings[key].drain ?? 0) > power.out) return 'power';
        else return key;
    }
}

/** The best buy against the army we can see, spreading spending so one counter cannot answer it. */
function chooseTroop(s: Situation, keys: string[], lane: Lane, fallback: string): { key: string; value: number } {
    const foes = s.armed;
    if (!foes.length) return { key: fallback, value: 0 };
    const rich = s.player.credits > 2500;
    const crowd = Math.min(15, s.troops.filter(u => RULES.units[u.key].armor === 'infantry').length) / 15;
    const worth = (match: (key: string) => boolean) =>
        s.troops.reduce((sum, u) => sum + (match(u.key) ? RULES.units[u.key].cost : 0), 0);
    const guns = worth(key => key === 'artillery');
    const screen = worth(key => RULES.units[key].armor === 'medium' || RULES.units[key].armor === 'heavy');
    let best = fallback;
    let bestValue = -1;
    for (const key of keys) {
        if (!canBuild(key, lane, s.player.id, s.cache, s.player.factionId)) continue;
        const owned = s.troops.filter(u => u.key === key).length * RULES.units[key].cost;
        const price = rich ? getBuildTicks(key) : RULES.units[key].cost;
        let value = valueAgainst(key, foes, price, crowd) / (1 + owned / 4000);
        // Guns outrange every defence but need tanks in front of them.
        if (key === 'artillery') value = guns + 900 <= screen * 0.6 ? value * 2 : 0;
        if (value > bestValue) {
            best = key;
            bestValue = value;
        }
    }
    return { key: best, value: bestValue };
}

export function runEconomy(s: Situation): Action[] {
    const { player, buildings, collectors, cache, troops, engineers, enemyBuildings } = s;
    const playerId = player.id;
    const actions: Action[] = placeBuilding(s);
    let budget = player.credits;
    for (const q of Object.values(player.queues)) {
        if (q.current) budget -= (getRuleData(q.current)?.cost ?? 0) - q.invested;
    }
    function start(category: Lane, key: string): boolean {
        if (player.queues[category].current || !canBuild(key, category, playerId, cache, player.factionId)) return false;
        const cost = getRuleData(key)!.cost;
        if (budget < cost) return false;
        actions.push({ type: 'START_BUILD', payload: { category, key, playerId } });
        budget -= cost;
        return true;
    }

    const refineries = buildings.filter(b => b.key === 'refinery').length;
    const safe = battleOdds(troops, s.intruders) > 1.5;
    const outlook = battleOdds(troops, s.armed.filter(e => e.type === 'UNIT'));
    // Once the opening strike is over, two working docks come before any further fighting.
    const late = s.state.tick > STRIKE_OVER;
    const quiet = late && !s.intruders.length && outlook > 0.7;
    const lean = late && refineries < 2;
    const building = player.readyToPlace ? undefined : nextBuilding(s);
    if (building && safe && !start('building', building) && !player.queues.building.current) {
        // Hold back a wave to grow, unless the army we can see would overrun us.
        if (outlook > 1.2 || lean || quiet) budget -= getRuleData(building)!.cost;
    }

    // Without a dock and a collector nothing else can be paid for.
    if (!refineries || (!collectors.length && budget < 3000)) {
        const key = refineries && canBuild('harvester', 'vehicle', playerId, cache, player.factionId) ? 'harvester' : 'refinery';
        const cost = getRuleData(key)!.cost;
        const pending = player.readyToPlace === 'refinery' || player.queues.building.current === 'refinery' ||
            player.queues.vehicle.current === 'harvester';
        if (!pending && s.state.tick > 3000 && budget < cost) {
            const spare = buildings.filter((b, i) => b.key !== 'refinery' && b.key !== 'power' &&
                buildings.findIndex(o => o.key === b.key) !== i)
                .sort((a, b) => buildingRefund(b) - buildingRefund(a))[0];
            if (spare) actions.push({ type: 'SELL_BUILDING', payload: { buildingId: spare.id, playerId } });
            else budget = 0;
        }
        if (key === 'harvester') start('vehicle', key);
    }

    const quota = refineries * (quiet ? 3 : 2);
    const growing = safe && collectors.length < quota && (!late || quiet || lean);
    if (growing && !start('vehicle', 'harvester') && late && !player.queues.vehicle.current) {
        budget -= getRuleData('harvester')!.cost;
    }

    // Each engineer is worth a structure, so match them to the captures still open.
    const capturable = enemyBuildings.filter(b => RULES.buildings[b.key].capturable).length;
    const waiting = engineers.filter(u => !u.combat.targetId).length;
    const wanted = late && outlook < 0.8 ? 1
        : Math.min(capturable + 1, 2 + Math.floor(troops.length / 4), 5);
    if (engineers.length < wanted && waiting < 2) start('infantry', 'engineer');

    const crew = chooseTroop(s, INFANTRY, 'infantry', 'rifle');
    const hull = chooseTroop(s, VEHICLES, 'vehicle', 'light');
    const lanes: [Lane, string, number][] = [['infantry', crew.key, crew.value]];
    if (!growing) lanes.push(['vehicle', hull.key, hull.value]);
    lanes.sort((x, y) => y[2] - x[2]);
    for (const [lane, key, value] of lanes) {
        // When credits are short, wait for the better buy instead of draining them on the other lane.
        if (!start(lane, key) && !player.queues[lane].current && value > 1.5 * lanes[lanes.length - 1][2] &&
            canBuild(key, lane, playerId, cache, player.factionId)) break;
    }

    if (budget > 200) {
        for (const b of buildings) {
            if (b.hp < b.maxHp * 0.7 && !b.building.isRepairing) {
                actions.push({ type: 'START_REPAIR', payload: { playerId, buildingId: b.id } });
            }
        }
    }
    return actions;
}
