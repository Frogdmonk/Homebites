// Placeholder food art for mock-ups: top-down steel thali on a wooden table with a turmeric napkin.
// Real owner photos replace these in the app (menu photos are uploaded per dish).
// dishArt(kind) → inner SVG markup for viewBox "0 0 320 200".

const P = {
  table: '#E7CFAB', grain: '#DDBF95', steel: '#CDD3D9', steelIn: '#E6EAEE', steelDk: '#A9B1B9', rim: '#F7F9FB',
  napkin: '#F2A900', napkinLine: '#4A2545',
  rice: '#FBF8F1', riceLine: '#E8E0D1', sambar: '#D4823A', sambarDk: '#AE5F25', sambarLt: '#EDB070',
  potato: '#E6AA4C', potatoDk: '#B97429', chilli: '#B8321F', curd: '#FCFAF5', curdLine: '#EDE5D8',
  gravy: '#9E3F1C', gravyLt: '#C9642E', chicken: '#C98046', chickenDk: '#9C5A2A', eggW: '#FFFDF8', yolk: '#F3B21B',
  lemon: '#F6D35B', onion: '#E9B7C5',
};

const table = () =>
  `<rect width="320" height="200" fill="${P.table}"/>` +
  [24, 61, 103, 139, 178].map((y, i) => `<path d="M0,${y} C80,${y + (i % 2 ? 6 : -5)} 210,${y + (i % 2 ? -4 : 6)} 320,${y}" fill="none" stroke="${P.grain}" stroke-width="2"/>`).join('') +
  // napkin corner (turmeric with aubergine stripes)
  `<path d="M0,128 L74,200 L0,200 Z" fill="${P.napkin}"/>` +
  `<path d="M0,146 L55,200 M0,164 L37,200" stroke="${P.napkinLine}" stroke-width="3" opacity=".55"/>`;

const plate = (cx, cy, r) =>
  `<circle cx="${cx + 4}" cy="${cy + 6}" r="${r}" fill="#000" opacity=".10"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.steel}"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${r - 10}" fill="${P.steelIn}"/>` +
  `<path d="M${cx - r * 0.72},${cy - r * 0.58} A${r - 4},${r - 4} 0 0 1 ${cx + r * 0.2},${cy - r * 0.94}" fill="none" stroke="${P.rim}" stroke-width="4" stroke-linecap="round" opacity=".8"/>`;

const katori = (cx, cy, r, inner) =>
  `<circle cx="${cx + 3}" cy="${cy + 4}" r="${r}" fill="#000" opacity=".10"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.steelDk}"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${r - 4}" fill="${P.steel}"/>` +
  inner +
  `<path d="M${cx - r * 0.7},${cy - r * 0.55} A${r - 2},${r - 2} 0 0 1 ${cx + r * 0.1},${cy - r * 0.95}" fill="none" stroke="${P.rim}" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>`;

const rnd = (seed) => () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

function riceMound(cx, cy, rx, ry, base, line, seed, dots = []) {
  const r = rnd(seed);
  let s = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${base}"/>`;
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()), x = cx + Math.cos(a) * d * rx * 0.88, y = cy + Math.sin(a) * d * ry * 0.85, ang = r() * 180;
    s += `<rect x="${(x - 3).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="6" height="2" rx="1" fill="${line}" transform="rotate(${ang.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  for (const [col, n, sz] of dots) for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.8;
    s += `<circle cx="${(cx + Math.cos(a) * d * rx).toFixed(1)}" cy="${(cy + Math.sin(a) * d * ry).toFixed(1)}" r="${(sz * (0.7 + r() * 0.6)).toFixed(1)}" fill="${col}"/>`;
  }
  return s;
}

function cubes(cx, cy, rad, seed) {
  const r = rnd(seed); let s = '';
  for (let i = 0; i < 13; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad * 0.72, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, sz = 8 + r() * 4;
    s += `<rect x="${(x - sz / 2).toFixed(1)}" y="${(y - sz / 2).toFixed(1)}" width="${sz.toFixed(1)}" height="${sz.toFixed(1)}" rx="2.5" fill="${P.potato}" stroke="${P.potatoDk}" stroke-width="1.6" transform="rotate(${(r() * 90).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  for (let i = 0; i < 7; i++) { const a = r() * Math.PI * 2, d = r() * rad * 0.7; s += `<circle cx="${(cx + Math.cos(a) * d).toFixed(1)}" cy="${(cy + Math.sin(a) * d).toFixed(1)}" r="1.6" fill="${P.chilli}"/>`; }
  return s;
}

