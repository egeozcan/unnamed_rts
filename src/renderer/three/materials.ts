import * as THREE from 'three';
import { fractalNoise, hash2 } from './noise.js';
import { OCCLUSION_LAYER, type OcclusionAtlas } from './occlusion.js';
import { EDGE_RANGE, TEAM_MIX_ATTRIBUTE } from './shape.js';
import { Surface } from './surfaces.js';

/**
 * The model shader: three's standard lighting, with everything that makes flat vertex-coloured solids look
 * like built objects added on top. Bevelled and worn edges, panel lines, per-surface gloss, sky reflections
 * and grounding shade are all derived in the shader from data packed into the vertex colour (shape.ts), so
 * models need no UVs, no extra attributes and no extra draw calls.
 *
 * Each finish is a texture and a few numbers. They differ per faction on purpose: Vanguard plate is riveted,
 * scuffed and matte, Tidebound shell is planked, smooth and glossy. That tells them apart in any team colour.
 */
export type Finish = 'vanguard' | 'tidebound' | 'structure' | 'neutral';

/** Per-instance team colour of owner-independent model geometry (see Shape.realizeTeamless). */
export const TEAM_ATTRIBUTE = 'instanceTeam';

interface FinishSettings {
    /** World units covered by one repeat of the detail texture. */
    readonly tile: number;
    /** How strongly the detail texture tints the surface (0..1). */
    readonly tint: number;
    /** How much of the detail texture shows on bare metal: cast brass has no seams, steel plate has. */
    readonly plating: number;
    /** How strongly the detail texture's relief catches the light. */
    readonly relief: number;
    /** Bare, lightened edges (0..1). */
    readonly wear: number;
    /** Roughness of painted faces. */
    readonly paintRoughness: number;
    /** World height below which sides darken toward the ground. */
    readonly grounding: number;
    /** How strongly dirt stains the paint (0..1). */
    readonly grime: number;
    /** Bevel width in world units. */
    readonly bevel: number;
    /** How much of the paint's saturation is left: 1 is factory fresh. */
    readonly saturation: number;
}

const FINISHES: Record<Finish, FinishSettings> = {
    vanguard: { plating: 0.4, tile: 30, tint: 0.9, relief: 0.8, wear: 0.75, paintRoughness: 0.56, grounding: 8, grime: 0.6, bevel: 0.34, saturation: 1.1 },
    tidebound: { plating: 0.08, tile: 26, tint: 0.95, relief: 0.85, wear: 0.42, paintRoughness: 0.28, grounding: 7, grime: 0.26, bevel: 0.5, saturation: 1 },
    structure: { plating: 0.25, tile: 44, tint: 0.9, relief: 0.75, wear: 0.5, paintRoughness: 0.62, grounding: 14, grime: 0.55, bevel: 0.55, saturation: 1.06 },
    neutral: { plating: 0.4, tile: 30, tint: 0.9, relief: 1, wear: 0.4, paintRoughness: 0.8, grounding: 5, grime: 0.3, bevel: 0.4, saturation: 1 },
};

/** Direction the sun shines from. Over the viewer's left shoulder, so the faces the camera sees are lit. */
export const SUN_DIRECTION = new THREE.Vector3(-0.76, 0.64, 0.31).normalize();

const VERTEX_PARS = /* glsl */ `
#include <color_pars_vertex>
varying vec3 vEdge;
varying vec3 vSurf;
varying vec3 vSurfNormal;
varying float vGroundY;
varying float vSunward;
flat varying float vLift;
flat varying float vSurface;
flat varying float vBurnt;
flat varying float vLayer;
flat varying vec4 vFrame;
uniform highp sampler2D uFrames;
#ifdef TEAM_INSTANCED
attribute float ${TEAM_MIX_ATTRIBUTE};
attribute vec3 ${TEAM_ATTRIBUTE};
#endif
`;

