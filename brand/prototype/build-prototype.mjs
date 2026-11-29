// HomeBite — Step 4 clickable prototype (both roles) + screens.md
// Run from c:\Projects\Homebites\brand:   node prototype/build-prototype.mjs [--artifact <path>]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dishArt } from '../style/dishes.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const BRAND = join(ROOT, '..');
const strip = (p) => readFileSync(p, 'utf8').replace(/^[\s\S]*?<title>[^<]*<\/title>/, '').replace(/<\/svg>\s*$/, '').replace(/ id="[^"]*"/g, '');
const KSTATES = ['welcome', 'happy', 'thinking', 'excited', 'surprised', 'winking', 'sad', 'cooking', 'order-confirmed', 'oops', 'thank-you', 'celebration'];

// ---------- shared defs (each drawing once, reused with <use>) ----------
const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
${KSTATES.map((s) => `<g id="k-${s}">${strip(join(BRAND, 'mascot', 'states', `${s}.svg`))}</g>`).join('\n')}
<g id="logo">${strip(join(BRAND, 'logo', 'mark.svg'))}</g>
${['veg', 'nv', 'x'].map((d) => `<g id="d-${d}">${dishArt(d)}</g>`).join('\n')}
</defs></svg>`;

// ---------- tiny component helpers ----------
const k = (s, cls = '') => `<svg class="kut ${cls}" viewBox="40 40 330 540" aria-hidden="true"><use href="#k-${s}"/></svg>`;
const kh = (s, cls = '') => `<span class="kav ${cls}"><svg viewBox="108 104 184 200" aria-hidden="true"><use href="#k-${s}"/></svg></span>`;
const dish = (d, cls = '') => `<svg class="dish ${cls}" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#d-${d}"/></svg>`;
const logo = (px) => `<svg viewBox="1 1 98 98" width="${px}" height="${px}" aria-hidden="true"><use href="#logo"/></svg>`;
const I = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  home: '<path d="M4 11l8-6.5 8 6.5v8.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>', cal: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3.5v4M15 3.5v4"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M16 12.5h4.5M7 6l8-2.5"/>', user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M4 13h16M12 9c-2-4-6-3-5-1s5 1 5 1 4 1 5-1-3-3-5 1"/>',
  star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>', flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.6 3-5.3 3.8-9.8 2.8 1.8 4.4 4 4.9 6.6.9-.8 1.4-1.9 1.5-3.3 1.9 1.9 2.8 4.2 2.8 6.6 0 3.6-2.6 6.1-6.5 6.1z"/>',
  chili: '<path d="M6 18.5c5.5 0 10-4.5 11-10.5"/><path d="M17 8c.3-1.8 1.4-3 3-3.5"/><path d="M6 18.5c-1.4 0-2.2.6-2.2 1.4 4.2.2 11.5-2.4 14.2-11.9"/>',
  bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z"/><path d="M8.5 7.5c0-1.4 1-1.8 1-3.2M13 7.5c0-1.4 1-1.8 1-3.2"/>', truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>', back: '<path d="M15 5l-7 7 7 7"/>', chev: '<path d="M9 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  phone: '<path d="M6 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4 5.5a2 2 0 0 1 2-2z"/>', chat: '<path d="M4 18.5V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>', pot: '<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2.5 10h19M9 6.5c0-1 .8-1.5.8-2.5M14 6.5c0-1 .8-1.5.8-2.5"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  camera: '<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  users: '<circle cx="9" cy="9" r="3.5"/><path d="M3 19a6 6 0 0 1 12 0M16 5.5a3.5 3.5 0 0 1 0 7M18 19a6 6 0 0 0-2.5-4.9"/>', closed: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10h16M9.5 13.5l5 5M14.5 13.5l-5 5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', send: '<path d="M4 12l16-7-6 16-3-7z"/>',
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const fm = (t) => `<span class="fm ${t}" aria-hidden="true"></span>`;
const go = (id, st) => `data-go="${id}"${st ? ` data-st="${st}"` : ''}`;
const btn = (label, v = 'primary', attrs = '') => `<button class="btn ${v}" ${attrs}>${label}</button>`;
const status = (light) => `<div class="status ${light ? 'light' : ''}"><span>7:15 PM</span><span>▮▮▮ 72%</span></div>`;
const top = (title, back, right = '') => `<div class="top">${status()}<div class="toprow">${back ? `<button class="ib" ${go(back)} aria-label="Back">${ic('back')}</button>` : ''}<h1 class="dsp">${title}</h1>${right}</div></div>`;
const bubble = (s, title, text, extra = '') => `<div class="kb">${k(s)}<div class="bubble"><b>${title}</b>${text ? `<span>${text}</span>` : ''}${extra}</div></div>`;
const empty = (s, title, text, cta = '') => `<div class="empty">${k(s)}<h3 class="dsp">${title}</h3><p>${text}</p>${cta}</div>`;
const lab = (cls, t) => `<span class="lab ${cls}">${t}</span>`;
const chip = (cls, t, icon) => `<span class="chip ${cls}">${icon ? ic(icon) : ''}${t}</span>`;
const banner = (cls, s, title, text, cta = '') => `<div class="banner ${cls}">${kh(s)}<div><b>${title}</b><span>${text}</span>${cta}</div></div>`;
const field = (label, value, extra = '') => `<label class="field"><span>${label}</span><div class="inp ${extra}">${value}</div></label>`;
const seg = (opts, on) => `<div class="segm">${opts.map((o, i) => `<span class="${i === on ? 'on' : ''}">${o}</span>`).join('')}</div>`;
const toggle = (on) => `<span class="tg ${on ? 'on' : ''}"><i></i></span>`;
const row = (left, title, sub, right = '', attrs = '') => `<div class="row" ${attrs}>${left}<div class="rt"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>${right}</div>`;

const tabsC = (on) => `<nav class="tabs four">${[['c-home', 'home', 'Home'], ['c-orders', 'cal', 'My orders'], ['c-inbox', null, 'Kutti'], ['c-profile', 'user', 'Profile']]
  .map(([id, icon, t]) => icon ? `<button class="tab ${on === id ? 'on' : ''}" ${go(id)}>${ic(icon)}${t}</button>` : `<button class="tab k ${on === id ? 'on' : ''}" ${go(id)}><span class="kfab">${kh('happy')}</span><span>${t}</span></button>`).join('')}</nav>`;
const tabsO = (on) => `<nav class="tabs">${[['o-today', 'home', 'Today'], ['o-menu', 'menu', 'Menu'], ['o-kitchen', 'pot', 'Kitchen'], ['o-delivery', 'truck', 'Delivery'], ['o-more', 'dots', 'More']]
  .map(([id, icon, t]) => `<button class="tab ${on === id ? 'on' : ''}" ${go(id)}>${ic(icon)}${t}</button>`).join('')}</nav>`;
const scr = (body, { tabs = '', cls = '', foot = '' } = {}) => `<div class="scroll ${cls}">${body}</div>${foot}${tabs}`;

// food card (approved style)
// qty: undefined/0 = not in cart (shows "Add"), n = in cart (shows − n +)
function food({ k: key, kind, type, name, sides, facts, worth, sel = false, no = false, love = '', price = 'paid', small = false, locked = '', goTo = '', qty = 0, fee = '₹15' }) {
  const factsH = facts.map(([i, t]) => `<span class="fact">${ic(i)}${t}</span>`).join('');
  const inCart = qty > 0;
  const pr = no ? `<span class="lockline">${ic('lock')}${locked || 'Not available'}</span>`
    : price === 'free' ? `<span><b class="free">FREE first meal</b><small>Worth ₹${worth} · no delivery charge</small></span><span class="pick-btn">${sel ? `${ic('check')}Selected` : 'Choose'}</span>`
    : `<span><b class="price dsp">₹${worth}</b><small>Delivery ${fee} · pay by UPI</small></span>${inCart ? `<span class="step" aria-label="Quantity ${qty}"><i>−</i><b>${qty}</b><i>+</i></span>` : `<span class="pick-btn">${ic('plus')}Add</span>`}`;
  return `<button class="food ${small ? 'small' : ''} ${sel || inCart ? 'sel' : ''} ${no ? 'no' : 'pick'}" ${key ? `data-k="${key}"` : ''} ${goTo ? go(goTo) : ''} ${no ? 'aria-disabled="true"' : ''}>
  <span class="ph">${dish(kind)}<span class="badge"><span class="type ${kind}">${fm(kind)}${type}</span></span>${no ? '' : love ? `<span class="love">♥ ${love}</span>` : '<span class="fresh">Fresh today</span>'}
  <span class="over"><span class="h3 dsp">${name}</span><span class="sides">${sides}</span></span>${inCart ? `<span class="qbadge">${qty}×</span>` : `<span class="tick">${ic('check')}</span>`}</span>
  <span class="bd">${small ? '' : `<span class="facts">${factsH}</span>`}<span class="pr">${pr}</span></span></button>`;
}
const NV = { kind: 'nv', type: 'Non-veg · Chicken', name: 'Chicken Curry Meal', sides: 'Steamed rice • Home-style chicken curry • Boiled egg', facts: [['flame', '≈ 620 kcal'], ['chili', 'Medium'], ['star', 'Your usual']], worth: 119 };
const VG = { kind: 'veg', type: 'Veg', name: 'Sambar Rice Meal', sides: 'Sambar rice • Potato fry • Curd', facts: [['flame', '≈ 480 kcal'], ['chili', 'Mild'], ['bowl', 'Full meal']], worth: 89 };
const cartBar = (n, total, sub = 'incl. ₹15 delivery') => `<button class="cartbar" ${go('c-checkout')}><span><b>${n} meals · ₹${total}</b><small>${sub}</small></span><span class="cb-go">View cart ${ic('chev')}</span></button>`;

// illustrated map (placeholder for Google Maps): OMR, Sholinganallur marsh, tech parks
const mapSvg = (extra = '') => {
  let seed = 11; const r = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  let blocks = '';
  for (let y = 0; y < 420; y += 46) for (let x = 0; x < 360; x += 52) {
    if (x > 236 && y > 40 && y < 330) continue;
    if (x > 96 && x < 168) continue;
    blocks += `<rect x="${x + 6 + r() * 6}" y="${y + 6 + r() * 6}" width="${30 + r() * 10}" height="${26 + r() * 8}" rx="5"/>`;
  }
  return `<svg class="map" viewBox="0 0 360 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="360" height="420" fill="#ECE5D8"/>
  <path d="M262,30 C236,110 300,170 306,250 C312,320 282,360 296,420 L360,420 L360,0 L272,0 Z" fill="#CFE2EA"/><text x="300" y="200" font-size="10" fill="#6F8D98" font-family="Plus Jakarta Sans, sans-serif" transform="rotate(80 300 200)">Sholinganallur marsh</text>
  <g fill="#F7F2E9">${blocks}</g><rect x="182" y="96" width="46" height="70" rx="8" fill="#E4DCEB"/><text x="186" y="182" font-size="9" fill="#7B6A86" font-family="Plus Jakarta Sans, sans-serif">Elnet</text>
  <g stroke="#FFFFFF" stroke-linecap="round" fill="none"><path d="M0,120 L360,108" stroke-width="9"/><path d="M0,300 L250,292" stroke-width="9"/><path d="M60,0 L52,420" stroke-width="7"/><path d="M200,0 L214,420" stroke-width="7"/></g>
  <path d="M132,-10 C140,120 120,250 146,430" stroke="#F3D48A" stroke-width="18" fill="none"/><path d="M132,-10 C140,120 120,250 146,430" stroke="#FBE7B5" stroke-width="12" fill="none"/>
  <text x="138" y="60" font-size="10" font-weight="700" fill="#8A6A2A" font-family="Plus Jakarta Sans, sans-serif" transform="rotate(86 138 60)">OMR · Rajiv Gandhi Salai</text>
  <text x="14" y="104" font-size="9.5" fill="#8A7A88" font-family="Plus Jakarta Sans, sans-serif">Sholinganallur Main Rd</text>${extra}</svg>`;
};
const mpin = (x, y, n, cls = '') => `<g transform="translate(${x} ${y})"><path d="M0,0 C-11,-14 -12,-20 -12,-25 a12,12 0 1 1 24,0 c0,5 -1,11 -12,25z" fill="${cls === 'k' ? '#F2A900' : '#4A2545'}" stroke="#fff" stroke-width="2"/><text y="-21" text-anchor="middle" font-size="11" font-weight="800" fill="${cls === 'k' ? '#2A1A2B' : '#fff'}" font-family="Plus Jakarta Sans, sans-serif">${n}</text></g>`;
const sk = (h, w = '100%', r = 14) => `<span class="sk" style="height:${h}px;width:${w};border-radius:${r}px"></span>`;

