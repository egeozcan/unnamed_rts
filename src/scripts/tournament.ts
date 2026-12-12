import { fileURLToPath } from 'node:url';
import { realpathSync, writeFileSync } from 'node:fs';
import type { runMatch } from './run_match.js';
import { getAIFaction, getAIImplementations } from '../engine/ai/registry.js';
import { execFile } from 'child_process';
import util from 'util';
import os from 'os';
import {
    DIFFICULTY_CHOICES,
    MAP_SIZE_CHOICES,
    parseAIIdArg,
    parseChoiceArg,
    parseIntegerArg,
    CliArgError,
    runCli
} from './cli_args.js';

const execFilePromise = util.promisify(execFile);

interface TournamentConfig {
    gamesPerMatchup: number;
    maxTicks: number;
    mapSize: 'small' | 'medium' | 'large' | 'huge';
    difficulty: 'easy' | 'medium' | 'hard';
    seed: number | null;
    crossFaction?: boolean;
    ais?: string[];
    report?: string;
}

function parseArgs(args: string[]): TournamentConfig {
    const config: TournamentConfig = {
        gamesPerMatchup: 2, // 2 games per side per matchup (4 total for each pair)
        maxTicks: 40000,
        mapSize: 'medium',
        difficulty: 'hard',
        seed: null,
    };
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--games-per-matchup') config.gamesPerMatchup = parseIntegerArg(arg, args[++i], 1);
        else if (arg === '--max-ticks') config.maxTicks = parseIntegerArg(arg, args[++i], 1);
        else if (arg === '--seed') config.seed = parseIntegerArg(arg, args[++i], 0);
        else if (arg === '--difficulty') config.difficulty = parseChoiceArg(arg, args[++i], DIFFICULTY_CHOICES);
        else if (arg === '--map-size') config.mapSize = parseChoiceArg(arg, args[++i], MAP_SIZE_CHOICES);
        else if (arg === '--cross-faction') config.crossFaction = true;
        else if (arg === '--ais') {
            const known = getAIImplementations().map(ai => ai.id);
            config.ais = (args[++i] ?? '').split(',').map(id => parseAIIdArg(arg, id, known));
            if (config.ais.length < 2 || new Set(config.ais).size !== config.ais.length) {
                throw new CliArgError('--ais requires at least two distinct AI ids');
            }
        } else if (arg === '--report') {
            config.report = args[++i];
            if (!config.report || config.report.startsWith('--')) throw new CliArgError('--report requires a JSON path');
        }
        else throw new CliArgError(`Unknown argument "${arg}". Supported: --games-per-matchup, --max-ticks, --seed, --difficulty, --map-size, --ais, --cross-faction, --report`);
    }
    return config;
}