/** Replaces three's color_vertex chunk: mixes in the team colour and unpacks the surface data. */
const VERTEX_COLOR = /* glsl */ `
vColor = vec4( color.rgb, 1.0 );
vLayer = floor( color.a / ${OCCLUSION_LAYER}.0 );
vFrame = texelFetch( uFrames, ivec2( int( vLayer ), 0 ), 0 );
float packedSurface = color.a - vLayer * ${OCCLUSION_LAYER}.0;
vSurface = floor( packedSurface / 8.0 );
#ifdef TEAM_INSTANCED
vColor.rgb += ${TEAM_MIX_ATTRIBUTE} * ${TEAM_ATTRIBUTE};
// Trim and lights in the owner's own hue would vanish into the paint. Warm ones turn white, cold ones
// violet. Ore stays gold, coals stay hot and water stays water
if ( ${TEAM_MIX_ATTRIBUTE} == 0.0 && vSurface != ${Surface.Crystal}.0 && vSurface != ${Surface.Water}.0 && vSurface != ${Surface.Flame}.0 ) {
    float vivid = max( color.r, max( color.g, color.b ) ) - min( color.r, min( color.g, color.b ) );
    float alike = dot( normalize( color.rgb + 0.001 ), normalize( ${TEAM_ATTRIBUTE} + 0.001 ) );
    float clash = smoothstep( 0.95, 0.975, alike ) * smoothstep( 0.25, 0.45, vivid );
    vColor.rgb = mix( vColor.rgb, color.b > color.r ? vec3( 0.6, 0.32, 1.0 ) : vec3( 0.86, 0.85, 0.8 ), clash );
}
#endif
vBurnt = 0.0;
#ifdef USE_INSTANCING_COLOR
vColor.rgb *= instanceColor.rgb;
vBurnt = 1.0 - smoothstep( 0.2, 0.5, instanceColor.r );
#endif
float hardEdges = floor( packedSurface - vSurface * 8.0 );
float altitude = fract( packedSurface ) * ${EDGE_RANGE.toFixed(1)};
int corner = gl_VertexID % 3;
// Distance to each edge of the triangle; soft edges are pushed out of reach
vEdge = vec3(
    mod( hardEdges, 2.0 ) < 0.5 ? 1000.0 : corner == 0 ? altitude : 0.0,
    mod( floor( hardEdges / 2.0 ), 2.0 ) < 0.5 ? 1000.0 : corner == 1 ? altitude : 0.0,
    hardEdges < 3.5 ? 1000.0 : corner == 2 ? altitude : 0.0
);
vSurf = position;
// Where on the model this is, from the side away from the sun (-0.5) to the side facing it (0.5)
vec3 spot = vec3( ( position.xz - vFrame.xy ) * vFrame.z, 0.0 ).xzy;
#ifdef USE_INSTANCING
spot = mat3( instanceMatrix ) * spot;
#endif
vSunward = vLayer < 0.5 ? 0.0 : clamp( dot( ( mat3( modelMatrix ) * spot ).xz, vec2( -0.92, 0.39 ) ), -0.7, 0.7 );
vSurfNormal = normal;
`;

const VERTEX_GROUND = /* glsl */ `
#include <project_vertex>
#ifdef USE_INSTANCING
vGroundY = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).y;
// Aircraft carry their own light and shade up with them
vLift = instanceMatrix[3].y > 18.0 && vGroundY > 18.0 ? 22.0 : 0.0;
#else
vGroundY = ( modelMatrix * vec4( transformed, 1.0 ) ).y;
vLift = 0.0;
#endif
`;

const FRAGMENT_PARS = /* glsl */ `
#include <color_pars_fragment>
uniform sampler2D uDetail;
uniform float uTile;
uniform float uTint;
uniform float uPlating;
uniform float uRelief;
uniform float uWear;
uniform float uPaintRoughness;
uniform float uGrounding;
uniform float uBevel;
uniform float uGrime;
uniform float uSaturation;
varying vec3 vEdge;
varying vec3 vSurf;
varying vec3 vSurfNormal;
varying float vGroundY;
varying float vSunward;
flat varying float vLift;
flat varying float vSurface;
flat varying float vBurnt;
flat varying float vLayer;
flat varying vec4 vFrame;
uniform highp sampler2DArray uHeights;

/** How much of the sky reaches this point (occlusion.ts): 1 in the open, down to about a half in a corner. */
float openness( vec3 p, vec3 n ) {
    if ( vLayer < 0.5 ) return 1.0;
    vec2 uv = ( p.xz - vFrame.xy ) * vFrame.z + 0.5;
    vec2 here = texture( uHeights, vec3( uv, vLayer ) ).rg;
    // Walls: how high above whatever they rise from
    vec2 away = texture( uHeights, vec3( uv + n.xz * 1.3 * vFrame.z, vLayer ) ).rg;
    float wall = mix( 0.5, 1.0, smoothstep( -1.0, 6.0, p.y - away.r * vFrame.w ) );
    // Decks: the baked sky, or deep shade where something else is overhead
    float deck = mix( pow( here.g, 1.6 ), 0.42, smoothstep( 0.9, 3.0, here.r * vFrame.w - p.y ) );
    return mix( wall, deck, smoothstep( 0.35, 0.8, n.y ) );
}

/** Tilts a normal by the screen-space gradient of a height field on the surface. */
vec3 tiltNormal( vec3 p, vec3 n, vec2 slope ) {
    vec3 px = dFdx( p ), py = dFdy( p );
    vec3 r1 = cross( py, n ), r2 = cross( n, px );
    float det = dot( px, r1 );
    vec3 gradient = sign( det ) * ( slope.x * r1 + slope.y * r2 );
    return normalize( abs( det ) * n - gradient );
}

/** A soft procedural sky for reflections: bright horizon, blue zenith, dark ground, and the sun's glare. */
vec3 skyLight( vec3 dir, float blur ) {
    float up = dir.y;
    // Two bright windows in the clouds give glossy curves a crisp highlight to carry around
    float crisp = 0.015 + blur * 0.35;
    float window = smoothstep( 0.86 - crisp, 0.86 + crisp, dot( dir, normalize( vec3( -0.55, 0.8, 0.22 ) ) ) ) + 0.45 * smoothstep( 0.95 - crisp, 0.95 + crisp, dot( dir, normalize( vec3( 0.5, 0.75, 0.45 ) ) ) );
    vec3 sky = mix( vec3( 1.05, 1.0, 0.9 ), vec3( 0.36, 0.52, 0.8 ), smoothstep( 0.05, 0.95, up ) );
    vec3 ground = vec3( 0.13, 0.14, 0.1 );
    float edge = 0.08 + blur * 0.6;
    vec3 light = mix( ground, sky, smoothstep( -edge, edge, up ) );
    float cloud = sin( dir.x * 7.0 + dir.z * 3.0 ) * sin( dir.z * 6.0 - dir.x * 2.0 );
    return light * ( 1.0 + 0.45 * cloud * ( 1.0 - blur ) ) + vec3( 2.6, 2.5, 2.3 ) * window * ( 1.0 - blur ) * ( 1.0 - blur );
}
`;