// ---------- generic states ----------
const LOADING = {
  home: scr(`<div class="hero">${status(true)}<div class="hrow">${sk(48, '48px', 24)}<div style="flex:1;display:grid;gap:8px">${sk(12, '40%')}${sk(22, '55%')}</div></div><div style="display:grid;gap:8px;margin-top:16px">${sk(14, '90%')}${sk(14, '70%')}</div></div>
    <div class="content">${sk(76, '100%', 22)}${sk(330, '100%', 26)}${sk(330, '100%', 26)}</div>`, { tabs: tabsC('c-home') }),
  list: (title, back, tabs) => scr(`${top(title, back)}<div class="pad">${sk(90, '100%', 20)}${[1, 2, 3, 4, 5].map(() => `<div class="skrow">${sk(52, '52px', 14)}<div style="flex:1;display:grid;gap:8px">${sk(14, '60%')}${sk(12, '40%')}</div></div>`).join('')}<p class="kload">${k('cooking')}<span>Kutti is fetching it…</span></p></div>`, { tabs }),
  form: (title, back) => scr(`${top(title, back)}<div class="pad">${[1, 2, 3, 4].map(() => `<div style="display:grid;gap:8px">${sk(12, '30%')}${sk(52)}</div>`).join('')}${sk(52, '100%', 16)}</div>`),
};
const ERROR = (title, back, tabs) => scr(`${title ? top(title, back) : status()}<div class="pad center">${empty('oops', "Couldn't load this", "Check your internet and try again. Your choices are safe on our side.", btn('Try again', 'primary', 'data-st="default"'))}</div>`, { tabs });

// ---------- screens ----------
const S = [];
const add = (o) => S.push(o);

// ===== CUSTOMER =====
add({ id: 'c-onboarding', role: 'c', title: 'Onboarding', purpose: 'Three swipeable slides introducing HomeBite and Kutti, ending in sign-in.',
  states: {
    default: scr(`${status()}<div class="onb"><div class="onb-logo">${logo(34)}<span class="wm">HomeBite</span></div>
      <div class="slides">
        <div class="slide on">${k('welcome', 'big')}<h1 class="dsp">Lunch from home, every weekday</h1><p>Hi, I'm Kutti! I bring you fresh, home-cooked lunch at your desk in Sholinganallur.</p></div>
        <div class="slide">${k('thinking', 'big')}<h1 class="dsp">Pick tomorrow's meal by 9 PM</h1><p>Every evening at 7 PM I show you tomorrow's menu. Pick veg or non-veg and pay by UPI before 9 PM.</p></div>
        <div class="slide">${k('celebration', 'big')}<h1 class="dsp">Your first lunch is on us</h1><p>Sign up, tell me where you work, and your first meal is free. 🎁</p></div>
      </div>
      <div class="dots"><i class="on"></i><i></i><i></i></div>
      <div class="stack">${btn('Next', 'primary', 'data-next')}${btn('I already have an account', 'text', go('c-signin'))}</div></div>`, { cls: 'cream' }),
  },
  notes: { default: 'Tap Next to move through the slides; the last slide\'s button goes to sign-in.' } });

add({ id: 'c-signin', role: 'c', title: 'Phone sign-in', purpose: 'Enter phone number; we send a 6-digit OTP (Supabase phone auth; test numbers in dev).',
  states: {
    default: scr(`${top('Sign in', 'c-onboarding')}<div class="pad">${bubble('thinking', 'What\'s your phone number?', 'I\'ll send you a 6-digit code. No password to remember.')}
      ${field('Mobile number', '<span class="cc">+91</span> 98765 43210', 'focus')}<p class="hint">Use the number you get WhatsApp updates on.</p>
      ${btn('Send OTP', 'primary full', go('c-otp'))}<p class="legal">By continuing you agree to our Terms and Privacy Policy.</p></div>`),
    loading: scr(`${top('Sign in', 'c-onboarding')}<div class="pad">${bubble('thinking', 'What\'s your phone number?', 'I\'ll send you a 6-digit code.')}${field('Mobile number', '<span class="cc">+91</span> 98765 43210')}<button class="btn primary full"><span class="spin"></span>Sending code…</button></div>`),
    error: scr(`${top('Sign in', 'c-onboarding')}<div class="pad">${bubble('oops', 'Hmm, that didn\'t work', 'Check the number and try again.')}${field('Mobile number', '<span class="cc">+91</span> 98765 4321', 'err')}<p class="errt">Enter a 10-digit mobile number.</p>${btn('Send OTP', 'primary full', 'data-st="default"')}</div>`),
  } });

add({ id: 'c-otp', role: 'c', title: 'OTP', purpose: 'Enter the 6-digit code. Auto-reads on Android where possible.',
  states: {
    default: scr(`${top('Enter code', 'c-signin')}<div class="pad"><p class="lead">Sent to <b>+91 98765 43210</b> · <a ${go('c-signin')}>Change</a></p>
      <div class="otp"><i>4</i><i>8</i><i>2</i><i>9</i><i class="cur"></i><i></i></div><p class="hint center">Resend code in 0:24</p>
      ${btn('Verify', 'primary full', go('c-register'))}<p class="devnote">Dev: Supabase test number +91 90000 00001 · code 123456</p></div>`),
    loading: scr(`${top('Enter code', 'c-signin')}<div class="pad"><p class="lead">Sent to <b>+91 98765 43210</b></p><div class="otp"><i>4</i><i>8</i><i>2</i><i>9</i><i>1</i><i>6</i></div><button class="btn primary full"><span class="spin"></span>Checking…</button></div>`),
    error: scr(`${top('Enter code', 'c-signin')}<div class="pad"><p class="lead">Sent to <b>+91 98765 43210</b></p><div class="otp err"><i>4</i><i>8</i><i>2</i><i>9</i><i>1</i><i>7</i></div><p class="errt center">That code isn't right. 2 tries left.</p>${btn('Resend code', 'secondary full', 'data-st="default"')}</div>`),
  } });

add({ id: 'c-register', role: 'c', title: 'Registration', purpose: 'Name, preferred slot, usual meal, then pin the delivery location on the map. Customer ID assigned on save.',
  states: {
    default: scr(`${top('About you', 'c-otp')}<div class="pad">${bubble('happy', 'Nice to meet you! I\'m Kutti.', 'Tell me your name and where to bring your lunch.')}
      ${field('Your name', 'Rahul Kumar')}
      <div class="field"><span>Delivery location</span><button class="locpick" ${go('c-location')}>${ic('pin')}<span><b>Set location on the map</b><small>Pin your office or home, just like in food apps</small></span>${ic('chev')}</button></div>
      <div class="field"><span>Preferred delivery slot</span>${seg(['12:00–12:30', '12:30–1:00'], 1)}</div>
      <div class="field"><span>Your usual meal</span><div class="two"><span class="opt">${fm('veg')}<b>Veg</b></span><span class="opt on">${fm('nv')}<b>Non-veg</b></span></div><small class="hint">I'll highlight it for you. Nothing is ordered automatically.</small></div>
      ${btn('Continue to location', 'primary full', go('c-location'))}</div>`),
    loading: LOADING.form('About you', 'c-otp'),
    error: scr(`${top('About you', 'c-otp')}<div class="pad">${bubble('oops', 'One more thing', 'Set your delivery location so I know where to bring your lunch.')}<button class="locpick err" ${go('c-location')}>${ic('pin')}<span><b>Set location on the map</b><small>Required</small></span>${ic('chev')}</button>${btn('Try again', 'primary full', 'data-st="default"')}</div>`),
  } });

const locSheet = (title, sub, chips, cta) => `<div class="locsheet"><span class="cap">Your lunch comes here</span><b>${title}</b><span>${sub}</span><div class="row-chips">${chips}</div>${cta}</div>`;
add({ id: 'c-location', role: 'c', title: 'Set delivery location (map)', purpose: 'Drag the map under the pin, search a place or use GPS. Shows the address, road distance from the kitchen and the delivery charge, or "outside range".',
  states: {
    default: scr(`${top('Delivery location', 'c-register')}<div class="mapwrap">${mapSvg()}<div class="mapsearch">${ic('search')}<span>Search office, building or area</span></div><span class="cpin"><i></i></span><span class="pinhint">Move the map to your exact gate or tower</span><button class="gps">${ic('pin')}Use my current location</button></div>
      <div class="pad">${locSheet('Tower 2, Elnet Software City', 'Rajiv Gandhi Salai (OMR), Sholinganallur, Chennai 600119', `${chip('calm', '3.2 km from our kitchen', 'truck')}${chip('ap', 'Delivery ₹15')}`, btn('Confirm location', 'primary full', go('c-address')))}</div>`),
    outside: scr(`${top('Delivery location', 'c-register')}<div class="mapwrap">${mapSvg()}<div class="mapsearch">${ic('search')}<span>Siruseri SIPCOT</span></div><span class="cpin far"><i></i></span><button class="gps">${ic('pin')}Use my current location</button></div>
      <div class="pad">${locSheet('SIPCOT IT Park, Siruseri', 'Chennai 603103', chip('ex', '8.4 km · outside our 5 km range'), `${bubble('surprised', 'We don\'t deliver here yet', 'I\'ll tell you the day we reach Siruseri! You can still save it.')}${btn('Save anyway', 'secondary full', go('c-address'))}`)}</div>`),
    loading: scr(`${top('Delivery location', 'c-register')}<div class="mapwrap">${sk(420, '100%', 0)}<span class="cpin"><i></i></span></div><div class="pad"><p class="kload">${k('thinking')}<span>Finding where you are…</span></p></div>`),
    error: scr(`${top('Delivery location', 'c-register')}<div class="pad center">${empty('oops', 'Location is turned off', 'Turn on location to pin your spot, or search for your office instead.', btn('Turn on location', 'primary', 'data-st="default"'))}${btn('Search instead', 'text', 'data-st="default"')}</div>`),
  }, extra: { outside: 'Outside delivery range' }, notes: { default: 'Placeholder drawing; the app shows a free OpenStreetMap map (no Google billing). The pin gives exact coordinates; distance is straight-line from the kitchen pin.' } });

add({ id: 'c-address', role: 'c', title: 'Address details', purpose: 'Flat/desk and floor, building, landmark, instructions for the delivery person, and a label (Home / Work / Other).',
  states: {
    default: scr(`${top('Address details', 'c-location')}<div class="pad"><div class="minimap">${mapSvg()}<span class="cpin sm"><i></i></span><button class="mini" ${go('c-location')}>Change pin</button></div>
      <p class="lead"><b>Tower 2, Elnet Software City</b><br><span class="hint">OMR, Sholinganallur · 3.2 km · delivery ₹15</span></p>
      ${field('Desk / flat & floor', 'Desk 4B, 3rd floor')}${field('Building / company', 'Tower 2, Elnet Software City')}${field('Landmark (optional)', 'Opposite the food court')}${field('Instructions for delivery (optional)', 'Call me at the reception', 'tall')}
      <div class="field"><span>Save as</span>${seg(['Home', 'Work', 'Other'], 1)}</div>${btn('Save address', 'primary full', go('c-freemeal'))}</div>`),
    loading: LOADING.form('Address details', 'c-location'), error: ERROR('Address details', 'c-location'),
  } });

const addrCard = (label, title, sub, info, on, out) => `<div class="addr ${on ? 'on' : ''}"><span class="ico-c">${ic('pin')}</span><div class="rt"><b>${label}${on ? ' · default' : ''}</b><span>${title}</span><span>${sub}</span><span class="labs">${out ? lab('pa', 'Outside range') : chip('ap', info)}</span></div>${on ? `<span class="tickc">${ic('check')}</span>` : ''}</div>`;
add({ id: 'c-addresses', role: 'c', title: 'Saved addresses', purpose: 'Pick where tomorrow\'s lunch goes, add or edit addresses. Out-of-range ones are marked.',
  states: {
    default: scr(`${top('Deliver to', 'c-home')}<div class="pad">${addrCard('Work', 'Desk 4B, Tower 2, Elnet Software City', 'Sholinganallur · 3.2 km', 'Delivery ₹15', true)}${addrCard('Friend\'s office', 'Gate 2, Accenture, Sholinganallur', '1.4 km', 'Free delivery', false)}${addrCard('Home', 'Flat 12, Green Acres, Navalur', '6.8 km', '', false, true)}
      <button class="addrow" ${go('c-location')}>${ic('plus')}Add a new address</button>${bubble('winking', 'Ordering for a friend?', 'Save their office too. Each order can go to a different address.')}</div>`),
    empty: scr(`${top('Deliver to', 'c-home')}<div class="pad center">${empty('thinking', 'No address yet', 'Pin your office or home on the map so I know where to bring lunch.', btn('Add address', 'primary', go('c-location')))}</div>`),
    loading: LOADING.list('Deliver to', 'c-home'), error: ERROR('Deliver to', 'c-home'),
  } });

