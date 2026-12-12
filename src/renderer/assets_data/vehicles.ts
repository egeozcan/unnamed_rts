import { panel, SPRITE_SCALE, unitSprite } from './shared';
import { tideboundVehicles } from './tidebound';

// Each pair is drawn once at asset creation. Keep moving turrets off these hulls.
function pair(detail: string): string {
    return detail + `<g transform="translate(0 100) scale(1 -1)">${detail}</g>`;
}

function tracks(start: number, end: number, y: number): string {
    return pair(`
        <rect x="${start}" y="${y}" width="${end - start}" height="18" rx="5" fill="#22282b"/>
        <path d="M${start + 3} ${y + 8}H${end - 3}" stroke="#434749" stroke-width="12" stroke-dasharray="4 4"/>`);
}

function wheels(...centres: number[]): string {
    return pair(centres.map(x => `
        <rect x="${x - 9}" y="10" width="18" height="17" rx="4" fill="#202327"/>
        <path d="M${x - 6} 14h12" stroke="#52565a" stroke-width="3"/>`).join(''));
}

const vents = `
    <rect x="14" y="34" width="14" height="32" rx="2" fill="#232930"/>
    <path d="M17 39H25M17 46H25M17 53H25M17 60H25" stroke="#555f63" stroke-width="3"/>`;

const cab = `
    ${panel('M66 20H90L96 28V72L90 80H66Z')}
    <path d="M83 25L93 30V70L83 75Z" fill="url(#glass)"/>
    <path d="M83 50H94" stroke-width="3"/>
    <path d="M93 25V31M93 69V75" stroke="#ffe597" stroke-width="4"/>`;

