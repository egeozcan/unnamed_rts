import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { runTournament } from '../../src/scripts/tournament';
import { runMatch } from '../../src/scripts/run_match';
import { deriveGameSeed } from '../../src/scripts/sim_runner';

it('reports mirrored maps, turn indices and raw timeouts for the selected AIs', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rts-tournament-'));
    const path = join(dir, 'results.json');
    try {
        await runTournament(['--ais', 'classic,hydra', '--max-ticks', '2', '--seed', '18', '--report', path],
            async args => runMatch(args));
        const report = JSON.parse(readFileSync(path, 'utf8'));
        expect(report.factions).toEqual({ classic: 'default', hydra: 'default' });
        expect(report.failures).toEqual([]);
        expect(report.results).toHaveLength(4);
        for (const [i, match] of report.results.entries()) {
            expect(match).toMatchObject({
                p0_ai: i < 2 ? 'classic' : 'hydra', p1_ai: i < 2 ? 'hydra' : 'classic',
                turnIndex: i % 2, result: { gameSeed: deriveGameSeed(18, i % 2), reason: 'timeout', winner: null }
            });
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

it.each(['classic', 'classic,classic', 'classic,invalid'])('rejects invalid bracket %s', async ids => {
    await expect(runTournament(['--ais', ids])).rejects.toThrow('--ais');
});

it('only runs cross-faction pairs on request and rejects an empty bracket', async () => {
    const games: string[][] = [];
    await runTournament(['--ais', 'classic,hydra,anchorage', '--games-per-matchup', '1',
        '--max-ticks', '2', '--cross-faction'], async args => {
        games.push(args.slice(0, 2));
        const result = runMatch(args);
        expect(result.lateArmy).toEqual({});
        return result;
    });
    expect(games).toEqual([
        ['classic', 'anchorage'], ['anchorage', 'classic'],
        ['hydra', 'anchorage'], ['anchorage', 'hydra']
    ]);
    await expect(runTournament(['--ais', 'classic,hydra', '--cross-faction'])).rejects.toThrow('No matchups');
});

it('uses scores only at the tick limit and preserves mutual elimination as a draw', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
        await runTournament(['--ais', 'classic,hydra', '--games-per-matchup', '1'], async ([first]) => ({
            winner: null, reason: first === 'classic' ? 'draw' : 'timeout', ticks: 200,
            scores: { 0: 12, 1: 9 }, lateArmy: {}, gameSeed: 17
        }));
        expect(log).toHaveBeenCalledWith(expect.stringContaining('Game 1: Draw'));
        expect(log).toHaveBeenCalledWith(expect.stringContaining('Game 2: hydra won (tiebreak)'));
    } finally {
        log.mockRestore();
    }
});