add({ id: 'c-freemeal', role: 'c', title: 'Claim free meal', purpose: 'One free standard meal per new customer (veg or standard non-veg), daily cap set by owner.',
  states: {
    default: scr(`${top('Your first lunch', 'c-register')}<div class="pad">${bubble('excited', 'Welcome, Rahul! Your ID is HB007', 'Your first lunch is on us. Pick one for Monday 1 Dec 🎁')}
      ${food({ ...NV, facts: [], price: 'free', sel: true, small: true })}${food({ ...VG, facts: [], price: 'free', small: true })}
      <p class="hint center">${ic('info')} 2 of 3 free meals left for Monday · one per person</p>
      ${btn('Claim my free lunch', 'accent full', go('c-confirmed'))}${btn('Skip, go to the menu', 'text full', go('c-home'))}</div>`),
    loading: LOADING.list('Your first lunch', 'c-register'),
    empty: scr(`${top('Your first lunch', 'c-register')}<div class="pad center">${empty('sad', 'Monday\'s free meals are taken', 'We cook 3 free meals a day. Tomorrow\'s menu comes out at 7 PM. Try again then!', btn('Remind me at 7 PM', 'primary', 'data-st="success"'))}${btn('Go to menu', 'text', go('c-home'))}</div>`),
    success: scr(`${top('Your first lunch', 'c-register')}<div class="pad center">${empty('celebration', 'Done! I\'ll remind you at 7 PM', 'You\'ll get a notification when tomorrow\'s menu is out.', btn('Go to menu', 'primary', go('c-home')))}</div>`),
    error: ERROR('Your first lunch', 'c-register'),
    closed: scr(`${top('Your first lunch', 'c-register')}<div class="pad center">${empty('surprised', 'Kitchen closed on Monday', 'We\'re closed for Karthigai Deepam. Your free meal can be claimed for Tuesday from 7 PM Monday.', btn('Go to menu', 'primary', go('c-home')))}</div>`),
  } });

// --- Home & ordering (pay per meal, cart, Razorpay UPI) ---
const addrBar = (t = 'Work · Elnet Software City', glassy = true) => `<button class="addrbar ${glassy ? 'glass' : ''}" ${go('c-addresses')}>${ic('pin')}<span><small>Delivering to</small><b>${t}</b></span>${ic('chev')}</button>`;
const hero = (line, pills = true, kst = 'welcome', addr) => `<section class="hero">${status(true)}<div class="hrow">${kh(kst, 'ring')}<div class="who"><span class="hi">Good evening,</span><b class="dsp">Rahul</b></div><button class="ib glass" ${go('c-inbox')} aria-label="Notifications">${ic('bell')}<em></em></button></div>
  ${addrBar(addr)}<p class="ksay">${line}</p>${pills ? `<div class="hmeta"><span class="pill glass">${ic('clock')}1h 45m to order</span><span class="pill glass">${ic('truck')}Delivery ₹15 · 3.2 km</span></div>` : ''}</section>`;
const ttl = (t = "What's for lunch, Rahul?", cap = 'Tomorrow · Mon 1 Dec') => `<div class="card-ttl"><span class="cap">${cap}</span><h2 class="dsp">${t}</h2></div>`;
const chef = `<div class="chefnote"><div class="ch-top"><span class="av">${logo(34)}</span><span class="tx"><span class="cap">Made with love by</span><b class="dsp">Chef Lakshmi</b><span>Home chef · cooking for families for 15 years</span></span><span class="rate">${ic('star')}4.8</span></div><p class="quote dsp">"I cook it the way I cook for my own family."</p></div>`;
const stats = `<div class="stats"><div class="st-h"><span class="dsp">Your HomeBite</span>${kh('celebration', 'mini')}</div><div class="st-g"><div><b class="dsp">22</b><span>lunches with us</span></div><div><b class="dsp">6</b><span>day streak 🔥</span></div><div><b class="dsp">🍗</b><span>favourite: chicken curry</span></div></div></div>`;
const week = (on = 'Ordered') => `<div class="sec"><h3 class="dsp">This week</h3><a ${go('c-orders')}>My orders</a></div><div class="week">${[['Mon', 'on', on], ['Tue', 'soon', 'Egg curry'], ['Wed', 'soon', 'Chicken'], ['Thu', 'soon', 'Fish'], ['Fri', 'soon', 'Biryani']].map(([d, st, t]) => `<div class="day ${st}"><span class="th">${dish(st === 'on' ? 'nv' : 'x')}${fm('nv')}</span>${d}<br><span>${t}</span></div>`).join('')}</div>`;
const ITEMS = `<span>2 × Chicken Curry Meal · 1 × Sambar Rice Meal</span>`;
const booked = (locked, amt = '₹342') => `<div class="booked"><span class="bk-ph">${dish('nv')}</span><div class="rt"><span class="type nv">${fm('nv')}3 meals · Mon 1 Dec</span><b class="dsp">Order #HB-1061</b>${ITEMS}<span>${ic('clock')}12:30–1:00 PM · Work, Elnet</span><span class="paid">${ic('check')}${amt} paid · Google Pay</span></div></div>
  <div class="two">${locked ? `<button class="btn secondary" disabled>${ic('lock')}Locked at 9 PM</button>` : btn('Cancel · full refund', 'secondary', go('c-orders', 'cancelled'))}${btn('Receipt', 'text', go('c-order'))}</div>`;
const cancelRule = `<p class="rules">${ic('info')} Order and pay by 9 PM. Changed your mind? Cancel before 9 PM and you get a full refund to your UPI.</p>`;

add({ id: 'c-home', role: 'c', title: 'Home · order tomorrow', purpose: 'Delivering-to bar, tomorrow\'s menu as food cards with price and quantity, cart bar, countdown, chef, stats, this week.',
  states: {
    default: scr(`${hero('Tomorrow\'s menu is ready! Ordering for colleagues too? Add as many as you like 🍱')}<div class="content">${ttl()}
      ${food({ ...NV, k: 'nv', love: 'You rated it 5★', qty: 2 })}${food({ ...VG, k: 'veg', qty: 1 })}${cancelRule}<p class="hint">${ic('info')} <a ${go('c-dish')}>See what's in the chicken curry meal</a></p>${chef}${stats}${week('In cart')}</div>`, { tabs: tabsC('c-home'), foot: cartBar(3, 342) }),
    success: scr(`${hero('Booked! 3 lunches paid and confirmed for tomorrow ❤️', false, 'order-confirmed')}<div class="content">${ttl('Your lunch is booked', 'Tomorrow · Mon 1 Dec · you can cancel until 9 PM')}${booked(false)}
      ${food({ ...NV, k: 'nv' })}<p class="hint center">Want more? Add meals; they go in a new order.</p>${chef}${stats}${week()}</div>`, { tabs: tabsC('c-home') }),
    pending: scr(`${hero('Your lunch isn\'t booked yet. Finish paying before 9 PM 🙏', false, 'oops')}<div class="content">${banner('warn', 'oops', 'Payment not finished · ₹342', '3 meals for Mon 1 Dec. If it isn\'t paid by 9 PM, the order is dropped and nothing is charged.', btn('Pay ₹342', 'accent sm', go('c-payment')))}${ttl()}
      ${food({ ...NV, k: 'nv', qty: 2 })}${food({ ...VG, k: 'veg', qty: 1 })}</div>`, { tabs: tabsC('c-home') }),
    cutoff: scr(`${hero('Locked in! 3 lunches tomorrow, 12:30–1:00 PM 🍗', false, 'order-confirmed')}<div class="content">${ttl('Your lunch is confirmed', 'Tomorrow · Mon 1 Dec · orders closed at 9 PM')}${booked(true)}${chef}${week('Confirmed')}</div>`, { tabs: tabsC('c-home') }),
    outside: scr(`${hero('Hmm, I can\'t reach Navalur yet. Switch to your work address?', false, 'surprised', 'Home · Navalur')}<div class="content">${banner('warn', 'surprised', 'We don\'t deliver to Navalur yet', 'Your Home address is 6.8 km away (we go up to 5 km).', btn('Deliver to Work instead', 'accent sm', go('c-addresses')))}${ttl()}
      ${food({ ...NV, no: true, locked: 'Pick an address in range' })}</div>`, { tabs: tabsC('c-home') }),
    empty: scr(`${hero('Tomorrow\'s menu comes out at 7 PM. I\'ll ping you! 🔔', false, 'thinking')}<div class="content">${ttl('Menu coming at 7 PM', 'Tomorrow · Mon 1 Dec')}${empty('cooking', 'Chef Lakshmi is planning it', 'You\'ll get a notification the moment it\'s out. Order and pay by 9 PM.')}${stats}${week('7 PM')}</div>`, { tabs: tabsC('c-home') }),
    closed: scr(`${hero('Kitchen\'s closed tomorrow for Karthigai Deepam. Happy festival! 🪔', false, 'surprised')}<div class="content">${ttl('No lunch tomorrow', 'Tomorrow · Mon 1 Dec')}${empty('surprised', 'Kitchen closed on Monday', 'There\'s no menu for Monday, so nothing to order or pay. See you Tuesday!')}${week('Closed')}</div>`, { tabs: tabsC('c-home') }),
    loading: LOADING.home, error: ERROR(null, null, tabsC('c-home')),
  }, extra: { outside: 'Outside delivery range' },
  notes: { default: '2 × Chicken + 1 × Sambar in the cart. Steppers change quantities; the cart bar opens checkout. Nothing is ordered automatically.', success: 'Paid and confirmed: cancel (full refund) or receipt. More meals go in a new order.', pending: 'Order placed but not paid. Expires unpaid at the payment window or 9 PM.', cutoff: 'After 9 PM: locked.', outside: 'Selected address is outside the chef\'s delivery range.' } });

add({ id: 'c-dish', role: 'c', title: 'Dish details', purpose: 'Big photo, description, what\'s in the box, allergens, approx. kcal, spice, chef, quantity + Add.',
  states: {
    default: scr(`<div class="dhero">${dish('nv')}${status(true)}<button class="ib glass back" ${go('c-home')} aria-label="Back">${ic('back')}</button><span class="badge"><span class="type nv">${fm('nv')}Non-veg · Chicken</span></span></div>
      <div class="pad dsheet"><div class="sec"><h2 class="dsp big">Chicken Curry Meal</h2><b class="price-big dsp">₹119</b></div><p class="lead">Tender chicken simmered in a home-style onion-tomato gravy, the way it's made in Chennai homes on Sundays.</p>
      <div class="facts">${[['flame', '≈ 620 kcal'], ['chili', 'Medium'], ['bowl', 'Full meal']].map(([i, t]) => `<span class="fact">${ic(i)}${t}</span>`).join('')}</div>
      <h3 class="sub">In the box</h3><ul class="box"><li>Steamed rice</li><li>Home-style chicken curry (4 pieces)</li><li>Boiled egg</li><li>Onion & lemon</li></ul>
      <h3 class="sub">Contains</h3><div class="row-chips">${chip('ex', 'Egg')}</div>${chef}</div>`,
      { foot: `<div class="sticky row2"><span class="step big"><i>−</i><b>2</b><i>+</i></span>${btn('Update cart · ₹238', 'primary', go('c-home'))}</div>` }),
    cutoff: scr(`<div class="dhero">${dish('nv')}${status(true)}<button class="ib glass back" ${go('c-home')}>${ic('back')}</button></div><div class="pad dsheet"><h2 class="dsp big">Chicken Curry Meal</h2><p class="lead">Orders for Monday closed at 9 PM.</p></div>`, { foot: `<div class="sticky"><button class="btn primary full" disabled>${ic('lock')}Orders closed at 9 PM</button></div>` }),
    loading: LOADING.form('Dish', 'c-home'),
  } });

