
import { panel, SHARED_DEFS, SPRITE_SCALE, unitSprite } from './shared';
import { tideboundTurrets } from './tidebound';

export const turrets: Record<string, string> = {
    ...tideboundTurrets,
    'turret_turret': `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
        ${SHARED_DEFS}
        <g filter="url(#shadow)">
            <!-- Rotating Platform -->
            <circle cx="50" cy="50" r="24" fill="url(#metalGrad)" stroke="#111"/>
            <circle cx="50" cy="50" r="20" fill="COL_PRIMARY" opacity="0.8"/>
            
            <!-- Recoil Mechanism / Mantlet -->
            <rect x="40" y="30" width="20" height="20" rx="2" fill="#222" stroke="#000"/>
            
            <!-- Main Gun Housing -->
            <rect x="42" y="10" width="16" height="40" fill="#222" stroke="#000"/>
            <rect x="44" y="5" width="12" height="45" fill="#333"/>
            
            <!-- Barrel Detail -->
            <rect x="46" y="0" width="8" height="15" fill="#111"/> 
            <rect x="45" y="0" width="10" height="3" fill="#000"/> <!-- Muzzle Brake -->
            
            <!-- Vents/Bolts -->
            <circle cx="45" cy="40" r="1" fill="#555"/>
            <circle cx="55" cy="40" r="1" fill="#555"/>
        </g>
    </svg>`,

    'sam_site_turret': `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
        ${SHARED_DEFS}
        <g filter="url(#shadow)">
            <!-- Rotating Mount -->
            <rect x="30" y="35" width="40" height="40" rx="4" fill="COL_PRIMARY" stroke="#000"/>
            <rect x="35" y="40" width="30" height="30" fill="#222" opacity="0.5"/>
            
            <!-- Missile Pods (Angled) -->
            <path d="M20 45 L40 45 L40 75 L15 75 Z" fill="#eee" stroke="#222"/> <!-- Left Pod -->
            <path d="M60 45 L80 45 L85 75 L60 75 Z" fill="#eee" stroke="#222"/> <!-- Right Pod -->
            
            <!-- Missiles inside pods -->
            <circle cx="28" cy="50" r="3" fill="#fff" stroke="#000"/>
            <circle cx="28" cy="60" r="3" fill="#fff" stroke="#000"/>
            <circle cx="28" cy="70" r="3" fill="#fff" stroke="#000"/>
            
            <circle cx="72" cy="50" r="3" fill="#fff" stroke="#000"/>
            <circle cx="72" cy="60" r="3" fill="#fff" stroke="#000"/>
            <circle cx="72" cy="70" r="3" fill="#fff" stroke="#000"/>
            
            <!-- Radar Disk on Mount -->
            <ellipse cx="50" cy="55" rx="10" ry="4" fill="#33c" stroke="#111"/>
            
            <!-- Warning strip -->
            <rect x="35" y="70" width="30" height="4" fill="url(#caution)"/>
        </g>
    </svg>`,

    'pillbox_turret': `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
        ${SHARED_DEFS}
        <g filter="url(#shadow)">
            <!-- Concrete Dome -->
            <circle cx="50" cy="50" r="30" fill="url(#metalGrad)" stroke="#222" stroke-width="2"/>
            
            <!-- Firing Slits -->
            <rect x="30" y="46" width="40" height="8" fill="#000"/>
            <rect x="46" y="30" width="8" height="40" fill="#000"/>
            
            <!-- Top Hatch -->
            <circle cx="50" cy="50" r="10" fill="COL_PRIMARY"/>
            <circle cx="50" cy="50" r="8" fill="#222" opacity="0.3"/>
        </g>
    </svg>`,

    light_turret: unitSprite(`
        <circle cx="50" cy="50" r="20" fill="#292e36"/>
        ${panel('M32 40L49 32L67 41V59L49 68L32 60Z')}
        <circle cx="44" cy="54" r="6" fill="#303741"/>
        <path d="M61 46H114V54H61Z" fill="url(#steel)"/>
        <path d="M59 44H70V56H59ZM106 45H114V55H106Z" fill="#272c32"/>`, SPRITE_SCALE.light_turret),

    heavy_turret: unitSprite(`
        <path d="M29 24H62L73 33V67L62 76H29Z" fill="#38424c"/>
        ${panel('M30 33H68V67H30Z')}
        <circle cx="44" cy="55" r="8" fill="#303741"/>
        <path d="M65 45H120V55H65Z" fill="url(#steel)"/>
        <path d="M60 41H73V59H60ZM112 43H120V57H112Z" fill="#272c32"/>`, SPRITE_SCALE.heavy_turret),

    mammoth_turret: unitSprite(`
        ${panel('M28 34L58 29L70 36V64L58 71L28 66Z')}
        <circle cx="43" cy="55" r="7" fill="#292f36"/>
        <path d="M34 19H60V32H34ZM34 68H60V81H34Z" fill="url(#steel)"/>
        <path d="M57 21V30M57 70V79" stroke="#dc4532" stroke-width="5"/>
        <path d="M60 37H117V45H60ZM60 55H117V63H60Z" fill="url(#steel)"/>
        <path d="M58 35H70V47H58ZM58 53H70V65H58ZM109 36H117V46H109ZM109 54H117V64H109Z" fill="#21272b"/>`, SPRITE_SCALE.mammoth_turret),

    artillery_turret: unitSprite(`
        <path d="M29 30H55V70H29Z" fill="COL_PRIMARY"/>
        <path d="M35 32H65V68H35Z" fill="url(#shade)"/>
        <path d="M30 42H55V58H30Z" fill="#262b31"/>
        <path d="M44 46H137V54H44Z" fill="url(#steel)"/>
        <path d="M36 40H62V60H36Z" fill="url(#steel)"/>
        <path d="M38 43H66M38 57H66" stroke="#41494e" stroke-width="4"/>
        <path d="M125 43H137V57H125Z" fill="#202327"/>`, SPRITE_SCALE.artillery_turret),

    flame_tank_turret: unitSprite(`
        <rect x="10" y="26" width="39" height="21" rx="8" fill="#f57b21"/>
        <rect x="10" y="53" width="39" height="21" rx="8" fill="#f57b21"/>
        <path d="M16 31H39M16 58H39" stroke="#ffb242" stroke-width="3"/>
        <path d="M23 26V47M23 53V74" stroke-width="5"/>
        ${panel('M41 36H67V64H41Z')}
        <path d="M61 39H90V47H61ZM61 53H90V61H61Z" fill="#353941"/>
        <circle cx="90" cy="43" r="5" fill="#ffb636"/><circle cx="90" cy="57" r="5" fill="#ffb636"/>`),

    jeep_turret: unitSprite(`
        <circle cx="50" cy="50" r="10" fill="#333b40"/>
        <path d="M45 44H64V56H45Z" fill="url(#steel)"/>
        <path d="M62 50H89" stroke-width="6"/>
        <path d="M47 54H59V62H47Z" fill="#666748"/>`),
};
