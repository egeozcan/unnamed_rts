import { panel, SPRITE_SCALE, unitSprite } from './shared';

// Light ceramic over dark keels. The same three materials mark sails, glass and armour across
// the roster. Team paint belongs to the underlying suit or deck, even under a rotating part.
const finishes = `
    <defs>
        <linearGradient id="shell" x2="0" y2="100%">
            <stop stop-color="#fffef0"/><stop offset=".45" stop-color="#e4ede8"/>
            <stop offset=".51" stop-color="#a8bfbe"/><stop offset="1" stop-color="#728893"/>
        </linearGradient>
        <linearGradient id="brass" x2=".28" y2="1">
            <stop stop-color="#fff4b1"/><stop offset=".42" stop-color="#ffbf3c"/>
            <stop offset=".6" stop-color="#ed931d"/><stop offset="1" stop-color="#804218"/>
        </linearGradient>
        <radialGradient id="sea" cx=".62" cy=".35" r=".65">
            <stop stop-color="#efffff"/><stop offset=".38" stop-color="#44ffe1"/>
            <stop offset=".76" stop-color="#079ca4"/><stop offset="1" stop-color="#113e53"/>
        </radialGradient>
    </defs>`;

function sprite(detail: string, scale = 1): string {
    return unitSprite(finishes + detail, scale);
}

function pair(detail: string): string {
    return detail + `<g transform="translate(0 100) scale(1 -1)">${detail}</g>`;
}

function crew(pack: string, mask: string, gear: string, scale = 1): string {
    return sprite(`
        <path d="M37 24L61 10L78 15L88 43L79 74L42 91L13 80L16 65L29 55Z" fill="#141e27"/>
        ${pack}
        ${pair(`
            ${panel('M21 27Q48 -4 73 20L82 39L33 47Z')}
            <path d="M31 24L50 15L61 17" stroke="white" opacity=".65" fill="none" stroke-width="4"/>`)}
        <path d="M34 32L55 26L74 36L79 50L74 64L55 74L34 68Z" fill="#15242c"/>
        <path d="M55 32Q84 50 55 68L46 50Z" fill="url(#sea)" stroke-width="3"/>
        ${mask}${gear}`, scale);
}

const cap = `
    <path d="M21 50L36 31Q51 22 64 34L56 50L64 66Q51 78 36 69Z" fill="url(#shell)" stroke-width="3"/>
    <path d="M24 50L52 44L59 50L52 56Z" fill="url(#brass)"/>`;