const line = (q, n, p, kind) => `<div class="cline"><span class="cl-ph">${dish(kind)}</span><div class="rt"><b>${n}</b><span>${fm(kind)}₹${p} each</span></div><span class="step"><i>−</i><b>${q}</b><i>+</i></span><b class="cl-t">₹${q * p}</b></div>`;
const bill = (paid = false) => `<div class="bill"><div class="bkl"><span>Meals (3)</span><span>₹327</span></div><div class="bkl"><span>Delivery · 3.2 km</span><span>₹15</span></div><div class="bkl tot"><span>${paid ? 'Paid' : 'To pay'}</span><span>₹342</span></div></div>`;
const payOpt = (n, sub, on, c) => `<button class="payopt ${on ? 'on pick' : 'pick'}"><span class="ua" style="background:${c}">${n[0]}</span><span class="rt"><b>${n}</b><span>${sub}</span></span><span class="radio"></span></button>`;
add({ id: 'c-checkout', role: 'c', title: 'Cart & checkout', purpose: 'Items with quantities, delivery address (with map), slot, bill (meals + delivery = total), cancellation rule, choose Google Pay / PhonePe, Pay.',
  states: {
    default: scr(`${top('Checkout', 'c-home')}<div class="pad"><span class="cap">Monday 1 Dec</span>${line(2, 'Chicken Curry Meal', 119, 'nv')}${line(1, 'Sambar Rice Meal', 89, 'veg')}
      <div class="addrcard"><div class="minimap sm">${mapSvg()}<span class="cpin sm"><i></i></span></div><div class="rt"><b>Work · Desk 4B, Tower 2</b><span>Elnet Software City, Sholinganallur · 3.2 km</span><a ${go('c-addresses')}>Change</a></div></div>
      <div class="field"><span>Delivery slot</span>${seg(['12:00–12:30', '12:30–1:00'], 1)}</div>${bill()}${cancelRule}
      <h3 class="sub">Pay with</h3>${payOpt('Google Pay', 'UPI · opens the Google Pay app', true, '#4A2545')}${payOpt('PhonePe', 'UPI · opens the PhonePe app', false, '#6B3A63')}<a class="lnk2">Other UPI app or UPI ID</a></div>`,
      { foot: `<div class="sticky">${btn(`${ic('lock')}Pay ₹342 with Google Pay`, 'accent full', go('c-payment'))}<p class="secure">Secure UPI payment by Razorpay · HomeBite never sees your UPI PIN</p></div>` }),
    cutoff: scr(`${top('Checkout', 'c-home')}<div class="pad center">${empty('surprised', 'Orders closed at 9 PM', 'Tomorrow\'s orders are closed. Monday\'s menu comes out on Sunday at 7 PM.', btn('Back home', 'primary', go('c-home', 'cutoff')))}</div>`),
    outside: scr(`${top('Checkout', 'c-home')}<div class="pad">${banner('warn', 'surprised', 'Home (Navalur) is outside our range', 'Pick an address within 5 km to continue.', btn('Change address', 'accent sm', go('c-addresses')))}</div>`),
    loading: LOADING.form('Checkout', 'c-home'), error: ERROR('Checkout', 'c-home'),
  }, extra: { outside: 'Address out of range' } });

add({ id: 'c-payment', role: 'c', title: 'Payment (UPI app)', purpose: 'HomeBite checkout page (Razorpay) opens Google Pay / PhonePe → back to the app → "Confirming…" until the signed webhook confirms.',
  states: {
    default: scr(`${status()}<div class="pad center" style="padding-top:36px"><div class="paycard"><span class="cap">Paying HomeBite</span><b class="dsp">₹342.00</b><span>3 meals · Mon 1 Dec · Order #HB-1061</span><small>${ic('clock')} Pay within 14:52</small></div>
      ${k('thinking', 'big')}<h2 class="dsp ptitle">Opening Google Pay…</h2><p class="lead center">Approve ₹342 in Google Pay, then come back here. I'll take it from there.</p>
      ${btn('Open Google Pay again', 'accent full', 'data-st="confirming"')}${btn('Use PhonePe instead', 'secondary full', 'data-st="confirming"')}${btn('Other UPI app', 'text full', 'data-st="confirming"')}<p class="devnote">Dev uses Razorpay test mode: success@razorpay / failure@razorpay</p></div>`),
    confirming: scr(`${status()}<div class="pad center" style="padding-top:60px">${k('thinking', 'big')}<h2 class="dsp ptitle">Confirming your payment…</h2><p class="lead center">This usually takes a few seconds. Please don't close the app.</p><span class="spin dark"></span>
      ${btn('Prototype: payment succeeded →', 'text', go('c-confirmed'))}${btn('Prototype: payment failed →', 'text', 'data-st="error"')}</div>`),
    error: scr(`${top('Payment', 'c-checkout')}<div class="pad center">${empty('oops', 'Payment didn\'t go through', 'No money was taken. If your bank did debit you, it comes back automatically.', btn('Try again', 'accent', 'data-st="default"'))}${btn('Try PhonePe', 'secondary', 'data-st="default"')}${btn('Pay later (before 9 PM)', 'text', go('c-home', 'pending'))}</div>`),
    cutoff: scr(`${top('Payment', 'c-home')}<div class="pad center">${empty('surprised', 'Your payment came in after 9 PM', 'Orders for Monday had already closed, so we couldn\'t book your lunch. Your ₹342 is being refunded to your UPI.', btn('OK', 'primary', go('c-home', 'cutoff')))}</div>`),
  }, extra: { confirming: 'Confirming…' }, notes: { default: 'Google Pay / PhonePe open via UPI intent on Android; HomeBite never sees the UPI PIN.', cutoff: 'Late payment: refunded automatically.', error: 'Payment failed or cancelled in the UPI app.' } });

