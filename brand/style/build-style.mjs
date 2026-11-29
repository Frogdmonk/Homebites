// HomeBite style guide preview — components + sample "Choose tomorrow's meal" screen.
// Run from c:\Projects\Homebites\brand:  node style/build-style.mjs [--artifact <path>]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dishSvg } from './dishes.mjs';
const ROOT = dirname(fileURLToPath(import.meta.url));
const svgInner = (p) => readFileSync(p, 'utf8').replace(/^[\s\S]*?<title>[^<]*<\/title>/, '').replace(/<\/svg>\s*$/, '').replace(/ id="[^"]*"/g, '');
const kutti = (s, vb = '40 40 330 540') => `<svg viewBox="${vb}" aria-hidden="true">${svgInner(join(ROOT, '..', 'mascot', 'states', `${s}.svg`))}</svg>`;
const markSvg = svgInner(join(ROOT, '..', 'logo', 'mark.svg'));
const kuttiHead = (s) => kutti(s, '108 104 184 200'); // face + hat band, for round avatars
const logoMark = (px) => `<svg viewBox="1 1 98 98" width="${px}" height="${px}" aria-hidden="true">${markSvg}</svg>`;

// --- small icon set (rounded line icons, 24 grid, 2px stroke) ---
const I = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  home: '<path d="M4 11l8-6.5 8 6.5v8.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3.5v4M15 3.5v4"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M16 12.5h4.5M7 6l8-2.5"/>',
  inbox: '<path d="M4 13l2.5-7.5h11L20 13v5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z"/><path d="M4 13h4.5l1.5 2.5h4l1.5-2.5H20"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  skip: '<path d="M6 6l12 12M18 6L6 18"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M4 13h16M12 9c-2-4-6-3-5-1s5 1 5 1 4 1 5-1-3-3-5 1"/>',
  rupee: '<path d="M7 5h10M7 9h10M7 5c6 0 6 8 0 8l7 6"/>',
  menu: '<path d="M5 18h14M6 14a6 6 0 0 1 12 0zM12 6v2"/>',
  star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.6 3-5.3 3.8-9.8 2.8 1.8 4.4 4 4.9 6.6.9-.8 1.4-1.9 1.5-3.3 1.9 1.9 2.8 4.2 2.8 6.6 0 3.6-2.6 6.1-6.5 6.1z"/>',
  chili: '<path d="M6 18.5c5.5 0 10-4.5 11-10.5"/><path d="M17 8c.3-1.8 1.4-3 3-3.5"/><path d="M6 18.5c-1.4 0-2.2.6-2.2 1.4 4.2.2 11.5-2.4 14.2-11.9"/>',
  bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z"/><path d="M8.5 7.5c0-1.4 1-1.8 1-3.2M13 7.5c0-1.4 1-1.8 1-3.2"/>',
  truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  chev: '<path d="M7 10l5 5 5-5"/>',
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const mark = (t) => `<span class="fm ${t}" aria-hidden="true"></span>`;

// --- food card: photo, food mark, freshness, details, price line, choose button ---
const foodCard = ({ k, kind, type, dish, sides, facts, worth, sel = false, no = false, cls = '', love = '' }) => {
  const tag = no ? 'div' : 'button';
  const typeHtml = `<span class="type ${kind}">${mark(kind)}${type}</span>`;
  const factsHtml = facts.map(([icon, t]) => `<span class="fact">${ic(icon)}${t}</span>`).join('');
  const price = no
    ? `<span class="lockline">${ic('lock')}Non-veg used up this week</span>`
    : `<span><b class="dsp" style="font:600 23px/1 var(--display);color:var(--aub)">₹${worth}</b><small>Delivery free · pay by UPI</small></span><span class="pick-btn">${sel ? `${ic('check')}Selected` : `Order · ₹${worth}`}</span>`;
  return `<${tag} class="food ${cls}${sel ? ' sel' : ''}${no ? ' no' : ''}" ${k ? `data-k="${k}"` : ''} ${no ? 'aria-disabled="true"' : `aria-pressed="${sel}"`}>
    <span class="ph">${dishSvg(kind, '', `${dish}: photo`)}<span class="badge">${typeHtml}</span>${no ? '' : love ? `<span class="love">♥ ${love}</span>` : '<span class="fresh">Fresh today</span>'}
      <span class="over"><h3>${dish}</h3><span class="sides">${sides}</span></span><span class="tick">${ic('check')}</span></span>
    <span class="bd"><span class="facts">${factsHtml}</span><span class="pr">${price}</span></span>
  </${tag}>`;
};
const VEG_CARD = { kind: 'veg', type: 'Veg', dish: 'Sambar Rice Meal', sides: 'Sambar rice • Potato fry • Curd', facts: [['flame', '≈ 480 kcal'], ['chili', 'Mild'], ['bowl', 'Full meal']], worth: 89 };
const NV_CARD = { kind: 'nv', type: 'Non-veg · Chicken', dish: 'Chicken Curry Meal', sides: 'Steamed rice • Home-style chicken curry • Boiled egg', facts: [['flame', '≈ 620 kcal'], ['chili', 'Medium'], ['star', 'Your default']], worth: 119 };