export const tideboundInfantry = {
    skipper: crew(`
        <path d="M49 53L3 5L11 51L1 81Z" fill="url(#brass)" stroke-width="3"/>
        <path d="M3 5L21 50L1 81L11 51Z" fill="#fff5c3"/>
        <path d="M14 30L36 48L9 68" fill="none" stroke-width="3"/>`, cap, `
        <path d="M55 65L78 61L98 68L79 73L60 79Z" fill="url(#shell)" stroke-width="3"/>
        <path d="M66 70L82 67" stroke="#1b5963" stroke-width="4"/>`),

    needle: crew(`
        <path d="M4 23L41 29V71L4 77L20 50Z" fill="url(#shell)"/>
        <path d="M10 28L27 34V66L10 72L19 50Z" fill="#223141"/>`, cap, `
        <path d="M-9 58L9 64H77L114 71L77 79H9L-9 85L-2 71Z" fill="#15242c" stroke-width="3"/>
        <path d="M1 71H94" stroke="#36fce8" stroke-width="6"/>
        <path d="M72 59L116 71L72 84L83 71Z" fill="url(#brass)"/>
        <path d="M14 59H26V84H14ZM52 60H66V82H52Z" fill="url(#shell)"/>`, SPRITE_SCALE.needle),

    censer: crew(`
        <ellipse cx="22" cy="50" rx="20" ry="33" fill="url(#brass)" stroke-width="3"/>
        <path d="M6 39H24M6 61H24" stroke-width="6"/>`, `
        <circle cx="45" cy="50" r="20" fill="#283241" stroke-width="4"/>
        <path d="M50 32Q30 49 50 68M40 32Q20 49 40 68" fill="none" stroke="#ffb331" stroke-width="5"/>`, `
        <circle cx="78" cy="73" r="19" fill="url(#brass)" stroke-width="3"/>
        <circle cx="78" cy="73" r="12" fill="#501e16"/>
        <path d="M78 59L87 77L78 85L69 77Z" fill="#ffb320"/>
        <path d="M78 67L83 77L78 81L73 77Z" fill="#fff3ac" stroke="none"/>`),

    tuner: crew(`
        <circle cx="19" cy="50" r="18" fill="url(#brass)"/>
        <circle cx="19" cy="50" r="12" fill="url(#sea)"/>`, `
        <path d="M19 50L45 24L63 30L54 50L63 70L45 76Z" fill="url(#shell)" stroke-width="3"/>
        <circle cx="42" cy="50" r="9" fill="url(#sea)"/>`, `
        <path d="M65 70L92 49" stroke-width="12"/>
        <path d="M109 26H84L76 35V65L84 74H109V62H89V38H109Z" fill="url(#brass)" stroke-width="3"/>
        <circle cx="100" cy="50" r="8" fill="url(#sea)"/>`, SPRITE_SCALE.tuner),

    lancer: crew(`
        <path d="M48 22L-7 4L9 37L-14 56L9 58L-4 93L52 77Z" fill="#172334" stroke-width="3"/>
        <path d="M44 29L-3 9L29 36L-7 54L41 47L4 85L47 67" fill="#3c5961" stroke="#f1b63d" stroke-width="3"/>`, `
        <path d="M4 50L43 26L65 32L54 50L65 68L43 74Z" fill="#253041" stroke-width="3"/>
        <path d="M10 50L51 39L44 50L51 61Z" fill="url(#shell)"/>`, `
        <path d="M35 64H103L144 72L103 79H35Z" fill="#172334" stroke-width="3"/>
        <path d="M66 72H130" stroke="#4fffe3" stroke-width="4"/>
        <path d="M100 58L145 72L100 86L112 72Z" fill="url(#brass)"/>
        <path d="M42 60H72V83H42L50 72Z" fill="url(#shell)"/>
        <circle cx="66" cy="64" r="8" fill="url(#sea)"/>`, SPRITE_SCALE.lancer),
};

const bearing = `
    <circle cx="50" cy="50" r="22" fill="#101a22"/>
    <circle cx="50" cy="50" r="19" fill="#506776" stroke="#cc963d"/>`;