add({ id: 'c-confirmed', role: 'c', title: 'Order confirmed', purpose: 'Shown as soon as the payment is confirmed (and after claiming the free meal).',
  states: {
    default: scr(`${status()}<div class="conf-wrap"><div class="confetti">${Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 53) % 100}%;top:${(i * 37) % 60}%;background:${['#F2A900', '#4A2545', '#E8742A', '#E9876F'][i % 4]};transform:rotate(${i * 40}deg)"></i>`).join('')}</div>
      ${k('order-confirmed', 'hero-k')}<h1 class="dsp display">Order confirmed!</h1><p class="lead center">3 homemade lunches are booked, Rahul.</p>
      <div class="ticket"><div class="tk-ph">${dish('nv')}</div><div class="tk-b"><b class="dsp">Order #HB-1061</b><span>2 × Chicken Curry · 1 × Sambar Rice</span><span>${ic('cal')}Monday 1 Dec · 12:30–1:00 PM</span><span>${ic('pin')}Work · Elnet Software City</span><span class="paid">${ic('check')}₹342 paid · Google Pay</span></div></div>
      <p class="hint center">Changed your mind? Cancel before 9 PM for a full refund.</p><div class="stack">${btn('See my orders', 'primary full', go('c-orders'))}${btn('Back home', 'text full', go('c-home', 'success'))}</div></div>`, { cls: 'cream' }),
  } });

const oRow = (d, dk, name, amt, st, cls, note2) => `<div class="dayrow" ${go('c-order')}><span class="th">${dish(dk)}</span><div class="rt"><b>${d} · ${name}</b><span>${amt} · ${note2}</span></div>${lab(cls, st)}</div>`;
const ordersTop = (b = '') => `${top('My orders', null)}<div class="pad">${b}`;
add({ id: 'c-orders', role: 'c', title: 'My orders', purpose: 'Tomorrow\'s orders (cancel before 9 PM), this week and history, with payment, refund and delivery-issue status.',
  states: {
    default: scr(`${ordersTop()}<h3 class="sub">Tomorrow</h3>${booked(false)}<h3 class="sub">This week</h3>
      ${oRow('Mon 24', 'nv', '2 × Chicken curry', '₹253', 'Delivered', 'act', `<a ${go('c-feedback')}>Rate it ★</a>`)}${oRow('Tue 25', 'nv', 'Egg curry', '₹134', 'Checking', 'pp', 'You said not received · chef is checking')}
      ${oRow('Wed 26', 'veg', 'Rasam rice', '₹104', 'Cancelled', 'pa', 'Cancelled 7:40 PM · refunded ✓')}${oRow('Thu 27', 'veg', 'Chapati kurma', '₹104', 'Delivered', 'act', '12:18 PM')}
      ${bubble('cooking', 'Friday is biryani day! 🍗', 'Menu comes out Thursday 7 PM.')}</div>`, { tabs: tabsC('c-orders') }),
    cancelled: scr(`${ordersTop(banner('ok', 'winking', 'Cancelled · ₹342 refund on the way', 'It usually reaches your UPI within minutes (at most 5–7 working days). I\'ll tell you when it lands.'))}<h3 class="sub">Tomorrow</h3>${oRow('Mon 1', 'nv', '3 meals', '₹342', 'Cancelled', 'pa', 'Refund on the way')}${btn('Order again', 'primary full', go('c-home'))}</div>`, { tabs: tabsC('c-orders') }),
    pending: scr(`${ordersTop(banner('warn', 'oops', 'Payment not finished · ₹342', 'Mon 1 Dec · 3 meals. Pay before 9 PM or it\'s dropped (no charge).', btn('Pay ₹342', 'accent sm', go('c-payment'))))}</div>`, { tabs: tabsC('c-orders') }),
    empty: scr(`${top('My orders', null)}<div class="pad center">${empty('sad', 'No orders yet', 'Tomorrow\'s menu comes out at 7 PM. Your first lunch is free!', btn('Go to menu', 'primary', go('c-home')))}</div>`, { tabs: tabsC('c-orders') }),
    closed: scr(`${ordersTop(banner('warn', 'surprised', 'Kitchen closed Mon 1 Dec', 'Karthigai Deepam. No orders that day.'))}${oRow('Tue 2', 'nv', 'Egg curry', '₹134', 'Paid', 'act', 'Cancel until 9 PM tonight')}</div>`, { tabs: tabsC('c-orders') }),
    loading: LOADING.list('My orders', null, tabsC('c-orders')), error: ERROR('My orders', null, tabsC('c-orders')),
  }, extra: { cancelled: 'Cancelled + refund' } });

const tl = (items) => `<ol class="timeline">${items.map(([t, s, on]) => `<li class="${on ? 'on' : ''}"><b>${t}</b><span>${s}</span></li>`).join('')}</ol>`;
add({ id: 'c-order', role: 'c', title: 'Order receipt', purpose: 'Items, timeline (placed → paid → delivered), amount, payment id, refund / delivery-issue status, Not received?, rate.',
  states: {
    default: scr(`${top('Order #HB-1042', 'c-orders')}<div class="pad">${line(2, 'Chicken Curry Meal', 119, 'nv').replace(/<span class="step">[\s\S]*?<\/span>/, '<span class="qx">×2</span>')}
      ${tl([['Order placed', 'Sun 23 Nov, 7:12 PM', true], ['Paid ₹253 · Google Pay', '7:13 PM · pay_P2x8…a91', true], ['Confirmed at 9 PM', 'Locked for the kitchen', true], ['Delivered', 'Mon 24 Nov, 12:41 PM · Work, Elnet', true]])}
      <div class="bill"><div class="bkl"><span>Meals (2)</span><span>₹238</span></div><div class="bkl"><span>Delivery · 3.2 km</span><span>₹15</span></div><div class="bkl tot"><span>Paid</span><span>₹253</span></div></div><div class="two">${btn('Rate this lunch', 'primary', go('c-feedback'))}${btn('Not received?', 'text', 'data-st="issue"')}</div></div>`, { tabs: tabsC('c-orders') }),
    issue: scr(`${top('Order #HB-1049', 'c-orders')}<div class="pad">${tl([['Paid ₹134 · PhonePe', 'Mon 24 Nov, 7:31 PM', true], ['Marked delivered', 'Tue 25 Nov, 12:44 PM', true], ['You said: not received', '1:05 PM', true], ['Chef is checking', 'You\'ll hear from us today', false]])}${banner('warn', 'thinking', 'We\'re checking what happened', 'Chef Lakshmi will call or WhatsApp you. If it wasn\'t delivered, you get a refund.')}</div>`, { tabs: tabsC('c-orders') }),
    cancelled: scr(`${top('Order #HB-1057', 'c-orders')}<div class="pad">${tl([['Order placed', 'Sun 30 Nov, 7:05 PM', true], ['Paid ₹342 · Google Pay', '7:06 PM', true], ['Cancelled by you', '7:40 PM (before 9 PM)', true], ['Refund ₹342', 'Processed to your UPI · 7:42 PM', true]])}${banner('ok', 'thank-you', 'Refunded ✓', '₹342 is back in your bank account.')}</div>`, { tabs: tabsC('c-orders') }),
    loading: LOADING.form('Order', 'c-orders'), error: ERROR('Order', 'c-orders', tabsC('c-orders')),
  }, extra: { issue: 'Not received (checking)', cancelled: 'Cancelled + refunded' } });

const note = (emoji, title, body, time, unread) => `<div class="ni ${unread ? 'unread' : ''}"><span class="av">${emoji}</span><span class="tx"><b>${title}</b><p>${body}</p></span><time>${time}</time>${unread ? '<span class="ud"></span>' : ''}</div>`;
add({ id: 'c-inbox', role: 'c', title: "Kutti's corner · inbox", purpose: 'Centre tab: Kutti greets, quick help, and the in-app notifications inbox.',
  states: {
    default: scr(`<div class="kc-top">${status()}<div class="kc-row">${k('happy', 'kc-k')}<div><span class="cap">Kutti's corner</span><h1 class="dsp">Hi Rahul! Here's what's new.</h1></div></div>
      <div class="help">${[['gift', 'Cancel & refunds', 'c-orders'], ['truck', 'Delivery times', 'c-profile'], ['chat', 'WhatsApp us', 'c-inbox']].map(([i, t, g]) => `<button class="hl" ${go(g)}>${ic(i)}<span>${t}</span></button>`).join('')}</div></div>
      <div class="pad"><div class="sec"><h3 class="dsp">Notifications</h3><a>Mark all read</a></div><div class="nlist">${note('🍱', 'Tomorrow\'s menu is ready!', '🌱 Sambar rice • Potato fry · 🍗 Chicken curry. Order before 9 PM.', '7:00 PM', true)}
      ${note('💸', '₹89 refunded to your UPI', 'You cancelled Wednesday\'s order before 9 PM.', 'Wed', true)}${note('✅', 'Order confirmed', 'Thursday · Chapati kurma · ₹89 paid · 12:00–12:30 PM', 'Wed 7:20 PM')}${note('⭐', 'How was Monday\'s lunch?', 'Tap to rate your chicken curry.', 'Mon 2 PM')}${note('😔', 'Sorry, Tuesday\'s delivery failed', 'Your ₹119 has been refunded to your UPI.', 'Tue')}</div></div>`, { tabs: tabsC('c-inbox') }),
    empty: scr(`<div class="kc-top">${status()}<div class="kc-row">${k('happy', 'kc-k')}<div><span class="cap">Kutti's corner</span><h1 class="dsp">All caught up!</h1></div></div></div><div class="pad center">${empty('happy', 'No new messages', 'I\'ll let you know when tomorrow\'s menu is out.')}</div>`, { tabs: tabsC('c-inbox') }),
    loading: LOADING.list("Kutti's corner", null, tabsC('c-inbox')), error: ERROR("Kutti's corner", null, tabsC('c-inbox')),
  } });

add({ id: 'c-feedback', role: 'c', title: 'Feedback', purpose: 'Rate a delivered meal (asked at 2 PM). Goes to the owner; drives "You rated it 5★".',
  states: {
    default: scr(`${top('Rate your lunch', 'c-orders')}<div class="pad"><div class="fb-dish">${dish('nv')}<div><span class="cap">Monday 1 Dec</span><b class="dsp">Chicken Curry Meal</b></div></div>
      ${bubble('thinking', 'How was it, Rahul?', 'Chef Lakshmi reads every one.')}<div class="stars">${[1, 2, 3, 4, 5].map((n) => `<span class="${n <= 4 ? 'on' : ''}">★</span>`).join('')}</div>
      <div class="row-chips">${['Tasty 😋', 'Hot & fresh', 'Good portion', 'On time', 'Less spicy please', 'More gravy'].map((t, i) => `<span class="qt ${i < 2 ? 'on' : ''}">${t}</span>`).join('')}</div>
      ${field('Anything else? (optional)', 'The curry was just like home!', 'tall')}${btn('Send feedback', 'primary full', 'data-st="success"')}</div>`),
    success: scr(`${top('Rate your lunch', 'c-orders')}<div class="pad center">${empty('thank-you', 'Thank you, Rahul! ❤️', 'Chef Lakshmi will read this today.', btn('Back home', 'primary', go('c-home')))}</div>`),
    loading: LOADING.form('Rate your lunch', 'c-orders'), error: ERROR('Rate your lunch', 'c-orders'),
  } });

add({ id: 'c-profile', role: 'c', title: 'Profile & settings', purpose: 'Name, address, area, slot, default meal, nickname for Kutti, reminder toggle, help, sign out.',
  states: {
    default: scr(`<div class="pf-top">${status()}${kh('welcome', 'ring big')}<h1 class="dsp">Rahul Kumar</h1><div class="pf-l">${lab('act', 'Active')}<span class="idp">HB007</span></div><small>Member since Nov 2026 · favourite: Chicken curry</small></div>
      <div class="pad"><div class="grp"><h3 class="sub">Delivery</h3>${row(`<span class="ico-c">${ic('pin')}</span>`, 'Saved addresses', 'Work · Elnet (default) · 3 saved', ic('chev'), go('c-addresses'))}${row(`<span class="ico-c">${ic('clock')}</span>`, 'Preferred slot', '12:30–1:00 PM', ic('chev'))}</div>
      <div class="grp"><h3 class="sub">Meals</h3>${row(`<span class="ico-c">${fm('nv')}</span>`, 'Usual meal', 'Non-veg (highlighted for you)', ic('chev'))}${row(`<span class="ico-c">${kh('happy', 'xs')}</span>`, 'What should Kutti call you?', 'Rahul', ic('chev'))}</div>
      <div class="grp"><h3 class="sub">Notifications</h3>${row(`<span class="ico-c">${ic('bell')}</span>`, '8:30 PM reminder', 'If you haven\'t chosen yet', toggle(true))}</div>
      <div class="grp">${row(`<span class="ico-c">${ic('chat')}</span>`, 'Help & WhatsApp', '', ic('chev'))}${row(`<span class="ico-c">${ic('info')}</span>`, 'Privacy policy', '', ic('chev'))}</div>${btn('Sign out', 'text full danger-t')}</div>`, { tabs: tabsC('c-profile') }),
    loading: LOADING.list('Profile', null, tabsC('c-profile')), error: ERROR('Profile', null, tabsC('c-profile')),
  } });

// ===== OWNER =====
const ohead = (title, line2, kst = 'happy', right = '') => `<section class="ohead">${status(true)}<div class="hrow">${kh(kst, 'ring sm')}<div class="who"><span class="hi">HomeBite Kitchen</span><b class="dsp">${title}</b></div>${right}</div>${line2 ? `<p class="ksay sm">${line2}</p>` : ''}</section>`;
const count = (mark, label, n, sub = '') => `<div class="cnt">${mark}<span>${label}</span><b class="dsp">${n}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
const money = (paid, ref, net) => `<div class="pstat three"><div><span>Paid</span><b class="dsp">${paid}</b></div><div><span>Refunds</span><b class="dsp">${ref}</b></div><div><span>Net</span><b class="dsp">${net}</b></div></div>`;
add({ id: 'o-today', role: 'o', title: 'Today (owner home)', purpose: 'Tomorrow at a glance: paid meals so far, unfinished payments, money, deliveries to verify, alerts, quick actions.',
  states: {
    default: scr(`${ohead('Good evening', 'Kutti\'s counting: 27 paid meals in 19 orders for Monday so far. 3 people haven\'t finished paying.', 'cooking')}<div class="content">
      <div class="card"><div class="sec"><h3 class="dsp">Monday 1 Dec</h3>${chip('calm', '1h 45m to cutoff', 'clock')}</div><div class="prog"><i style="width:74%"></i></div><p class="hint">19 paid orders · 3 payment not finished · 2 cancelled (refunded) · 1 free meal</p>
      <div class="cnts">${count(fm('veg'), 'Veg', 9)}${count(fm('nv'), 'Chicken', 18)}${count(fm('nv'), 'Fish', 0)}${count(fm('nv'), 'Egg', 0)}</div></div>
      <div class="card"><h3 class="dsp">To verify</h3>${row(`<span class="ico-c warn">?</span>`, 'Arjun M said "not received"', 'Today 12:30 slot · 1 meal · ₹134 · decide refund', ic('chev'), go('o-money'))}${row(`<span class="ico-c bad">!</span>`, '1 refund failed at Razorpay', 'Divya (HB009) · ₹104 · tap to retry', ic('chev'), go('o-money'))}</div>
      <div class="card"><div class="sec"><h3 class="dsp">Money today</h3><a ${go('o-money')}>Details</a></div>${money('₹3,486', '₹446', '₹3,040')}</div>
      <div class="qa">${[['menu', 'Menu', 'o-menu'], ['pot', 'Kitchen', 'o-kitchen'], ['truck', 'Delivery', 'o-delivery'], ['users', 'Customers', 'o-customers'], ['wallet', 'Money', 'o-money'], ['pin', 'Delivery area', 'o-zone']].map(([i, t, g]) => `<button class="qb" ${go(g)}>${ic(i)}<span>${t}</span></button>`).join('')}</div></div>`, { tabs: tabsO('o-today') }),
    empty: scr(`${ohead('Good evening', 'Monday\'s menu isn\'t published yet. Customers expect it at 7 PM.', 'thinking')}<div class="content">${empty('thinking', 'Publish Monday\'s menu', 'Pick a veg dish and at least one non-veg dish. Customers can order and pay as soon as it\'s out.', btn('Publish menu', 'primary', go('o-menu')))}</div>`, { tabs: tabsO('o-today') }),
    cutoff: scr(`${ohead('Orders locked', '31 paid meals in 21 orders for Monday. 3 unpaid orders expired (no charge). Kitchen summary is ready!', 'order-confirmed')}<div class="content"><div class="card"><div class="sec"><h3 class="dsp">Monday 1 Dec</h3>${chip('closed', 'Locked 9:00 PM', 'lock')}</div><div class="cnts">${count(fm('veg'), 'Veg', 10)}${count(fm('nv'), 'Chicken', 21)}${count(fm('nv'), 'Fish', 0)}${count(fm('nv'), 'Egg', 0)}</div>${btn('Open kitchen summary', 'primary full', go('o-kitchen'))}</div></div>`, { tabs: tabsO('o-today') }),
    closed: scr(`${ohead('Kitchen closed tomorrow', 'Karthigai Deepam. No menu, so no orders or payments. Rest well! 🪔', 'surprised')}<div class="content">${empty('surprised', 'No cooking on Monday', 'Customers were told on 28 Nov.', btn('See closures', 'secondary', go('o-closures')))}</div>`, { tabs: tabsO('o-today') }),
    loading: LOADING.list('Today', null, tabsO('o-today')), error: ERROR('Today', null, tabsO('o-today')),
  } });

const pickDish = (kind, name, sides, price, std, photo = true) => `<div class="pd"><span class="pd-ph">${photo ? dish(kind) : `<span class="nophoto">${ic('camera')}</span>`}</span><div class="rt"><span class="type ${kind}">${fm(kind)}${kind === 'veg' ? 'Veg' : 'Non-veg'} · ${price}</span><b>${name}</b><span>${sides}</span></div>${std === 'veg' ? '<button class="mini">Change</button>' : std ? '<span class="def">★ Standard</span>' : '<button class="mini">Make standard</button>'}</div>`;
add({ id: 'o-menu', role: 'o', title: 'Publish tomorrow\'s menu', purpose: 'Pick dishes from the library (1 veg + 1 or more non-veg), mark the standard non-veg (free meals), check prices, publish.',
  states: {
    default: scr(`${top('Monday\'s menu', 'o-today', chip('pa', 'Draft'))}<div class="pad"><h3 class="sub">Veg</h3>${pickDish('veg', 'Sambar Rice Meal', 'Sambar rice • Potato fry • Curd', '₹89', 'veg')}
      <h3 class="sub">Non-veg options</h3>${pickDish('nv', 'Chicken Curry Meal', 'Rice • Chicken curry • Boiled egg', '₹119', true)}${pickDish('nv', 'Egg Curry Meal', 'Rice • Egg curry • Papad', '₹119', false, false)}
      <button class="addrow" ${go('o-dishes')}>${ic('plus')}Add a non-veg option from library</button>
      ${bubble('excited', 'Ready when you are!', '31 customers get the menu right away and can order and pay until 9 PM.')}${btn('Publish menu', 'primary full', 'data-st="success"')}</div>`, { tabs: tabsO('o-menu') }),
    success: scr(`${top('Monday\'s menu', 'o-today', chip('ap', 'Published', 'check'))}<div class="pad center">${empty('celebration', 'Menu sent to 31 customers!', 'Published 6:52 PM. Paid orders appear on Today as they come in. Removing a dish people have paid for refunds them.', btn('Back to Today', 'primary', go('o-today')))}</div>`, { tabs: tabsO('o-menu') }),
    empty: scr(`${top('Monday\'s menu', 'o-today')}<div class="pad center">${empty('thinking', 'Nothing picked yet', 'Add one veg dish and at least one non-veg dish.', btn('Open dish library', 'primary', go('o-dishes')))}</div>`, { tabs: tabsO('o-menu') }),
    closed: scr(`${top('Monday\'s menu', 'o-today')}<div class="pad center">${empty('surprised', 'Monday is a closed day', 'You marked Monday closed (Karthigai Deepam). No menu needed.', btn('See closures', 'secondary', go('o-closures')))}</div>`, { tabs: tabsO('o-menu') }),
    loading: LOADING.list('Monday\'s menu', 'o-today', tabsO('o-menu')), error: ERROR('Monday\'s menu', 'o-today', tabsO('o-menu')),
  } });