function getEloExpected(ratingA: number, ratingB: number): number {
    return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

function updateElo(ratingA: number, ratingB: number, scoreA: number): [number, number] {
    const k = 32;
    const expectedA = getEloExpected(ratingA, ratingB);
    const expectedB = getEloExpected(ratingB, ratingA);
    const newRatingA = ratingA + k * (scoreA - expectedA);
    const newRatingB = ratingB + k * ((1 - scoreA) - expectedB);
    return [newRatingA, newRatingB];
}

type MatchResult = ReturnType<typeof runMatch>;

async function runChild(args: string[]): Promise<MatchResult> {
    // Reuse the parent's TypeScript loader instead of launching npm again per game.
    const entry = fileURLToPath(new URL('./run_match.ts', import.meta.url));
    const { stdout } = await execFilePromise(process.execPath, [...process.execArgv, entry, ...args],
        { maxBuffer: 16 * 1024 * 1024 });
    const lines = stdout.trim().split('\n');
    return JSON.parse(lines[lines.length - 1]);
}

export async function runTournament(args: string[], runMatch = runChild) {
    const config = parseArgs(args);
    const implementations = getAIImplementations().filter(ai => !config.ais || config.ais.includes(ai.id));
    const elos: Record<string, number> = {};
    const stats: Record<string, { wins: number, losses: number, draws: number }> = {};

    for (const ai of implementations) {
        elos[ai.id] = 1200;
        stats[ai.id] = { wins: 0, losses: 0, draws: 0 };
    }

    console.log(`Starting AI Tournament...`);
    console.log(`Participants: ${implementations.map(a => `${a.id} (${getAIFaction(a.id)})`).join(', ')}`);
    console.log(`Games per Matchup (each side): ${config.gamesPerMatchup}`);
    console.log(`Max ticks: ${config.maxTicks}`);
    console.log(`Difficulty: ${config.difficulty}, map: ${config.mapSize}`);
    console.log(`==========================================`);

    const pairs: [string, string][] = [];
    for (let i = 0; i < implementations.length; i++) {
        for (let j = i + 1; j < implementations.length; j++) {
            const a = implementations[i].id;
            const b = implementations[j].id;
            if (config.crossFaction && getAIFaction(a) === getAIFaction(b)) continue;
            pairs.push([a, b]);
        }
    }

    if (!pairs.length) throw new CliArgError('No matchups for selected factions');
    let gameCounter = 0;
    const effectiveSeed = config.seed ?? Math.floor(Math.random() * 1000000);

    console.log(`Seed: ${effectiveSeed} (mirrored maps)`);
    const tasks: (() => Promise<void>)[] = [];
    const results: {
        p0_ai: string;
        p1_ai: string;
        gameCounter: number;
        turnIndex: number;
        result: MatchResult;
    }[] = [];
    const failures: string[] = [];

    for (const [pair, [ai1, ai2]] of pairs.entries()) {
        for (let side = 0; side < 2; side++) {
            const p0_ai = side === 0 ? ai1 : ai2;
            const p1_ai = side === 0 ? ai2 : ai1;

            for (let g = 0; g < config.gamesPerMatchup; g++) {
                gameCounter++;
                const gc = gameCounter;
                // Mirror both the map and slot priority. Changing slots swaps who acts first.
                const mapIndex = pair * config.gamesPerMatchup + g;

                tasks.push(async () => {
                    const cmdArgs = [
                        p0_ai, p1_ai, config.difficulty, config.mapSize,
                        String(config.maxTicks), String(g), String(effectiveSeed), String(mapIndex)
                    ];
                    try {
                        const result = await runMatch(cmdArgs);
                        results.push({ p0_ai, p1_ai, gameCounter: gc, turnIndex: g, result });
                    } catch (e) {
                        failures.push(`game ${gc} (${p0_ai} vs ${p1_ai})`);
                        console.error(`\nFailed game ${gc} (${p0_ai} vs ${p1_ai}):`, e);
                    }
                });
            }
        }
    }

    const totalGames = tasks.length;
    const concurrency = Math.max(1, os.cpus().length - 1);
    console.log(`Running ${totalGames} games with concurrency ${concurrency}...`);

    let completed = 0;
    async function worker() {
        while (tasks.length > 0) {
            const task = tasks.shift()!;
            await task();
            completed++;
            process.stdout.write(`\rCompleted ${completed}/${totalGames} games`);
        }
    }

    const workers: Promise<void>[] = [];
    for (let i = 0; i < concurrency; i++) workers.push(worker());
    await Promise.all(workers);
    console.log(`\n\nCalculating Elo Ratings...`);
    if (failures.length > 0) {
        console.warn(`WARNING: ${failures.length}/${totalGames} game(s) failed and are excluded from the ratings: ${failures.join(', ')}`);
    }

    // Sort to ensure deterministic Elo assignments based on original match ordering
    results.sort((a, b) => a.gameCounter - b.gameCounter);

    if (config.report) {
        const factions = Object.fromEntries(implementations.map(ai => [ai.id, getAIFaction(ai.id)]));
        writeFileSync(config.report, JSON.stringify({ ...config, seed: effectiveSeed, factions, failures, results }, null, 2));
    }

    for (const { p0_ai, p1_ai, gameCounter, result } of results) {
        let score0 = 0.5; // Draw
        let winner = result.winner;
        let isTiebreak = false;

        if (winner === null && result.reason === 'timeout' && result.scores) {
            const scoreA = result.scores[0] || 0;
            const scoreB = result.scores[1] || 0;
            if (scoreA > scoreB) {
                winner = 0;
                isTiebreak = true;
            } else if (scoreB > scoreA) {
                winner = 1;
                isTiebreak = true;
            }
        }

        if (winner === 0) {
            score0 = 1;
            stats[p0_ai].wins++;
            stats[p1_ai].losses++;
        } else if (winner === 1) {
            score0 = 0;
            stats[p0_ai].losses++;
            stats[p1_ai].wins++;
        } else {
            stats[p0_ai].draws++;
            stats[p1_ai].draws++;
        }

        const [newR0, newR1] = updateElo(elos[p0_ai], elos[p1_ai], score0);
        elos[p0_ai] = newR0;
        elos[p1_ai] = newR1;

        const resultStr = winner === 0 ? `${p0_ai} won${isTiebreak ? ' (tiebreak)' : ''}` : winner === 1 ? `${p1_ai} won${isTiebreak ? ' (tiebreak)' : ''}` : 'Draw';
        console.log(`  Game ${gameCounter}: ${resultStr} in ${result.ticks} ticks (Elo: ${p0_ai} ${Math.round(newR0)}, ${p1_ai} ${Math.round(newR1)})`);
    }

    console.log(`\n==========================================`);
    console.log(`Tournament Complete! Final Standings:`);

    const leaderboard = Object.keys(elos).map(id => ({
        id,
        elo: elos[id],
        wins: stats[id].wins,
        losses: stats[id].losses,
        draws: stats[id].draws
    })).sort((a, b) => b.elo - a.elo);

    const padStr = (str: string, length: number) => str + ' '.repeat(Math.max(0, length - str.length));

    console.log(`${padStr("Rank", 6)} ${padStr("Elo", 6)} ${padStr("W-L-D", 10)} AI Implementation`);
    leaderboard.forEach((entry, idx) => {
        const rankStr = `${idx + 1}`;
        const eloStr = `${Math.round(entry.elo)}`;
        const recStr = `${entry.wins}-${entry.losses}-${entry.draws}`;
        console.log(`${padStr(rankStr, 6)} ${padStr(eloStr, 6)} ${padStr(recStr, 10)} ${entry.id}`);
    });

    if (failures.length > 0) {
        process.exitCode = 1;
    }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
    runCli(() => runTournament(process.argv.slice(2)));
}
