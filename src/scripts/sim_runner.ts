import { type GameState, type PlayerState, type Action, type SkirmishConfig } from '../engine/types.js';
import { INITIAL_STATE, update, createPlayerState } from '../engine/reducer.js';
import { createStartingBase } from '../engine/starting-base.js';
import { getAIFaction, computeAiActions, resetAIState, resetAIImplementations } from '../engine/ai/index.js';
import { createEntityCache } from '../engine/perf.js';
import { generateMap, getStartingPositions } from '../game-utils.js';
import { calculatePlayerScores, clearScoreCache } from '../engine/scores.js';

export { mulberry32, withSeededRandom, deriveGameSeed } from './seeds.js';

export function createGameState(
    ai1Id: string,
    ai2Id: string,
    difficulty: 'easy' | 'medium' | 'hard',
    mapSize: 'small' | 'medium' | 'large' | 'huge',
    resourceDensity: 'low' | 'medium' | 'high',
    rockDensity: 'low' | 'medium' | 'high'
): GameState {
    const config: SkirmishConfig = {
        players: [
            { slot: 0, type: difficulty, color: '#4488ff', aiImplementationId: ai1Id, factionId: getAIFaction(ai1Id) },
            { slot: 1, type: difficulty, color: '#ff4444', aiImplementationId: ai2Id, factionId: getAIFaction(ai2Id) },
        ],
        mapSize,
        resourceDensity,
        rockDensity,
    };

    const { entities, mapWidth, mapHeight } = generateMap(config);
    const positions = getStartingPositions(mapWidth, mapHeight, 2);

    const players: Record<number, PlayerState> = {};
    for (const { slot, color, aiImplementationId, factionId } of config.players) {
        const player = createPlayerState(slot, true, difficulty, color, aiImplementationId, null, factionId);
        players[slot] = player;
        Object.assign(entities, createStartingBase(player, positions[slot]));
    }

    return {
        ...INITIAL_STATE,
        running: true,
        mode: 'demo',
        difficulty: 'easy',
        headless: true,
        entities,
        players,
        config: { width: mapWidth, height: mapHeight, resourceDensity, rockDensity },
    };
}

export interface GameResult {
    winner: number | null;
    ticks: number;
    reason: string;
    scores?: Record<number, number>;
    /** Counts of living units, sampled every 600 ticks from tick 10,000. */
    lateArmy: Record<number, Record<string, number>>;
}

export function runGame(
    state: GameState,
    maxTicks: number,
    verbose: boolean,
    gameIndex: number,
    fairTurnOrder: boolean
): GameResult {
    const playerIds = Object.keys(state.players).map(s => parseInt(s, 10));
    const lateArmy: GameResult['lateArmy'] = {};
    const aiPlayerIds = playerIds.filter(pid => state.players[pid]?.isAi);
    const actionListsByPlayer: (Action[] | null)[] = new Array(playerIds.length).fill(null);
    const activeIndices: number[] = new Array(playerIds.length).fill(-1);

    // Start every game from a clean slate. resetAIState only clears the shared
    // core AI state; several implementations (aurora_sovereign, engineer_conyard_rush,
    // saboteur_circus, sentinel_opportunist) keep extra module-level runtime state
    // that would otherwise leak from one game into the next within the same process.
    resetAIState();
    resetAIImplementations();
    clearScoreCache();

    for (let t = 0; t < maxTicks; t++) {
        if (!fairTurnOrder) {
            for (const pid of aiPlayerIds) {
                const aiActions = computeAiActions(state, pid);
                for (const action of aiActions) {
                    state = update(state, action);
                }
            }
        } else {
            const sharedEntityCache = createEntityCache(state.entities);
            let activeCount = 0;
            for (let i = 0; i < playerIds.length; i++) {
                const pid = playerIds[i];
                if (!state.players[pid]?.isAi) {
                    actionListsByPlayer[i] = null;
                    continue;
                }
                actionListsByPlayer[i] = computeAiActions(state, pid, sharedEntityCache);
                activeIndices[activeCount++] = i;
            }

            if (activeCount > 0) {
                const startOffset = (gameIndex + t) % activeCount;
                let maxActions = 0;
                for (let i = 0; i < activeCount; i++) {
                    const actionList = actionListsByPlayer[activeIndices[i]];
                    const count = actionList ? actionList.length : 0;
                    if (count > maxActions) maxActions = count;
                }

                for (let actionIndex = 0; actionIndex < maxActions; actionIndex++) {
                    for (let i = 0; i < activeCount; i++) {
                        const orderedActiveIndex = (startOffset + i) % activeCount;
                        const actions = actionListsByPlayer[activeIndices[orderedActiveIndex]];
                        if (!actions || actionIndex >= actions.length) continue;
                        state = update(state, actions[actionIndex]);
                    }
                }
            }
        }

        state = update(state, { type: 'TICK' });

        if (state.tick >= 10000 && (state.tick - 10000) % 600 === 0) {
            for (const id in state.entities) {
                const unit = state.entities[id];
                if (unit.dead || unit.type !== 'UNIT') continue;
                const army = lateArmy[unit.owner] ??= {};
                army[unit.key] = (army[unit.key] ?? 0) + 1;
            }
        }

        if (verbose && t % 1000 === 0 && t > 0) {
            const units = [0, 0];
            const buildings = [0, 0];
            for (const id in state.entities) {
                const e = state.entities[id];
                if (e.dead) continue;
                if (e.owner !== 0 && e.owner !== 1) continue;
                if (e.type === 'UNIT') units[e.owner]++;
                else if (e.type === 'BUILDING') buildings[e.owner]++;
            }
            process.stdout.write(
                `  t=${t}: P0(${state.players[0]?.credits ?? 0}cr,${units[0]}u,${buildings[0]}b) P1(${state.players[1]?.credits ?? 0}cr,${units[1]}u,${buildings[1]}b)\n`
            );
        }

        if (state.winner !== null || !state.running) break;
    }

    const winner = state.winner === -1 ? null : state.winner;
    const scores = Object.fromEntries(calculatePlayerScores(state).map(s => [s.playerId, s.total]));
    const reason = winner !== null ? `player ${winner} won`
        : state.winner === -1 ? 'draw' : state.running ? 'timeout' : 'game stopped';
    return { winner, ticks: state.tick, reason, scores, lateArmy };
}