const dcard = (kind, name, type, price, photo = true) => `<div class="dc"><span class="dc-ph">${photo ? dish(kind) : `<span class="nophoto">${ic('camera')}<small>Add photo</small></span>`}</span><span class="type ${kind}">${fm(kind)}${type} · ${price}</span><b>${name}</b></div>`;
add({ id: 'o-dishes', role: 'o', title: 'Dish library', purpose: 'Add dishes once (photo, what\'s in the box, allergens, optional calories and spice, optional own price) and reuse on any day.',
  states: {
    default: scr(`${top('Dish library', 'o-menu', `<button class="ib" data-st="add" aria-label="Add dish">${ic('plus')}</button>`)}<div class="pad"><div class="search">${ic('search')}<span>Search dishes</span></div><div class="row-chips">${['All 14', 'Veg 6', 'Chicken 4', 'Fish 2', 'Egg 2'].map((t, i) => `<span class="qt ${i === 0 ? 'on' : ''}">${t}</span>`).join('')}</div>
      <div class="dgrid">${dcard('nv', 'Chicken Curry Meal', 'Chicken', '₹119')}${dcard('veg', 'Sambar Rice Meal', 'Veg', '₹89')}${dcard('nv', 'Egg Curry Meal', 'Egg', '₹119', false)}${dcard('veg', 'Lemon Rice Meal', 'Veg', '₹89', false)}${dcard('nv', 'Chicken Biryani', 'Chicken', '₹139 own price')}${dcard('x', 'Veg Biryani', 'Veg', '₹99 own price')}</div></div>`, { tabs: tabsO('o-menu') }),
    add: scr(`${top('New dish', 'o-dishes')}<div class="pad"><div class="photo-up">${ic('camera')}<b>Add a photo</b><span>Top-down, daylight, steel plate. Camera or gallery.</span></div>
      ${field('Dish name', 'Egg Curry Meal')}<div class="field"><span>Type</span>${seg(['Veg', 'Chicken', 'Fish', 'Egg'], 3)}</div>${field('What\'s in the box', 'Steamed rice • Egg curry • Papad')}
      ${field('Short description', 'Boiled eggs in a tangy tomato-onion gravy.', 'tall')}${field('Price', 'Use non-veg price (₹119) <span class="dd">' + ic('chev') + '</span>')}<div class="field"><span>Contains</span><div class="row-chips">${['Egg', 'Dairy', 'Gluten', 'Nuts'].map((t, i) => `<span class="qt ${i === 0 ? 'on' : ''}">${t}</span>`).join('')}</div></div>
      <div class="two">${field('Calories (optional)', '≈ 540 kcal')}${field('Spice', 'Medium')}</div>${btn('Save dish', 'primary full', 'data-st="default"')}</div>`),
    empty: scr(`${top('Dish library', 'o-menu')}<div class="pad center">${empty('cooking', 'Add your first dish', 'Add each dish once with a photo. Then pick it for any day in seconds.', btn('Add dish', 'primary', 'data-st="add"'))}</div>`, { tabs: tabsO('o-menu') }),
    loading: LOADING.list('Dish library', 'o-menu', tabsO('o-menu')), error: ERROR('Dish library', 'o-menu', tabsO('o-menu')),
  }, extra: { add: 'Add dish' } });

const orow = (id, name, mk, dishT, amt, st, cls) => `<div class="orow"><span class="oid">${id}</span><div class="rt"><b>${name}</b><span>${fm(mk)}${dishT} · ${amt}</span></div>${lab(cls, st)}</div>`;
add({ id: 'o-orders', role: 'o', title: 'Orders', purpose: 'Orders for a date with item counts, filter by status: paid, not paid yet, cancelled, expired, free, delivery issue.',
  states: {
    default: scr(`${top('Orders · Mon 1 Dec', 'o-more')}<div class="pad"><div class="row-chips">${['All 25', 'Paid 19', 'Not paid yet 3', 'Cancelled 2', 'Free 1'].map((t, i) => `<span class="qt ${i === 0 ? 'on' : ''}">${t}</span>`).join('')}</div>
      ${orow('HB007', 'Rahul Kumar · #1061', 'nv', '2 chicken, 1 veg · 12:30', '₹342', 'Paid', 'act')}${orow('HB001', 'Priya S · #1058', 'veg', '1 veg · 12:00', '₹89', 'Paid', 'act')}${orow('HB003', 'Karthik V · #1063', 'nv', '4 chicken · 12:30', '₹501', 'Not paid yet', 'pp')}${orow('HB009', 'Divya R · #1052', 'veg', '1 veg', '₹104', 'Cancelled · refunded', 'pa')}${orow('HB004', 'Sneha P · #1060', 'nv', '1 chicken · 12:30', '₹0', 'Free meal', 'fm2')}</div>`, { tabs: tabsO('o-more') }),
    cutoff: scr(`${top('Orders · Mon 1 Dec', 'o-more')}<div class="pad"><div class="row-chips">${['All 26', 'Confirmed 21', 'Expired 3', 'Cancelled 2'].map((t, i) => `<span class="qt ${i === 0 ? 'on' : ''}">${t}</span>`).join('')}</div>${orow('HB007', 'Rahul Kumar · #1061', 'nv', '2 chicken, 1 veg', '₹342', 'Confirmed', 'act')}${orow('HB003', 'Karthik V · #1063', 'nv', 'Never paid', '₹0', 'Expired', 'pa')}</div>`, { tabs: tabsO('o-more') }),
    empty: scr(`${top('Orders · Mon 1 Dec', 'o-more')}<div class="pad center">${empty('thinking', 'No orders yet', 'Orders appear once the menu is published and people start paying.')}</div>`, { tabs: tabsO('o-more') }),
    loading: LOADING.list('Orders', 'o-more', tabsO('o-more')), error: ERROR('Orders', 'o-more', tabsO('o-more')),
  } });

add({ id: 'o-kitchen', role: 'o', title: 'Kitchen summary', purpose: 'Total meals from paid (confirmed) orders: veg / chicken / fish / egg, per slot. Final at 9 PM.',
  states: {
    default: scr(`${top('Kitchen · Mon 1 Dec', null, chip('closed', 'Final', 'lock'))}<div class="pad">${bubble('cooking', 'Cook exactly 31 meals', '21 paid orders, every one paid. Veg and non-veg are packed separately.')}
      <div class="bigc"><div class="bc v">${fm('veg')}<span>Veg</span><b class="dsp">10</b><small>Sambar rice meal</small></div><div class="bc n">${fm('nv')}<span>Chicken</span><b class="dsp">21</b><small>Chicken curry meal</small></div><div class="bc n z">${fm('nv')}<span>Fish</span><b class="dsp">0</b></div><div class="bc n z">${fm('nv')}<span>Egg</span><b class="dsp">0</b></div></div>
      <table class="tbl"><tr><th>Slot</th><th>Veg</th><th>Chicken</th><th>Orders</th></tr><tr><td>12:00–12:30</td><td>4</td><td>8</td><td>9</td></tr><tr><td>12:30–1:00</td><td>6</td><td>13</td><td>12</td></tr><tr class="t"><td>Total</td><td>10</td><td>21</td><td>21</td></tr></table>
      <p class="hint">Includes 1 free meal. Locked at 9:00 PM Sunday.</p>${btn(`${ic('copy')}Copy summary for WhatsApp`, 'secondary full')}</div>`, { tabs: tabsO('o-kitchen') }),
    empty: scr(`${top('Kitchen · Mon 1 Dec', null, chip('calm', 'So far', 'clock'))}<div class="pad">${bubble('thinking', 'Paid so far', 'Final at 9 PM. Only paid meals count. 3 orders are still being paid.')}<div class="bigc"><div class="bc v">${fm('veg')}<span>Veg</span><b class="dsp">9</b></div><div class="bc n">${fm('nv')}<span>Chicken</span><b class="dsp">18</b></div></div></div>`, { tabs: tabsO('o-kitchen') }),
    closed: scr(`${top('Kitchen · Mon 1 Dec', null)}<div class="pad center">${empty('surprised', 'Closed on Monday', 'Nothing to cook. Enjoy the festival! 🪔')}</div>`, { tabs: tabsO('o-kitchen') }),
    loading: LOADING.list('Kitchen', null, tabsO('o-kitchen')), error: ERROR('Kitchen', null, tabsO('o-kitchen')),
  }, notes: { empty: 'Before 9 PM: live counts of paid meals, labelled "so far".' } });

const drow = (n, name, area, d, km, done) => `<div class="drow"><span class="dn">${n}</span><div class="rt"><b>${name}</b><span>${d} · ${area} · ${km}</span></div>${done ? lab(done === 'ok' ? 'act' : 'pp', done === 'ok' ? 'Delivered' : 'To verify') : `<div class="dbtns"><button class="mini">${ic('send')}</button><button class="mini ok" data-st="success">${ic('check')}</button><button class="mini bad" data-st="issue">!</button></div>`}</div>`;
const dmap = mapSvg(`${mpin(150, 250, '⌂', 'k')}${mpin(205, 150, 1)}${mpin(70, 190, 2)}${mpin(230, 230, 3)}${mpin(110, 90, 4)}`);
add({ id: 'o-delivery', role: 'o', title: 'Delivery (map + list)', purpose: 'Map of today\'s pins (OpenStreetMap), list by slot sorted by distance with Navigate (opens the Google Maps app at the exact coordinates), Delivered, or Problem → To verify.',
  states: {
    default: scr(`${top('Delivery · Today', null, chip('calm', '21 orders'))}<div class="mapwrap mid">${dmap}</div><div class="pad">
      <div class="slot"><div class="sec"><h3 class="dsp">12:00–12:30</h3>${chip('calm', '9 orders · 12 meals')}</div>${drow(1, 'Priya S · 1 veg', 'Tower 1, Elnet', 'Desk 2A', '1.1 km', 'ok')}${drow(2, 'Karthik V · 4 chicken', 'Gate 2, Accenture', 'Ask for Karthik at security', '1.4 km')}</div>
      <div class="slot"><div class="sec"><h3 class="dsp">12:30–1:00</h3>${chip('calm', '12 orders · 19 meals')}</div>${drow(3, 'Rahul Kumar · 2 chicken, 1 veg', 'Tower 2, Elnet', 'Desk 4B · call at reception', '3.2 km')}${drow(4, 'Arjun M · 1 chicken', 'Reception, HCL', '', '3.9 km', 'issue')}</div>
      <p class="hint">${ic('info')} ${ic('send')} opens the Google Maps app at the customer's exact pin. "!" reports a problem; the refund waits for your check in Money.</p></div>`, { tabs: tabsO('o-delivery') }),
    issue: scr(`${top('Report a problem', 'o-delivery')}<div class="pad"><p class="lead"><b>Arjun M · #1059 · 1 × Chicken Curry Meal</b><br><span class="hint">Reception, HCL Tech · 3.9 km · paid ₹134</span></p>
      <div class="field"><span>What happened?</span>${['Couldn\'t reach the customer', 'Wrong or closed address', 'Food spilled / damaged', 'Other'].map((t, i) => `<button class="payopt ${i === 0 ? 'on pick' : 'pick'}"><span class="rt"><b>${t}</b></span><span class="radio"></span></button>`).join('')}</div>
      ${field('Note (optional)', 'Called twice, no answer. Left with security?', 'tall')}${bubble('thinking', 'This goes to "To verify"', 'Check with Arjun, then decide: full refund, part refund or no refund.')}${btn('Send to To verify', 'primary full', go('o-money'))}</div>`),
    success: scr(`${top('Delivery · Today', null)}<div class="pad center">${empty('happy', 'All 21 delivered! 🎉', 'Every lunch reached its desk by 12:58 PM. Feedback requests go out at 2 PM.')}</div>`, { tabs: tabsO('o-delivery') }),
    empty: scr(`${top('Delivery · Today', null)}<div class="pad center">${empty('thinking', 'No deliveries today', 'Paid orders for today show here after last night\'s cutoff.')}</div>`, { tabs: tabsO('o-delivery') }),
    closed: scr(`${top('Delivery · Today', null)}<div class="pad center">${empty('surprised', 'Kitchen closed today', 'No deliveries.')}</div>`, { tabs: tabsO('o-delivery') }),
    loading: LOADING.list('Delivery', null, tabsO('o-delivery')), error: ERROR('Delivery', null, tabsO('o-delivery')),
  }, extra: { issue: 'Report a problem' } });

add({ id: 'o-more', role: 'o', title: 'More', purpose: 'Everything else for the owner.',
  states: { default: scr(`${ohead('More', '', 'welcome')}<div class="content"><div class="card">${[['users', 'Customers', '31 registered · 23 active', 'o-customers'], ['wallet', 'Money & refunds', '₹14,920 this week · 1 to verify', 'o-money'], ['menu', 'Orders', 'By date and status', 'o-orders'], ['camera', 'Dish library', '14 dishes · 3 need photos', 'o-dishes'], ['pin', 'Delivery area & charges', 'Up to 5 km · ₹0 / ₹15 / ₹25', 'o-zone'], ['closed', 'Kitchen closures', 'Pongal · Wed 14 Jan', 'o-closures'], ['gear', 'Settings', 'Prices, slots, times, payments', 'o-settings']].map(([i, t, s, g]) => row(`<span class="ico-c">${ic(i)}</span>`, t, s, ic('chev'), go(g))).join('')}</div>
    ${btn('Switch to customer preview', 'text full', go('c-home'))}</div>`, { tabs: tabsO('o-more') }) } });

