// HomeBite mascot — layered SVG generator.
// Run:  node brand/mascot/build-mascot.mjs
// Every part shares one canvas (viewBox 0 0 400 600) so parts stack back into
// the full character at the same coordinates. Pivots in mascot-parts.json use
// the same coordinate space, so Step 5 can animate each part with plain transforms.

import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const VB = '0 0 400 600';

// ---------- palette (CLAUDE.md F1 + skin tone from the reference image) ----------
const C = {
  aubergine: '#4A2545',
  turmeric: '#F2A900',
  turmericDeep: '#DB9800',
  cream: '#FFF8EC',
  ink: '#2A1A2B',
  skin: '#DDA16F',
  skinShade: '#B97F50',
  white: '#FFFFFF',
  hatFold: '#E7DDD2',
  eye: '#3A2218',
  mouth: '#6B2A33',
  tongue: '#E97B7B',
  blush: '#E9876F',
  steel: '#C5CBD1',
  steelLight: '#E6E9EC',
  steelDark: '#8E959C',
  carrot: '#E8742A',
  steam: '#CDBFB3',
  drop: '#A9D3EE',
};

const SW = 5; // outline width on the 400-wide canvas
const OL = `stroke="${C.ink}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"`;
const ol = (w) => `stroke="${C.ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

// ---------- helpers ----------
const limb = (d, fill, w = 28) =>
  `<path d="${d}" fill="none" stroke="${C.ink}" stroke-width="${w + 2 * SW}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const hand = (cx, cy, r = 13) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.skin}" ${OL}/>`;

const mirror = (inner) => `<g transform="matrix(-1 0 0 1 400 0)">${inner}</g>`;

const f = (n) => Math.round(n * 10) / 10;

function heart(cx, cy, s) {
  // unit heart roughly spans x ±0.55, y -0.6..0.35 → re-centre vertically
  const oy = cy + 0.125 * s;
  const p = (x, y) => `${f(cx + x * s)},${f(oy + y * s)}`;
  return `M${p(0, 0.35)} C${p(-0.55, -0.05)} ${p(-0.55, -0.55)} ${p(-0.25, -0.6)} C${p(-0.1, -0.62)} ${p(0, -0.5)} ${p(0, -0.4)} ` +
    `C${p(0, -0.5)} ${p(0.1, -0.62)} ${p(0.25, -0.6)} C${p(0.55, -0.55)} ${p(0.55, -0.05)} ${p(0, 0.35)} Z`;
}

function star(cx, cy, R, r, points = 4, rot = -90) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const a = ((rot + (i * 180) / points) * Math.PI) / 180;
    const rad = i % 2 === 0 ? R : r;
    pts.push(`${f(cx + rad * Math.cos(a))},${f(cy + rad * Math.sin(a))}`);
  }
  return `M${pts.join(' L')} Z`;
}

// ---------- parts ----------
// Each part: { id, label, group, svg }. Variants live in sub-groups (eyes/, mouth/, …).

const P = {};
const def = (id, label, group, svg) => (P[id] = { id, label, group, svg });

// Ground shadow
def('shadow', 'Ground shadow', 'base',
  `<ellipse cx="200" cy="566" rx="100" ry="12" fill="${C.ink}" opacity="0.12"/>`);

// Legs + shoes
def('legs', 'Legs & shoes', 'base',
  `<rect x="164" y="448" width="32" height="98" rx="14" fill="${C.aubergine}" ${OL}/>` +
  `<rect x="204" y="448" width="32" height="98" rx="14" fill="${C.aubergine}" ${OL}/>` +
  `<path d="M148,557 Q146,538 172,536 Q196,535 197,548 L197,556 Q197,562 190,562 L154,562 Q148,562 148,557 Z" fill="${C.ink}" ${OL}/>` +
  `<path d="M252,557 Q254,538 228,536 Q204,535 203,548 L203,556 Q203,562 210,562 L246,562 Q252,562 252,557 Z" fill="${C.ink}" ${OL}/>` +
  `<path d="M158,546 Q164,540 174,540" fill="none" stroke="${C.white}" stroke-width="3" stroke-linecap="round" opacity="0.35"/>` +
  `<path d="M242,546 Q236,540 226,540" fill="none" stroke="${C.white}" stroke-width="3" stroke-linecap="round" opacity="0.35"/>`);

// Chef coat
const COAT = 'M150,350 Q150,326 176,322 L224,322 Q250,326 250,350 L256,462 Q256,476 242,476 L158,476 Q144,476 144,462 Z';
def('body', 'Chef coat', 'body',
  `<path d="${COAT}" fill="${C.white}" ${OL}/>` +
  `<path d="M160,356 Q158,420 162,468" fill="none" stroke="${C.hatFold}" stroke-width="4" stroke-linecap="round"/>` +
  [[184, 362], [216, 362], [184, 386], [216, 386]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="${C.aubergine}"/>`).join(''));

// Apron with heart pocket
const APRON = 'M156,398 L244,398 L250,486 Q250,500 236,500 L164,500 Q150,500 150,486 Z';
def('apron', 'Turmeric apron', 'body',
  `<path d="${APRON}" fill="${C.turmeric}"/>` +
  `<path d="M156,398 L244,398 L244.8,410 L155.2,410 Z" fill="${C.turmericDeep}"/>` +
  `<path d="${APRON}" fill="none" ${OL}/>` +
  `<rect x="180" y="428" width="40" height="34" rx="10" fill="${C.turmericDeep}" ${ol(3.5)}/>` +
  `<path d="${heart(200, 445, 24)}" fill="${C.white}"/>`);

// Neck (separate so the neckerchief can sit over it and under the head)
def('neck', 'Neck', 'body',
  `<rect x="184" y="290" width="32" height="42" rx="10" fill="${C.skin}" ${OL}/>`);

// Neckerchief
def('neckerchief', 'Aubergine neckerchief', 'body',
  `<path d="M195,338 L180,370 Q191,372 199,360 Z" fill="${C.aubergine}" ${ol(4)}/>` +
  `<path d="M205,338 L220,370 Q209,372 201,360 Z" fill="${C.aubergine}" ${ol(4)}/>` +
  `<path d="M164,326 Q200,348 236,326 L232,313 Q200,333 168,313 Z" fill="${C.aubergine}" ${ol(4)}/>` +
  `<circle cx="200" cy="336" r="10" fill="${C.aubergine}" ${ol(4)}/>`);

