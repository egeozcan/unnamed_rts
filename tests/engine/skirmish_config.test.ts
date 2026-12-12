import { describe, it, expect } from 'vitest';
import { INITIAL_STATE, createPlayerState } from '../../src/engine/reducer';
import { type GameState, type SkirmishConfig, PLAYER_COLORS, DENSITY_SETTINGS } from '../../src/engine/types';
import { getStartingPositions, generateMap } from '../../src/game-utils';
import { isWell } from '../../src/engine/type-guards.js';
import { withSeededRandom } from '../../src/scripts/seeds';
import { createStartingBase } from '../../src/engine/starting-base';

// Helper to create a basic skirmish config
function createSkirmishConfig(numPlayers: number, mapSize: 'small' | 'medium' | 'large' = 'medium'): SkirmishConfig {
    const playerTypes: Array<'human' | 'easy' | 'medium' | 'hard'> = ['human', 'medium', 'easy', 'hard'];
    const players = [];
    for (let i = 0; i < numPlayers; i++) {
        players.push({
            slot: i,
            type: i === 0 ? 'human' as const : playerTypes[i] as 'easy' | 'medium' | 'hard',
            color: PLAYER_COLORS[i]
        });
    }
    return {
        players,
        mapSize,
        resourceDensity: 'medium',
        rockDensity: 'medium'
    };
}

// Create a full game state from skirmish config
function createGameFromSkirmishConfig(config: SkirmishConfig): GameState {
    const { entities, mapWidth, mapHeight } = generateMap(config);

    // Create player states
    const players: GameState['players'] = {};
    config.players.forEach(p => {
        const isAi = p.type !== 'human';
        const difficulty = (p.type === 'human' ? 'medium' : p.type) as 'easy' | 'medium' | 'hard';
        players[p.slot] = createPlayerState(p.slot, isAi, difficulty, p.color);
    });

    // Get starting positions
    const positions = getStartingPositions(mapWidth, mapHeight, config.players.length);

    // Create base entities for each player
    config.players.forEach((p, idx) => {
        Object.assign(entities, createStartingBase(players[p.slot], positions, idx));
    });

    const isObserverMode = !config.players.some(p => p.type === 'human');

    return {
        ...INITIAL_STATE,
        running: true,
        mode: isObserverMode ? 'demo' : 'game',
        difficulty: 'easy',
        entities: entities,
        players: players,
        config: {
            width: mapWidth,
            height: mapHeight,
            resourceDensity: config.resourceDensity,
            rockDensity: config.rockDensity
        }
    };
}