const crow = (id, name, main, mcls, tag) => `<div class="custrow" ${go('o-customer')}><span class="ini">${name.split(' ').map((w) => w[0]).join('')}</span><div class="rt"><b>${name} <span class="idp">${id}</span></b><span class="labs">${lab(mcls, main)}${tag ? `<span class="stag">${tag}</span>` : ''}</span></div>${ic('chev')}</div>`;
add({ id: 'o-customers', role: 'o', title: 'Customers', purpose: 'List with automatic main label + secondary tag; search and filter.',
  states: {
    default: scr(`${top('Customers', 'o-more')}<div class="pad"><div class="search">${ic('search')}<span>Name, phone or HB code</span></div><div class="row-chips">${['All 31', 'Active 23', 'Free meal 3', 'New 2', 'Inactive 3'].map((t, i) => `<span class="qt ${i === 0 ? 'on' : ''}">${t}</span>`).join('')}</div>
      ${crow('HB007', 'Rahul Kumar', 'Active', 'act', 'Ordered for tomorrow ✓')}${crow('HB002', 'Arjun M', 'Active', 'act', 'Delivery issue to verify')}${crow('HB003', 'Karthik V', 'Active', 'act', 'Payment not finished')}${crow('HB004', 'Sneha P', 'Free Meal', 'fm2', 'Free meal tomorrow')}${crow('HB006', 'Meera N', 'New Enquiry', 'ne', 'Outside delivery range')}${crow('HB005', 'Vikram T', 'Inactive', 'pa')}</div>`, { tabs: tabsO('o-more') }),
    empty: scr(`${top('Customers', 'o-more')}<div class="pad center">${empty('welcome', 'No customers yet', 'Share the app link in your 7 PM WhatsApp broadcast. New sign-ups appear here.')}</div>`, { tabs: tabsO('o-more') }),
    loading: LOADING.list('Customers', 'o-more', tabsO('o-more')), error: ERROR('Customers', 'o-more', tabsO('o-more')),
  } });

add({ id: 'o-customer', role: 'o', title: 'Customer detail', purpose: 'Label, contact, saved addresses on a map, orders with payment/refund status, goodwill refund, owner note.',
  states: {
    default: scr(`${top('Arjun M', 'o-customers', '<span class="idp">HB002</span>')}<div class="pad"><div class="labs">${lab('act', 'Active')}<span class="stag">Delivery issue to verify</span></div>
      <div class="two">${btn(`${ic('phone')}Call`, 'secondary')}${btn(`${ic('chat')}WhatsApp`, 'secondary')}</div>
      <div class="addrcard"><div class="minimap sm">${mapSvg()}<span class="cpin sm"><i></i></span></div><div class="rt"><b>Work · Reception, HCL Tech</b><span>Sholinganallur · 3.9 km · ₹15</span><a>Navigate</a></div></div>
      <h3 class="sub">Recent orders</h3>${orow('Today', '#1059 · 1 chicken', 'nv', 'Said not received', '₹134', 'To verify', 'pp')}${orow('Fri', '#1031 · 2 biryani', 'nv', 'Delivered', '₹293', 'Paid', 'act')}${orow('Thu', '#1012 · 1 veg', 'veg', 'Delivered', '₹104', 'Paid', 'act')}
      ${btn('Verify today\'s issue', 'primary full', go('o-money'))}${btn('Give a goodwill refund', 'text full')}
      ${field('Owner note', 'Prefers less spicy. Office closes early on Fridays.', 'tall')}</div>`, { tabs: tabsO('o-more') }),
    loading: LOADING.form('Customer', 'o-customers'), error: ERROR('Customer', 'o-customers', tabsO('o-more')),
  } });

const rrow = (name, id, amt, why, st, cls) => `<div class="prow"><div class="rt"><b>${name} <span class="idp">${id}</span></b><span>${amt} · ${why}</span></div>${cls === 'bad' ? `<button class="mini bad" data-st="success">Retry</button>` : lab(cls, st)}</div>`;
add({ id: 'o-money', role: 'o', title: 'Money & refunds', purpose: 'Delivery issues to verify (full / part / no refund), paid / refunds / net, refund list with retry.',
  states: {
    default: scr(`${top('Money', 'o-more', chip('calm', 'Razorpay · test mode'))}<div class="pad">
      <div class="verify"><span class="cap">To verify · 1</span><b>Arjun M <span class="idp">HB002</span> · Order #1059</b><span>1 × Chicken Curry Meal · paid ₹134 (PhonePe)</span>
      <ol class="timeline"><li class="on"><b>You marked it delivered</b><span>Today 12:44 PM · left with security</span></li><li class="on"><b>Arjun said "not received"</b><span>1:05 PM</span></li></ol>
      <div class="two">${btn(`${ic('phone')}Call Arjun`, 'secondary')}${btn(`${ic('chat')}WhatsApp`, 'secondary')}</div>
      <div class="three">${btn('Refund ₹134', 'primary', 'data-st="success"')}${btn('Part', 'secondary')}${btn('No refund', 'text')}</div></div>
      <div class="row-chips">${['Today', 'This week', 'This month'].map((t, i) => `<span class="qt ${i === 1 ? 'on' : ''}">${t}</span>`).join('')}</div>${money('₹14,920', '₹580', '₹14,340')}
      <p class="hint">${ic('info')} 121 paid orders this week. Razorpay pays out to your bank in about 2 working days, minus its fee (you absorb it).</p>
      <h3 class="sub">Refunds this week</h3>${rrow('Divya R', 'HB009', '₹104', 'Cancelled before 9 PM', 'Failed', 'bad')}${rrow('Rahul K', 'HB007', '₹342', 'Cancelled before 9 PM', 'Processed', 'act')}${rrow('Karthik V', 'HB003', '₹134', 'Paid after 9 PM', 'On the way', 'pp')}</div>`, { tabs: tabsO('o-more') }),
    success: scr(`${top('Money', 'o-more')}<div class="pad">${banner('ok', 'thank-you', 'Refund approved · ₹134 to Arjun', 'Razorpay accepted it. Arjun has been told. No more items to verify.')}${money('₹14,920', '₹714', '₹14,206')}</div>`, { tabs: tabsO('o-more') }),
    empty: scr(`${top('Money', 'o-more')}<div class="pad center">${empty('happy', 'No payments yet', 'Payments appear here as soon as customers pay for their lunch.')}</div>`, { tabs: tabsO('o-more') }),
    loading: LOADING.list('Money', 'o-more', tabsO('o-more')), error: ERROR('Money', 'o-more', tabsO('o-more')),
  } });

const slab = (a, b, fee) => `<div class="slab"><span>${a}–${b} km</span><span class="inp sm">₹ ${fee}</span><button class="mini">${ic('x')}</button></div>`;
const zmap = mapSvg(`<circle cx="150" cy="250" r="150" fill="rgba(242,169,0,.10)" stroke="#F2A900" stroke-width="2" stroke-dasharray="6 5"/><circle cx="150" cy="250" r="60" fill="none" stroke="#4A2545" stroke-width="1.5" stroke-dasharray="4 4" opacity=".6"/><circle cx="150" cy="250" r="120" fill="none" stroke="#4A2545" stroke-width="1.5" stroke-dasharray="4 4" opacity=".6"/>${mpin(150, 250, '⌂', 'k')}`);
add({ id: 'o-zone', role: 'o', title: 'Delivery area & charges', purpose: 'Kitchen pin on the map, maximum delivery distance, distance slabs with the chef\'s transport charges, optional free delivery above an amount.',
  states: {
    default: scr(`${top('Delivery area & charges', 'o-more')}<div class="mapwrap mid">${zmap}<span class="maplegend">⌂ Kitchen · rings at 2, 4, 5 km</span></div><div class="pad">
      ${row(`<span class="ico-c">${ic('pin')}</span>`, 'Kitchen location', 'Pinned · Sholinganallur', '<button class="mini">Move pin</button>')}
      <div class="field"><span>Deliver up to</span>${seg(['3 km', '4 km', '5 km', '6 km'], 2)}</div>
      <div class="field"><span>Delivery charge by distance (straight line from your kitchen)</span>${slab(0, 2, 0)}${slab(2, 4, 15)}${slab(4, 5, 25)}<button class="addrow">${ic('plus')}Add a distance band</button></div>
      <div class="row tgrow"><div class="rt"><b>Free delivery above ₹300</b><span>Optional</span></div>${toggle(false)}</div>
      ${bubble('thinking', 'Charges cover your transport', 'Customers see the charge on the map, the menu and checkout before they pay. The free first meal never has a charge.')}${btn('Save', 'primary full', 'data-st="success"')}</div>`, { tabs: tabsO('o-more') }),
    success: scr(`${top('Delivery area & charges', 'o-more')}<div class="pad">${banner('ok', 'happy', 'Saved', 'New charges apply to new orders. Orders already paid keep their charge. 2 saved addresses are now outside the range; those customers will be told.')}</div>`, { tabs: tabsO('o-more') }),
    loading: LOADING.form('Delivery area & charges', 'o-more'), error: ERROR('Delivery area & charges', 'o-more', tabsO('o-more')),
  } });

add({ id: 'o-closures', role: 'o', title: 'Kitchen closures', purpose: 'Mark closed days (≥ 2 days\' notice). Emergency closures refund that day\'s paid orders automatically.',
  states: {
    default: scr(`${top('Closures', 'o-more')}<div class="pad"><h3 class="sub">Upcoming</h3>${row(`<span class="ico-c">${ic('closed')}</span>`, 'Wed 14 Jan · Pongal', 'Customers told on 2 Jan', lab('act', 'Notified'))}
      <h3 class="sub">Add a closed day</h3>${field('Date', 'Mon 15 Dec')}${field('Reason (shown to customers)', 'Family function')}${btn('Close kitchen on Mon 15 Dec', 'primary full', 'data-st="success"')}<p class="hint">No menu is published for a closed day, so nobody can order or pay for it.</p></div>`, { tabs: tabsO('o-more') }),
    emergency: scr(`${top('Closures', 'o-more')}<div class="pad">${field('Date', 'Tomorrow · Tue 2 Dec')}${field('Reason', 'Power cut in the kitchen')}${banner('bad', 'oops', 'Emergency closure', 'Less than 2 days\' notice. 19 paid orders (₹2,886) for tomorrow will be cancelled and refunded automatically, and customers told right now.')}${btn('Yes, close and refund', 'danger full', 'data-st="success"')}${btn('Cancel', 'text full', 'data-st="default"')}</div>`, { tabs: tabsO('o-more') }),
    success: scr(`${top('Closures', 'o-more')}<div class="pad center">${empty('surprised', 'Kitchen closed on Mon 15 Dec', '31 customers told. No menu will go out for that day.', btn('Done', 'primary', 'data-st="default"'))}</div>`, { tabs: tabsO('o-more') }),
    empty: scr(`${top('Closures', 'o-more')}<div class="pad center">${empty('happy', 'No closures planned', 'Add festivals and holidays here at least 2 days ahead.')}</div>`, { tabs: tabsO('o-more') }),
  }, extra: { emergency: 'Emergency warning' } });

const setRow = (t, v, g = '') => `<div class="setrow" ${g ? go(g) : ''}><span>${t}</span><b>${v}</b>${ic('chev')}</div>`;
add({ id: 'o-settings', role: 'o', title: 'Settings', purpose: 'Chef-managed values: meal prices, delivery area & charges, slots, times, orders & payments, free-meal cap, chef, WhatsApp.',
  states: {
    default: scr(`${top('Settings', 'o-more')}<div class="pad"><div class="grp"><h3 class="sub">Prices (per meal)</h3>${setRow('Veg meal', '₹89')}${setRow('Non-veg meal', '₹119')}${setRow('Dishes with their own price', '2', 'o-dishes')}<small class="hint">New prices apply to new orders. Paid orders keep their price.</small></div>
      <div class="grp"><h3 class="sub">Delivery</h3>${setRow('Area & charges', 'Up to 5 km · ₹0 / ₹15 / ₹25', 'o-zone')}${setRow('Slots', '12:00–12:30 · 12:30–1:00')}</div>
      <div class="grp"><h3 class="sub">Daily times (IST)</h3>${setRow('Menu publish', '7:00 PM')}${setRow('Reminder', '8:30 PM')}${setRow('Cutoff', '9:00 PM')}${setRow('Feedback request', '2:00 PM')}</div>
      <div class="grp"><h3 class="sub">Orders & payments</h3>${setRow('Max meals per order', '10')}${setRow('Pay within', '15 min')}${setRow('UPI apps shown first', 'Google Pay, PhonePe')}${setRow('Razorpay', 'Connected · test mode')}</div>
      <div class="grp"><h3 class="sub">Other</h3>${setRow('Free meals per day', '3')}${setRow('Chef profile', 'Chef Lakshmi')}${setRow('WhatsApp number', 'Add number')}</div></div>`, { tabs: tabsO('o-more') }),
    success: scr(`${top('Settings', 'o-more')}<div class="pad">${banner('ok', 'happy', 'Saved', 'Non-veg price is now ₹125 for new orders. Orders already paid keep ₹119.')}</div>`, { tabs: tabsO('o-more') }),
    loading: LOADING.list('Settings', 'o-more', tabsO('o-more')), error: ERROR('Settings', 'o-more', tabsO('o-more')),
  } });