// ---- Props ----
def('bowl', 'Steel bowl of food', 'props',
  `<path d="M80,404 Q82,444 118,446 Q154,444 156,404 Z" fill="${C.steel}" ${OL}/>` +
  `<ellipse cx="118" cy="404" rx="38" ry="9" fill="${C.steelLight}" ${ol(4)}/>` +
  `<path d="M86,404 Q88,382 118,379 Q148,382 150,404 Z" fill="${C.white}" ${ol(3.5)}/>` +
  `<circle cx="104" cy="394" r="4.5" fill="${C.carrot}"/><circle cx="124" cy="388" r="4" fill="${C.turmeric}"/>` +
  `<circle cx="136" cy="397" r="4.5" fill="${C.carrot}"/><circle cx="114" cy="399" r="3.5" fill="${C.turmeric}"/>` +
  `<path d="M80,404 Q118,418 156,404" fill="none" ${ol(4)}/>` +
  `<path d="M92,416 Q96,432 110,438" fill="none" stroke="${C.white}" stroke-width="4" stroke-linecap="round" opacity="0.75"/>`);

const STEAM = [
  'M106,372 C98,360 114,352 106,338 C100,328 108,320 106,312',
  'M124,368 C116,354 132,346 124,330 C118,320 126,312 124,302',
  'M142,372 C134,360 150,352 142,338',
];
def('steam', 'Steam (3 wisps)', 'props',
  STEAM.map((d, i) => `<path id="steam-${i + 1}" d="${d}" fill="none" stroke="${C.steam}" stroke-width="5" stroke-linecap="round"/>`).join(''));

def('ladle', 'Steel ladle', 'props',
  limb('M296,334 L304,220', C.steel, 6) +
  `<ellipse cx="306" cy="205" rx="18" ry="15" fill="${C.steel}" ${OL}/>` +
  `<ellipse cx="306" cy="207" rx="11" ry="8" fill="${C.steelDark}"/>` +
  `<path d="M296,198 Q300,192 308,192" fill="none" stroke="${C.white}" stroke-width="3" stroke-linecap="round" opacity="0.8"/>`);

// ---- Arms (shoulders: left 156,346 · right 244,346) ----
// "left"/"right" = as the viewer sees them.
// Hand cradles the bowl from underneath: palm + curled fingers peek out below the bowl, nothing over the rim.
const HOLD_BACK =
  limb('M158,350 Q132,382 128,430', C.white) +
  `<path d="M100,440 Q100,458 120,460 Q140,458 142,440 Z" fill="${C.skin}" ${OL}/>` +
  `<path d="M110,452 L110,457 M120,453 L120,459 M130,452 L130,457" fill="none" stroke="${C.skinShade}" stroke-width="2.5" stroke-linecap="round"/>`;
def('arm-left-hold', 'Left arm · holding bowl (bowl sits on the palm)', 'arms', HOLD_BACK);
P['arm-left-hold'].back = HOLD_BACK;
P['arm-left-hold'].front = '';

def('arm-right-ladle', 'Right arm · raised (holds ladle)', 'arms',
  limb('M242,350 Q276,338 284,302', C.white) + hand(287, 296, 14));

const ARM_DOWN = limb('M158,350 Q138,384 142,420', C.white) + hand(143, 428);
def('arm-left-down', 'Left arm · relaxed', 'arms', ARM_DOWN);
def('arm-right-down', 'Right arm · relaxed', 'arms', mirror(ARM_DOWN));