describe('Skirmish Configuration', () => {
    describe('Player Creation', () => {
        it('should create correct number of players from config', () => {
            const config = createSkirmishConfig(4);
            const state = createGameFromSkirmishConfig(config);

            expect(Object.keys(state.players).length).toBe(4);
            expect(state.players[0]).toBeDefined();
            expect(state.players[1]).toBeDefined();
            expect(state.players[2]).toBeDefined();
            expect(state.players[3]).toBeDefined();
        });

        it('should correctly assign player types and difficulty', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'human', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'easy', color: PLAYER_COLORS[1] },
                    { slot: 2, type: 'medium', color: PLAYER_COLORS[2] },
                    { slot: 3, type: 'hard', color: PLAYER_COLORS[3] }
                ],
                mapSize: 'medium',
                resourceDensity: 'medium',
                rockDensity: 'medium'
            };
            const state = createGameFromSkirmishConfig(config);

            expect(state.players[0].isAi).toBe(false);
            expect(state.players[0].difficulty).toBe('medium'); // Human defaults to medium
            expect(state.players[1].isAi).toBe(true);
            expect(state.players[1].difficulty).toBe('easy');
            expect(state.players[2].isAi).toBe(true);
            expect(state.players[2].difficulty).toBe('medium');
            expect(state.players[3].isAi).toBe(true);
            expect(state.players[3].difficulty).toBe('hard');
        });

        it('should assign correct colors to players', () => {
            const config = createSkirmishConfig(4);
            const state = createGameFromSkirmishConfig(config);

            expect(state.players[0].color).toBe('#4488ff');
            expect(state.players[1].color).toBe('#ff4444');
            expect(state.players[2].color).toBe('#44ff88');
            expect(state.players[3].color).toBe('#ffcc44');
        });

        it('should set observer mode when all players are AI', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'easy', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'medium', color: PLAYER_COLORS[1] }
                ],
                mapSize: 'medium',
                resourceDensity: 'medium',
                rockDensity: 'medium'
            };
            const state = createGameFromSkirmishConfig(config);

            expect(state.mode).toBe('demo');
        });

        it('should set game mode when one player is human', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'human', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'medium', color: PLAYER_COLORS[1] }
                ],
                mapSize: 'medium',
                resourceDensity: 'medium',
                rockDensity: 'medium'
            };
            const state = createGameFromSkirmishConfig(config);

            expect(state.mode).toBe('game');
        });
    });

    describe('Starting Positions', () => {
        it('mirrors duel bases, collectors and terrain across the vertical center line', () => {
            const config = createSkirmishConfig(2);
            const state = createGameFromSkirmishConfig(config);

            const cy0 = state.entities['cy_p0'];
            const cy1 = state.entities['cy_p1'];

            expect(cy0).toBeDefined();
            expect(cy1).toBeDefined();

            expect(cy0.pos.x).toBe(350);
            expect(cy0.pos.y).toBe(1500);
            expect(cy1.pos.x).toBe(2650);
            expect(cy1.pos.y).toBe(1500);
            const left = state.entities.harv_p0;
            const right = state.entities.harv_p1;
            expect(left.pos.x + right.pos.x).toBe(state.config.width);
            expect(left.pos.y).toBe(right.pos.y);
            const terrain = Object.values(state.entities).filter(e => e.owner === -1);
            for (const e of terrain) {
                expect(terrain.some(other => other.type === e.type && other.pos.y === e.pos.y &&
                    Math.abs(other.pos.x + e.pos.x - state.config.width) < 1e-6)).toBe(true);
                expect(e.pos.dist(cy0.pos)).toBeGreaterThanOrEqual(200);
                expect(e.pos.dist(cy1.pos)).toBeGreaterThanOrEqual(200);
            }
        });

        it('fits all six wells on dense small maps without crowding the center line', () => {
            const config = createSkirmishConfig(2, 'small');
            for (let seed = 0; seed < 16; seed++) {
                const map = withSeededRandom(seed, () => generateMap({ ...config, resourceDensity: 'high' }));
                const wells = Object.values(map.entities).filter(isWell);
                expect(wells).toHaveLength(6);
                for (const [i, well] of wells.entries()) {
                    for (const other of wells.slice(i + 1)) expect(well.pos.dist(other.pos)).toBeGreaterThanOrEqual(400);
                }
            }
        });

        it('should place 4 players in all four corners', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'human', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'medium', color: PLAYER_COLORS[1] },
                    { slot: 2, type: 'medium', color: PLAYER_COLORS[2] },
                    { slot: 3, type: 'medium', color: PLAYER_COLORS[3] }
                ],
                mapSize: 'large',
                resourceDensity: 'medium',
                rockDensity: 'medium'
            };
            const state = createGameFromSkirmishConfig(config);

            const cy0 = state.entities['cy_p0'];
            const cy1 = state.entities['cy_p1'];
            const cy2 = state.entities['cy_p2'];
            const cy3 = state.entities['cy_p3'];

            expect(cy0).toBeDefined();
            expect(cy1).toBeDefined();
            expect(cy2).toBeDefined();
            expect(cy3).toBeDefined();

            // On large map (4000x4000) with margin 350
            expect(cy0.pos.x).toBe(350);
            expect(cy0.pos.y).toBe(350);
            expect(cy1.pos.x).toBe(3650);
            expect(cy1.pos.y).toBe(3650);
            expect(cy2.pos.x).toBe(3650);
            expect(cy2.pos.y).toBe(350);
            expect(cy3.pos.x).toBe(350);
            expect(cy3.pos.y).toBe(3650);
        });

        it('should position minimum distance between players on large map', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'human', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'medium', color: PLAYER_COLORS[1] },
                    { slot: 2, type: 'medium', color: PLAYER_COLORS[2] },
                    { slot: 3, type: 'medium', color: PLAYER_COLORS[3] }
                ],
                mapSize: 'large',
                resourceDensity: 'medium',
                rockDensity: 'medium'
            };
            const state = createGameFromSkirmishConfig(config);

            const conyards = Object.values(state.entities).filter(e => e.key === 'conyard');

            // Check no two conyards are closer than 1000 units
            for (let i = 0; i < conyards.length; i++) {
                for (let j = i + 1; j < conyards.length; j++) {
                    const dist = conyards[i].pos.dist(conyards[j].pos);
                    expect(dist).toBeGreaterThan(1000);
                }
            }
        });
    });

    describe('Entity Creation', () => {
        it('should create conyard and harvester for each player', () => {
            const config = createSkirmishConfig(4);
            const state = createGameFromSkirmishConfig(config);

            for (let i = 0; i < 4; i++) {
                const cy = state.entities[`cy_p${i}`];
                const harv = state.entities[`harv_p${i}`];

                expect(cy).toBeDefined();
                expect(cy.owner).toBe(i);
                expect(cy.type).toBe('BUILDING');
                expect(cy.key).toBe('conyard');
                expect(cy.hp).toBe(3000);

                expect(harv).toBeDefined();
                expect(harv.owner).toBe(i);
                expect(harv.type).toBe('UNIT');
                expect(harv.key).toBe('harvester');
                expect(harv.hp).toBe(1000);
            }
        });

        it('should place harvesters near their construction yards', () => {
            const config = createSkirmishConfig(4);
            const state = createGameFromSkirmishConfig(config);

            for (let i = 0; i < 4; i++) {
                const cy = state.entities[`cy_p${i}`];
                const harv = state.entities[`harv_p${i}`];

                const dist = cy.pos.dist(harv.pos);
                expect(dist).toBeLessThan(150); // Should be close to base
            }
        });

        it('should not overlap harvesters with conyards', () => {
            const config = createSkirmishConfig(4);
            const state = createGameFromSkirmishConfig(config);

            for (let i = 0; i < 4; i++) {
                const cy = state.entities[`cy_p${i}`];
                const harv = state.entities[`harv_p${i}`];

                const dist = cy.pos.dist(harv.pos);
                const minDist = cy.radius + harv.radius;
                expect(dist).toBeGreaterThan(minDist);
            }
        });
    });

    describe('Map Generation', () => {
        it('should generate correct map size for small', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'human', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'medium', color: PLAYER_COLORS[1] }
                ],
                mapSize: 'small',
                resourceDensity: 'medium',
                rockDensity: 'medium'
            };
            const state = createGameFromSkirmishConfig(config);

            expect(state.config.width).toBe(2000);
            expect(state.config.height).toBe(2000);
        });

        it('should generate correct map size for large', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'human', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'medium', color: PLAYER_COLORS[1] }
                ],
                mapSize: 'large',
                resourceDensity: 'medium',
                rockDensity: 'medium'
            };
            const state = createGameFromSkirmishConfig(config);

            expect(state.config.width).toBe(4000);
            expect(state.config.height).toBe(4000);
        });

        it('should generate more resources with high density', () => {
            const lowConfig: SkirmishConfig = {
                players: [{ slot: 0, type: 'human', color: PLAYER_COLORS[0] }, { slot: 1, type: 'medium', color: PLAYER_COLORS[1] }],
                mapSize: 'medium',
                resourceDensity: 'low',
                rockDensity: 'low'
            };
            const highConfig: SkirmishConfig = {
                players: [{ slot: 0, type: 'human', color: PLAYER_COLORS[0] }, { slot: 1, type: 'medium', color: PLAYER_COLORS[1] }],
                mapSize: 'medium',
                resourceDensity: 'high',
                rockDensity: 'low'
            };

            const lowState = createGameFromSkirmishConfig(lowConfig);
            const highState = createGameFromSkirmishConfig(highConfig);

            const lowResources = Object.values(lowState.entities).filter(e => e.type === 'RESOURCE').length;
            const highResources = Object.values(highState.entities).filter(e => e.type === 'RESOURCE').length;

            expect(highResources).toBeGreaterThan(lowResources);
        });

        it('should generate rock obstacles', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'human', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'medium', color: PLAYER_COLORS[1] }
                ],
                mapSize: 'medium',
                resourceDensity: 'medium',
                rockDensity: 'high'
            };
            const state = createGameFromSkirmishConfig(config);

            const rocks = Object.values(state.entities).filter(e => e.type === 'ROCK');
            expect(rocks.length).toBeGreaterThan(0);
            expect(rocks.length).toBe(DENSITY_SETTINGS.high.rocks);
        });
    });

    describe('AI Support', () => {
        it('should mark AI players correctly', () => {
            const config: SkirmishConfig = {
                players: [
                    { slot: 0, type: 'human', color: PLAYER_COLORS[0] },
                    { slot: 1, type: 'easy', color: PLAYER_COLORS[1] },
                    { slot: 2, type: 'medium', color: PLAYER_COLORS[2] },
                    { slot: 3, type: 'hard', color: PLAYER_COLORS[3] }
                ],
                mapSize: 'medium',
                resourceDensity: 'medium',
                rockDensity: 'medium'
            };
            const state = createGameFromSkirmishConfig(config);

            const aiPlayers = Object.values(state.players).filter(p => p.isAi);
            expect(aiPlayers.length).toBe(3);
        });

        it('should give AI players correct starting credits', () => {
            const config = createSkirmishConfig(2);
            const state = createGameFromSkirmishConfig(config);

            // Human player 0 should have 3000 credits
            expect(state.players[0].credits).toBe(3000);
            // AI player 1 should have 10000 credits
            expect(state.players[1].credits).toBe(10000);
        });
    });
});
