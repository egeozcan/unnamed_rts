import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { deriveGameSeed, withSeededRandom, createGameState, runGame } from './sim_runner.js';
import { getAIImplementations } from '../engine/ai/registry.js';
import {
    DIFFICULTY_CHOICES,
    MAP_SIZE_CHOICES,
    parseAIIdArg,
    parseChoiceArg,
    parseIntegerArg,
    runCli
} from './cli_args.js';

// Usage: run_match.ts <p0_ai> <p1_ai> <difficulty> <mapSize> <maxTicks> <gameCounter> <seed> [mapIndex]
// Invoked by tournament.ts; prints the GameResult as JSON on the last stdout line.
export function runMatch(args: string[]) {
    const [p0Raw, p1Raw, difficultyRaw, mapSizeRaw, maxTicksRaw, gameCounterRaw, seedRaw, mapIndexRaw] = args;

    const knownAIs = getAIImplementations().map(ai => ai.id);
    const p0_ai = parseAIIdArg('<p0_ai>', p0Raw, knownAIs);
    const p1_ai = parseAIIdArg('<p1_ai>', p1Raw, knownAIs);
    const difficulty = parseChoiceArg('<difficulty>', difficultyRaw, DIFFICULTY_CHOICES);
    const mapSize = parseChoiceArg('<mapSize>', mapSizeRaw, MAP_SIZE_CHOICES);
    const maxTicks = parseIntegerArg('<maxTicks>', maxTicksRaw, 1);
    const gameCounter = parseIntegerArg('<gameCounter>', gameCounterRaw, 0);
    const effectiveSeed = parseIntegerArg('<seed>', seedRaw, 0);

    const runOneGame = () => {
        const state = createGameState(p0_ai, p1_ai, difficulty, mapSize, 'medium', 'medium');
        return runGame(state, maxTicks, false, gameCounter, true);
    };

    const mapIndex = mapIndexRaw === undefined ? gameCounter : parseIntegerArg('<mapIndex>', mapIndexRaw, 0);
    const gameSeed = deriveGameSeed(effectiveSeed, mapIndex);
    const result = withSeededRandom(gameSeed, runOneGame);

    return { ...result, gameSeed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
    runCli(() => console.log(JSON.stringify(runMatch(process.argv.slice(2)))));
}
