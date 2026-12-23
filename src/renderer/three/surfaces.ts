/**
 * What a painted face is made of. The surface decides how the model shader finishes it: gloss, metalness,
 * how strongly the detail texture shows, and how much its edges are worn (see materials.ts).
 */
export enum Surface {
    /** Painted armour plate. The default for team paint and any colour without an entry below. */
    Paint = 0,
    Metal = 1,
    Rubber = 2,
    Glass = 3,
    Cloth = 4,
    Stone = 5,
    Crystal = 6,
    /** Tidebound shell: smooth, glossy and unworn. */
    Lacquer = 7,
    /** Full-bright: visors, energy cores, running lights. Goes dark on a burnt-out wreck. */
    Lamp = 8,
    /** Bare cast armour: pitted and matte, without the panel seams of painted plate. */
    Plate = 9,
    /** Fresh markings and warheads: glossy, and never chipped, because they are small. */
    Enamel = 10,
    Water = 11,
    /** Live coals: white-hot where they face the viewer, dying to a ragged red at the rim. */
    Flame = 12,
}

const SURFACES = new Map<number, Surface>();

/** Declares what a palette colour is made of, and hands the colour back. */
export function surface(color: number, kind: Surface): number {
    SURFACES.set(color, kind);
    return color;
}

export function surfaceOf(color: number): Surface {
    return SURFACES.get(color) ?? Surface.Paint;
}