export const tideboundVehicles = {
    dredger: sprite(`
        <path d="M7 25L27 14H71L86 29V71L71 86H27L7 75Z" fill="#141c25"/>
        ${pair(`
            <path d="M2 28L16 11L69 6L87 23L60 33Z" fill="url(#shell)"/>
            ${panel('M7 27L17 16L53 11L61 27Z')}
            <path d="M15 22L34 18" stroke="#102231" stroke-width="4" stroke-dasharray="4 3"/>`)}
        <path d="M13 28H58V72H13Z" fill="#374857" stroke-width="4"/>
        <path d="M16 40L30 30L51 36L56 53L47 69L22 64Z" fill="url(#brass)"/>
        <path d="M16 40L34 46L50 36L41 56L22 64L31 49Z" fill="#fff0a5" stroke="#a26716"/>
        <path d="M53 22L73 17L85 30V70L73 83L53 78Z" fill="url(#shell)"/>
        ${panel('M52 24L66 29V71L52 76Z')}
        <path d="M66 29L80 34V66L66 71Z" fill="url(#sea)" stroke-width="3"/>
        <path d="M66 50H81" stroke-width="4"/>
        <path d="M94 9L84 17L82 50L84 83L94 91L91 50Z" fill="url(#brass)"/>
        <path d="M94 14V89" stroke="#172632" stroke-width="10" stroke-dasharray="7 3"/>
        <path d="M95 15V89" stroke="#fffadf" stroke-width="7" stroke-dasharray="5 5"/>`),

    skipjack: sprite(`
        <path d="M12 19L65 25L57 50L65 75L12 81L23 50Z" fill="#14202c"/>
        ${pair(`
            <path d="M1 26L11 10L58 12L98 24L59 33H10Z" fill="url(#shell)" stroke-width="3"/>
            ${panel('M7 25L15 14L47 16L65 23L47 29H15Z')}
            <path d="M52 15L98 24L57 24L72 21Z" fill="url(#brass)"/>
            <path d="M10 16L18 17L13 28L5 27Z" fill="url(#sea)"/>`)}
        <path d="M5 38L46 34L78 50L46 66L5 62L18 50Z" fill="url(#shell)"/>
        <path d="M36 40L59 45L70 50L59 55L36 60Z" fill="url(#sea)"/>
        <path d="M3 22L40 50L9 59L17 42Z" fill="url(#brass)"/>
        <path d="M3 22L24 45L40 50" fill="#fff4b0"/>`),

    manta: sprite(`
        ${pair(`
            <path d="M1 3L35 11L66 21L92 42L67 54H14L32 29L11 26Z" fill="#17212c"/>
            <path d="M1 3L34 12L62 21L88 41L54 40L36 27L13 24Z" fill="url(#shell)"/>
            ${panel('M10 11L39 16L63 25L79 39L57 40L37 24L17 22Z')}
            <path d="M1 3L39 13L16 17Z" fill="url(#brass)"/>
            <path d="M6 38L32 26L46 40L40 50H12Z" fill="url(#shell)"/>
            <path d="M9 39L25 33L20 48H11Z" fill="url(#sea)"/>`)}
        <path d="M26 50L65 29L97 50L65 71Z" fill="url(#shell)"/>
        ${bearing}`),

    veil: sprite(`
        <path d="M7 50L27 24L81 35L96 50L81 65L27 76Z" fill="#151f29"/>
        ${panel('M10 50L31 27L71 36L94 50L71 64L31 73Z')}
        ${pair(`
            <path d="M4 51Q7 6 50 2Q82 3 98 32L62 17L38 19L19 34L14 51Z" fill="url(#shell)" stroke-width="3"/>
            <path d="M10 34Q33 -1 76 13L42 15Z" fill="url(#brass)"/>
            <path d="M31 31L46 12L85 16L68 29Z" fill="#1e3040"/>
            ${panel('M37 28L48 15L81 17L63 25Z')}
            <path d="M62 15L94 15L78 23L68 23Z" fill="url(#brass)"/>`)}
        <circle cx="44" cy="50" r="22" fill="url(#shell)"/>
        <circle cx="44" cy="50" r="16" fill="url(#sea)" stroke-width="3"/>
        <path d="M31 36Q52 53 31 64M51 34Q68 50 51 66" fill="none" stroke="#fcce62" stroke-width="4"/>`),

    breaker: sprite(`
        <path d="M10 19L54 11L91 30V70L54 89L10 81Z" fill="#1b2634" stroke-width="4"/>
        ${pair(`
            <path d="M1 33L8 9L51 5L76 9L97 32L73 41L56 33H36L28 42Z" fill="url(#shell)" stroke-width="3"/>
            ${panel('M5 31L13 13L48 9L60 27L34 30L23 36Z')}
            <path d="M11 18L25 16L20 31L7 31Z" fill="#1d2731"/>
            <path d="M12 21L22 20M11 26L20 25" stroke="#49f9e1" stroke-width="2.5"/>
            <path d="M50 8L72 10L87 24L66 19L61 27Z" fill="url(#brass)"/>
            <path d="M60 29L82 19L99 45L65 47Z" fill="#253342"/>
            <path d="M64 30L80 24L97 43L81 39L77 33Z" fill="url(#shell)"/>`)}
        <path d="M12 40H38V60H12Z" fill="#11202a"/>
        <path d="M19 41V59" stroke="#98adb0" stroke-dasharray="3 3" stroke-width="9"/>
        ${bearing}`),

    chime: sprite(`
        <path d="M3 50L11 23L57 13L96 50L57 87L11 77Z" fill="#192433"/>
        ${pair(`
            <path d="M4 30L25 6L58 15L86 39L59 30L20 44Z" fill="url(#shell)"/>
            ${panel('M11 29L27 11L53 18L34 32L17 37Z')}
            <path d="M11 20L24 5L32 17L16 32Z" fill="url(#brass)"/>
            <path d="M13 49L1 49L9 30L24 45Z" fill="url(#sea)"/>`)}
        <path d="M51 29L86 36L98 50L86 64L51 71Z" fill="url(#shell)"/>
        <path d="M71 40L91 50L71 60Z" fill="url(#sea)"/>
        ${bearing}`),

    petrel: sprite(`
        ${pair(`
            <path d="M-2 43L-14 17L21 31L35 44Z" fill="url(#brass)"/>
            <path d="M5 16L2 -20L31 -9L87 46L47 56L15 28Z" fill="#162233" stroke-width="3"/>
            <path d="M3 -18L31 -7L84 42L41 39L13 17Z" fill="url(#shell)"/>
            ${panel('M8 -10L31 -3L69 34L44 29L15 11Z')}
            <path d="M2 -20L30 -8L14 -5Z" fill="url(#brass)"/>
            <path d="M14 20L31 23L49 36L24 33Z" fill="url(#brass)"/>
            <path d="M14 29L59 32L78 37L31 43H9Z" fill="#273447"/>
            <path d="M13 32L30 33L24 39H10Z" fill="url(#sea)"/>`)}
        <path d="M-6 50L41 37H70L115 50L70 63H41Z" fill="url(#shell)" stroke-width="3"/>
        ${panel('M-3 50L46 41V59Z')}
        <path d="M46 50L59 39L91 50L59 61Z" fill="url(#sea)" stroke-width="3"/>
        <path d="M47 50L59 43L55 50L59 57Z" fill="url(#brass)"/>`, SPRITE_SCALE.petrel),
};