const steps = (n) => `<div class="steps5">${['Kitchen & chef', 'Location', 'Prices & delivery', 'Slots & times', 'Payments'].map((t, i) => `<span class="${i < n ? 'done' : i === n ? 'on' : ''}"><i>${i < n ? '✓' : i + 1}</i>${t}</span>`).join('')}</div>`;
add({ id: 'o-setup', role: 'o', title: 'First-run setup (chef)', purpose: 'Once, when the chef first signs in: kitchen & chef details, kitchen location pin, prices & delivery charges, slots & times, payments. All editable later in Settings.',
  states: {
    default: scr(`${top('Set up your kitchen', null, '<span class="wk">1 of 5</span>')}<div class="pad">${steps(0)}${bubble('welcome', 'Vanakkam! I\'m Kutti, your helper.', 'Let\'s set up your kitchen. Customers will see these details.')}
      <div class="photo-up">${ic('camera')}<b>Chef photo</b><span>A friendly photo for the chef card</span></div>
      ${field('Kitchen name', 'HomeBite Kitchen')}${field('Chef name (shown to customers)', 'Type your name')}${field('One line about your cooking', 'e.g. I cook it the way I cook for my own family.', 'tall')}${field('Owner name', 'Type your name')}${field('WhatsApp number for customers', '<span class="cc">+91</span> 98xxx xxxxx')}
      ${btn('Next: kitchen location', 'primary full', 'data-st="location"')}</div>`),
    location: scr(`${top('Kitchen location', null, '<span class="wk">2 of 5</span>')}<div class="mapwrap mid">${mapSvg()}<div class="mapsearch">${ic('search')}<span>Search your kitchen address</span></div><span class="cpin k"><i></i></span><span class="pinhint">Move the map to your kitchen door</span><button class="gps">${ic('pin')}I'm at the kitchen</button></div>
      <div class="pad">${steps(1)}<div class="locsheet flat"><span class="cap">Kitchen pin</span><b>Your kitchen</b><span>Sholinganallur, Chennai 600119 · exact pin saved</span><div class="row-chips">${chip('calm', 'Distances are measured from here', 'truck')}</div>${btn('Next: prices & delivery', 'primary full', 'data-st="prices"')}</div></div>`),
    prices: scr(`${top('Prices & delivery', null, '<span class="wk">3 of 5</span>')}<div class="pad">${steps(2)}<div class="two">${field('Veg meal price', '₹ 89')}${field('Non-veg meal price', '₹ 119')}</div><small class="hint">You can give any dish its own price later (e.g. biryani).</small>
      <div class="field"><span>Deliver up to (straight line)</span>${seg(['3 km', '4 km', '5 km', '6 km'], 2)}</div>
      <div class="field"><span>Delivery charge for your transport</span>${slab(0, 2, 0)}${slab(2, 4, 15)}${slab(4, 5, 25)}</div>
      ${bubble('thinking', 'One charge per order', 'However many meals are in it. The free first meal never has a charge.')}${btn('Next: slots & times', 'primary full', 'data-st="times"')}</div>`),
    times: scr(`${top('Slots & times', null, '<span class="wk">4 of 5</span>')}<div class="pad">${steps(3)}<div class="grp"><h3 class="sub">Delivery slots</h3>${setRow('Slot 1', '12:00–12:30')}${setRow('Slot 2', '12:30–1:00')}<button class="addrow">${ic('plus')}Add a slot</button></div>
      <div class="grp"><h3 class="sub">Every evening (IST)</h3>${setRow('Menu goes out', '7:00 PM')}${setRow('Reminder', '8:30 PM')}${setRow('Orders close', '9:00 PM')}${setRow('Feedback request', '2:00 PM')}</div>
      <div class="grp"><h3 class="sub">Limits</h3>${setRow('Max meals per order', '10')}${setRow('Free first meals per day', '3')}</div>${btn('Next: payments', 'primary full', 'data-st="payments"')}</div>`),
    payments: scr(`${top('Payments', null, '<span class="wk">5 of 5</span>')}<div class="pad">${steps(4)}${row(`<span class="ico-c">${ic('wallet')}</span>`, 'Razorpay', 'Connected · test mode', lab('act', 'Ready'))}${row(`<span class="ico-c">${ic('phone')}</span>`, 'UPI apps shown first', 'Google Pay, PhonePe', '')}
      ${bubble('winking', 'Test mode for now', 'Customers can try everything without real money. Switch to live after Razorpay approves your KYC.')}${btn('Finish setup', 'accent full', 'data-st="success"')}</div>`),
    success: scr(`${status()}<div class="pad center" style="padding-top:50px">${empty('celebration', 'Your kitchen is ready! 🎉', 'Next: add your dishes with photos, then publish tomorrow\'s menu by 7 PM.', btn('Add dishes', 'primary', go('o-dishes')))}${btn('Go to Today', 'text', go('o-today'))}</div>`),
  }, extra: { location: '2 · Kitchen location', prices: '3 · Prices & delivery', times: '4 · Slots & times', payments: '5 · Payments' } });

S.splice(S.findIndex((x) => x.id === 'o-today'), 0, S.pop()); // setup first in the owner list

// ---------- state labels / docs ----------
const STATES = [['default', 'Default'], ['loading', 'Loading'], ['empty', 'Empty'], ['error', 'Error'], ['success', 'Success'], ['cutoff', 'After cutoff'], ['allowance', 'Allowance used up'], ['pending', 'Payment not finished'], ['closed', 'Kitchen closed']];
const NA = {
  cutoff: 'Not affected by the cutoff', allowance: 'No allowances in v1 (pay per meal, spec §17)', pending: 'No payment on this screen', closed: 'Not affected by closures',
  empty: 'Always has content', loading: 'Static screen, no data to load', error: 'Static screen', success: 'No separate success view',
};
const OPEN_Q = [
  'None right now: every owner question is answered (spec.md §18). New ones will appear here if building raises any.',
];
const data = S.map((s) => {
  const keys = Object.keys(s.states);
  const labels = Object.fromEntries([...STATES.filter(([k2]) => keys.includes(k2)), ...Object.entries(s.extra || {})]);
  return { id: s.id, role: s.role, title: s.title, purpose: s.purpose, notes: s.notes || {}, labels, html: s.states };
});

// ---------- page ----------
const css = readFileSync(join(ROOT, 'prototype.css'), 'utf8');
const page = `<title>HomeBite Prototype</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,500..800,100,0;1,9..144,500..800,100,0&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Baloo+2:wght@600;700;800&family=Anek+Tamil:wght@500;600&display=swap">
<style>${css}</style>
${DEFS}
<div class="app">
  <aside class="side">
    <div class="brandrow">${logo(30)}<div><b>HomeBite</b><span>Step 4 · clickable prototype</span></div></div>
    <label class="mselect"><span>Screen</span><select id="pick"></select></label>
    <nav id="list"></nav>
    <details class="oq"><summary>Open questions (${OPEN_Q.length})</summary><ol>${OPEN_Q.map((q) => `<li>${q}</li>`).join('')}</ol></details>
  </aside>
  <main class="stage">
    <div class="phone"><div class="screen" id="screen"></div></div>
  </main>
  <aside class="info">
    <span class="eyebrow" id="role"></span><h2 id="title"></h2><p id="purpose"></p>
    <h3>States</h3><div id="states" class="states"></div><p id="snote" class="snote"></p>
    <p class="tip">Tap anything in the phone: buttons, cards, tabs and back arrows all navigate. Food cards, plans and the skip row can be selected.</p>
  </aside>
</div>
<script>
(() => {
  const D = ${JSON.stringify(data).replace(/</g, '\\u003c')};
  const $ = (s) => document.querySelector(s);
  const byId = Object.fromEntries(D.map((s) => [s.id, s]));
  let cur = null, st = 'default';
  const list = $('#list'), pick = $('#pick');
  const groups = [['c', 'Customer'], ['o', 'Owner']];
  list.innerHTML = groups.map(([r, t]) => '<h4>' + t + '</h4>' + D.filter((s) => s.role === r).map((s) => '<button data-id="' + s.id + '">' + s.title + '</button>').join('')).join('');
  pick.innerHTML = groups.map(([r, t]) => '<optgroup label="' + t + '">' + D.filter((s) => s.role === r).map((s) => '<option value="' + s.id + '">' + s.title + '</option>').join('') + '</optgroup>').join('');
  function render(id, state) {
    const s = byId[id] || D[0]; cur = s; st = s.html[state] ? state : 'default';
    const scr = $('#screen'); scr.innerHTML = s.html[st]; scr.scrollTop = 0; const sc = scr.querySelector('.scroll'); if (sc) sc.scrollTop = 0;
    $('#role').textContent = s.role === 'c' ? 'Customer' : 'Owner'; $('#title').textContent = s.title; $('#purpose').textContent = s.purpose;
    $('#states').innerHTML = Object.entries(s.labels).map(([k, l]) => '<button class="' + (k === st ? 'on' : '') + '" data-st="' + k + '">' + l + '</button>').join('');
    $('#snote').textContent = s.notes[st] || '';
    list.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === s.id));
    pick.value = s.id;
    if (location.hash.slice(1) !== s.id) history.replaceState(null, '', '#' + s.id);
  }
  list.addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) render(b.dataset.id, 'default'); });
  pick.addEventListener('change', () => render(pick.value, 'default'));
  $('#states').addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (b) render(cur.id, b.dataset.st); });
  $('#screen').addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { render(g.dataset.go, g.dataset.st || 'default'); return; }
    const s2 = e.target.closest('[data-st]'); if (s2) { render(cur.id, s2.dataset.st); return; }
    const nx = e.target.closest('[data-next]');
    if (nx) { const sl = [...document.querySelectorAll('#screen .slide')], d = [...document.querySelectorAll('#screen .dots i')]; const i = sl.findIndex((x) => x.classList.contains('on'));
      if (i >= sl.length - 1) { render('c-signin'); return; } sl[i].classList.remove('on'); sl[i + 1].classList.add('on'); d[i].classList.remove('on'); d[i + 1].classList.add('on'); if (i + 1 === sl.length - 1) nx.textContent = 'Get started'; return; }
    const p = e.target.closest('.pick');
    if (p) { const scope = p.closest('.scroll') || document; scope.querySelectorAll('.pick').forEach((x) => { const on = x === p; x.classList.toggle('sel', on); x.classList.toggle('on', on); const pb = x.querySelector('.pick-btn'); if (pb) pb.innerHTML = on ? '${ic('check')}Selected' : 'Choose'; }); }
  });
  addEventListener('hashchange', () => { const id = location.hash.slice(1); if (byId[id] && id !== cur.id) render(id, 'default'); });
  render(byId[location.hash.slice(1)] ? location.hash.slice(1) : 'c-home', 'default');
})();
</script>
`;
writeFileSync(join(ROOT, 'index.html'), `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>\n${page}</body></html>\n`);
const ai = process.argv.indexOf('--artifact');
if (ai > -1 && process.argv[ai + 1]) { mkdirSync(dirname(process.argv[ai + 1]), { recursive: true }); writeFileSync(process.argv[ai + 1], page); }

// ---------- screens.md ----------
let md = `# HomeBite — Screens & States (Step 4)\n\n> Generated by \`brand/prototype/build-prototype.mjs\`. Clickable prototype: [brand/prototype/index.html](brand/prototype/index.html).\n> Built from [spec.md](spec.md) and [style-guide.md](style-guide.md). All names, prices and numbers are seed/sample data.\n\n`;
md += `**${S.filter((s) => s.role === 'c').length} customer screens · ${S.filter((s) => s.role === 'o').length} owner screens.** Every screen was checked against the 8 required states; "n/a" says why a state doesn't apply.\n\n`;
md += `## Navigation\n- **Customer tabs:** Home · My orders · **Kutti** (centre: Kutti's corner + inbox) · Profile. First run: Onboarding → Sign-in → OTP → Registration → Set location (map) → Address details → Free meal → Home. Ordering: Home (add meals) → Cart & checkout → Google Pay / PhonePe → Confirming → Order confirmed → My orders.\n- **Owner tabs:** Today · Menu · Kitchen · Delivery · More (Customers, Money & refunds, Orders, Dish library, Delivery area & charges, Closures, Settings). First sign-in: First-run setup (5 steps).\n\n`;
for (const [r, t] of [['c', 'Customer'], ['o', 'Owner']]) {
  md += `## ${t} screens\n\n`;
  for (const s of S.filter((x) => x.role === r)) {
    md += `### ${s.title} \`${s.id}\`\n${s.purpose}\n\n| State | Designed |\n|---|---|\n`;
    for (const [key, label] of STATES) md += `| ${label} | ${s.states[key] ? (s.notes?.[key] || 'Yes') : `n/a · ${NA[key]}`} |\n`;
    for (const [key, label] of Object.entries(s.extra || {})) md += `| ${label} (extra) | Yes |\n`;
    md += '\n';
  }
}
md += `## Open questions\n${OPEN_Q.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n`;
writeFileSync(join(BRAND, '..', 'screens.md'), md);
console.log(`Wrote prototype/index.html (${S.length} screens) and screens.md`);