export const vehicles: Record<string, string> = {
    ...tideboundVehicles,
    light: unitSprite(`
        ${tracks(8, 85, 15)}
        ${panel('M12 28H60L83 40V60L60 72H12Z')}
        ${pair('<path d="M20 20H63L70 27H20Z" fill="COL_PRIMARY"/>')}
        ${vents}`),

    heavy: unitSprite(`
        ${tracks(5, 90, 7)}
        ${panel('M10 19H74L89 33V67L74 81H10Z')}
        ${pair([10, 35, 60].map(x => panel(`M${x} 12h21l3 13h-24Z`)).join(''))}
        ${vents}
        <path d="M75 26L84 36V64L75 74" fill="none" stroke="#222b37" stroke-width="3"/>`),

    mammoth: unitSprite(`
        ${tracks(3, 43, 4)}${tracks(53, 93, 4)}
        ${panel('M7 21H83L93 36V64L83 79H7Z')}
        ${pair(`
            ${panel('M7 8H39L42 25H8ZM56 8H88L91 25H55Z')}
            <path d="M16 8V24M65 8V24" stroke="#a9b5b8" stroke-width="5"/>`)}
        ${vents}`),

    artillery: unitSprite(`
        ${tracks(13, 77, 12)}
        ${panel('M15 27H65L78 38V62L65 73H15Z')}
        ${pair('<path d="M6 22H32V30H6Z" fill="url(#steel)"/>')}
        <path d="M3 16H11V84H3Z" fill="url(#steel)"/>
        <path d="M18 37H34V63H18Z" fill="#464f3d"/>`),

    flame_tank: unitSprite(`
        ${tracks(5, 89, 11)}
        ${panel('M10 25H75L89 41V59L75 75H10Z')}
        ${pair('<path d="M56 19H76L83 28H55Z" fill="COL_PRIMARY"/>')}`),

    stealth: unitSprite(`
        ${tracks(4, 94, 10)}
        ${panel('M6 29L56 17L96 40V60L56 83L6 71Z', '#2c323b')}
        ${pair(`
            ${panel('M8 20L65 14L83 23L60 30H8Z')}
            <path d="M13 21H59" stroke="#111923" opacity=".45" stroke-width="3"/>
            <rect x="16" y="30" width="60" height="14" rx="2" fill="COL_PRIMARY"/>
            <path d="M18 37H76" stroke="#151b22" stroke-width="8"/>
            <path d="M17 28L30 33H73V41H30L17 46Z" fill="#f3f1df"/>
            <path d="M73 32L91 37L73 42ZM17 28L25 31V43L17 46Z" fill="#e24f42" stroke-width="1"/>`)}`),

    mlrs: unitSprite(`
        ${tracks(5, 96, 11)}
        ${panel('M7 25H90V75H7Z')}${cab}
        <rect x="6" y="21" width="63" height="58" rx="4" fill="#3c453d"/>
        ${panel('M8 23H52V77H8Z')}
        <path d="M13 25V75M28 25V75M43 25V75" stroke="#a9b6bd" stroke-width="6"/>
        <path d="M51 23H71V77H51Z" fill="#1e2224"/>
        ${[33, 50, 67].map(y => `
            <circle cx="56" cy="${y}" r="5" fill="#d34934"/>
            <circle cx="67" cy="${y}" r="5" fill="#ff8260"/>`).join('')}`),

    jeep: unitSprite(`
        ${wheels(24, 76)}
        ${panel('M12 21H81L94 31V69L81 79H12Z')}
        <rect x="4" y="33" width="13" height="34" rx="5" fill="#262b2c"/>
        <path d="M10 44V56" stroke="#9cabb2" stroke-width="6"/>
        <rect x="27" y="26" width="39" height="48" rx="3" fill="#20272a"/>
        ${pair('<rect x="33" y="29" width="16" height="16" rx="3" fill="#635e43"/>')}
        <path d="M30 22V78" stroke="#9cabb2" stroke-width="5"/>
        <path d="M62 27L72 31V69L62 73Z" fill="url(#glass)"/>
        <path d="M89 35V65" stroke-width="5"/>`),

    apc: unitSprite(`
        ${wheels(17, 47, 77)}
        ${panel('M5 19H69L96 36V64L69 81H5Z')}
        <path d="M69 19L96 36V64L69 81Z" fill="#121919" fill-opacity=".29"/>
        ${pair('<rect x="13" y="27" width="27" height="22" rx="3" fill="COL_PRIMARY"/><path d="M16 30H37V46H16Z" fill="#181d27" opacity=".52"/>')}
        <path d="M73 31L82 37V63L73 69Z" fill="url(#glass)"/>
        <circle cx="55" cy="50" r="13" fill="#2b323a"/>
        <circle cx="55" cy="50" r="9" fill="COL_PRIMARY"/>
        <path d="M55 50H79" stroke-width="5"/>`),

    harvester: unitSprite(`
        ${tracks(6, 82, 7)}
        ${panel('M7 18H83V82H7Z')}
        <path d="M12 24H59V76H12Z" fill="#363937"/>
        <path d="M15 31L36 26L52 33L56 54L39 69L18 60Z" fill="#c38720"/>
        <path d="M15 31L36 26L40 42L26 51Z M35 59L51 44L56 63L47 72Z" fill="#ffdb61" stroke="#b37a21"/>
        <path d="M15 59L26 46L40 55L33 71L20 70Z" fill="#f4b62f" stroke="#9e7024"/>
        <path d="M64 50H81V74H64Z" fill="url(#glass)"/>
        <path d="M65 63H86" stroke-width="4"/>
        ${pair('<path d="M72 22H91V28H72Z" fill="url(#steel)"/>')}
        <path d="M83 7H92V93H83Z" fill="#e4a126"/>
        <path d="M94 10V90" stroke="#b4bbc1" stroke-width="9" stroke-dasharray="9 9"/>`),

    mcv: unitSprite(`
        ${wheels(14, 36, 58, 80)}
        ${panel('M4 19H71V81H4Z')}${cab}
        <rect x="11" y="30" width="51" height="40" rx="3" fill="#b3af9f"/>
        ${pair('<path d="M4 8H16V28H4ZM62 8H74V28H62Z" fill="#f7be20"/><path d="M5 14H15M63 14H73" stroke-width="5"/>')}
        <circle cx="20" cy="50" r="13" fill="url(#steel)"/>
        <rect x="12" y="42" width="65" height="16" rx="2" fill="#ffcb26"/>
        <path d="M17 46H73" stroke="#fff1a7" stroke-width="3"/>
        <path d="M30 42V58M58 42V58M74 43V58" stroke-width="5"/>`),

    induction_rig: unitSprite(`
        ${wheels(16, 45, 80)}
        ${panel('M11 19H70V81H11Z', '#77838b')}${cab}
        <path d="M2 36L20 25V47Z" fill="url(#steel)"/>
        <path d="M18 25L67 29V43L18 47Z" fill="#353a3d" stroke="#efb53d" stroke-width="4"/>
        <path d="M20 27L31 45L43 28L53 44L64 30" fill="none" stroke="#e9ac38" stroke-width="4"/>
        ${[28, 54].map(x => `<circle cx="${x}" cy="63" r="13" fill="#ffb332" stroke-width="3"/>
            <circle cx="${x}" cy="63" r="6" fill="url(#steel)"/>`).join('')}`),

    demo_truck: unitSprite(`
        ${wheels(18, 40, 79)}
        <path d="M5 20H68V80H5Z" fill="#2b3038"/>${cab}
        <path d="M9 22H62M9 78H62" stroke="#ffc331" stroke-width="5"/>
        ${[22, 49].map((x, i) => [37, 63].map((y, j) => `
            <circle cx="${x}" cy="${y}" r="12" fill="${i === j ? '#d54030' : '#f6bc24'}" stroke-width="3"/>
            <circle cx="${x - 4}" cy="${y - 4}" r="2" fill="url(#steel)"/>`).join('')).join('')}
        <path d="M5 42L64 51V59L5 50Z" fill="#f3c126"/>
        <path d="M12 43L17 52M29 46L34 55M46 48L51 57" stroke-width="6"/>
        ${pair('<circle cx="73" cy="39" r="5" fill="#ff4533"/>')}`),

    heli: unitSprite(`
        <circle cx="51" cy="50" r="61" fill="#14191c" opacity=".26"/>
        ${panel('M6 46L49 39V61L6 54Z')}
        ${pair('<path d="M8 48V33H16L21 48ZM38 43V25H58V43Z" fill="COL_PRIMARY"/><rect x="36" y="18" width="28" height="10" rx="4" fill="#73754c"/>')}
        ${panel('M24 50Q26 29 56 33Q83 34 94 50Q83 66 56 67Q26 71 24 50Z')}
        <path d="M60 38Q82 36 92 50Q82 64 60 62ZM75 39V61" fill="url(#glass)"/>
        <g transform="rotate(32 51 50)">
            <path d="M-10 50H112M51 -11V111" stroke="#171b1e" stroke-width="7" opacity=".87"/>
            <path d="M-10 50H2M100 50H112M51 -11V1M51 99V111" stroke="#ffce30" stroke-width="7"/>
        </g>
        <circle cx="51" cy="50" r="7" fill="url(#steel)"/>`, SPRITE_SCALE.heli),

    harrier: unitSprite(`
        ${pair(`
            ${panel('M23 47L22 7H29L69 46Z', '#9da6ab')}
            <path d="M22 6H29L39 16H22ZM14 48L4 29H11L30 48Z" fill="COL_PRIMARY"/>
            <path d="M35 26H58L64 29L58 32H35Z" fill="#eeeee4"/>
            <path d="M57 26L64 29L57 32Z" fill="#ee6954" stroke="none"/>
            <path d="M21 45L63 36V45Z" fill="#3b4149"/>`)}
        <path d="M2 50L15 45V55Z" fill="#ff9d38" stroke="none"/>
        ${panel('M10 44L55 40Q84 39 98 50Q84 61 55 60L10 56Z', '#a2abb2')}
        <path d="M9 50H56" stroke="COL_PRIMARY" stroke-width="7"/>
        <path d="M56 44Q72 41 83 50Q72 59 56 56Z" fill="#253a4a"/>
        <path d="M60 46H73" stroke="#a3d2e3" stroke-width="3"/>`),
};