function curry(cx, cy, rad, seed) {
  const r = rnd(seed);
  let s = `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${P.gravy}"/>` +
    `<path d="M${cx - rad * 0.6},${cy - rad * 0.2} q${rad * 0.5},-${rad * 0.35} ${rad},-${rad * 0.1}" fill="none" stroke="${P.gravyLt}" stroke-width="3" stroke-linecap="round" opacity=".8"/>`;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r(), d = rad * (0.25 + r() * 0.35), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(8 + r() * 3).toFixed(1)}" ry="${(6 + r() * 2).toFixed(1)}" fill="${P.chicken}" stroke="${P.chickenDk}" stroke-width="1.6" transform="rotate(${(r() * 180).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  for (let i = 0; i < 6; i++) { const a = r() * Math.PI * 2, d = r() * rad * 0.8; s += `<circle cx="${(cx + Math.cos(a) * d).toFixed(1)}" cy="${(cy + Math.sin(a) * d).toFixed(1)}" r="1.8" fill="${P.gravyLt}" opacity=".9"/>`; }
  return s;
}

const egg = (cx, cy, rot) =>
  `<g transform="rotate(${rot} ${cx} ${cy})"><ellipse cx="${cx}" cy="${cy}" rx="15" ry="11" fill="${P.eggW}" stroke="#E7DFD0" stroke-width="1.5"/>` +
  `<circle cx="${cx + 1}" cy="${cy}" r="6.5" fill="${P.yolk}"/><circle cx="${cx - 1}" cy="${cy - 2}" r="2" fill="#FFE08A"/></g>`;

const curdBowl = (cx, cy, rad) =>
  `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${P.curd}"/>` +
  `<path d="M${cx - rad * 0.55},${cy + 2} q${rad * 0.3},-${rad * 0.45} ${rad * 0.6},0 t${rad * 0.5},0" fill="none" stroke="${P.curdLine}" stroke-width="2.5" stroke-linecap="round"/>`;

export function dishArt(kind) {
  if (kind === 'veg') {
    return table() + plate(178, 104, 98) +
      riceMound(150, 112, 56, 46, P.sambar, P.sambarLt, 7, [[P.sambarDk, 16, 2.6], ['#7A3E12', 6, 1.8]]) +
      katori(238, 68, 31, cubes(238, 68, 25, 11)) +
      katori(240, 144, 29, curdBowl(240, 144, 23)) +
      `<path d="M112,88 q14,-8 28,-2" fill="none" stroke="#FFE3A6" stroke-width="3" stroke-linecap="round" opacity=".8"/>`;
  }
  if (kind === 'nv') {
    return table() + plate(178, 104, 98) +
      riceMound(140, 116, 52, 44, P.rice, P.riceLine, 3) +
      katori(234, 76, 37, curry(234, 76, 31, 5)) +
      egg(222, 150, -18) + egg(252, 146, 22) +
      `<path d="M118,152 q10,6 22,4" fill="none" stroke="${P.onion}" stroke-width="5" stroke-linecap="round"/>` +
      `<circle cx="104" cy="88" r="7" fill="${P.lemon}" stroke="#E2B53A" stroke-width="1.5"/>`;
  }
  // generic small thali for week strip / thumbnails
  return table() + plate(178, 104, 98) + riceMound(150, 110, 54, 44, P.rice, P.riceLine, 9) + katori(238, 92, 34, curdBowl(238, 92, 28));
}

export const dishSvg = (kind, cls = '', label = '') =>
  `<svg class="${cls}" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${dishArt(kind)}</svg>`;
