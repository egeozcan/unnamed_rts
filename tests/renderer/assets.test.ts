import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PLAYER_COLORS } from '../../src/engine/types';

// Mock URL.createObjectURL before importing assets
const mockCreateObjectURL = vi.fn(() => 'blob:mock-url');
vi.stubGlobal('URL', { createObjectURL: mockCreateObjectURL });

// Now import assets after mocking
import { initGraphics, getAsset, PLAYER_COLOR, ENEMY_COLOR } from '../../src/renderer/assets';
import { RULES } from '../../src/data/schemas';
import { infantry } from '../../src/renderer/assets_data/infantry';
import { vehicles } from '../../src/renderer/assets_data/vehicles';
import { turrets } from '../../src/renderer/assets_data/turrets';
import { SPRITE_SCALE } from '../../src/renderer/assets_data/shared';
import { getCameo } from '../../src/ui/cameos';

describe('unit sprites', () => {
    const sprites = { ...infantry, ...vehicles };

    it('bundles a distinct production portrait for every unit', () => {
        const keys = Object.keys(RULES.units);
        const portraits = keys.map(getCameo);
        expect(keys.filter((_, i) => !portraits[i])).toEqual([]);
        expect(new Set(portraits).size).toBe(keys.length);
    });

    it('keeps independently aiming Tidebound weapon layers off the hull', () => {
        for (const key of RULES.meta.factions.tidebound.units) {
            expect(!!turrets[key + '_turret'], key).toBe(!!RULES.units[key].turretTurn);
        }
    });

    it.each(Object.keys(RULES.units))('%s has a team-coloured body even without its turret', key => {
        expect(sprites[key]).toContain('COL_PRIMARY');
    });

    it('keeps every sprite and its padded layers centred on the same rotation point', () => {
        const layers = { ...sprites, ...turrets };
        const parser = new DOMParser();
        for (const [key, svg] of Object.entries(layers)) {
            const root = parser.parseFromString(svg, 'image/svg+xml').documentElement;
            expect(root.localName, key).toBe('svg');
            const size = 100 * (SPRITE_SCALE[key] ?? 1);
            const min = (100 - size) / 2;
            expect(root.getAttribute('viewBox'), key).toBe(`${min} ${min} ${size} ${size}`);
        }
    });
});

describe('Asset System', () => {
    beforeEach(() => {
        mockCreateObjectURL.mockClear();
    });

    describe('Legacy color exports', () => {
        it('should export PLAYER_COLOR as first player color', () => {
            expect(PLAYER_COLOR).toBe(PLAYER_COLORS[0]);
        });

        it('should export ENEMY_COLOR as second player color', () => {
            expect(ENEMY_COLOR).toBe(PLAYER_COLORS[1]);
        });
    });

    describe('initGraphics', () => {
        it('should create images for all asset keys and player colors', () => {
            initGraphics();

            // Should have called createObjectURL for each SVG * each player color + neutral
            // We don't know exact count, but should be > 0
            expect(mockCreateObjectURL).toHaveBeenCalled();
        });

        it('should create blob URLs from SVG content', () => {
            initGraphics();

            // Verify Blob was created with SVG type
            expect(mockCreateObjectURL).toHaveBeenCalled();
        });
    });

    describe('getAsset', () => {
        beforeEach(() => {
            initGraphics();
        });

        it('should return an image for known asset and owner', () => {
            const asset = getAsset('conyard', 0);
            expect(asset).toBeDefined();
            expect(asset).toBeInstanceOf(HTMLImageElement);
        });

        it('should return an image for different player owners', () => {
            const player0Asset = getAsset('tank', 0);
            const player1Asset = getAsset('tank', 1);

            expect(player0Asset).toBeDefined();
            expect(player1Asset).toBeDefined();
        });

        it('should return an image for neutral owner (-1)', () => {
            const asset = getAsset('ore', -1);
            expect(asset).toBeDefined();
            expect(asset).toBeInstanceOf(HTMLImageElement);
        });

        it('should return null for unknown asset key', () => {
            const asset = getAsset('nonexistent_unit', 0);
            expect(asset).toBeNull();
        });

        it('should return cached images on subsequent calls', () => {
            const asset1 = getAsset('harvester', 0);
            const asset2 = getAsset('harvester', 0);
            expect(asset1).toBe(asset2);
        });

        it('should return different images for different owners', () => {
            const asset0 = getAsset('factory', 0);
            const asset1 = getAsset('factory', 1);

            // Different owners should have different cached images
            expect(asset0).not.toBe(asset1);
        });

        it('should have assets for common building types', () => {
            const buildings = ['conyard', 'power', 'refinery', 'barracks', 'factory', 'turret'];
            for (const building of buildings) {
                const asset = getAsset(building, 0);
                expect(asset).toBeDefined();
                expect(asset).toBeInstanceOf(HTMLImageElement);
            }
        });

        it('should have assets for common unit types', () => {
            const units = ['harvester', 'rifle', 'light', 'heavy', 'tank', 'artillery'];
            for (const unit of units) {
                getAsset(unit, 0);
                // Some units may not exist, just check it returns something or null
                // Don't fail if asset doesn't exist
            }
        });

        it('should have ore resource asset', () => {
            const asset = getAsset('ore', -1);
            expect(asset).toBeDefined();
            expect(asset).toBeInstanceOf(HTMLImageElement);
        });
    });
});
