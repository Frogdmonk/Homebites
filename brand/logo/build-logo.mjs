// HomeBite logo — chef hat inside a rounded house (owner's choice, 28 Nov 2026; replaces CLAUDE.md F2).
// Run from c:\Projects\Homebites\brand:   node logo/build-logo.mjs [--artifact <path>]
// Writes to logo/:
//   mark.svg            house + hat, for light backgrounds (transparent)
//   mark-reversed.svg   for aubergine / dark backgrounds
//   icon.svg            square app-icon artwork (cream ground) — iOS/Android apply their own mask
//   lockup-light.svg    mark + wordmark + tagline on cream
//   lockup-dark.svg     same on aubergine
//   preview.html        sizes 24/40/72, lockups, Kutti, home screen, splash
// Wordmark and tagline are converted to outlines (no font needed to display them).

import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import opentype from 'opentype.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const C = { aub: '#4A2545', tur: '#F2A900', cream: '#FFF8EC', ink: '#2A1A2B', white: '#FFFFFF', fold: '#E7DDD2' };

const loadFont = (spec) => { const b = readFileSync(require.resolve(spec)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const BALOO = loadFont('@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff');
const NUNITO = loadFont('@fontsource/nunito/files/nunito-latin-800-normal.woff');
const f1 = (n) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------- text → outlines
function textPaths(font, text, size, { tracking = 0, dropIDot = false } = {}) {
  const glyphs = font.stringToGlyphs(text), scale = size / font.unitsPerEm;
  let x = 0; const out = []; let iDot = null;
  glyphs.forEach((g, i) => {
    let cmds = g.getPath(x, 0, size).commands;
    if (dropIDot && text[i] === 'i') {
      const contours = []; let cur = [];
      for (const c of cmds) { if (c.type === 'M' && cur.length) { contours.push(cur); cur = []; } cur.push(c); }
      if (cur.length) contours.push(cur);
      const box = (cs) => { const ys = cs.filter((c) => c.y !== undefined).map((c) => c.y), xs = cs.filter((c) => c.x !== undefined).map((c) => c.x); return { minY: Math.min(...ys), maxY: Math.max(...ys), minX: Math.min(...xs), maxX: Math.max(...xs) }; };
      const boxes = contours.map(box);
      const di = boxes.reduce((best, b, k) => (b.maxY < boxes[best].maxY ? k : best), 0), b = boxes[di];
      iDot = { cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, r: (b.maxX - b.minX) / 2 };
      cmds = contours.filter((_, k) => k !== di).flat();
    }
    const p = new opentype.Path(); p.commands = cmds;
    out.push({ ch: text[i], d: p.toPathData(2) });
    x += g.advanceWidth * scale + tracking;
    if (i < glyphs.length - 1) x += font.getKerningValue(g, glyphs[i + 1]) * scale;
  });
  return { glyphs: out, width: x - tracking, iDot };
}
function heartD(cx, cy, s) {
  const oy = cy + 0.125 * s, p = (x, y) => `${f1(cx + x * s)},${f1(oy + y * s)}`;
  return `M${p(0, .35)} C${p(-.55, -.05)} ${p(-.55, -.55)} ${p(-.25, -.6)} C${p(-.1, -.62)} ${p(0, -.5)} ${p(0, -.4)} C${p(0, -.5)} ${p(.1, -.62)} ${p(.25, -.6)} C${p(.55, -.55)} ${p(.55, -.05)} ${p(0, .35)} Z`;
}

// ---------------------------------------------------------------- the mark (100 × 100 box)
// House: a pentagon with very round corners (fill + same-colour round-join stroke = soft corners).
const HOUSE_PTS = '50,17 17,43 17,84 83,84 83,43';
const HOUSE_R = 15; // corner softness (half the stroke)
// Hat: three puffs merged into one cloud, a clear gap, then the band with a turmeric stripe.
// Classic toque: five puffs on top, a pleated crown, a small gap, then the band with a turmeric stripe.
const PUFFS = [[32.5, 48, 10.5], [40.5, 40.5, 11.5], [50, 36.5, 13.5], [59.5, 40.5, 11.5], [67.5, 48, 10.5]];
function mark({ house, hat, stripe, fold }) {
  const crown = PUFFS.map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join('') + `<rect x="27" y="45" width="46" height="16" rx="3.5"/>`;
  const pleats = 'M37.5,60 Q35.8,53 37.6,46.5 M50,60 Q49.2,52 50.4,45 M62.5,60 Q64.2,53 62.4,46.5'; // vertical pleats
  const creases = 'M43.6,31.6 Q45.6,35 45,38.8 M56.4,31.6 Q54.4,35 55,38.8'; // where the top puffs meet
  return `<polygon points="${HOUSE_PTS}" fill="${house}" stroke="${house}" stroke-width="${HOUSE_R * 2}" stroke-linejoin="round"/>` +
    `<g transform="translate(50 56) scale(1.24) translate(-50 -56)">` + // hat fills the house like the reference
    `<g fill="${hat}">${crown}</g>` +
    `<path d="${pleats} ${creases}" fill="none" stroke="${fold}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<rect x="27" y="63" width="46" height="16" rx="5" fill="${hat}"/>` +
    `<rect x="27" y="68.6" width="46" height="4.8" fill="${stripe}"/></g>`;
}
const LIGHT = { house: C.aub, hat: C.white, stripe: C.tur, fold: '#DCCFC1' };
const REVERSED = { house: C.cream, hat: C.aub, stripe: C.tur, fold: '#7A4C74' };
const BOX = { x: 1, y: 1, w: 98, h: 98 }; // house incl. rounded stroke ≈ 2..98

function icon() {
  // square artwork, cream ground, house at ~78 % so it survives the iOS squircle / Android circle masks
  const s = 0.78, t = 50 - 50 * s;
  return `<rect width="100" height="100" fill="${C.cream}"/><g transform="translate(${t} ${t + 1}) scale(${s})">${mark(LIGHT)}</g>`;
}

// ---------------------------------------------------------------- wordmark + lockup
function wordmark(theme) {
  const dark = theme === 'dark';
  const main = dark ? C.cream : C.aub;
  const bite = dark ? C.tur : C.aub; // F1: turmeric text only on aubergine, never on cream
  const t = textPaths(BALOO, 'HomeBite', 64, { dropIDot: true });
  let svg = t.glyphs.map((g, i) => `<path d="${g.d}" fill="${i < 4 ? main : bite}"/>`).join('');
  const { cx, cy, r } = t.iDot;
  svg += `<path d="${heartD(cx, cy - 1.5, r * 3.2)}" fill="${C.tur}"/>`; // the heart over the i, from the reference
  return { svg, width: t.width };
}
function tagline(theme, width) {
  const col = theme === 'dark' ? '#E9D9E6' : C.aub;
  const t = textPaths(NUNITO, 'HOMEMADE MEALS', 15, { tracking: 4 });
  const x0 = (width - t.width) / 2, gap = 12, y = -5;
  const rule = (x1, x2) => `<path d="M${f1(x1)},${y} L${f1(x2)},${y}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
  return rule(Math.max(0, x0 - gap - 30), x0 - gap) +
    `<g transform="translate(${f1(x0)} 0)">${t.glyphs.map((g) => `<path d="${g.d}" fill="${col}"/>`).join('')}</g>` +
    rule(x0 + t.width + gap, Math.min(width, x0 + t.width + gap + 30));
}
function lockup(theme) {
  const m = theme === 'dark' ? REVERSED : LIGHT;
  const mh = 100, s = mh / BOX.h, wm = wordmark(theme), gapX = 20;
  const W = Math.ceil(BOX.w * s + gapX + wm.width + 6), H = 112, wmX = BOX.w * s + gapX;
  return {
    W, H,
    svg: `<g transform="translate(${f1(-BOX.x * s)} ${f1(6 - BOX.y * s)}) scale(${s.toFixed(4)})">${mark(m)}</g>` +
      `<g transform="translate(${f1(wmX)} 66)">${wm.svg}</g>` +
      `<g transform="translate(${f1(wmX)} 97)">${tagline(theme, wm.width)}</g>`,
  };
}

// ---------------------------------------------------------------- files
const doc = (vb, inner, title, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><title>${title}</title>${bg ? `<rect x="-50%" y="-50%" width="200%" height="200%" fill="${bg}"/>` : ''}${inner}</svg>\n`;
const write = (rel, s) => { const p = join(ROOT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s); };
for (const old of ['v1', 'v2', 'v3']) rmSync(join(ROOT, old), { recursive: true, force: true }); // earlier tiffin drafts

const L = lockup('light'), D = lockup('dark');
const vbMark = `${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`;
write('mark.svg', doc(vbMark, mark(LIGHT), 'HomeBite mark (light backgrounds)'));
write('mark-reversed.svg', doc(vbMark, mark(REVERSED), 'HomeBite mark (dark backgrounds)'));
write('icon.svg', doc('0 0 100 100', icon(), 'HomeBite app icon artwork'));
write('lockup-light.svg', doc(`0 0 ${L.W} ${L.H}`, L.svg, 'HomeBite logo (light)'));
write('lockup-dark.svg', doc(`0 0 ${D.W} ${D.H}`, D.svg, 'HomeBite logo (dark)', C.aub));

// ---------------------------------------------------------------- preview page
const kutti = (state) => readFileSync(join(ROOT, '..', 'mascot', 'states', `${state}.svg`), 'utf8').replace(/^[\s\S]*?<title>[^<]*<\/title>/, '').replace(/<\/svg>\s*$/, '').replace(/ id="[^"]*"/g, '');
const ic = (px, r = 22.5) => `<svg class="ic" viewBox="0 0 100 100" width="${px}" height="${px}" style="border-radius:${r}%" aria-hidden="true">${icon()}</svg>`;
const mk = (px, m = LIGHT) => `<svg viewBox="${vbMark}" width="${px}" height="${px}" aria-hidden="true">${mark(m)}</svg>`;

const page = `<title>HomeBite Logo</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&family=Nunito:wght@500;700;800&display=swap">
<style>
/* Layout: logo hero (lockup + Kutti) on top, then a 3-up row of proofs: real sizes, app icon in context, splash */
:root{--bg:#FFF8EC;--surface:#FFFFFF;--fg:#2A1A2B;--muted:#6A5568;--line:#EADBC6;--cream:#FFF8EC;--aub:#4A2545;--tur:#F2A900;--wall:#E9DCEA;--wall-ink:#2A1A2B;
  --font-display:"Baloo 2","Arial Rounded MT Bold",system-ui,sans-serif;--font-body:"Nunito",system-ui,-apple-system,"Segoe UI",sans-serif}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#1B121C;--surface:#271B29;--fg:#F8EEF4;--muted:#C9B6C7;--line:#40303F;--wall:#3A2A3C;--wall-ink:#F8EEF4;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#1B121C;--surface:#271B29;--fg:#F8EEF4;--muted:#C9B6C7;--line:#40303F;--wall:#3A2A3C;--wall-ink:#F8EEF4;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 var(--font-body)}
.wrap{max-width:1180px;margin:0 auto;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:28px 56px;display:flex;flex-direction:column;gap:18px}
.eyebrow{font:800 13px/1 var(--font-body);letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}
h1{font:800 clamp(30px,5vw,44px)/1.05 var(--font-display);margin:6px 0 4px}
.lead{margin:0;color:var(--muted);max-width:66ch}
h2{font:800 13px/1 var(--font-body);letter-spacing:.09em;text-transform:uppercase;color:var(--muted);margin:0 0 12px}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 150px;gap:14px;align-items:stretch}
@media (max-width:900px){.hero{grid-template-columns:1fr}}
.lock{border-radius:22px;padding:26px 24px;display:grid;place-items:center;min-width:0}
.lock svg{width:100%;height:auto;max-width:440px}
.lock.light{background:var(--cream);border:1px solid #EADBC6}.lock.dark{background:var(--aub)}
.kutti{background:var(--cream);border:1px solid #EADBC6;border-radius:22px;display:grid;place-items:center;padding:10px}
.kutti svg{width:110px;height:auto}
.row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
@media (max-width:900px){.row{grid-template-columns:1fr}}
.card{background:var(--surface);border:1px solid var(--line);border-radius:22px;padding:18px;min-width:0}
.sizes{display:flex;align-items:flex-end;gap:24px;flex-wrap:wrap}
.sizes figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:8px}
.sizes figcaption{font:700 12px/1 var(--font-body);color:var(--muted);font-variant-numeric:tabular-nums}
.ic{display:block;box-shadow:0 2px 6px rgba(42,26,43,.18)}
.marks{display:flex;gap:16px;margin-top:16px}
.marks div{flex:1;border-radius:14px;display:grid;place-items:center;padding:14px}
.home{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;background:var(--wall);border-radius:16px;padding:16px 10px}
.app{display:flex;flex-direction:column;align-items:center;gap:5px;font-size:11px;font-weight:700;color:var(--wall-ink)}
.app i{width:54px;height:54px;border-radius:13px;background:color-mix(in srgb,var(--wall-ink) 18%,transparent)}
.app.round i,.app.round svg{border-radius:50%}
.splash{background:var(--cream);border:1px solid #EADBC6;border-radius:26px;aspect-ratio:9/16;max-height:340px;margin:0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:18px}
.splash p{margin:0;font:800 15px/1.2 var(--font-display);color:#4A2545;text-align:center}
.note{margin:12px 0 0;font-size:13px;color:var(--muted)}
</style>
<main class="wrap">
  <div><span class="eyebrow">HomeBite · Step 2 · chosen logo</span><h1>The HomeBite logo</h1>
  <p class="lead">Your chef hat inside a rounded house, redrawn as clean vector art in palette A. The heart over the "i" comes from your reference. "Bite" is turmeric only on aubergine, because turmeric text on cream is too faint to read.</p></div>
  <section class="hero" aria-label="Logo">
    <div class="lock light"><svg viewBox="0 0 ${L.W} ${L.H}" role="img" aria-label="HomeBite logo on cream">${L.svg}</svg></div>
    <div class="lock dark"><svg viewBox="0 0 ${D.W} ${D.H}" role="img" aria-label="HomeBite logo on aubergine">${D.svg}</svg></div>
    <div class="kutti"><svg viewBox="40 40 330 540" role="img" aria-label="Kutti waving">${kutti('welcome')}</svg></div>
  </section>
  <section class="row">
    <div class="card"><h2>App icon at real sizes</h2>
      <div class="sizes"><figure>${ic(72)}<figcaption>72 px</figcaption></figure><figure>${ic(40)}<figcaption>40 px</figcaption></figure><figure>${ic(24)}<figcaption>24 px</figcaption></figure></div>
      <div class="marks"><div style="background:#FFF8EC;border:1px solid #EADBC6">${mk(56)}</div><div style="background:#4A2545">${mk(56, REVERSED)}</div><div style="background:#F2A900">${mk(56)}</div></div>
      <p class="note">The mark on its own works on cream, aubergine (reversed) and turmeric.</p></div>
    <div class="card"><h2>On a phone</h2>
      <div class="home"><div class="app"><i></i><span>Phone</span></div><div class="app"><i></i><span>Photos</span></div><div class="app">${ic(54, 24)}<span>HomeBite</span></div><div class="app"><i></i><span>Maps</span></div>
      <div class="app round"><i></i><span>Chat</span></div><div class="app round"><i></i><span>Camera</span></div><div class="app round">${ic(54, 50)}<span>HomeBite</span></div><div class="app round"><i></i><span>Clock</span></div></div>
      <p class="note">Top row: iPhone-style rounded square. Bottom row: Android round mask. The house stays whole in both.</p></div>
    <div class="card"><h2>Splash screen</h2>
      <div class="splash">${mk(96)}<p>Your Daily Dose of<br>Homemade Happiness</p></div></div>
  </section>
</main>
`;
write('preview.html', `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>\n${page}</body></html>\n`);
const ai = process.argv.indexOf('--artifact');
if (ai > -1 && process.argv[ai + 1]) { mkdirSync(dirname(process.argv[ai + 1]), { recursive: true }); writeFileSync(process.argv[ai + 1], page); }
console.log('Wrote mark.svg, mark-reversed.svg, icon.svg, lockup-light.svg, lockup-dark.svg, preview.html');