const FRAGMENT_SURFACE = /* glsl */ `
#include <color_fragment>
bool isPaint = vSurface < 0.5;
bool isMetal = abs( vSurface - ${Surface.Metal}.0 ) < 0.5;
bool isRubber = abs( vSurface - ${Surface.Rubber}.0 ) < 0.5;
bool isGlass = abs( vSurface - ${Surface.Glass}.0 ) < 0.5;
bool isCloth = abs( vSurface - ${Surface.Cloth}.0 ) < 0.5;
bool isStone = abs( vSurface - ${Surface.Stone}.0 ) < 0.5;
bool isCrystal = abs( vSurface - ${Surface.Crystal}.0 ) < 0.5;
bool isLacquer = abs( vSurface - ${Surface.Lacquer}.0 ) < 0.5;
bool isLamp = abs( vSurface - ${Surface.Lamp}.0 ) < 0.5;
bool isEnamel = abs( vSurface - ${Surface.Enamel}.0 ) < 0.5;
bool isWater = abs( vSurface - ${Surface.Water}.0 ) < 0.5;
bool isFlame = abs( vSurface - ${Surface.Flame}.0 ) < 0.5;
if ( isFlame ) isLamp = true;
bool isPlate = abs( vSurface - ${Surface.Plate}.0 ) < 0.5;

// Project the detail texture along the face's dominant axis
vec3 facing = abs( vSurfNormal );
vec3 surfX = dFdx( vSurf ), surfY = dFdy( vSurf );
vec2 detailUv, detailX, detailY;
// The small biases settle ties, and the gradients are taken before choosing, so neither leaves seams
if ( facing.y * 1.02 >= max( facing.x, facing.z ) ) { detailUv = vSurf.xz; detailX = surfX.xz; detailY = surfY.xz; }
else if ( facing.x > facing.z * 1.02 ) { detailUv = vSurf.zy; detailX = surfX.zy; detailY = surfY.zy; }
else { detailUv = vSurf.xy; detailX = surfX.xy; detailY = surfY.xy; }
vec4 detail = textureGrad( uDetail, detailUv / uTile, detailX / uTile, detailY / uTile );
float detailAmount = isWater || isGlass || isCrystal || isLamp ? 0.0 : isCloth ? 0.0 : isRubber ? 0.5 : isMetal ? uPlating : isPlate ? 0.3 : isEnamel ? 0.4 : 1.0;
diffuseColor.rgb *= mix( 1.0, detail.b * 2.0, detailAmount * uTint );

if ( isPlate ) diffuseColor.rgb *= 0.8 + 0.42 * detail.a;
// Field paint is chalkier than the pure player colour
if ( isPaint ) diffuseColor.rgb = max( mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), diffuseColor.rgb, uSaturation ), 0.0 );
if ( isCloth ) {
    // Weave, as long as it is coarse enough to see
    vec2 threads = detailUv * 4.0;
    float visible = 1.0 - smoothstep( 0.25, 0.6, max( length( detailX ), length( detailY ) ) * 4.0 );
    // Soft folds, wider than the weave
    float folds = sin( vSurf.x * 0.9 + vSurf.z * 1.3 + 1.6 * sin( vSurf.y * 0.55 + vSurf.z * 0.4 ) );
    diffuseColor.rgb *= 1.0 + 0.13 * folds;
    diffuseColor.rgb *= 1.0 - 0.2 * visible * step( 0.5, fract( 0.5 * ( floor( threads.x ) + floor( threads.y ) ) ) );
}

// Grime: a much larger, turned sample of the same texture stains each model differently from face to face
vec2 stainUv = vec2( detailUv.x * 0.83 + detailUv.y * 0.56, detailUv.y * 0.83 - detailUv.x * 0.56 ) / ( uTile * 2.7 ) + 0.37;
float stain = smoothstep( 0.42, 0.75, texture2D( uDetail, stainUv, 1.5 ).a + ( 1.0 - smoothstep( 0.0, uGrounding, vGroundY ) ) * 0.3 );
float blotch = texture2D( uDetail, stainUv, 1.5 ).a;
float stainAmount = isWater || isGlass || isCrystal || isLamp ? 0.0 : isLacquer ? 0.05 : isCloth ? 0.2 : isPaint ? uGrime * 0.6 : uGrime;
diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.62, 0.56, 0.48 ) + vec3( 0.02, 0.016, 0.01 ), stain * stainAmount );

// Light gathers on whatever stands high: separates turrets from hulls and roofs from yards
diffuseColor.rgb *= isLamp ? 1.0 : mix( 0.86, 1.24, smoothstep( 0.0, uGrounding * 2.6, vGroundY - vLift ) );

// The sky is brighter toward the sun: no roof or deck is one even tone from end to end
if ( ! isLamp ) diffuseColor.rgb *= 1.0 + 0.6 * vSunward * smoothstep( 0.3, 0.9, vSurfNormal.y );

// Paint has bleached where the sun lies on it and kept its depth down the flanks, and no two plates were
// sprayed from the same tin
if ( isPaint ) {
    vec3 fresh = diffuseColor.rgb;
    float shade = dot( fresh, vec3( 0.3, 0.6, 0.1 ) );
    vec3 bleached = mix( fresh, vec3( shade * 1.25 + 0.03 ), 0.1 ) * 1.25;
    vec3 deep = fresh * mix( vec3( 0.62 ), fresh / ( max( fresh.r, max( fresh.g, fresh.b ) ) + 0.001 ), 0.35 );
    float open = smoothstep( 0.1, 0.9, vSurfNormal.y );
    diffuseColor.rgb = mix( deep, mix( fresh, bleached, smoothstep( 0.34, 0.66, blotch ) ), 0.25 + 0.75 * open );
    diffuseColor.rgb *= mix( 1.0, detail.b * 2.0, 0.7 );
    if ( vLayer > 0.5 ) diffuseColor.rgb *= 1.0 + 0.3 * ( vSurf.x - vFrame.x ) * vFrame.z;
}

if ( isWater ) {
    // Ripples crossing at odd angles, bright where they meet
    vec2 w = vSurf.xz * 0.36;
    w += 0.7 * sin( w.yx * 1.3 + vec2( 0.4, 1.9 ) );
    float waves = abs( sin( w.x * 1.1 + w.y * 0.5 ) + sin( w.y * 1.2 - w.x * 0.7 ) + sin( ( w.x + w.y ) * 0.9 ) ) / 3.0;
    // Only here and there, over water that is darker where it is deep
    diffuseColor.rgb = mix( diffuseColor.rgb * mix( 0.72, 1.35, blotch ), vec3( 0.35, 0.8, 0.78 ), 0.24 * smoothstep( 0.42, 0.68, blotch ) * ( 1.0 - smoothstep( 0.0, 0.2, waves ) ) );
}
if ( isGlass ) {
    // Painted-on glints, the classic way to say "window" at a few pixels
    float sweep = fract( ( vSurf.x * 0.4 + vSurf.y * 0.9 + vSurf.z * 0.7 ) / 9.0 );
    float glint = smoothstep( 0.30, 0.34, sweep ) * ( 1.0 - smoothstep( 0.46, 0.50, sweep ) ) + 0.6 * smoothstep( 0.56, 0.58, sweep ) * ( 1.0 - smoothstep( 0.62, 0.64, sweep ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.62, 0.78 ), glint * 0.8 );
    // Sky in the upper panes, the dark of the cab in the lower
    diffuseColor.rgb *= mix( 0.45, 1.5, smoothstep( 0.35, 0.95, vSurfNormal.y ) );
}

// Track links and tyre blocks, fading out when they get too small to resolve
if ( isRubber ) {
    float links = vSurf.x / 1.5;
    float link = abs( fract( links ) - 0.5 ) * 2.0;
    float sharp = max( fwidth( links ), 1e-4 );
    float visible = 1.0 - smoothstep( 0.35, 0.8, sharp );
    diffuseColor.rgb *= mix( 1.0, mix( 0.5, 2.0, smoothstep( 0.3, 0.5, link ) ), visible );
}

// Bevel: a rounded, worn band along the solid's real corners. Never thinner than a pixel, but fainter then
float edgeDistance = min( vEdge.x, min( vEdge.y, vEdge.z ) );
vec2 edgeSlope = vec2( dFdx( edgeDistance ), dFdy( edgeDistance ) );
float pixel = max( length( edgeSlope ), 1e-4 );
float bevelWidth = max( uBevel, pixel * 2.0 );
float bevel = 1.0 - smoothstep( 0.0, bevelWidth, edgeDistance );
bevel *= min( 1.0, 0.35 + uBevel / bevelWidth * 0.65 );
float wearAmount = isRubber ? 0.5 : isCloth || isGlass || isLamp ? 0.12 : isLacquer ? 0.25 : isCrystal ? 0.3 : isEnamel ? 0.3 : isWater ? 0.0 : 1.0;
float wear = bevel * uWear * wearAmount * ( 1.0 - 0.45 * smoothstep( 0.035, 0.05, vFrame.z ) ) * ( 0.24 + 1.4 * smoothstep( 0.4, 0.66, detail.a * 0.35 + blotch * 0.65 ) );
// A vehicle wears where it is used: scraped along the bow and the skirts, sooty around the exhausts
float forward = uWear > 0.7 && vLayer > 0.5 ? ( vSurf.x - vFrame.x ) * vFrame.z : 0.0;
wear *= mix( 1.7, 0.6, smoothstep( 0.0, uGrounding * 1.6, vGroundY - vLift ) ) + 2.2 * max( forward - 0.15, 0.0 );
if ( ! isLamp && ! isGlass ) diffuseColor.rgb *= 1.0 - 0.5 * smoothstep( 0.24, 0.52, -forward + ( blotch - 0.5 ) * 0.3 ) * step( 0.001, abs( forward ) );
// Rain has drawn the dirt down the walls
if ( isPaint || isPlate || isStone ) {
    float streak = texture2D( uDetail, vec2( ( detailUv.x + detailUv.y * 0.03 ) / uTile * 2.3, vSurf.y / uTile * 0.12 + 0.3 ) ).a;
    diffuseColor.rgb *= 1.0 - 0.34 * uGrime * smoothstep( 0.5, 0.72, streak ) * ( 1.0 - smoothstep( 0.2, 0.5, facing.y ) );
}
// Paint chips off along the corners, down to bare metal
if ( isPaint ) {
    float band = 1.0 - smoothstep( 0.0, uBevel * 4.5, edgeDistance );
    // The blotches are the size of a hull's panels: a soldier's plates would be all scars
    float chip = ( 1.0 - 0.85 * smoothstep( 0.035, 0.05, vFrame.z ) ) * smoothstep( 0.7, 0.78, detail.a * 0.75 + blotch * 0.3 + band * 0.3 ) * band * uWear;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.205, 0.215 ), min( 0.85, chip * 1.3 ) );
}
float luma = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.3 + vec3( 0.07 + luma * 0.04 ), wear );

// Dust and shade gather toward the ground
float height01 = smoothstep( 0.0, uGrounding, vGroundY );
float side = 1.0 - 0.75 * max( vSurfNormal.y, 0.0 );
float grounded = mix( 1.0, 0.8 + 0.2 * height01, side );
grounded *= vSurfNormal.y < -0.5 ? 0.5 : 1.0;
float sky = mix( 1.0, openness( vSurf, vSurfNormal ), isCrystal ? 0.4 : isLacquer ? 0.8 : 1.0 );
grounded *= sky;
if ( isLamp ) grounded = 1.0;
// Road dust, thickest on the running gear
float dust = ( 1.0 - smoothstep( 0.0, uGrounding * 0.9, vGroundY - vLift ) ) * uGrime * ( 0.35 + blotch );
// Yards are swept
if ( isStone ) dust *= 1.0 - 0.65 * smoothstep( 0.6, 0.9, vSurfNormal.y );
// Splashed mud ends in a ragged line partway up a hull
else if ( uWear > 0.7 ) dust = max( dust, 0.9 * smoothstep( 0.05, 0.16, 0.3 + ( blotch - 0.5 ) * 0.9 - ( vGroundY - vLift ) / uGrounding ) );
if ( ! isLamp && ! isGlass && ! isWater ) diffuseColor.rgb = mix( diffuseColor.rgb, isRubber ? vec3( 0.34, 0.28, 0.2 ) : vec3( 0.25, 0.2, 0.135 ), min( isRubber ? 0.4 : 0.62, dust * 0.85 ) );
// Soil has drifted over the rim of a square yard, so that it lies in the ground and not on it
if ( isStone && vLayer > 0.5 && vGroundY < 4.0 ) {
    vec2 rim = abs( vSurf.xz - vFrame.xy ) * vFrame.z;
    float drift = smoothstep( 0.345, 0.42, max( rim.x, rim.y ) + ( blotch - 0.5 ) * 0.5 + ( detail.a - 0.5 ) * 0.12 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.145, 0.088 ) * ( 0.7 + 0.6 * detail.a ), drift * 0.9 );
}
diffuseColor.rgb *= grounded;
`;

