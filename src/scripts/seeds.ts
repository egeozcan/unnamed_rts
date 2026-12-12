export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function withSeededRandom<T>(seed: number, fn: () => T): T {
    const originalRandom = Math.random;
    Math.random = mulberry32(seed);
    try {
        return fn();
    } finally {
        Math.random = originalRandom;
    }
}

export function deriveGameSeed(baseSeed: number, gameIndex: number): number {
    return (baseSeed + Math.imul(gameIndex + 1, 0x9E3779B1)) >>> 0;
}
