import { SPRITE_SCALE, unitSprite } from './shared';
import { tideboundInfantry } from './tidebound';

// Keep the shoulder panels clear of the head and pack. At 1x each is only a few pixels across.
function soldier(head: string, gear: string, pack = '', scale = 1): string {
    return unitSprite(`
        <ellipse cx="46" cy="55" rx="32" ry="36" fill="#121619" opacity=".48"/>
        <path d="M37 24L69 11L78 25L50 44M32 58L14 71L23 85L48 75" fill="#313733"/>
        <rect x="22" y="18" width="42" height="64" rx="15" fill="#343a34"/>
        <path d="M40 11Q57 6 72 24L81 42L70 48L56 35L34 31Z
                 M36 70L56 65L68 55L75 65Q65 91 40 89Z" fill="COL_PRIMARY" stroke-width="3"/>
        <path d="M39 17L52 16M38 77L50 81" stroke="#fff" opacity=".45" stroke-width="4"/>
        ${pack}
        <ellipse cx="59" cy="50" rx="15" ry="17" fill="#bf9266"/>
        ${head}${gear}`, scale);
}

function helmet(color: string): string {
    return `<circle cx="48" cy="50" r="20" fill="${color}" stroke-width="3"/>
        <circle cx="48" cy="50" r="19" fill="url(#shade)" stroke="none"/>
        <path d="M38 38Q48 30 59 39" stroke="white" opacity=".35" stroke-width="3" fill="none"/>`;
}

function beret(color: string): string {
    return `<path d="M66 33Q50 22 32 35Q18 47 28 67Q32 78 47 75L63 66Q71 52 66 33Z" fill="${color}" stroke-width="3"/>
        <path d="M27 57Q41 72 62 61L47 73Q27 77 27 57" fill="#151a20" stroke="none" opacity=".45"/>
        <path d="M55 32L64 38L58 47L49 40Z" fill="#e0c995" stroke="none"/>`;
}

export const infantry: Record<string, string> = {
    ...tideboundInfantry,
    rifle: soldier(helmet('#89946e'), `
        <path d="M51 58H79V61H97V68H78V72H52Z" fill="#272c32" stroke-width="3"/>
        <path d="M59 61H77" stroke="#939799" stroke-width="3"/>`,
        '<rect x="10" y="31" width="23" height="38" rx="5" fill="#666c43"/>'),

    rocket: soldier(helmet('#717747'), `
        <path d="M4 57H80V79H4Z" fill="#737950" stroke-width="3"/>
        <path d="M10 62H65" stroke="#b5ac78" stroke-width="4"/>
        <path d="M3 53H18V83H3Z" fill="#363937"/>
        <path d="M78 58L98 68L78 78Z" fill="#ea4934"/>
        <rect x="65" y="55" width="14" height="26" rx="2" fill="#ecdaa1"/>`),

    engineer: soldier(`
        <rect x="61" y="28" width="14" height="44" rx="6" fill="#db9318"/>
        ${helmet('#ffcc26')}
        <path d="M30 50H67" stroke="#fff4b7" stroke-width="8"/>`, `
        <rect x="51" y="69" width="43" height="24" rx="4" fill="#f3b61c" stroke-width="3"/>
        <path d="M67 71H78V91H67Z" fill="#373634"/>
        <path d="M58 25L80 26L84 19L94 21L87 25L88 30L96 33L86 37L78 31L58 32Z" fill="#ccd3d5"/>`),

    medic: soldier(`
        ${helmet('#f7f6eb')}
        <path d="M48 35V65M33 50H63" stroke="#c7362a" stroke-width="10"/>`, `
        <rect x="61" y="65" width="30" height="24" rx="5" fill="#faf7ed"/>
        <path d="M76 69V85M68 77H84" stroke="#c7362a" stroke-width="5"/>`,
        '<rect x="7" y="29" width="26" height="42" rx="6" fill="#f7f6eb"/>'),

    sniper: soldier(beret('#506235'), `
        <path d="M43 58H138V66H43Z" fill="#171c21"/>
        <path d="M46 54H75V67H46Z" fill="#313932"/><path d="M119 55H142V69H119Z" fill="url(#steel)"/>
        <path d="M58 57H71" stroke="#a4b09a" stroke-width="3"/>`,
        '<path d="M48 29L14 13L16 25L3 38L11 55L5 68L22 74L22 88L51 70Z" fill="#68764b"/>', SPRITE_SCALE.sniper),

    flamer: soldier(helmet('#32383d'), `
        <path d="M64 37H74V62H64Z" fill="#11161a"/>
        <path d="M69 39V48M69 52V60" stroke="#ffb534" stroke-width="6"/>
        <path d="M52 68L90 64V78L52 75Z" fill="#384046"/>
        <circle cx="93" cy="71" r="6" fill="#ffb32d"/>`,
        `<rect x="6" y="20" width="26" height="28" rx="9" fill="#ff8426"/>
        <rect x="6" y="52" width="26" height="28" rx="9" fill="#ff8426"/>
        <path d="M13 26H24M13 58H24" stroke="#ffcf78" stroke-width="4"/>`),

    grenadier: soldier(helmet('#78804b'), `
        <path d="M70 29L80 35L75 45L66 40ZM68 44L78 49L74 59L64 54ZM66 58L76 63L71 73L62 68Z" fill="#d2af71"/>
        <circle cx="62" cy="81" r="14" fill="#6a7443" stroke-width="3"/>
        <path d="M59 70V92M51 80H74" stroke="#343922" stroke-width="3"/>
        <path d="M73 74H83V87H73Z" fill="#ffcc3b"/>`),

    commando: soldier(beret('#da302b'), `
        <path d="M45 59H80V61H92V73H79V78H45Z" fill="#22282f" stroke-width="3"/>
        <path d="M54 63H78" stroke="#69727a" stroke-width="4"/>`,
        `<rect x="8" y="25" width="31" height="50" rx="5" fill="#25272c"/>
        <path d="M10 40H33V54H10Z" fill="#d2b37c"/>`),

    hijacker: soldier(`
        <path d="M7 50L29 26L55 29L71 36L74 62L59 73L26 72Z" fill="#272833" stroke-width="4"/>
        <path d="M9 49L31 28L58 32L35 40Z" fill="#575969" stroke="none"/>
        <rect x="56" y="36" width="16" height="28" rx="6" fill="#101315"/>
        <path d="M65 39V60" stroke="#75eaff" stroke-width="7"/>`, `
        <rect x="64" y="64" width="25" height="21" rx="4" fill="#191f29"/>
        <path d="M70 69H83V78H70Z" fill="#7ce7f3" stroke="none"/>`),
};