export const tideboundTurrets = {
    manta_turret: sprite(`
        <path d="M53 43H90L118 50L90 57H53Z" fill="#162531"/>
        <path d="M71 50H110" stroke="#67ffd9" stroke-width="3"/>
        <path d="M90 39L117 50L90 61L97 50Z" fill="url(#brass)"/>
        <path d="M27 50L41 29L66 37L76 50L66 63L41 71Z" fill="url(#shell)"/>
        ${panel('M33 50L43 34L62 40L67 50L62 60L43 66Z')}
        <path d="M54 43L69 50L54 57Z" fill="url(#sea)"/>`, SPRITE_SCALE.manta_turret),

    breaker_turret: sprite(`
        <path d="M28 34L42 26H61L73 39V61L61 74H42L28 66Z" fill="url(#shell)"/>
        ${panel('M32 36L43 31H57V69H43L32 64Z')}
        ${pair(`
            <path d="M53 30L80 33L96 29L105 33V48H53Z" fill="#213240"/>
            <path d="M59 33L83 36V45H59Z" fill="url(#shell)"/>
            <path d="M84 33L94 31V47H84Z" fill="url(#brass)"/>
            <path d="M100 34V45" stroke="#72ffe6" stroke-width="4"/>`)}
        <path d="M31 50L44 42L55 50L44 58Z" fill="#142635"/>
        <path d="M36 50L44 46L50 50L44 54Z" fill="#fcb338"/>`, SPRITE_SCALE.breaker_turret),

    chime_turret: sprite(`
        <path d="M23 50L39 27L68 34V66L39 73Z" fill="url(#shell)"/>
        ${panel('M29 50L41 33L58 38V62L41 67Z')}
        <path d="M41 39L74 28V72L41 61Z" fill="url(#brass)" stroke-width="3"/>
        <path d="M50 36V64M57 33V67" stroke-width="3"/>
        <ellipse cx="72" cy="50" rx="17" ry="25" fill="url(#brass)" stroke-width="3"/>
        <ellipse cx="72" cy="50" rx="12" ry="19" fill="#142634"/>
        <ellipse cx="70" cy="50" rx="7" ry="13" fill="url(#sea)"/>
        <path d="M63 34L70 50L63 66" fill="none" stroke="#ffd774" stroke-width="3"/>`),
};