// Open waving hand, palm to the viewer: 4 fingers + 1 thumb (pointing toward the head) + palm,
// drawn as an outline pass then a fill pass so it reads as ONE hand with a single clean silhouette.
const WAVE_FINGERS = ['M291,276 L290,259', 'M297.5,274 L297.5,253', 'M304,274 L305,254', 'M310,277 L312,262'];
const WAVE_THUMB = 'M289,287 L278,275';
const waveHand = (() => {
  const o = 4; // outline width for the small hand parts
  const strokeAll = (col, extra) =>
    WAVE_FINGERS.map((d) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${7 + extra}" stroke-linecap="round"/>`).join('') +
    `<path d="${WAVE_THUMB}" fill="none" stroke="${col}" stroke-width="${8 + extra}" stroke-linecap="round"/>`;
  return strokeAll(C.ink, o * 2) +
    `<ellipse cx="300" cy="283" rx="13.5" ry="12.5" fill="${C.ink}" stroke="${C.ink}" stroke-width="${o * 2}"/>` +
    strokeAll(C.skin, 0) +
    `<ellipse cx="300" cy="283" rx="13.5" ry="12.5" fill="${C.skin}"/>` +
    `<path d="M293,287 Q300,292 307,287" fill="none" stroke="${C.skinShade}" stroke-width="2.5" stroke-linecap="round"/>` +
    `<path d="M294.3,264 L294.3,276 M300.8,262 L300.8,274 M307.3,265 L307.6,276" fill="none" stroke="${C.skinShade}" stroke-width="2" stroke-linecap="round"/>`;
})();
const ARM_WAVE = limb('M242,350 Q290,340 298,298', C.white) + waveHand;
def('arm-right-wave', 'Right arm · waving', 'arms', ARM_WAVE);
def('arm-left-wave', 'Left arm · waving', 'arms', mirror(ARM_WAVE));

const ARM_THUMB =
  limb('M242,350 Q276,344 282,314', C.white) +
  limb('M287,294 L287,278', C.skin, 9) +
  hand(284, 306, 14) +
  `<path d="M273,303 L292,303 M273,310 L292,310" fill="none" stroke="${C.skinShade}" stroke-width="2.5" stroke-linecap="round"/>`;
def('arm-right-thumb', 'Right arm · thumbs up', 'arms', ARM_THUMB);

const ARM_FIST =
  limb('M242,350 Q292,342 306,296', C.white) + hand(310, 286, 15) +
  `<path d="M299,283 L320,283 M299,291 L320,291" fill="none" stroke="${C.skinShade}" stroke-width="2.5" stroke-linecap="round"/>`;
def('arm-right-fist', 'Right arm · fist pump', 'arms', ARM_FIST);
def('arm-left-fist', 'Left arm · fist pump', 'arms', mirror(ARM_FIST));

def('arm-left-chin', 'Left arm · hand on chin (draw in front of head)', 'arms',
  limb('M158,350 Q136,322 172,312', C.white) + hand(182, 308, 13));

// Namaste: elbows out, forearms come in to the chest, each wrist bends up into a hand.
// Each hand is its own shape (left half below, right half mirrored) and its wrist runs INTO the sleeve,
// so the cuff covers it and the hand grows out of the arm. The hands press together on the centre line.
// Chibi proportions: short, chubby, rounded palms; two little thumbs tucked together at the bottom.
const NAM_HAND_FILL = 'M200,334 C191,334 183,341 180.5,353 C178.5,363 179,373 181,380 Q178,387 171,391 L176,408 Q190,404 200,400 Z';
const NAM_HAND_EDGE = 'M200,334 C191,334 183,341 180.5,353 C178.5,363 179,373 181,380 Q178,387 171,391 M176,408 Q190,404 200,400';
const NAM_SLEEVE = 'M158,350 C144,382 150,410 178,401';
const namHand =
  `<path d="${NAM_HAND_FILL}" fill="${C.skin}"/>` +
  `<path d="${NAM_HAND_EDGE}" fill="none" ${OL}/>` +
  `<path d="M184,353 Q188,352 191,349" fill="none" stroke="${C.skinShade}" stroke-width="2.5" stroke-linecap="round"/>` +
  `<path d="M188,345 Q191,340 196,338.5" fill="none" stroke="${C.white}" stroke-width="3" stroke-linecap="round" opacity="0.35"/>`;
const namSleeve =
  limb(NAM_SLEEVE, C.white, 26) +
  `<path d="M168,389 Q165,401 169,413" fill="none" stroke="${C.hatFold}" stroke-width="3.5" stroke-linecap="round"/>`;
// Seen from the front, the thumbs face his chest (hidden) and the little-finger edges face the viewer.
// So: no thumbs, just a soft shadow along the seam where the little fingers press together, for roundness.
const namSeamShade = `<path d="M200,341 Q194.5,362 195.5,396 L200,398 Z" fill="${C.skinShade}" opacity="0.28"/>`;
def('arms-namaste', 'Both arms · namaste (thank you)', 'arms',
  namHand + mirror(namHand) +
  namSleeve + mirror(namSleeve) +
  namSeamShade + mirror(namSeamShade) +
  // seam where the little fingers press together
  `<path d="M200,339 L200,396" fill="none" stroke="${C.ink}" stroke-width="2.5" stroke-linecap="round"/>`);

// ---- Head ----
def('head', 'Head (face, ears, nose)', 'head',
  `<circle cx="121" cy="240" r="16" fill="${C.skin}" ${OL}/>` +
  `<circle cx="279" cy="240" r="16" fill="${C.skin}" ${OL}/>` +
  `<path d="M117,234 Q111,241 118,248" fill="none" stroke="${C.skinShade}" stroke-width="4" stroke-linecap="round"/>` +
  `<path d="M283,234 Q289,241 282,248" fill="none" stroke="${C.skinShade}" stroke-width="4" stroke-linecap="round"/>` +
  `<ellipse cx="200" cy="232" rx="80" ry="76" fill="${C.skin}" ${OL}/>` +
  `<path d="M195,260 Q200,264 205,260" fill="none" stroke="${C.skinShade}" stroke-width="3.5" stroke-linecap="round"/>`);

def('hair', 'Hair', 'head',
  // full cap of hair (seen when the hat pops off) with the fringe along the forehead
  `<path d="M124,218 Q114,150 200,147 Q286,150 276,218 Q262,198 246,201 Q232,188 214,197 Q200,186 186,197 Q168,188 154,201 Q138,198 124,218 Z" fill="${C.ink}" ${ol(3)}/>` +
  `<path d="M196,150 Q186,132 198,124 Q194,138 206,146" fill="${C.ink}" ${ol(3)}/>` +
  `<path d="M150,176 Q176,160 206,162" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.18"/>` +
  `<path d="M125,212 Q119,232 128,246 L135,241 Q130,228 135,212 Z" fill="${C.ink}" ${ol(3)}/>` +
  `<path d="M275,212 Q281,232 272,246 L265,241 Q270,228 265,212 Z" fill="${C.ink}" ${ol(3)}/>`);

def('cheeks', 'Cheek blush', 'head',
  `<ellipse cx="146" cy="268" rx="13" ry="8" fill="${C.blush}" opacity="0.5"/>` +
  `<ellipse cx="254" cy="268" rx="13" ry="8" fill="${C.blush}" opacity="0.5"/>`);

// Chef hat — outline pass (ink, fat stroke) then fill pass, so the puffs merge cleanly
const HAT_SHAPES = (fill, stroke) => {
  const s = stroke ? `stroke="${C.ink}" stroke-width="${SW * 2}"` : '';
  return [[148, 128, 32], [174, 110, 30], [200, 102, 40], [226, 110, 30], [252, 128, 32]]
    .map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${s}/>`).join('') +
    `<rect x="132" y="118" width="136" height="40" fill="${fill}" ${s}/>`;
};
def('hat', 'Chef hat (turmeric band)', 'head',
  HAT_SHAPES(C.ink, true) + HAT_SHAPES(C.white, false) +
  `<path d="M170,150 Q165,132 172,116 M230,150 Q235,132 228,116 M200,148 Q197,128 202,108" fill="none" stroke="${C.hatFold}" stroke-width="3.5" stroke-linecap="round"/>` +
  `<rect x="122" y="148" width="156" height="38" rx="16" fill="${C.white}"/>` +
  `<rect x="124.5" y="161" width="151" height="12" fill="${C.turmeric}"/>` +
  `<rect x="122" y="148" width="156" height="38" rx="16" fill="none" ${OL}/>`);

// ---- Eyes (centres 170,242 and 230,242) ----
const eyeOpen = (cx, cy, rx = 12, ry = 15) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${C.eye}"/>` +
  `<circle cx="${cx + 4.5}" cy="${cy - 6.5}" r="4.5" fill="${C.white}"/>` +
  `<circle cx="${cx - 4}" cy="${cy + 6}" r="2" fill="${C.white}"/>`;
const arc = (d, w = SW) => `<path d="${d}" fill="none" ${ol(w)}/>`;
const happyEye = (cx, cy) => arc(`M${cx - 13},${cy + 4} Q${cx},${cy - 12} ${cx + 13},${cy + 4}`);

def('eyes-open', 'Eyes · open', 'eyes', eyeOpen(170, 242) + eyeOpen(230, 242));
def('eyes-blink', 'Eyes · blink', 'eyes', arc('M157,244 Q170,249 183,244') + arc('M217,244 Q230,249 243,244'));
def('eyes-happy', 'Eyes · happy (closed ^ ^)', 'eyes', happyEye(170, 242) + happyEye(230, 242));
def('eyes-wink', 'Eyes · wink', 'eyes', eyeOpen(170, 242) + happyEye(230, 242));
def('eyes-star', 'Eyes · star (excited)', 'eyes',
  [170, 230].map((x) => `<ellipse cx="${x}" cy="242" rx="13" ry="15" fill="${C.eye}"/>` +
    `<path d="${star(x, 242, 10, 3)}" fill="${C.turmeric}"/>` +
    `<circle cx="${x + 6}" cy="234" r="2.2" fill="${C.white}"/>`).join(''));
def('eyes-wide', 'Eyes · wide (surprised)', 'eyes',
  [170, 230].map((x) => `<ellipse cx="${x}" cy="241" rx="14" ry="17" fill="${C.white}" ${ol(3.5)}/>` +
    `<circle cx="${x}" cy="243" r="8.5" fill="${C.eye}"/><circle cx="${x + 3}" cy="239" r="3" fill="${C.white}"/>`).join(''));
def('eyes-sad', 'Eyes · sad', 'eyes',
  [170, 230].map((x) => `<ellipse cx="${x}" cy="246" rx="11" ry="12.5" fill="${C.eye}"/>` +
    `<circle cx="${x + 3.5}" cy="241" r="3.5" fill="${C.white}"/>`).join(''));
def('eyes-up', 'Eyes · looking up (thinking)', 'eyes', eyeOpen(174, 237) + eyeOpen(234, 237));

// ---- Brows ----
def('brows-normal', 'Brows · normal', 'brows', arc('M160,220 Q170,213 181,218', 4.5) + arc('M219,218 Q230,213 240,220', 4.5));
def('brows-raised', 'Brows · raised', 'brows', arc('M159,212 Q170,203 182,209', 4.5) + arc('M218,209 Q230,203 241,212', 4.5));
def('brows-sad', 'Brows · worried', 'brows', arc('M159,221 Q170,220 181,212', 4.5) + arc('M219,212 Q230,220 241,221', 4.5));
def('brows-think', 'Brows · one raised', 'brows', arc('M160,221 Q170,215 181,219', 4.5) + arc('M219,210 Q230,202 241,210', 4.5));

// ---- Mouths (centre x 200) ----
def('mouth-smile-open', 'Mouth · open smile', 'mouth',
  `<path d="M180,270 Q200,276 220,270 Q218,296 200,296 Q182,296 180,270 Z" fill="${C.mouth}"/>` +
  `<path d="M188,290 Q200,282 212,290 Q206,296 200,296 Q194,296 188,290 Z" fill="${C.tongue}"/>` +
  `<path d="M180,270 Q200,276 220,270 Q218,296 200,296 Q182,296 180,270 Z" fill="none" ${ol(4)}/>`);
def('mouth-smile', 'Mouth · closed smile', 'mouth', arc('M184,272 Q200,286 216,272'));
def('mouth-grin', 'Mouth · big grin', 'mouth',
  `<path d="M172,266 Q200,274 228,266 Q226,304 200,304 Q174,304 172,266 Z" fill="${C.mouth}"/>` +
  `<path d="M184,296 Q200,286 216,296 Q208,304 200,304 Q192,304 184,296 Z" fill="${C.tongue}"/>` +
  `<path d="M176,268 Q200,275 224,268 L223,275 Q200,282 177,275 Z" fill="${C.white}"/>` +
  `<path d="M172,266 Q200,274 228,266 Q226,304 200,304 Q174,304 172,266 Z" fill="none" ${ol(4)}/>`);
def('mouth-o', 'Mouth · "O"', 'mouth', `<ellipse cx="200" cy="282" rx="10" ry="12" fill="${C.mouth}" ${ol(4)}/>`);
def('mouth-o-small', 'Mouth · small "o" (oops)', 'mouth', `<ellipse cx="203" cy="282" rx="7" ry="8" fill="${C.mouth}" ${ol(4)}/>`);
def('mouth-frown', 'Mouth · frown', 'mouth', arc('M186,286 Q200,274 214,286'));
def('mouth-smirk', 'Mouth · smirk', 'mouth', arc('M187,276 Q204,286 219,270'));
def('mouth-flat', 'Mouth · hmm', 'mouth', arc('M189,281 Q196,277 203,280 Q208,283 213,279', 4.5));

// ---- Effects ----
def('fx-ticks', 'Effect · happy ticks', 'effects',
  `<path d="M90,196 L108,206 M84,226 L104,228 M92,256 L108,248" fill="none" stroke="${C.turmeric}" stroke-width="6" stroke-linecap="round"/>`);
def('fx-sparkles', 'Effect · sparkles', 'effects',
  `<path d="${star(330, 150, 16, 4.5)}" fill="${C.turmeric}" ${ol(2.5)}/>` +
  `<path d="${star(76, 196, 11, 3)}" fill="${C.turmeric}" ${ol(2.5)}/>` +
  `<path d="${star(344, 236, 9, 2.5)}" fill="${C.turmeric}" ${ol(2.5)}/>`);
def('fx-hearts', 'Effect · hearts', 'effects',
  `<path d="${heart(322, 168, 40)}" fill="${C.turmeric}" ${ol(3)}/>` +
  `<path d="${heart(84, 214, 28)}" fill="${C.aubergine}" ${ol(3)}/>`);
def('fx-question', 'Effect · question mark', 'effects',
  `<path d="M310,128 Q310,104 334,104 Q358,104 358,126 Q358,142 340,148 L338,162" fill="none" stroke="${C.ink}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="M310,128 Q310,104 334,104 Q358,104 358,126 Q358,142 340,148 L338,162" fill="none" stroke="${C.aubergine}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<circle cx="338" cy="184" r="7.5" fill="${C.aubergine}" ${ol(3)}/>`);
def('fx-exclaim', 'Effect · exclamation', 'effects',
  `<rect x="318" y="106" width="15" height="46" rx="7.5" fill="${C.turmeric}" ${ol(3)}/>` +
  `<circle cx="325.5" cy="168" r="7.5" fill="${C.turmeric}" ${ol(3)}/>`);
def('fx-sweat', 'Effect · sweat drop', 'effects',
  `<path d="M284,174 Q297,193 291,202 Q284,209 277,202 Q271,193 284,174 Z" fill="${C.drop}" ${ol(3)}/>`);
def('fx-wave-lines', 'Effect · wave lines', 'effects',
  `<path d="M322,258 Q331,272 324,286 M334,250 Q348,272 336,294" fill="none" stroke="${C.turmeric}" stroke-width="5" stroke-linecap="round"/>`);
def('fx-confetti', 'Effect · confetti', 'effects',
  [[70, 120, C.turmeric, 20], [110, 70, C.aubergine, -30], [300, 66, C.carrot, 40], [344, 120, C.turmeric, -15],
   [60, 280, C.carrot, 60], [350, 300, C.aubergine, 25], [86, 360, C.turmeric, -40], [330, 380, C.carrot, 10]]
    .map(([x, y, col, r]) => `<rect x="${x - 5}" y="${y - 9}" width="10" height="18" rx="3" fill="${col}" transform="rotate(${r} ${x} ${y})"/>`).join('') +
  [[150, 50, C.turmeric], [250, 40, C.aubergine], [40, 200, C.aubergine], [364, 200, C.turmeric]]
    .map(([x, y, col]) => `<circle cx="${x}" cy="${y}" r="6" fill="${col}"/>`).join(''));

// ---------- composition ----------
const DEFAULT = {
  eyes: 'eyes-open', brows: 'brows-normal', mouth: 'mouth-smile-open',
  armLeft: 'arm-left-hold', armRight: 'arm-right-ladle', armFront: null,
  bowl: true, steam: true, ladle: true, cheeks: true, effects: [],
};

// motion: loop channels (root / head / armRight / armLeft) + the entrance used when switching to the state.
// Names map 1:1 to the keyframes in playground.template.html and to Reanimated presets in Step 5.
const mo = (root, head, armRight, armLeft, enter) => ({ root, head, armRight, armLeft, enter });
const STATES = {
  happy:            { title: 'Happy', eyes: 'eyes-happy', mouth: 'mouth-smile-open', effects: ['fx-ticks'], use: 'Home when tomorrow\'s meal is chosen', motion: mo('bounce', 'tilt', 'stir', 'hold', 'pop') },
  excited:          { title: 'Excited', eyes: 'eyes-star', brows: 'brows-raised', mouth: 'mouth-grin', armLeft: 'arm-left-fist', armRight: 'arm-right-fist', bowl: false, steam: false, ladle: false, effects: ['fx-sparkles'], use: 'Free meal claimed, plan activated', motion: mo('bounce-fast', 'bob', 'pump', 'pump', 'jump') },
  thinking:         { title: 'Thinking', eyes: 'eyes-up', brows: 'brows-think', mouth: 'mouth-flat', armLeft: null, armFront: 'arm-left-chin', armRight: 'arm-right-down', bowl: false, steam: false, ladle: false, effects: ['fx-question'], use: 'Home before choosing: "What\'s for tomorrow?"', motion: mo('breath', 'think', null, null, 'pop') },
  surprised:        { title: 'Surprised', eyes: 'eyes-wide', brows: 'brows-raised', mouth: 'mouth-o', armLeft: 'arm-left-down', armRight: 'arm-right-down', bowl: false, steam: false, ladle: false, effects: ['fx-exclaim'], use: 'Kitchen-closure notice, price breakdown', motion: mo('breath', 'tilt', null, null, 'startle') },
  winking:          { title: 'Winking', eyes: 'eyes-wink', mouth: 'mouth-smirk', armRight: 'arm-right-thumb', ladle: false, effects: ['fx-sparkles'], use: 'Credits earned or applied', motion: mo('bounce', 'tilt', 'bob', 'hold', 'pop') },
  sad:              { title: 'Sad', eyes: 'eyes-sad', brows: 'brows-sad', mouth: 'mouth-frown', armLeft: 'arm-left-down', armRight: 'arm-right-down', bowl: false, steam: false, ladle: false, cheeks: false, use: 'Skipped day, paused plan, empty states', motion: mo('breath', 'droop', null, null, 'droop') },
  cooking:          { title: 'Cooking', eyes: 'eyes-happy', mouth: 'mouth-smile', use: 'Morning "being cooked" status, loading', motion: mo('bounce', 'tilt', 'stir-fast', 'hold', 'pop') },
  welcome:          { title: 'Welcome', eyes: 'eyes-open', mouth: 'mouth-smile-open', armLeft: 'arm-left-down', armRight: 'arm-right-wave', bowl: false, steam: false, ladle: false, effects: ['fx-wave-lines'], use: 'Onboarding, first sign-in', motion: mo('bounce', 'tilt', 'wave', null, 'pop') },
  'order-confirmed':{ title: 'Order confirmed', eyes: 'eyes-open', brows: 'brows-raised', mouth: 'mouth-smile-open', armRight: 'arm-right-thumb', ladle: false, effects: ['fx-sparkles'], use: 'Order confirmed (after the 9 PM cutoff)', motion: mo('bounce', 'tilt', 'bob', 'hold', 'jump') },
  oops:             { title: 'Oops!', eyes: 'eyes-wide', brows: 'brows-sad', mouth: 'mouth-o-small', armRight: 'arm-right-down', ladle: false, effects: ['fx-exclaim', 'fx-sweat'], use: 'Errors, failed delivery, payment pending', motion: mo('breath', 'tilt', null, 'hold', 'shake') },
  'thank-you':      { title: 'Thank you', eyes: 'eyes-happy', mouth: 'mouth-smile', armLeft: null, armRight: null, armFront: null, arms: 'arms-namaste', bowl: false, steam: false, ladle: false, effects: ['fx-hearts'], use: 'Payment received, feedback sent', motion: mo('breath', 'nod', null, null, 'pop') },
  celebration:      { title: 'Celebration', eyes: 'eyes-happy', mouth: 'mouth-grin', armLeft: 'arm-left-fist', bowl: false, steam: false, effects: ['fx-confetti', 'fx-sparkles'], use: 'Renewal paid, milestones', motion: mo('jump', 'bob', 'wave', 'pump', 'jump') },
};

const g = (id, inner) => `<g id="${id}">${inner}</g>`;

function compose(opts = {}) {
  const o = { ...DEFAULT, ...opts };
  const out = [];
  out.push(g('shadow', P.shadow.svg));
  out.push(g('legs', P.legs.svg));
  out.push(g('body', P.body.svg));
  out.push(g('apron', P.apron.svg));
  out.push(g('neck', P.neck.svg));
  out.push(g('neckerchief', P.neckerchief.svg));

  // left arm (+ bowl + steam as children so they move with the arm)
  if (o.armLeft === 'arm-left-hold') {
    const kids = (o.bowl ? g('bowl', P.bowl.svg) : '') + (o.steam ? g('steam', P.steam.svg) : '');
    out.push(g('arm-left', P['arm-left-hold'].back + kids + P['arm-left-hold'].front));
  } else if (o.armLeft) {
    out.push(g('arm-left', P[o.armLeft].svg));
  }
  // right arm (+ ladle as child, drawn behind the hand)
  if (o.armRight === 'arm-right-ladle') {
    const sleeveAndHand = P['arm-right-ladle'].svg;
    out.push(g('arm-right', (o.ladle ? g('ladle', P.ladle.svg) : '') + sleeveAndHand));
  } else if (o.armRight) {
    out.push(g('arm-right', P[o.armRight].svg));
  }
  if (o.arms) out.push(g('arms', P[o.arms].svg));

  const head =
    g('head-base', P.head.svg) + g('hair', P.hair.svg) +
    (o.cheeks ? g('cheeks', P.cheeks.svg) : '') +
    g('eyes', P[o.eyes].svg) + g('brows', P[o.brows].svg) + g('mouth', P[o.mouth].svg) +
    g('hat', P.hat.svg);
  out.push(g('head', head));

  if (o.armFront) out.push(g('arm-front', P[o.armFront].svg));
  if (o.effects.length) out.push(g('effects', o.effects.map((e) => g(e, P[e].svg)).join('')));
  return out.join('\n  ');
}

const svgDoc = (inner, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VB}" width="400" height="600">\n  <title>${title}</title>\n  ${inner}\n</svg>\n`;

// ---------- write files ----------
const write = (rel, content) => {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
};

for (const d of ['parts', 'states']) rmSync(join(ROOT, d), { recursive: true, force: true });

const LAYER_ORDER = [
  'shadow', 'legs', 'body', 'apron', 'neck', 'neckerchief',
  'arm-left', 'bowl', 'steam', 'arm-right', 'ladle', 'arms',
  'head', 'head-base', 'hair', 'cheeks', 'eyes', 'brows', 'mouth', 'hat',
  'arm-front', 'effects',
];

const partFiles = {};
for (const part of Object.values(P)) {
  const folder = { base: 'body', body: 'body', props: 'props', arms: 'arms', head: 'head', eyes: 'eyes', brows: 'brows', mouth: 'mouth', effects: 'effects' }[part.group];
  const rel = `parts/${folder}/${part.id}.svg`;
  partFiles[part.id] = rel;
  const inner = part.id === 'arm-left-hold' ? part.back + part.front : part.svg;
  write(rel, svgDoc(g(part.id, inner), `HomeBite mascot part: ${part.label}`));
}

write('mascot.svg', svgDoc(compose(), 'HomeBite mascot — default pose (layered)'));
for (const [name, s] of Object.entries(STATES)) {
  write(`states/${name}.svg`, svgDoc(compose(s), `HomeBite mascot — ${name}`));
}

// ---------- manifest ----------
const manifest = {
  name: 'HomeBite mascot',
  version: 1,
  viewBox: VB,
  note: 'All parts share this viewBox. Stack them in layerOrder at the same position to rebuild the character. Pivots are in viewBox units.',
  palette: C,
  outlineWidth: SW,
  layerOrder: LAYER_ORDER,
  groups: {
    root:        { pivot: [200, 566], note: 'Whole character. Bounce / squash-and-stretch from the feet.' },
    head:        { pivot: [200, 310], parent: 'root', note: 'Tilt ±4°. Contains head-base, hair, cheeks, eyes, brows, mouth, hat.' },
    hat:         { pivot: [200, 186], parent: 'head', note: 'Wobble ±3°, lags the head by ~80 ms.' },
    eyes:        { pivot: [200, 242], parent: 'head', note: 'Blink = scaleY 1 → 0.1 → 1 over 140 ms, or swap to eyes-blink.' },
    mouth:       { pivot: [200, 280], parent: 'head', note: 'Swap variants per state.' },
    brows:       { pivot: [200, 216], parent: 'head', note: 'Raise = translateY −6.' },
    'arm-left':  { pivot: [156, 346], parent: 'root', note: 'Rotate around the shoulder. Contains bowl + steam in the default pose.' },
    'arm-right': { pivot: [244, 346], parent: 'root', note: 'Rotate around the shoulder. Contains the ladle in the default pose.' },
    'arm-front': { pivot: [156, 346], parent: 'root', note: 'Only for poses that cross the face (arm-left-chin). Drawn above the head.' },
    arms:        { pivot: [200, 346], parent: 'root', note: 'Two-arm poses (namaste). Replaces arm-left + arm-right.' },
    bowl:        { pivot: [118, 446], parent: 'arm-left' },
    steam:       { pivot: [124, 372], parent: 'arm-left', note: 'Children steam-1..3: rise 14 units + fade, staggered 0.6 s, 2.4 s loop.' },
    ladle:       { pivot: [298, 300], parent: 'arm-right' },
    effects:     { pivot: [200, 300], parent: 'root', note: 'Pop in: scale 0.6 → 1 + fade, 250 ms.' },
  },
  parts: Object.fromEntries(Object.values(P).map((p) => [p.id, { label: p.label, group: p.group, file: partFiles[p.id] }])),
  animations: {
    idle:   'root translateY 0 → −6 → 0, 2.4 s ease-in-out loop; head tilt ±2° on a 4 s loop',
    blink:  'eyes scaleY to 0.1 for 140 ms every 3–5 s (random)',
    steam:  'steam-1..3 rise + fade, staggered',
    lidHat: 'hat hops −6 units and wobbles ±3° on tap',
    wave:   'arm-right rotate −10° ↔ 10° x3, 900 ms',
    happy:  'swap to happy state, root squash 0.95/1.05 then jump −18 units, sparkles pop',
  },
  states: Object.fromEntries(Object.entries(STATES).map(([k, s]) => {
    const o = { ...DEFAULT, ...s };
    return [k, {
      title: s.title, use: s.use, file: `states/${k}.svg`, motion: s.motion,
      eyes: o.eyes, brows: o.brows, mouth: o.mouth,
      armLeft: o.armLeft, armRight: o.armRight, armFront: o.armFront, arms: o.arms ?? null,
      props: [o.bowl && o.armLeft === 'arm-left-hold' && 'bowl', o.steam && o.armLeft === 'arm-left-hold' && 'steam', o.ladle && o.armRight === 'arm-right-ladle' && 'ladle'].filter(Boolean),
      cheeks: o.cheeks, effects: o.effects,
    }];
  })),
};
write('mascot-parts.json', JSON.stringify(manifest, null, 2) + '\n');

// ---------- preview page ----------
const inline = (inner, cls = '', extra = '') => `<svg class="${cls}" viewBox="${VB}" ${extra} xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const groupsOrder = ['base', 'body', 'props', 'arms', 'head', 'eyes', 'brows', 'mouth', 'effects'];
const groupTitles = { base: 'Base', body: 'Body', props: 'Props', arms: 'Arm poses', head: 'Head', eyes: 'Eyes', brows: 'Brows', mouth: 'Mouths', effects: 'Effects' };

// faint full-body ghost behind face parts so they read in context
const ghost = `<g opacity="0.18">${compose({ cheeks: false })}</g>`;
const needsGhost = new Set(['eyes', 'brows', 'mouth', 'effects', 'props', 'arms']);

const partTiles = groupsOrder.map((grp) => {
  const tiles = Object.values(P).filter((p) => p.group === grp).map((p) => {
    const inner = p.id === 'arm-left-hold' ? p.back + p.front : p.svg;
    const crop = ['eyes', 'brows', 'mouth'].includes(grp) ? 'viewBox="110 180 180 140"' : `viewBox="${VB}"`;
    const fit = needsGhost.has(grp) ? '' : 'data-fit';
    return `<figure class="tile"><svg ${crop} ${fit} xmlns="http://www.w3.org/2000/svg">${needsGhost.has(grp) ? ghost : ''}${inner}</svg><figcaption><b>${p.id}</b><span>${p.label}</span></figcaption></figure>`;
  }).join('');
  return `<h3>${groupTitles[grp]}</h3><div class="grid">${tiles}</div>`;
}).join('');

const stateTiles = Object.entries(STATES).map(([k, s]) =>
  `<figure class="tile state">${inline(compose(s))}<figcaption><b>${k}</b><span>${s.use}</span></figcaption></figure>`).join('');

const exploded = ['legs', 'body', 'apron', 'neckerchief', 'arm-left-hold', 'bowl', 'steam', 'arm-right-ladle', 'ladle', 'head', 'hair', 'eyes-open', 'mouth-smile-open', 'hat']
  .map((id) => { const p = P[id]; const inner = id === 'arm-left-hold' ? p.back + p.front : p.svg; return `<div class="ex">${inline(inner, '', 'data-fit')}<small>${id}</small></div>`; }).join('');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HomeBite Mascot Parts</title>
<style>
:root{--aub:${C.aubergine};--tur:${C.turmeric};--cream:${C.cream};--ink:${C.ink};--card:#fff}
*{box-sizing:border-box}
body{margin:0;background:var(--cream);color:var(--ink);font:16px/1.5 "Nunito","Baloo 2",system-ui,sans-serif}
main{max-width:1180px;margin:0 auto;padding:32px 16px 80px}
h1{color:var(--aub);font-size:32px;margin:0 0 4px}
h2{color:var(--aub);margin:48px 0 8px;font-size:24px}
h3{margin:28px 0 10px;font-size:15px;text-transform:uppercase;letter-spacing:.08em;color:var(--aub)}
p.lead{margin:0 0 8px;max-width:70ch}
.hero{display:grid;grid-template-columns:minmax(260px,360px) 1fr;gap:24px;align-items:center;background:var(--card);border-radius:24px;padding:24px;box-shadow:0 2px 0 rgba(42,26,43,.08)}
.hero svg{width:100%;height:auto}
.sizes{display:flex;gap:20px;align-items:flex-end;flex-wrap:wrap;margin-top:12px}
.sizes div{text-align:center;font-size:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.tile{margin:0;background:var(--card);border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:6px}
.tile svg{width:100%;height:auto;aspect-ratio:auto}
.tile figcaption{font-size:12px;line-height:1.3;display:flex;flex-direction:column}
.tile figcaption b{font-family:ui-monospace,Consolas,monospace;font-size:12px;color:var(--aub)}
.state svg{background:var(--cream);border-radius:12px}
.exploded{display:flex;flex-wrap:wrap;gap:4px;background:var(--card);border-radius:20px;padding:16px}
.ex{width:76px;text-align:center}.ex svg{width:76px;height:114px;background:var(--cream);border-radius:8px}.ex small{font-size:10px;font-family:ui-monospace,Consolas,monospace}
table{border-collapse:collapse;width:100%;background:var(--card);border-radius:16px;overflow:hidden;font-size:14px}
th,td{text-align:left;padding:8px 12px;border-bottom:1px solid #F0E6D8}th{background:var(--aub);color:#fff}
code{font-family:ui-monospace,Consolas,monospace;font-size:13px}
.ctl{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.ctl button{font:inherit;font-weight:700;border:0;border-radius:999px;padding:10px 16px;background:var(--aub);color:#fff;cursor:pointer;min-height:44px}
.ctl button.alt{background:var(--tur);color:var(--ink)}
/* ---- animation demo (pivots = viewBox units) ---- */
.anim *{transform-box:view-box}
.anim .root{transform-origin:200px 566px;animation:bounce 2.4s ease-in-out infinite}
.anim #head{transform-origin:200px 310px;animation:tilt 4s ease-in-out infinite}
.anim #hat{transform-origin:200px 186px;animation:wobble 4s ease-in-out infinite .08s}
.anim #eyes{transform-origin:200px 242px;animation:blink 4.2s infinite}
.anim #arm-right{transform-origin:244px 346px;animation:stir 2.4s ease-in-out infinite}
.anim [id^=steam-]{animation:puff 2.4s ease-out infinite;opacity:0}
.anim #steam-2{animation-delay:.6s}.anim #steam-3{animation-delay:1.2s}
.anim.hop .root{animation:hop .7s ease-out}
@keyframes bounce{0%,100%{transform:translateY(0) scale(1,1)}45%{transform:translateY(-6px) scale(.99,1.01)}90%{transform:translateY(0) scale(1.02,.98)}}
@keyframes tilt{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}
@keyframes wobble{0%,100%{transform:rotate(1.5deg)}50%{transform:rotate(-2.5deg)}}
@keyframes blink{0%,94%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
@keyframes stir{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(6deg)}}
@keyframes puff{0%{opacity:0;transform:translateY(8px)}30%{opacity:.95}100%{opacity:0;transform:translateY(-16px)}}
@keyframes hop{0%{transform:scale(1.05,.95)}40%{transform:translateY(-22px) scale(.97,1.03)}100%{transform:none}}
@media (max-width:720px){.hero{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.anim *{animation:none!important}}
</style></head>
<body><main>
<h1>HomeBite mascot · layered parts</h1>
<p class="lead">The boy chef from the owner's reference image, redrawn as an original vector character in palette A. Every part is a separate SVG on one shared 400×600 canvas, so the app can stack the parts and animate each one in code (Step 5).</p>

<section class="hero">
  <div id="demo" class="anim">${inline(`<g class="root">${compose()}</g>`, '', 'role="img" aria-label="HomeBite chef mascot, animated"')}</div>
  <div>
    <h3 style="margin-top:0">Live code animation (CSS transforms only)</h3>
    <p>Idle bounce from the feet · head tilt from the neck · hat wobble · eye blink · ladle stir from the shoulder · steam puffs. These are the same pivots listed in <code>mascot-parts.json</code>.</p>
    <div class="ctl"><button onclick="hop()">Happy hop</button><button class="alt" onclick="toggle()">Pause / play</button></div>
    <h3>Small-size check</h3>
    <div class="sizes">${[40, 72, 120, 180].map((h) => `<div>${inline(compose(), '', `style="height:${h}px;width:auto"`)}<br>${h}px tall</div>`).join('')}</div>
  </div>
</section>

<h2>12 states</h2>
<p class="lead">Built only by swapping eyes, brows, mouth, arm pose, props and effects. Mapped to app moments from spec.md §2.2.</p>
<div class="grid">${stateTiles}</div>

<h2>Exploded view</h2>
<p class="lead">The default pose taken apart, back to front.</p>
<div class="exploded">${exploded}</div>

<h2>All parts</h2>
<p class="lead">Face and prop parts are shown over a faint ghost of the body so you can see where they sit.</p>
${partTiles}

<h2>Pivots</h2>
<table><tr><th>Group</th><th>Pivot (x, y)</th><th>Parent</th><th>Notes</th></tr>
${Object.entries(manifest.groups).map(([k, v]) => `<tr><td><code>${k}</code></td><td>${v.pivot.join(', ')}</td><td>${v.parent ?? '—'}</td><td>${v.note ?? ''}</td></tr>`).join('')}
</table>
</main>
<script>
// crop stand-alone part tiles to their own bounds so small parts are readable
document.querySelectorAll('svg[data-fit]').forEach(s=>{try{const b=s.getBBox(),p=14,w=b.width+2*p,h=b.height+2*p,cx=b.x+b.width/2,cy=b.y+b.height/2,side=Math.max(w,h/1.5);s.setAttribute('viewBox',[cx-side/2,cy-side*0.75,side,side*1.5].join(' '))}catch(e){}});
function hop(){const d=document.getElementById('demo');d.classList.remove('hop');void d.offsetWidth;d.classList.add('hop');setTimeout(()=>d.classList.remove('hop'),700)}
function toggle(){document.querySelectorAll('#demo *').forEach(e=>{e.style.animationPlayState=e.style.animationPlayState==='paused'?'running':'paused'})}
</script>
</body></html>
`;
write('preview.html', html);

// ---------- playground (interactive test page) ----------
const DATA = {
  parts: Object.fromEntries(Object.values(P).filter((p) => p.id !== 'arm-left-hold').map((p) => [p.id, p.svg])),
  holdBack: P['arm-left-hold'].back,
  holdFront: P['arm-left-hold'].front,
  steam: STEAM.map((d) => `<path d="${d}" fill="none" stroke="${C.steam}" stroke-width="5" stroke-linecap="round"/>`),
  pivots: Object.fromEntries(Object.entries(manifest.groups).map(([k, v]) => [k, v.pivot])),
  defaults: DEFAULT,
  order: Object.keys(STATES),
  states: STATES,
};
const tpl = readFileSync(join(ROOT, 'playground.template.html'), 'utf8');
const body = tpl.replace('/*__MASCOT_DATA__*/null', JSON.stringify(DATA).replace(/</g, '\\u003c'));
if (body === tpl) throw new Error('data placeholder not found in playground.template.html');
// Local file: full document. Artifact copy (--artifact <path>): body only, the host adds the skeleton.
write('playground.html', `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n${body}\n</body>\n</html>\n`);
const ai = process.argv.indexOf('--artifact');
if (ai > -1 && process.argv[ai + 1]) { mkdirSync(dirname(process.argv[ai + 1]), { recursive: true }); writeFileSync(process.argv[ai + 1], body); }

console.log(`Wrote ${Object.keys(P).length} parts, ${Object.keys(STATES).length} states, mascot.svg, mascot-parts.json, preview.html`);
