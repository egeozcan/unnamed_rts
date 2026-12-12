
export const SHARED_DEFS = `
    <defs>
        <linearGradient id="metalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color:#cfcfd6;stop-opacity:1" />
            <stop offset="40%" style="stop-color:#889;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#445;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="darkMetal" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" style="stop-color:#555;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#222;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="glassGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" style="stop-color:#acd;stop-opacity:0.9" />
            <stop offset="50%" style="stop-color:#58a;stop-opacity:0.8" />
            <stop offset="100%" style="stop-color:#246;stop-opacity:0.9" />
        </linearGradient>
        <linearGradient id="energyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" style="stop-color:#4f4;stop-opacity:1" />
            <stop offset="50%" style="stop-color:#0f0;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#080;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color:#ffd700;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#b8860b;stop-opacity:1" />
        </linearGradient>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="2"/>
            <feOffset dx="2" dy="2" result="offsetblur"/>
            <feComponentTransfer>
                <feFuncA type="linear" slope="0.5"/>
            </feComponentTransfer>
            <feMerge>
                <feMergeNode/>
                <feMergeNode in="SourceGraphic"/>
            </feMerge>
        </filter>
        <pattern id="treadsPat" x="0" y="0" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="#1a1a1a"/>
            <rect y="2" width="8" height="2" fill="#333"/>
        </pattern>
         <pattern id="caution" x="0" y="0" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="10" fill="#fd0"/>
            <rect x="5" width="5" height="10" fill="#222"/>
        </pattern>
    </defs>
`;

// Extra transparent space for overhanging equipment. Both renderers of the sprites (game and
// encyclopedia) scale by the same amount, so the hull and rotation centre stay put.
export const SPRITE_SCALE: Readonly<Record<string, number>> = {
    sniper: 1.9,
    heli: 1.45,
    artillery_turret: 1.9,
    light_turret: 1.35,
    heavy_turret: 1.45,
    mammoth_turret: 1.4,
    needle: 1.4,
    tuner: 1.25,
    lancer: 1.95,
    petrel: 1.45,
    manta_turret: 1.4,
    breaker_turret: 1.15,
};

export function panel(path: string, color = 'COL_PRIMARY'): string {
    return `<path d="${path}" fill="${color}"/><path d="${path}" fill="url(#shade)" stroke="none"/>`;
}

/** Largest layer, including the overhang when it rotates north. Keep bars steady during turns. */
export function unitArtScale(key: string): number {
    return Math.max(SPRITE_SCALE[key] ?? 1, SPRITE_SCALE[key + '_turret'] ?? 1);
}

/** Vector originals are rasterised once per size and team. All units face +X, centred on (50,50). */
export function unitSprite(content: string, scale = 1): string {
    const size = 100 * scale;
    const min = (100 - size) / 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${min} ${min} ${size} ${size}">
        <defs>
            <linearGradient id="glass" x2="0" y2="100%">
                <stop stop-color="#d5faff"/><stop offset=".46" stop-color="#80bed8"/>
                <stop offset=".5" stop-color="#477999"/><stop offset="1" stop-color="#284661"/>
            </linearGradient>
            <linearGradient id="steel" x2="0" y2="100%">
                <stop stop-color="#bac3c8"/><stop offset=".55" stop-color="#798490"/><stop offset="1" stop-color="#414953"/>
            </linearGradient>
            <linearGradient id="shade" x2="0" y2="100%">
                <stop stop-color="#fff" stop-opacity=".32"/><stop offset=".4" stop-opacity="0"/>
                <stop offset="1" stop-opacity=".42"/>
            </linearGradient>
        </defs>
        <g stroke="#13191e" stroke-width="2" stroke-linejoin="round">${content}</g>
    </svg>`;
}