const FRAGMENT_ROUGHNESS = /* glsl */ `
float roughnessFactor = isPaint ? uPaintRoughness : isMetal ? 0.24 : isPlate ? 0.6 : isGlass ? 0.08 : isWater ? 0.16 : isEnamel ? 0.36 : isCrystal ? 0.2 : isLacquer ? 0.13 : isLamp ? 0.1 : isStone ? 0.92 : isCloth ? 1.0 : 0.96;
roughnessFactor = clamp( roughnessFactor + ( 0.5 - detail.a ) * 0.3 * detailAmount + vBurnt * 0.5, 0.06, 1.0 );
// A glossy bevel only a pixel wide would glitter: the thinner it is on screen, the duller it gets
roughnessFactor = mix( roughnessFactor, max( roughnessFactor, 0.62 ), bevel * smoothstep( 0.7, 1.6, bevelWidth / uBevel ) );
`;

const FRAGMENT_METALNESS = /* glsl */ `
float metalnessFactor = ( isMetal ? 0.88 : isPlate ? 0.3 : isCrystal ? 0.35 : 0.0 ) * ( 1.0 - vBurnt );
`;

const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
    vec3 surfacePos = -vViewPosition;
    // Relief from the detail texture: its slopes are along the projected axes
    vec2 relief = ( detail.rg - 0.5 ) * 2.0 * uRelief * detailAmount;
    vec2 slope = vec2( dot( relief, detailX ), dot( relief, detailY ) );
    slope += edgeSlope * bevel * ( isCloth ? 0.5 : 1.15 );
    normal = tiltNormal( surfacePos, normal, slope );
}
`;

const FRAGMENT_REFLECTION = /* glsl */ `
{
    vec3 bounce = reflect( vec3( 0.0, 0.0, -1.0 ), normal );
    vec3 worldBounce = ( vec4( bounce, 0.0 ) * viewMatrix ).xyz;
    // Large flat faces would reflect a single colour: let it drift across them
    worldBounce = normalize( worldBounce + vec3( vSurf.x, vSurf.y, vSurf.z ) * 0.012 );
    float fresnel = pow( 1.0 - clamp( normal.z, 0.0, 1.0 ), 4.0 );
    float gloss = 1.0 - roughnessFactor;
    vec3 tint = isRubber || isCloth || isStone ? vec3( 0.008 ) : isGlass ? vec3( 0.12, 0.2, 0.3 ) : isLacquer ? vec3( 0.1 ) : isLamp ? vec3( isFlame ? 0.0 : 0.05 ) : mix( vec3( 0.045 ), diffuseColor.rgb, metalnessFactor );
    vec3 mirrored = skyLight( worldBounce, roughnessFactor );
    // Lamps ignore the sun and burn hottest where they face the viewer
    if ( isLamp ) {
        // Lit from within: a deep saturated rim, a bright heart, and a glint on the glass over it
        float depth = min( edgeDistance, 4.0 );
        // Light swims inside the glass, as in deep water
        float swirl = sin( vSurf.x * 1.1 + sin( vSurf.z * 0.9 + vSurf.y ) * 1.4 ) * sin( vSurf.z * 1.0 - vSurf.y * 1.2 );
        float heart = clamp( smoothstep( -0.5, 3.2, depth ) * mix( 0.12, 1.0, smoothstep( 0.35, 0.99, normal.z ) ) + swirl * 0.12, 0.0, 1.0 );
        vec3 deep = diffuseColor.rgb * mix( diffuseColor.rgb, vec3( 1.0 ), 0.2 ) * 0.42;
        vec3 ember = mix( deep, diffuseColor.rgb * 1.1, smoothstep( 0.0, 0.7, heart ) ) + ( diffuseColor.rgb * 0.5 + 0.12 ) * pow( heart, 4.0 );
        float glint = smoothstep( 0.955, 0.975, dot( normal, normalize( vec3( -0.42, 0.5, 0.76 ) ) ) );
        outgoingLight = mix( outgoingLight, mix( ember, vec3( 1.0 ), glint * 0.65 ), 1.0 - vBurnt );
    }
    if ( isFlame ) {
        // Tongues lick out where the shape turns away from the viewer
        float tongue = texture2D( uDetail, vec2( vSurf.x + vSurf.z, vSurf.y * 0.5 ) * 0.075 ).a;
        float heat = clamp( normal.z * 1.25 - 0.15 + ( tongue - 0.5 ) * 1.1, 0.0, 1.0 );
        // Tall flames fray at the edge; coals in a dish are too small for that
        if ( heat < 0.22 && vFrame.z < 0.03 ) discard;
        outgoingLight = mix( mix( vec3( 0.85, 0.12, 0.01 ), diffuseColor.rgb * 1.15, smoothstep( 0.1, 0.45, heat ) ), vec3( 1.0, 0.66, 0.2 ), smoothstep( 0.6, 1.0, heat ) );
    }
    // Sunlit faces lean warm, the ones turned away take on the blue of the sky
    if ( ! isLamp ) {
        float warmth = dot( ( vec4( normal, 0.0 ) * viewMatrix ).xyz, vec3( ${SUN_DIRECTION.toArray().map(v => v.toFixed(3)).join(', ')} ) );
        outgoingLight *= mix( vec3( 0.74, 0.84, 1.06 ), vec3( 1.1, 1.05, 0.95 ), smoothstep( -0.1, 0.8, warmth ) );
    }
    // Light thrown by lamps nearby (occlusion.ts)
    if ( ! isLamp && vLayer > 0.5 ) {
        vec4 above = texture( uHeights, vec3( ( vSurf.xz - vFrame.xy ) * vFrame.z + 0.5, vLayer ) );
        // Not on what lies in the shade below the lamp
        vec2 thrown = above.ba * vec2( 1.0 - smoothstep( 1.5, 5.0, above.r * vFrame.w - vSurf.y ), 1.0 );
        vec3 hue = clamp( abs( mod( thrown.y * 6.0 + vec3( 0.0, 4.0, 2.0 ), 6.0 ) - 3.0 ) - 1.0, 0.0, 1.0 );
        outgoingLight += ( diffuseColor.rgb + 0.06 ) * hue * smoothstep( 0.02, 0.6, thrown.x ) * ( isMetal ? 0.9 : 2.8 ) * ( 1.0 - vBurnt );
    }
    // Keep single-pixel glare from burning out
    if ( ! isLamp ) outgoingLight = min( outgoingLight, diffuseColor.rgb * 1.5 + 0.35 );
    outgoingLight += mirrored * ( tint * ( 0.35 + gloss ) + fresnel * ( 0.08 + 0.5 * gloss ) ) * grounded * ( 1.0 - vBurnt );
}
#include <opaque_fragment>
`;

/** One finish of the lit model shader. `teamInstanced` geometry takes its team colour per instance. */
export function makeSurfaceMaterial(finish: Finish, teamInstanced: boolean, occlusion: OcclusionAtlas): THREE.MeshStandardMaterial {
    const settings = FINISHES[finish];
    // Shadows are cast by the lit side: models have no undersides (see Shape), so their far side has holes
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, shadowSide: THREE.FrontSide });
    if (teamInstanced) material.defines = { ...material.defines, TEAM_INSTANCED: '' };
    const detail = detailTexture(finish);
    material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, {
            uDetail: { value: detail },
            uHeights: { value: occlusion.maps },
            uFrames: { value: occlusion.frames },
            uTile: { value: settings.tile },
            uTint: { value: settings.tint },
            uPlating: { value: settings.plating },
            uRelief: { value: settings.relief },
            uWear: { value: settings.wear },
            uPaintRoughness: { value: settings.paintRoughness },
            uGrounding: { value: settings.grounding },
            uGrime: { value: settings.grime },
            uBevel: { value: settings.bevel },
            uSaturation: { value: settings.saturation },
        });
        shader.vertexShader = shader.vertexShader
            .replace('#include <color_pars_vertex>', VERTEX_PARS)
            .replace('#include <color_vertex>', VERTEX_COLOR)
            .replace('#include <project_vertex>', VERTEX_GROUND);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <color_pars_fragment>', FRAGMENT_PARS)
            .replace('#include <color_fragment>', FRAGMENT_SURFACE)
            .replace('#include <roughnessmap_fragment>', FRAGMENT_ROUGHNESS)
            .replace('#include <metalnessmap_fragment>', FRAGMENT_METALNESS)
            .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
            .replace('#include <opaque_fragment>', FRAGMENT_REFLECTION);
    };
    material.customProgramCacheKey = () => `surface-${teamInstanced}`;
    material.addEventListener('dispose', () => detail.dispose());
    return material;
}

/** Unlit parts drawn separately because they blink or spin (steady lights are Surface.Lamp in the lit mesh). */
export function makeGlowMaterial(teamInstanced: boolean): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true });
    if (teamInstanced) material.defines = { TEAM_INSTANCED: '' };
    material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <color_pars_vertex>', `#include <color_pars_vertex>
                varying vec3 vGlowNormal;
                #ifdef TEAM_INSTANCED
                attribute float ${TEAM_MIX_ATTRIBUTE};
                attribute vec3 ${TEAM_ATTRIBUTE};
                #endif`)
            .replace('#include <color_vertex>', `
                vColor = vec4( color.rgb, 1.0 );
                #ifdef TEAM_INSTANCED
                vColor.rgb += ${TEAM_MIX_ATTRIBUTE} * ${TEAM_ATTRIBUTE};
                #endif
                #ifdef USE_INSTANCING_COLOR
                vColor.rgb *= instanceColor.rgb;
                #endif
                vec3 glowNormal = normal;
                #ifdef USE_INSTANCING
                glowNormal = mat3( instanceMatrix ) * glowNormal;
                #endif
                vGlowNormal = normalMatrix * glowNormal;`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <color_pars_fragment>', '#include <color_pars_fragment>\nvarying vec3 vGlowNormal;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                float core = clamp( normalize( vGlowNormal ).z, 0.0, 1.0 );
                diffuseColor.rgb = diffuseColor.rgb * ( 0.55 + 0.5 * core ) + vec3( 0.16 ) * pow( core, 6.0 );`);
    };
    material.customProgramCacheKey = () => `glow-${teamInstanced}`;
    return material;
}

// ---------------------------------------------------------------------------------------------
// Detail textures: RG = relief slope, B = tint (0.5 is neutral), A = polish/wear mask
// ---------------------------------------------------------------------------------------------

const DETAIL_SIZE = 256;

interface Texel {
    height: number;
    tint: number;
    polish: number;
}

function detailTexture(finish: Finish): THREE.DataTexture {
    const size = DETAIL_SIZE;
    const sample = { vanguard: platedTexel(), tidebound: plankedTexel(), structure: concreteTexel(), neutral: rockTexel() }[finish];
    const heights = new Float32Array(size * size);
    const data = new Uint8Array(size * size * 4);
    const texel: Texel = { height: 0, tint: 1, polish: 0.5 };
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            sample(x / size, y / size, texel);
            const i = y * size + x;
            heights[i] = texel.height;
            data[i * 4 + 2] = Math.max(0, Math.min(255, texel.tint * 127.5));
            data[i * 4 + 3] = Math.max(0, Math.min(255, texel.polish * 255));
        }
    }
    const wrap = (v: number) => (v + size) % size;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = heights[y * size + wrap(x + 1)] - heights[y * size + wrap(x - 1)];
            const dy = heights[wrap(y + 1) * size + x] - heights[wrap(y - 1) * size + x];
            const i = (y * size + x) * 4;
            data[i] = 128 + Math.max(-127, Math.min(127, dx * 127));
            data[i + 1] = 128 + Math.max(-127, Math.min(127, dy * 127));
        }
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
}

type TexelSampler = (u: number, v: number, out: Texel) => void;

/** Welded armour: staggered plates of slightly different tone, dark seams, corner rivets, scuffs. */
function platedTexel(): TexelSampler {
    const rows = 4;
    return (u, v, out) => {
        const row = Math.floor(v * rows);
        const columns = 2 + Math.floor(hash2(row, 5) * 3);
        const shifted = (u + hash2(row, 9) * 0.5 + 1) % 1;
        const column = Math.floor(shifted * columns);
        const px = (shifted * columns - column) / columns, py = (v * rows - row) / rows;
        const edgeX = Math.min(px, 1 / columns - px), edgeY = Math.min(py, 1 / rows - py);
        const seam = Math.min(edgeX, edgeY);
        const groove = 1 - smooth(0.003, 0.011, seam);
        const rivet = 1 - smooth(0.005, 0.01, Math.hypot(edgeX - 0.024, edgeY - 0.024));
        const grime = fractalNoise(u, v, 5, 4);
        const scuff = fractalNoise(u * 1, v, 24, 2);
        out.height = -groove * 0.9 + rivet * 0.8 + scuff * 0.25;
        out.tint = (0.8 + hash2(column + 3, row) * 0.36) * (0.82 + grime * 0.38) * (1 - groove * 0.5) + rivet * 0.12;
        out.polish = Math.min(1, scuff * 1.1) * (1 - groove);
    };
}

/** Laminated hull planks running fore and aft, gently crowned, with a pearly drift of tone. */
function plankedTexel(): TexelSampler {
    const planks = 6;
    return (u, v, out) => {
        const bend = Math.sin(u * Math.PI * 2) * 0.016;
        const t = ((v + bend + 1) % 1) * planks;
        const plank = Math.floor(t), across = t - plank;
        const seam = Math.min(across, 1 - across) / planks;
        const groove = 1 - smooth(0.002, 0.008, seam);
        const pearl = fractalNoise(u, v, 3, 3);
        out.height = Math.sin(across * Math.PI) * 0.9 - groove * 0.7;
        out.tint = (0.95 + hash2(plank, 4) * 0.08) * (0.93 + pearl * 0.14) * (1 - groove * 0.4);
        out.polish = 0.5 + (pearl - 0.5) * 0.5 - groove * 0.3;
    };
}

/** Cast concrete and plate roofing: large pours, tie holes, water stains. */
function concreteTexel(): TexelSampler {
    const cells = 4;
    return (u, v, out) => {
        const cu = Math.floor(u * cells), cv = Math.floor(v * cells);
        const px = u * cells - cu, py = v * cells - cv;
        const ex = Math.min(px, 1 - px) / cells, ey = Math.min(py, 1 - py) / cells;
        const groove = 1 - smooth(0.002, 0.008, Math.min(ex, ey));
        const hole = 1 - smooth(0.004, 0.009, Math.hypot(ex - 0.035, ey - 0.035));
        const stain = fractalNoise(u, v, 4, 5), grain = fractalNoise(u, v, 40, 2);
        out.height = -groove * 0.9 - hole * 0.6 + grain * 0.5;
        out.tint = (0.93 + hash2(cu + 11, cv) * 0.12) * (0.78 + stain * 0.36 + grain * 0.1) * (1 - groove * 0.4) * (1 - hole * 0.4);
        out.polish = grain * 0.8;
    };
}

/** Weathered stone and ore. */
function rockTexel(): TexelSampler {
    return (u, v, out) => {
        const broad = fractalNoise(u, v, 6, 5), grain = fractalNoise(u, v, 36, 2);
        out.height = broad * 2.4 + grain * 0.7;
        out.tint = 0.72 + broad * 0.42 + grain * 0.16;
        out.polish = grain;
    };
}

function smooth(low: number, high: number, value: number): number {
    const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
}