// --- contrast swatches ---
const SW = [
  ['aubergine', '#4A2545', '#FFFFFF', 'White 12.79:1'], ['aubergine-700', '#36182F', '#FFFFFF', 'White 15.81:1'], ['aubergine-100', '#F3E9F1', '#4A2545', 'Aubergine 10.80:1'],
  ['turmeric', '#F2A900', '#2A1A2B', 'Ink 8.16:1'], ['turmeric-100', '#FDF0CC', '#2A1A2B', 'Ink 14.45:1'], ['cream', '#FFF8EC', '#2A1A2B', 'Ink 15.53:1'],
  ['surface', '#FFFFFF', '#2A1A2B', 'Ink 16.39:1'], ['surface-2', '#FBEFDC', '#6A5568', 'Muted 5.94:1'], ['ink', '#2A1A2B', '#FFF8EC', 'Cream 15.53:1'],
  ['ink-muted', '#6A5568', '#FFFFFF', 'White 6.75:1'], ['success', '#1D6E45', '#FFFFFF', 'White 6.23:1'], ['warning', '#7A4A00', '#FDF0CC', 'on tint 6.60:1'],
  ['danger', '#A8231B', '#FFFFFF', 'White 7.19:1'], ['veg-mark', '#1A8F3C', '#FFFFFF', 'graphic 4.17:1'], ['nonveg-mark', '#7A3E12', '#FFFFFF', 'graphic 8.32:1'],
];
const swatches = SW.map(([n, bg, fg, c]) => `<div class="sw" style="background:${bg};color:${fg}"><b>${n}</b><span>${bg}</span><small>${c}</small></div>`).join('');

const page = `<title>HomeBite Style Guide</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,500..800,100,0;1,9..144,500..800,100,0&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Baloo+2:wght@600;700;800&family=Baloo+Thambi+2:wght@600;700&family=Anek+Tamil:wght@500;600&display=swap">
<style>
/* Layout: component sheet on the left, sticky 360dp phone with the sample screen on the right; stacks on phones */
:root{
  --aub:#4A2545;--aub-700:#36182F;--aub-100:#F3E9F1;--tur:#F2A900;--tur-100:#FDF0CC;--cream:#FFF8EC;--surface:#FFFFFF;--surface-2:#FBEFDC;
  --ink:#2A1A2B;--muted:#6A5568;--line:#EADBC6;--dis-bg:#EFE6EC;--dis:#8C7A8A;
  --ok:#1D6E45;--ok-100:#E1F3E8;--warn:#7A4A00;--warn-100:#FDF0CC;--bad:#A8231B;--bad-100:#FBE6E3;--veg:#1A8F3C;--veg-t:#156B2F;--nv:#7A3E12;
  --page:#F4EADB;--page-fg:#2A1A2B;--page-muted:#6A5568;--page-card:#FFF8EC;--page-line:#E6D6BF;--bezel:#1C121D;
  /* three voices: Fraunces (soft serif) = food & big moments · Plus Jakarta Sans = all UI · Baloo 2 = Kutti speaking + logo */
  --display:"Fraunces","Anek Tamil",Georgia,serif;--body:"Plus Jakarta Sans","Anek Tamil",system-ui,-apple-system,"Segoe UI",sans-serif;--kutti:"Baloo 2","Baloo Thambi 2","Arial Rounded MT Bold",system-ui,sans-serif;
  --e1:0 1px 2px rgba(74,37,69,.08);--e2:0 4px 12px rgba(74,37,69,.12);--e3:0 12px 28px rgba(74,37,69,.18);
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--page:#1B121C;--page-fg:#F8EEF4;--page-muted:#C9B6C7;--page-card:#271B29;--page-line:#40303F;--bezel:#46344A;color-scheme:dark}}
:root[data-theme="dark"]{--page:#1B121C;--page-fg:#F8EEF4;--page-muted:#C9B6C7;--page-card:#271B29;--page-line:#40303F;--bezel:#46344A;color-scheme:dark}
*{box-sizing:border-box}
h1,h2,h3,.dsp{font-variation-settings:"SOFT" 100,"WONK" 0;letter-spacing:-.01em}
body{margin:0;background:var(--page);color:var(--page-fg);font:16px/1.5 var(--body)}
.wrap{max-width:1240px;margin:0 auto;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:28px 64px}
.top h1{font:800 clamp(30px,5vw,44px)/1.05 var(--display);margin:6px 0 4px}
.eyebrow{font:800 13px/1 var(--body);letter-spacing:.09em;text-transform:uppercase;color:var(--page-muted)}
.top p{margin:0 0 20px;color:var(--page-muted);max-width:68ch}
.layout{display:grid;grid-template-columns:minmax(0,1fr) 392px;gap:24px;align-items:start}
@media (max-width:1000px){.layout{grid-template-columns:1fr}}
.sheet{display:flex;flex-direction:column;gap:16px;min-width:0}
.blk{background:var(--page-card);border:1px solid var(--page-line);border-radius:22px;padding:18px;min-width:0}
.blk h2{font:800 13px/1 var(--body);letter-spacing:.09em;text-transform:uppercase;color:var(--page-muted);margin:0 0 14px}
.on-app{background:var(--cream);color:var(--ink);border-radius:16px;padding:16px}
.sws{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px}
.sw{border-radius:14px;padding:12px;min-height:84px;display:flex;flex-direction:column;gap:2px;border:1px solid rgba(42,26,43,.08)}
.sw b{font:800 14px/1.2 var(--body)}.sw span{font:600 12px/1.2 ui-monospace,Consolas,monospace}.sw small{font:700 12px/1.2 var(--body);margin-top:auto}
.types{display:flex;flex-direction:column;gap:6px}
.types div{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}
.types code{font:600 12px/1 ui-monospace,Consolas,monospace;color:var(--muted);width:120px;flex:none}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.col{display:flex;flex-direction:column;gap:10px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px}
.lbl{font:700 12px/1 var(--body);color:var(--muted);margin:2px 0 -2px}

/* ---- app components (these mirror the RN components) ---- */
.i{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.btn{font:700 16px/1 var(--body);border:0;border-radius:16px;min-height:52px;padding:0 20px;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;white-space:nowrap}
.btn.primary{background:var(--aub);color:#fff}.btn.primary.pressed{background:var(--aub-700);transform:scale(.98)}
.btn.accent{background:var(--tur);color:var(--ink)}
.btn.secondary{background:#fff;color:var(--aub);box-shadow:inset 0 0 0 2px var(--aub)}
.btn.text{background:transparent;color:var(--aub);min-height:48px;padding:0 8px}
.btn.danger{background:var(--bad);color:#fff}
.btn[disabled]{background:var(--dis-bg);color:var(--dis);cursor:not-allowed;box-shadow:none}
.spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(255,255,255,.35);border-top-color:#fff;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.fm{width:16px;height:16px;border:2px solid;border-radius:3px;display:inline-grid;place-items:center;flex:none;background:#fff}
.fm.veg{border-color:var(--veg)}.fm.veg::after{content:"";width:7px;height:7px;border-radius:50%;background:var(--veg)}
.fm.nv{border-color:var(--nv)}.fm.nv::after{content:"";width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-bottom:7px solid var(--nv)}
.type{display:inline-flex;align-items:center;gap:6px;font:800 12px/1 var(--body);letter-spacing:.06em;text-transform:uppercase}
.type.veg{color:var(--veg-t)}.type.nv{color:var(--nv)}
.meal{position:relative;display:block;width:100%;text-align:left;background:#fff;border:1px solid var(--line);border-radius:20px;padding:16px;box-shadow:var(--e1);font:inherit;color:var(--ink);cursor:pointer;transition:box-shadow .15s ease,transform .1s ease}
.meal:active{transform:scale(.99)}
.meal .r1{display:flex;align-items:center;justify-content:space-between;gap:8px}
.meal h3{font:700 20px/1.25 var(--display);margin:8px 0 2px;color:var(--ink)}
.meal p{margin:0;font:600 14px/1.4 var(--body);color:var(--muted)}
.tag{font:700 12px/1 var(--body);padding:6px 9px;border-radius:999px;background:var(--surface-2);color:var(--muted)}
.meal.sel{border:2.5px solid var(--aub);padding:14.5px;box-shadow:var(--e2)}
.meal .tick{position:absolute;top:-10px;right:-8px;width:28px;height:28px;border-radius:50%;background:var(--tur);color:var(--ink);display:none;place-items:center;box-shadow:0 0 0 3px var(--cream)}
.meal.sel .tick{display:grid}
.meal.no{background:var(--surface-2);box-shadow:none;cursor:not-allowed}
.meal .why{display:flex;align-items:center;gap:6px;margin-top:8px;font:700 14px/1.3 var(--body);color:var(--muted)}
.skip{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:#fff;border:1.5px dashed var(--line);border-radius:16px;padding:12px 14px;min-height:56px;font:inherit;color:var(--ink);cursor:pointer}
.skip b{font:700 16px/1.2 var(--body);display:block}.skip span{font:600 13px/1.3 var(--body);color:var(--muted)}
.skip.sel{border:2.5px solid var(--aub);background:var(--aub-100)}
.skip .ico{width:36px;height:36px;border-radius:50%;background:var(--surface-2);display:grid;place-items:center;color:var(--muted);flex:none}
.cd{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:8px 14px;font:700 14px/1.2 var(--body)}
.cd.calm{background:var(--aub-100);color:var(--aub)}.cd.soon{background:var(--tur);color:var(--ink)}.cd.urgent{background:var(--bad-100);color:var(--bad)}
.cd.closed{background:var(--ok-100);color:var(--ok)}.cd.kc{background:var(--surface-2);color:var(--muted)}
.dot{width:8px;height:8px;border-radius:50%;background:currentColor;animation:pulse 1.2s ease-in-out infinite}
@keyframes pulse{50%{opacity:.3}}
.meter{display:flex;align-items:center;justify-content:space-between;gap:12px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px 14px}
.meter b{font:700 14px/1.3 var(--body);display:block}.meter span{font:600 13px/1.3 var(--body);color:var(--muted)}
.segs{display:flex;gap:5px}.segs i{width:22px;height:10px;border-radius:5px;background:var(--aub)}.segs i.used{background:transparent;box-shadow:inset 0 0 0 2px var(--aub);opacity:.55}
.chip{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:999px;font:700 14px/1 var(--body)}
.chip .i{width:16px;height:16px}
.chip.av{background:var(--tur-100);color:var(--ink)}.chip.exp{background:var(--warn-100);color:var(--warn)}.chip.ap{background:var(--ok-100);color:var(--ok)}
.chip.ex{background:var(--surface-2);color:var(--muted)}.chip.ex s{text-decoration-thickness:2px}.chip.rf{background:var(--aub-100);color:var(--aub)}
.lab{display:inline-flex;align-items:center;height:28px;padding:0 11px;border-radius:999px;font:700 14px/1 var(--body)}
.lab.act{background:var(--ok-100);color:var(--ok)}.lab.pp{background:var(--warn-100);color:var(--warn)}.lab.fm2{background:var(--tur-100);color:var(--ink)}
.lab.ne{background:var(--aub-100);color:var(--aub)}.lab.pa{background:var(--surface-2);color:var(--muted)}.lab.in{background:var(--surface-2);color:var(--muted);box-shadow:inset 0 0 0 1.5px var(--line)}
.stag{display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:999px;font:600 13px/1 var(--body);color:var(--warn);box-shadow:inset 0 0 0 1.5px currentColor}
.ni{display:flex;gap:12px;align-items:flex-start;background:#fff;padding:14px 16px;min-height:72px;border-bottom:1px solid var(--line)}
.ni:first-child{border-radius:16px 16px 0 0}.ni:last-child{border-radius:0 0 16px 16px;border-bottom:0}
.ni .av{width:40px;height:40px;border-radius:50%;background:var(--aub-100);display:grid;place-items:center;font-size:19px;flex:none}
.ni .tx{flex:1;min-width:0}.ni b{font:700 16px/1.3 var(--body);display:block}.ni p{margin:2px 0 0;font:600 14px/1.4 var(--body);color:var(--muted)}
.ni time{font:700 12px/1 var(--body);color:var(--muted);white-space:nowrap}
.ni.unread b{font-weight:800}.ni .ud{width:8px;height:8px;border-radius:50%;background:var(--aub);margin-top:6px;flex:none}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:12px}
.empty svg{width:80px;height:120px}.empty h3{font:700 20px/1.25 var(--display);margin:4px 0 0}.empty p{margin:0 0 8px;color:var(--muted);max-width:30ch}

/* ---- food card: immersive photo with dark scrim + text on it, price strip below ---- */
.food{position:relative;display:block;width:100%;text-align:left;background:#fff;border:1px solid rgba(234,219,198,.9);border-radius:26px;overflow:hidden;
  box-shadow:0 1px 0 rgba(74,37,69,.04),0 14px 30px -14px rgba(74,37,69,.32);font:inherit;color:var(--ink);cursor:pointer;padding:0;
  transition:transform .35s cubic-bezier(.2,.9,.3,1.2),box-shadow .25s ease}
.food:active{transform:scale(.985)}
.food .ph{position:relative;display:block;aspect-ratio:4/3.1;overflow:hidden}
.food .ph>svg{position:absolute;inset:0;width:100%;height:100%;display:block;transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.food:hover .ph>svg{transform:scale(1.04)}
.food .ph::after{content:"";position:absolute;inset:auto 0 0;height:48%;background:linear-gradient(to top,rgba(28,12,26,.84) 10%,rgba(28,12,26,.4) 55%,rgba(28,12,26,0));pointer-events:none}
.food .badge{position:absolute;left:12px;top:12px;z-index:1;display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.9);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-radius:999px;padding:7px 11px 7px 8px}
.food .fresh{position:absolute;right:12px;top:12px;z-index:1;background:rgba(74,37,69,.86);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#fff;border-radius:999px;padding:7px 11px;font:700 12px/1 var(--body)}
.food .love{position:absolute;right:12px;top:12px;z-index:1;display:inline-flex;align-items:center;gap:5px;background:var(--tur);color:var(--ink);border-radius:999px;padding:7px 11px;font:700 12px/1 var(--body)}
.food .tick{position:absolute;right:12px;bottom:12px;z-index:2;width:36px;height:36px;border-radius:50%;background:var(--tur);color:var(--ink);display:grid;place-items:center;box-shadow:0 0 0 3px rgba(255,255,255,.9);transform:scale(0);transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
.food.sel .tick{transform:scale(1)}
.food .over{position:absolute;left:14px;right:56px;bottom:14px;z-index:1;color:#fff;display:block}
.food h3{font:600 23px/1.12 var(--display);margin:0;color:#fff}
.food .sides{display:block;font:500 13.5px/1.4 var(--body);color:rgba(255,248,236,.88);margin-top:4px}
.facts{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.fact{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:999px;background:var(--surface-2);font:700 12px/1 var(--body);color:var(--ink)}
.fact .i{width:15px;height:15px}
.over .fact{background:rgba(255,255,255,.16);color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.26);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.food .bd{display:block;padding:12px 14px 14px}
.food .bd .facts{margin-top:0}
.food .pr{border-top:1px dashed var(--line)!important;margin-top:12px!important}
.pr{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px;padding-top:12px;border-top:1px dashed var(--line)}
.pr b{display:block;font:800 15px/1.2 var(--body);color:var(--ok)}.pr small{display:block;font:600 13px/1.3 var(--body);color:var(--muted)}
.pr .free{color:var(--aub)}
.pick-btn{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px;border-radius:14px;background:var(--aub-100);color:var(--aub);font:800 15px/1 var(--body);flex:none}
.pick-btn .i{width:18px;height:18px}
.food .pr{margin-top:0;padding-top:12px;border-top:0}
.food.sel{border-color:var(--aub);box-shadow:0 0 0 2.5px var(--aub),0 18px 34px -14px rgba(74,37,69,.45)}
.food.sel .pick-btn{background:var(--aub);color:#fff}
.food.no{cursor:not-allowed}.food.no .ph{filter:grayscale(.65) brightness(1.04)}
.food.no .lockline{display:flex;align-items:center;gap:6px;font:700 14px/1.3 var(--body);color:var(--muted)}
/* Kutti guide bubble */
.kb{display:flex;gap:6px;align-items:flex-end}
.kb .kk{flex:none;width:58px}.kb .kk svg{width:58px;height:auto;display:block}
.bubble{flex:1;min-width:0;position:relative;background:#fff;border:1px solid var(--line);border-radius:18px 18px 18px 6px;padding:10px 12px;box-shadow:var(--e1);display:flex;flex-direction:column;gap:4px}
.bubble b{font:800 15px/1.3 var(--body)}.bubble>span{font:600 13px/1.35 var(--body);color:var(--muted)}
.bubble .cd{align-self:flex-start;padding:6px 10px;font-size:13px;margin-top:2px}
.bubble .cd .i{width:16px;height:16px}
/* chef card */
.chef{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:12px 14px}
.chef .av{width:52px;height:52px;border-radius:50%;background:var(--cream);display:grid;place-items:center;box-shadow:0 0 0 2.5px var(--tur);flex:none}
.chef .tx{flex:1;min-width:0}.chef b{font:800 16px/1.25 var(--body);display:block}.chef span{font:600 13px/1.35 var(--body);color:var(--muted);display:block}
.rate{display:inline-flex;align-items:center;gap:4px;font:800 13px/1 var(--body);color:var(--ink);background:var(--tur-100);border-radius:999px;padding:6px 9px;flex:none}
.rate .i{width:14px;height:14px;fill:var(--tur);stroke:var(--warn)}
/* week strip */
.week{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none}.week::-webkit-scrollbar{display:none}
.day{flex:none;width:66px;display:flex;flex-direction:column;align-items:center;gap:4px;font:700 12px/1.2 var(--body);color:var(--muted);text-align:center}
.day .th{position:relative;width:66px;height:66px;border-radius:18px;overflow:hidden;border:1px solid var(--line)}
.day .th svg{width:100%;height:100%;display:block}
.day.on{color:var(--aub)}.day.on .th{box-shadow:0 0 0 2.5px var(--aub)}
.day.soon .th svg{filter:grayscale(.5) opacity(.55)}
.day .th .fm{position:absolute;left:5px;top:5px}
.sec{display:flex;align-items:baseline;justify-content:space-between}
.sec h2{font:800 18px/1.2 var(--display);margin:0;color:var(--ink)}.sec a{font:800 14px/1 var(--body);color:var(--aub);text-decoration:none}
.avk{width:48px;height:48px;border-radius:50%;background:var(--tur-100);overflow:hidden;flex:none;box-shadow:0 0 0 2px #fff,0 0 0 4px var(--tur)}
.avk svg{width:48px;height:52px;display:block;margin-top:1px}
.loc{display:inline-flex;align-items:center;gap:3px;font:700 12px/1 var(--body);color:var(--muted)}.loc .i{width:14px;height:14px}
.tab.k{overflow:visible}
.kfab{position:absolute;top:-24px;left:50%;transform:translateX(-50%);width:60px;height:60px;border-radius:50%;background:var(--tur);box-shadow:0 0 0 4px #fff,var(--e2);overflow:hidden;display:block}
.kfab svg{width:60px;height:65px;display:block;margin-top:2px}
.tab.k span{margin-top:30px}

/* ---- phone ---- */
.phone-wrap{position:sticky;top:calc(env(safe-area-inset-top,0px) + 16px)}
@media (max-width:1000px){.phone-wrap{position:static}}
.phone{width:min(392px,100%);margin:0 auto;border-radius:44px;background:var(--bezel);padding:16px;box-shadow:0 20px 50px rgba(28,18,29,.35)}
.screen{position:relative;width:100%;max-width:360px;margin:0 auto;height:760px;border-radius:30px;overflow:hidden;background:var(--cream);color:var(--ink);display:flex;flex-direction:column}
.status{height:28px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;font:700 12px/1 var(--body);color:var(--ink);flex:none}
.scroll{flex:1;overflow-y:auto;padding:4px 16px 16px;display:flex;flex-direction:column;gap:12px;scrollbar-width:none}
.scroll::-webkit-scrollbar{display:none}
.scroll>*{flex-shrink:0}
/* premium personal home */
.screen .scroll{padding:0 0 104px;gap:0}
.status.light{color:#FFF8EC;padding:0 4px}
.hero{position:relative;overflow:hidden;color:#FFF8EC;padding:6px 16px 48px;border-radius:0 0 32px 32px;
  background:radial-gradient(130% 100% at 92% -10%,#7C4672 0%,#4A2545 50%,#321530 100%)}
.hero::after{content:"";position:absolute;right:-50px;top:-60px;width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,rgba(242,169,0,.32),transparent 68%);pointer-events:none}
.hrow{position:relative;z-index:1;display:flex;align-items:center;gap:12px;margin-top:8px}
.hrow .who{flex:1;min-width:0}
.hi{display:block;font:500 13px/1.2 var(--body);color:rgba(255,248,236,.8)}
.hrow .who b{display:block;font:600 28px/1.1 var(--display);color:#fff}
.glass{background:rgba(255,255,255,.12);box-shadow:inset 0 0 0 1px rgba(255,255,255,.22);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.bell.glass{border:0;color:#fff;background:rgba(255,255,255,.12)}.bell.glass em{box-shadow:0 0 0 2px #4A2545}
.ksay{position:relative;z-index:1;font:600 16px/1.38 var(--kutti);color:#FFF8EC;margin:14px 0 12px;padding-left:12px;border-left:3px solid var(--tur)}
.hmeta{position:relative;z-index:1;display:flex;gap:8px;flex-wrap:wrap}
.pill{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;border-radius:999px;font:700 12.5px/1 var(--body);color:#fff;white-space:nowrap}
.pill .i{width:16px;height:16px}
.segs.mini{gap:3px}.segs.mini i{width:11px;height:6px;border-radius:3px;background:var(--tur)}
.content{position:relative;margin-top:-30px;padding:0 16px;display:flex;flex-direction:column;gap:14px}
.card-ttl{background:#fff;border:1px solid var(--line);border-radius:22px;padding:14px 16px;box-shadow:0 14px 30px -16px rgba(74,37,69,.35)}
.card-ttl .cap{display:inline-flex;align-items:center;gap:4px;font:700 12px/1 var(--body);letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}
.card-ttl .cap .i{width:14px;height:14px}
.card-ttl h1{font:600 24px/1.15 var(--display);color:var(--aub);margin:6px 0 0}
.saved .k{width:44px;height:44px;border-radius:50%;background:var(--tur-100);overflow:hidden;flex:none;box-shadow:0 0 0 2px var(--tur)}
.saved .k svg{width:44px;height:48px;display:block}
.saved b{font:700 15px/1.3 var(--kutti);color:var(--aub)}
.chefnote{background:#fff;border:1px solid var(--line);border-radius:22px;padding:14px 16px;box-shadow:var(--e1)}
.ch-top{display:flex;align-items:center;gap:12px}
.ch-top .tx{flex:1;min-width:0}.ch-top .cap{display:block;font:700 11.5px/1 var(--body);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.ch-top b{display:block;font:600 20px/1.2 var(--display);color:var(--ink);margin:3px 0 1px}.ch-top .tx>span:last-child{font:500 13px/1.35 var(--body);color:var(--muted)}
.chefnote .av{width:52px;height:52px;border-radius:50%;background:var(--cream);display:grid;place-items:center;box-shadow:0 0 0 2.5px var(--tur);flex:none}
.quote{font:500 italic 17px/1.4 var(--display);color:var(--ink);margin:12px 0 0;padding-top:12px;border-top:1px dashed var(--line)}
.stats{background:linear-gradient(135deg,#FFF4D9 0%,#FDE6AE 100%);border:1px solid #F1D58A;border-radius:22px;padding:14px 16px}
.st-h{display:flex;align-items:center;justify-content:space-between}.st-h .dsp{font:600 19px/1.2 var(--display);color:var(--ink)}
.kmini{width:40px;height:40px;border-radius:50%;overflow:hidden;background:#fff;box-shadow:0 0 0 2px #fff}.kmini svg{width:40px;height:44px;display:block}
.st-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
.st-g div{background:rgba(255,255,255,.72);border-radius:14px;padding:10px}
.st-g b{display:block;font:600 19px/1.1 var(--display);color:var(--aub);font-variant-numeric:tabular-nums}
.st-g span{display:block;margin-top:3px;font:600 11.5px/1.3 var(--body);color:var(--muted)}
.tabs.float{position:absolute;left:12px;right:12px;bottom:12px;height:66px;border-radius:24px;border:1px solid rgba(234,219,198,.9);
  background:rgba(255,255,255,.86);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 12px 30px -10px rgba(74,37,69,.38)}
.apphead{display:flex;align-items:center;gap:10px}
.apphead .who{flex:1;min-width:0}.apphead .who b{font:800 18px/1.2 var(--display);display:block}
.bell{position:relative;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;color:var(--aub);background:#fff;border:1px solid var(--line)}
.bell .i{width:22px;height:22px}.bell em{position:absolute;top:10px;right:11px;width:9px;height:9px;border-radius:50%;background:var(--bad);box-shadow:0 0 0 2px #fff}
.ttl .cap{font:800 13px/1 var(--body);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.ttl h1{font:800 26px/1.15 var(--display);margin:6px 0 0;color:var(--aub)}
.saved{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:8px 12px 8px 6px;box-shadow:var(--e2)}
.saved svg{width:44px;height:66px;flex:none}
.saved b{font:700 15px/1.3 var(--body);display:block}.saved span{font:600 13px/1.3 var(--body);color:var(--muted)}
.tabs{flex:none;height:64px;display:grid;grid-template-columns:repeat(5,1fr);background:#fff;border-top:1px solid var(--line)}
.tab{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:700 11px/1 var(--body);color:var(--muted)}
.tab .i{width:22px;height:22px}
.tab.on{color:var(--aub)}.tab.on::before{content:"";position:absolute;top:0;left:30%;right:30%;height:4px;border-radius:0 0 4px 4px;background:var(--tur)}
.tab sup{position:absolute;top:8px;left:calc(50% + 6px);min-width:18px;height:18px;border-radius:9px;background:var(--bad);color:#fff;font:800 11px/18px var(--body);text-align:center;padding:0 4px}
.foot{margin-top:10px;text-align:center;font-size:13px;color:var(--page-muted)}
@media (prefers-reduced-motion:reduce){.dot,.spin{animation:none}}
</style>
<main class="wrap">
  <header class="top"><span class="eyebrow">HomeBite · Step 3</span><h1>Style guide</h1>
  <p>Palette A, rounded type, big tap targets for small Android phones in sunlight. Every component is shown with its states. The phone on the right is the sample "Choose tomorrow's meal" screen at 360 dp. Tap the meals to try it.</p></header>
  <div class="layout">
    <div class="sheet">
      <section class="blk"><h2>Colour tokens · text colour and contrast on each</h2><div class="sws">${swatches}</div>
        <p class="lbl" style="margin-top:12px">Turmeric text on cream is 1.90:1, so it is never used. Turmeric is for fills and graphics, and for text only on aubergine (6.37:1).</p></section>

      <section class="blk"><h2>Typography · three voices</h2><div class="on-app types">
        <div><code>display · Fraunces 600</code><span class="dsp" style="font:600 32px/38px var(--display)">Order confirmed!</span></div>
        <div><code>h1 · Fraunces 600</code><span class="dsp" style="font:600 27px/32px var(--display);color:var(--aub)">What's for lunch, Rahul?</span></div>
        <div><code>dish · Fraunces 600</code><span class="dsp" style="font:600 22px/27px var(--display)">Chicken Curry Meal</span></div>
        <div><code>title · Jakarta 700</code><span style="font:700 17px/24px var(--body)">Payment received</span></div>
        <div><code>body · Jakarta 500</code><span style="font:500 16px/24px var(--body)">Fresh homemade food, prepared with love.</span></div>
        <div><code>small · Jakarta 600</code><span style="font:600 14px/20px var(--body);color:var(--muted)">Steamed rice • Boiled egg</span></div>
        <div><code>caption · Jakarta 700</code><span style="font:700 12.5px/18px var(--body);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)">Tomorrow · Mon 1 Dec</span></div>
        <div><code>kutti · Baloo 2 700</code><span style="font:700 18px/24px var(--kutti);color:var(--aub)">Your 23rd lunch is ready to pick! 🍱</span></div>
        <div><code>tamil · Anek / Baloo Thambi</code><span style="font:600 18px/26px 'Anek Tamil',var(--body)">வீட்டு சாப்பாடு</span><span style="font:700 18px/26px 'Baloo Thambi 2',var(--kutti);color:var(--aub)">சாப்பிட வாங்க!</span></div>
      </div></section>

      <section class="blk"><h2>Buttons</h2><div class="on-app col">
        <div class="row"><button class="btn primary">Confirm choice</button><button class="btn primary pressed">Pressed</button><button class="btn primary"><span class="spin"></span>Saving</button></div>
        <div class="row"><button class="btn accent">${ic('rupee')}Pay ₹509</button><button class="btn secondary">Pause next week</button><button class="btn text">See credits</button></div>
        <div class="row"><button class="btn danger">Mark failed</button><button class="btn primary" disabled>Opens at 7 PM</button></div>
      </div></section>

      <section class="blk"><h2>Food cards · photo, details, price</h2><div class="on-app grid2">
        <div class="col"><p class="lbl">Default</p>${foodCard(VEG_CARD)}</div>
        <div class="col"><p class="lbl">Selected (customer's default)</p>${foodCard({ ...NV_CARD, sel: true })}</div>
        <div class="col"><p class="lbl">Allowance used up (photo greyed, not tappable)</p>${foodCard({ kind: 'nv', type: 'Non-veg · Fish', dish: 'Fish Curry Meal', sides: 'Steamed rice • Fish curry • Papad', facts: [['flame', '≈ 560 kcal'], ['chili', 'Spicy']], worth: 119, no: true })}</div>
        <div class="col"><p class="lbl">Skip row</p>
          <div class="skip"><span class="ico">${ic('skip')}</span><span><b>Skip this day</b><span>You'll get ₹101.80 credit</span></span></div>
          <p class="lbl" style="margin-top:8px">Card anatomy</p>
          <p style="margin:0;font-size:14px;color:var(--muted)">Photo 16:10 (owner upload) · food mark badge top-left · "Fresh today" · dish name · what's in the box · facts: approx. kcal, spice, portion (owner-entered, optional) · price line: the meal price (₹119) with "Delivery free · pay by UPI", or "FREE first meal" for new customers · Order button with the price, 44 dp.</p></div>
      </div></section>

      <section class="blk"><h2>Kutti guide · chef card · this week</h2><div class="on-app col">
        <div class="kb"><span class="kk">${kutti('thinking')}</span><div class="bubble"><b>Tomorrow's menu is ready! 🍱</b><span>Pick your lunch before 9 PM. I'll pack it fresh.</span><span class="cd calm">${ic('clock')}2 h 14 min left</span></div></div>
        <div class="kb"><span class="kk">${kutti('winking')}</span><div class="bubble"><b>You have ₹101.80 in credits</b><span>It comes off next week's renewal automatically.</span></div></div>
        <div class="chef"><span class="av">${logoMark(36)}</span><span class="tx"><b>Cooked by Chef Lakshmi</b><span>Home chef · HomeBite Kitchen, Sholinganallur</span></span><span class="rate">${ic('star')}4.8</span></div>
        <div class="week">${['Mon|nv|on|Selected', 'Tue|nv|soon|Egg curry', 'Wed|nv|soon|Chicken', 'Thu|nv|soon|Fish', 'Fri|nv|soon|Biryani'].map((s) => { const [d, k, st, t] = s.split('|'); return `<div class="day ${st}"><span class="th">${dishSvg(k === 'nv' && st === 'on' ? 'nv' : 'x')}${mark(k)}</span>${d}<br><span style="font-weight:600">${t}</span></div>`; }).join('')}</div>
      </div></section>

      <section class="blk"><h2>Countdown to cutoff · server time (IST)</h2><div class="on-app col">
        <div class="row"><span class="cd calm">${ic('clock')}Order closes in 2 h 14 min · 9 PM</span><span class="cd soon">${ic('clock')}Closing soon · 42 min left</span></div>
        <div class="row"><span class="cd urgent"><span class="dot"></span>Last 8 minutes!</span><span class="cd closed">${ic('lock')}Orders closed · yours is confirmed</span></div>
        <div class="row"><span class="cd kc">Kitchen closed tomorrow (Pongal) · credit added</span></div>
      </div></section>

      <section class="blk"><h2>Order & payment status chips</h2><div class="on-app row">
        <span class="chip ap">${ic('check')}₹119 paid · UPI</span><span class="chip exp">${ic('clock')}Payment not finished</span><span class="chip av">${ic('gift')}FREE first meal</span>
        <span class="chip rf">Refund on the way</span><span class="chip ap">${ic('check')}Refunded</span><span class="chip ex">Expired · not charged</span>
      </div></section>

      <section class="blk"><h2>Label + secondary tag</h2><div class="on-app col">
        <div class="row"><span class="lab act">Active · 3-Day NV</span><span class="stag">Payment pending – next week</span></div>
        <div class="row"><span class="lab pp">Payment Pending</span><span class="lab fm2">Free Meal</span><span class="lab ne">New Enquiry</span><span class="lab pa">Paused</span><span class="lab in">Inactive</span></div>
      </div></section>

      <section class="blk"><h2>Notification items</h2><div class="on-app" style="padding:12px">
        <div class="ni unread"><span class="av">🍱</span><span class="tx"><b>Tomorrow's menu is ready!</b><p>🌱 Sambar Rice • Potato Fry · 🍗 Chicken Curry. Choose before 9 PM.</p></span><time>7:00 PM</time><span class="ud" aria-label="Unread"></span></div>
        <div class="ni"><span class="av">✅</span><span class="tx"><b>Order confirmed</b><p>Monday · Chicken Curry Combo · 12:30–1:00 PM</p></span><time>Yesterday</time></div>
        <div class="ni"><span class="av">🎁</span><span class="tx"><b>₹101.80 credit added</b><p>You skipped Wednesday before 9 PM. It comes off your next renewal.</p></span><time>Tue</time></div>
      </div></section>

      <section class="blk"><h2>Empty states with Kutti</h2><div class="on-app grid2">
        <div class="empty">${kutti('thinking')}<h3>No menu yet</h3><p>Tomorrow's menu comes out at 7 PM.</p></div>
        <div class="empty">${kutti('oops')}<h3>Couldn't load</h3><p>Check your internet and try again.</p><button class="btn primary">Try again</button></div>
      </div></section>
    </div>

    <aside class="phone-wrap" aria-label="Sample screen: Choose tomorrow's meal">
      <div class="phone"><div class="screen">
        <div class="scroll">
          <section class="hero">
            <div class="status light"><span>6:46 PM</span><span>▮▮▮ 72%</span></div>
            <div class="hrow"><span class="avk">${kuttiHead('welcome')}</span><div class="who"><span class="hi">Good evening,</span><b class="dsp">Rahul</b></div><span class="bell glass">${ic('bell')}<em></em></span></div>
            <p class="ksay">Your 23rd lunch is ready to pick! You loved the chicken curry last Monday ❤️</p>
            <div class="hmeta"><span class="pill glass">${ic('clock')}2h 14m to order</span><span class="pill glass">${ic('truck')}Free delivery</span></div>
          </section>
          <div class="content">
            <div class="card-ttl"><span class="cap">Tomorrow · Mon 1 Dec</span><h1>What's for lunch, Rahul?</h1></div>
            ${foodCard({ ...NV_CARD, k: 'nv', sel: true, cls: 'pick', love: 'You rated it 5★' })}
            ${foodCard({ ...VEG_CARD, k: 'veg', cls: 'pick' })}
            <div class="saved" role="status"><span class="k k-happy">${kuttiHead('order-confirmed')}</span><span class="k k-sad" hidden>${kuttiHead('sad')}</span><span><b id="savedT">Great pick, Rahul! 🍗</b><span id="savedS">Tap Order to pay ₹119 by UPI. Cancel free until 9 PM.</span></span></div>
            <div class="chefnote"><div class="ch-top"><span class="av">${logoMark(36)}</span><span class="tx"><span class="cap">Made with love by</span><b class="dsp">Chef Lakshmi</b><span>Home chef · cooking for families for 15 years</span></span><span class="rate">${ic('star')}4.8</span></div>
              <p class="quote dsp">"I cook it the way I cook for my own family."</p></div>
            <div class="stats"><div class="st-h"><span class="dsp">Your HomeBite</span><span class="kmini">${kuttiHead('celebration')}</span></div>
              <div class="st-g"><div><b class="dsp">22</b><span>lunches with us</span></div><div><b class="dsp">6</b><span>day streak 🔥</span></div><div><b class="dsp">🍗</b><span>favourite: chicken curry</span></div></div></div>
            <div class="sec"><h2>This week</h2><a href="#week">My week</a></div>
            <div class="week">${['Mon|on|Selected', 'Tue|soon|Egg curry', 'Wed|soon|Chicken', 'Thu|soon|Fish', 'Fri|soon|Biryani'].map((s) => { const [d, st, t] = s.split('|'); return `<div class="day ${st}"><span class="th">${dishSvg(st === 'on' ? 'nv' : 'x')}${mark('nv')}</span>${d}<br><span style="font-weight:600">${t}</span></div>`; }).join('')}</div>
            <div class="sec"><span class="loc">${ic('truck')}Delivery 12:30–1:00 PM · your usual slot</span></div>
          </div>
        </div>
        <nav class="tabs float"><span class="tab on">${ic('home')}Home</span><span class="tab">${ic('cal')}My week</span><span class="tab k"><span class="kfab">${kuttiHead('happy')}</span><span>Kutti</span></span><span class="tab">${ic('wallet')}Payments</span><span class="tab">${ic('user')}Profile</span></nav>
      </div></div>
      <p class="foot">360 dp · seed menu and prices · 3-Day NV plan (₹509 ÷ 5 = ₹101.80 per skip credit)</p>
    </aside>
  </div>
</main>
<script>
(() => {
  const picks = document.querySelectorAll('.pick');
  const T = { veg: 'Lovely, Rahul! 🌱', nv: 'Great pick, Rahul! 🍗', skip: 'Okay, Rahul. See you Tuesday!' };
  const S = { veg: 'Tap Order to pay ₹89 by UPI. Cancel free until 9 PM.', nv: 'Tap Order to pay ₹119 by UPI. Cancel free until 9 PM.', skip: '' };
  const CHECK = '${ic('check')}';
  picks.forEach((b) => b.addEventListener('click', () => {
    picks.forEach((x) => {
      const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', String(on));
      const pb = x.querySelector('.pick-btn'); if (pb) pb.innerHTML = on ? CHECK + 'Selected' : 'Choose';
    });
    document.getElementById('savedT').textContent = T[b.dataset.k];
    document.getElementById('savedS').textContent = S[b.dataset.k];
    document.querySelector('.k-happy').hidden = b.dataset.k === 'skip';
    document.querySelector('.k-sad').hidden = b.dataset.k !== 'skip';
  }));
})();
</script>
`;
const write = (rel, s) => { const p = join(ROOT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s); };
write('preview.html', `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>\n${page}</body></html>\n`);
const ai = process.argv.indexOf('--artifact');
if (ai > -1 && process.argv[ai + 1]) { mkdirSync(dirname(process.argv[ai + 1]), { recursive: true }); writeFileSync(process.argv[ai + 1], page); }
console.log('Wrote style/preview.html');
