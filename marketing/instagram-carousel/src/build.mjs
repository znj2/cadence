// Builds the 9 Instagram carousel slides as HTML at 1080 × 1350, matching the
// Freebuff design artifact "Cadence — Instagram Carousel" (the editable master).
// Inputs (app screenshot crops) live in marketing/instagram-carousel/assets/.
// Output goes to tmp-shots/carousel/html/ and is screenshotted to PNG by the
// preview browser. Run: node marketing/instagram-carousel/src/build.mjs
import { mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT = join(ROOT, 'tmp-shots/carousel/html');
const CROPS = join(ROOT, 'marketing/instagram-carousel/assets');

const C = {
  bg: '#0f0f0d', stone: '#171714', stone2: '#1d1d19', cream: '#f3f2ee', cream2: '#e6e4dd',
  muted: '#b9b8b0', soft: '#94938b', sage: '#9db99a', sageLine: '#3b4c3b', onCream: '#0f0f0d',
  amber: '#d6a468', blue: '#93aecd', line: '#2a2a26', lineStrong: '#3a3a35', dotIdle: '#3f3f3a',
};
const grid = 'rgba(243,242,238,0.039)';
const ringLine = 'rgba(243,242,238,0.078)';
const chipFill = 'rgba(255,255,255,0.039)';
const chipLine = 'rgba(243,242,238,0.122)';
const sageGlow = 'rgba(68,96,71,0.35)';
const shadowDeep = 'rgba(0,0,0,0.5)';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const ICON = {
  arrowRight: (size, color) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex:none"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  link: (size, color) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex:none"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  star: (size, color) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex:none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
};

function text({ x, y, w, t, size, weight = 400, lh = 1.2, ls = 0, color = C.cream, mono = false, align = 'left' }) {
  const s = [`left:${x}px`, `top:${y}px`, `font-size:${size}px`, `font-weight:${weight}`, `line-height:${lh}`,
    `letter-spacing:${ls}px`, `color:${color}`, `text-align:${align}`];
  if (w != null) s.push(`width:${w}px`);
  if (mono) s.push(`font-family:'JBMono'`);
  return `<div class="abs t" style="${s.join(';')}">${esc(t)}</div>`;
}

function box({ x, y, w, h, bg, radius = 0, style = '', inner = '', rot }) {
  const s = [];
  if (x != null) s.push(`left:${x}px`);
  if (y != null) s.push(`top:${y}px`);
  if (w != null) s.push(`width:${w}px`);
  if (h != null) s.push(`height:${h}px`);
  if (bg) s.push(`background:${bg}`);
  if (radius) s.push(`border-radius:${radius}px`);
  if (rot) s.push(`transform:rotate(${rot}deg)`);
  if (style) s.push(style);
  return `<div class="abs" style="${s.join(';')}">${inner}</div>`;
}

const glow = ({ x, y, w, h }) =>
  box({ x, y, w, h, radius: 9999, style: `background:radial-gradient(closest-side, ${sageGlow}, rgba(15,15,13,0) 100%)` });
const ring = ({ x, y, w, h }) =>
  box({ x, y, w, h, style: `border:1.5px solid ${ringLine};border-radius:50%` });
const gridLines = () => {
  let out = '';
  for (let i = 1; i <= 8; i++) out += box({ x: 120 * i, y: 0, w: 1, h: 1350, bg: grid });
  return out;
};
const ornaments = () => glow({ x: 110, y: -80, w: 940, h: 780 }) + ring({ x: 790, y: -290, w: 620, h: 620 }) + gridLines();

function brand({ y = 66, logo = 44, size = 27, ls = -0.8, osPad = '4px 9px', osSize = 12, osRadius = 8 } = {}) {
  return `<div class="abs" style="left:72px;top:${y}px;display:flex;align-items:center;gap:12px;">
    <img src="img/cadence-icon.png" alt="Cadence app icon" style="width:${logo}px;height:${logo}px;border-radius:${Math.round(logo / 4)}px;display:block;flex:none;">
    <span style="font-size:${size}px;font-weight:600;letter-spacing:${ls}px;line-height:1.1;color:${C.cream};">Cadence</span>
    <span class="mono" style="font-size:${osSize}px;font-weight:500;letter-spacing:1.2px;color:${C.muted};background:${C.stone2};border:1px solid ${C.lineStrong};border-radius:${osRadius}px;padding:${osPad};line-height:1.25;">OS</span>
  </div>`;
}

const counter = (n) =>
  text({ x: 888, y: 80, w: 120, t: `${n} / 09`, size: 15, weight: 500, ls: 1.4, color: C.muted, mono: true, align: 'right' });

const eyebrow = ({ y, label, color }) => `<div class="abs" style="left:72px;top:${y}px;display:flex;align-items:center;gap:14px;">
    <span style="display:block;width:34px;height:2px;border-radius:1px;background:${color};flex:none;"></span>
    <span class="mono" style="font-size:17px;font-weight:500;letter-spacing:2.6px;color:${color};line-height:1.25;">${esc(label)}</span>
  </div>`;

function footer(n, { arrow = true, left = 'CADENCE OS' } = {}) {
  const parts = [
    box({ x: 72, y: 1264, w: 936, h: 1, bg: C.line }),
    text({ x: 72, y: 1280, t: left, size: 13, weight: 500, ls: 1.8, color: C.soft, mono: true }),
  ];
  if (arrow) {
    parts.push(`<div class="abs" style="left:880px;top:1276px;width:128px;display:flex;justify-content:flex-end;align-items:center;gap:8px;">
      <span class="mono" style="font-size:15px;font-weight:500;letter-spacing:1.4px;color:${C.muted};line-height:1.2;">${n} / 09</span>${ICON.arrowRight(16, C.soft)}</div>`);
  } else {
    parts.push(text({ x: 888, y: 1278, w: 120, t: `${n} / 09`, size: 15, weight: 500, ls: 1.4, color: C.muted, mono: true, align: 'right' }));
  }
  return parts.join('');
}

function featureHead({ n, label, h1a, h1b, body }) {
  return [
    ornaments(),
    brand(),
    counter(n),
    eyebrow({ y: 190, label, color: C.sage }),
    text({ x: 72, y: 234, w: 936, t: h1a, size: 82, weight: 700, lh: 1, ls: -4.6, color: C.cream }),
    text({ x: 72, y: 316, w: 936, t: h1b, size: 82, weight: 700, lh: 1, ls: -4.6, color: C.sage }),
    text({ x: 72, y: 428, w: 880, t: body, size: 26, lh: 1.42, ls: -0.1, color: C.muted }),
  ].join('');
}

function shotCard({ bar, img, imgH, alt }) {
  return `<div class="abs" style="left:72px;top:532px;width:936px;border-radius:26px;background:${C.stone};border:1px solid ${C.lineStrong};box-shadow:0 26px 60px -14px ${shadowDeep};overflow:hidden;">
    <div style="height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;background:${C.stone2};">
      <div style="display:flex;align-items:center;gap:14px;">
        <div style="display:flex;align-items:center;gap:7px;">
          <span style="display:block;width:10px;height:10px;border-radius:50%;background:${C.dotIdle};"></span>
          <span style="display:block;width:10px;height:10px;border-radius:50%;background:${C.dotIdle};"></span>
          <span style="display:block;width:10px;height:10px;border-radius:50%;background:${C.dotIdle};"></span>
        </div>
        <span class="mono" style="font-size:13px;font-weight:500;letter-spacing:0.6px;color:${C.muted};line-height:1.2;">${esc(bar)}</span>
      </div>
      <span class="mono" style="font-size:12px;font-weight:500;letter-spacing:1.4px;color:${C.soft};line-height:1.2;">DEMO WORKSPACE</span>
    </div>
    <img src="img/${img}" alt="${esc(alt)}" style="display:block;width:936px;height:${imgH}px;object-fit:cover;">
  </div>`;
}

const pill = (label, { pad = '11px 18px', size = 20 } = {}) =>
  `<span style="display:inline-flex;align-items:center;padding:${pad};border-radius:999px;background:${chipFill};border:1px solid ${chipLine};">
    <span style="font-size:${size}px;font-weight:500;line-height:1.2;color:${C.cream2};white-space:nowrap;">${esc(label)}</span>
  </span>`;

/* ------------------------------- Slide 1 ------------------------------- */
const s1 = [
  glow({ x: 140, y: 300, w: 800, h: 800 }),
  ring({ x: 640, y: -190, w: 700, h: 700 }),
  ring({ x: -250, y: 940, w: 540, h: 540 }),
  gridLines(),
  brand({ y: 62, logo: 52, size: 31, ls: -0.9, osPad: '5px 10px', osSize: 14, osRadius: 9 }),
  `<div class="abs" style="left:740px;top:66px;display:flex;align-items:center;gap:10px;padding:11px 18px;border-radius:999px;background:${chipFill};border:1px solid ${chipLine};">
    <span style="display:block;width:8px;height:8px;border-radius:50%;background:${C.sage};flex:none;"></span>
    <span class="mono" style="font-size:15px;font-weight:500;letter-spacing:1.8px;color:${C.cream2};line-height:1.2;white-space:nowrap;">2027 WAITLIST · OPEN</span>
  </div>`,
  `<div class="abs" style="left:72px;top:176px;width:936px;display:flex;align-items:center;justify-content:center;gap:14px;">
    <span style="display:block;width:34px;height:2px;border-radius:1px;background:${C.sage};flex:none;"></span>
    <span class="mono" style="font-size:17px;font-weight:500;letter-spacing:2.6px;color:${C.sage};line-height:1.25;">ONE HONEST SCORE</span>
  </div>`,
  text({ x: 72, y: 220, w: 936, t: '8 goals. 1 score.', size: 116, weight: 700, lh: 0.95, ls: -6.2, color: C.cream, align: 'center' }),
  text({ x: 72, y: 330, w: 936, t: 'Zero guesswork.', size: 116, weight: 700, lh: 0.95, ls: -6.2, color: C.sage, align: 'center' }),
  `<svg class="abs" style="left:320px;top:476px;" width="440" height="440" viewBox="0 0 440 440" aria-hidden="true">
    <circle cx="220" cy="220" r="188" fill="${C.stone}"></circle>
    <circle cx="220" cy="220" r="204" fill="none" stroke="rgba(243,242,238,0.122)" stroke-width="32"></circle>
    <circle cx="220" cy="220" r="204" fill="none" stroke="${C.sage}" stroke-width="32" stroke-dasharray="1268.95 12.82" transform="rotate(-90 220 220)"></circle>
  </svg>`,
  `<span class="abs" style="left:320px;top:588px;width:440px;text-align:center;font-size:170px;font-weight:700;letter-spacing:-7px;line-height:1;color:${C.cream};">99%</span>`,
  `<span class="abs mono" style="left:320px;top:774px;width:440px;text-align:center;font-size:15px;font-weight:500;letter-spacing:2.8px;color:${C.sage};line-height:1.2;">TODAY'S SCORE</span>`,
  text({ x: 72, y: 940, w: 936, t: 'Habits, focus, training, food, water, sleep, screen time and reading — one score for a well-lived day.', size: 28, lh: 1.45, ls: -0.1, color: C.muted, align: 'center' }),
  `<div class="abs" style="left:72px;top:1046px;width:936px;display:flex;justify-content:center;">
    <div style="display:flex;align-items:center;gap:12px;padding:22px 38px;border-radius:999px;background:${C.cream};box-shadow:0 20px 48px -12px ${shadowDeep};">
      <span style="font-size:29px;font-weight:600;letter-spacing:-0.4px;line-height:1.2;color:${C.onCream};white-space:nowrap;">Join the 2027 waitlist</span>${ICON.arrowRight(28, C.onCream)}
    </div>
  </div>`,
  text({ x: 72, y: 1146, w: 936, t: 'Link in bio · One short form · No payment details needed', size: 22, color: C.soft, align: 'center' }),
  `<div class="abs" style="left:72px;top:1196px;width:936px;display:flex;align-items:center;justify-content:center;gap:10px;">
    <span class="mono" style="font-size:14px;font-weight:500;letter-spacing:2.6px;color:${C.muted};line-height:1.2;">SWIPE TO SEE THE APP</span>${ICON.arrowRight(18, C.sage)}
  </div>`,
  footer(1, { left: 'CADENCE OS — MAKE SPACE FOR A WELL-LIVED DAY' }),
].join('');

/* ------------------------------- Slide 2 ------------------------------- */
const leakCard = ({ x, y, rot, dot, label, value, sub }) => `<div class="abs" style="left:${x}px;top:${y}px;width:312px;transform:rotate(${rot}deg);padding:22px 24px;border-radius:22px;background:${C.stone};border:1px solid ${C.lineStrong};box-shadow:0 18px 40px -10px ${shadowDeep};display:flex;flex-direction:column;gap:8px;">
    <div style="display:flex;align-items:center;gap:8px;">
      <span style="display:block;width:8px;height:8px;border-radius:50%;background:${dot};flex:none;"></span>
      <span class="mono" style="font-size:13px;font-weight:500;letter-spacing:1.6px;color:${C.soft};line-height:1.2;">${esc(label)}</span>
    </div>
    <span style="font-size:30px;font-weight:600;letter-spacing:-0.8px;line-height:1.2;color:${C.cream};">${esc(value)}</span>
    <span style="font-size:19px;line-height:1.25;color:${C.soft};">${esc(sub)}</span>
  </div>`;

const s2 = [
  glow({ x: -300, y: -280, w: 860, h: 860 }),
  ring({ x: 800, y: -250, w: 620, h: 620 }),
  gridLines(),
  brand(),
  counter(2),
  eyebrow({ y: 192, label: 'THE PROBLEM', color: C.amber }),
  text({ x: 72, y: 238, w: 936, t: 'Your day is not short.', size: 90, weight: 700, lh: 1, ls: -5, color: C.cream }),
  text({ x: 72, y: 330, w: 936, t: 'It is leaking.', size: 90, weight: 700, lh: 1, ls: -5, color: C.sage }),
  text({ x: 72, y: 468, w: 900, t: 'Five apps. A to-do list you have stopped reading. A timer in another tab. Nothing tells you whether the week actually went well.', size: 28, lh: 1.45, ls: -0.1, color: C.muted }),
  leakCard({ x: 72, y: 668, rot: -4, dot: C.amber, label: 'TO-DO LIST', value: '14 open tasks', sub: 'untouched since Tuesday' }),
  leakCard({ x: 452, y: 636, rot: 3, dot: C.blue, label: 'FOCUS TIMER', value: '23:41 left', sub: 'in another tab' }),
  leakCard({ x: 688, y: 748, rot: -3, dot: C.sage, label: 'GYM LOG', value: 'Skipped legs', sub: 'probably fine' }),
  leakCard({ x: 148, y: 876, rot: 2, dot: C.amber, label: 'HABIT TRACKER', value: '3 days on', sub: 'then 9 days off' }),
  leakCard({ x: 512, y: 952, rot: -2, dot: C.blue, label: 'NOTES APP', value: '17 half-plans', sub: 'no idea which is current' }),
  `<div class="abs" style="left:72px;top:1150px;display:flex;align-items:center;gap:14px;">
    ${ICON.arrowRight(30, C.amber)}
    <span style="font-size:31px;font-weight:500;letter-spacing:-0.5px;line-height:1.2;color:${C.cream2};">Five tabs. No single picture of the day.</span>
  </div>`,
  footer(2),
].join('');

/* ---------------------------- Slides 3 to 7 ---------------------------- */
const s3 = featureHead({
  n: 3, label: 'THE CADENCE WAY', h1a: 'One calm place for', h1b: 'the whole day.',
  body: 'Every goal that matters sits on one screen. Tick it, log it, and watch your day add up.',
}) + shotCard({ bar: 'Overview · Today', img: 'overview.png', imgH: 645, alt: 'Cadence Overview screen' }) + footer(3);

const s4 = featureHead({
  n: 4, label: 'PLAN', h1a: 'Plan the day,', h1b: 'not just the list.',
  body: "Block your hours on a weekly grid, keep events and deadlines on one calendar, and set tomorrow's top tasks tonight.",
}) + shotCard({ bar: 'Planning · Weekly timetable', img: 'planning.png', imgH: 654, alt: 'Cadence Planning screen' }) + footer(4);

const s5 = featureHead({
  n: 5, label: 'STUDY & FOCUS', h1a: 'Protect your', h1b: 'attention.',
  body: 'A focus timer with subjects, calm backgrounds and a study log. Every minute counts toward your daily score.',
}) + shotCard({ bar: 'Study & Focus · Focus timer', img: 'study.png', imgH: 662, alt: 'Cadence Study & Focus screen' }) + footer(5);

const s6 = featureHead({
  n: 6, label: 'HABITS & BODY', h1a: 'Small wins,', h1b: 'made visible.',
  body: 'Habits, water, reading, sleep, screen time, meals and a training split — all in one gentle daily score.',
}) + shotCard({ bar: "Overview · Habits, fuel and today's workout", img: 'habits.png', imgH: 557, alt: 'Cadence Overview habits and workout' })
  + `<div class="abs" style="left:72px;top:1152px;display:flex;align-items:center;gap:14px;">
      <img src="img/mochi-avatar.png" alt="Mochi, a small Shiba Inu companion wearing a ramen bowl outfit" style="width:52px;height:52px;border-radius:50%;display:block;flex:none;">
      <span style="font-size:23px;line-height:1.3;color:${C.muted};">Mochi, your companion, grows with every good day.</span>
    </div>`
  + footer(6);

const s7 = featureHead({
  n: 7, label: 'STATS & PATTERNS', h1a: 'See the patterns.', h1b: 'Keep what works.',
  body: 'A 16-week consistency heatmap, study time by subject, sleep, screen and nutrition trends, and a Weekly Wrap you can share.',
}) + shotCard({ bar: 'Stats · Patterns', img: 'patterns.png', imgH: 662, alt: 'Cadence Stats screen' }) + footer(7);

/* ------------------------------- Slide 8 ------------------------------- */
const priceCard = (kind) => {
  const annual = kind === 'annual';
  const top = annual
    ? `<div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
        <span class="mono" style="font-size:15px;font-weight:500;letter-spacing:2px;color:${C.sage};line-height:1.2;">ANNUAL</span>
        <span style="display:inline-flex;padding:5px 11px;border-radius:999px;background:${C.sage};">
          <span class="mono" style="font-size:12px;font-weight:600;letter-spacing:1.2px;line-height:1.2;color:${C.onCream};">SAVE 37%</span>
        </span>
      </div>`
    : `<span class="mono" style="font-size:15px;font-weight:500;letter-spacing:2px;color:${C.soft};line-height:1.2;">MONTHLY</span>`;
  const price = annual ? '£29.99' : '£3.99';
  const unit = annual ? '/year' : '/month';
  const detail = annual
    ? 'Billed yearly. Locked for life. Works out at £2.50 a month.'
    : 'Billed monthly. Your price is locked for life.';
  const style = annual
    ? `background:linear-gradient(165deg, #1f2e22, ${C.stone});border:1.5px solid ${C.sageLine};`
    : `background:${C.stone};border:1px solid ${C.lineStrong};`;
  return `<div style="width:458px;height:300px;padding:28px 30px;border-radius:26px;${style}display:flex;flex-direction:column;justify-content:space-between;">
    ${top}
    <div style="display:flex;align-items:flex-end;gap:8px;">
      <span style="font-size:76px;font-weight:700;letter-spacing:-3.2px;line-height:1.05;color:${C.cream};">${price}</span>
      <span style="padding-bottom:10px;font-size:24px;line-height:1.2;color:${C.muted};">${unit}</span>
    </div>
    <div style="width:${annual ? 390 : 384}px;font-size:21px;line-height:1.4;color:${C.muted};">${esc(detail)}</div>
  </div>`;
};

const s8 = [
  glow({ x: 140, y: -110, w: 900, h: 820 }),
  ring({ x: 800, y: -280, w: 620, h: 620 }),
  gridLines(),
  brand(),
  counter(8),
  `<div class="abs" style="left:72px;top:190px;display:flex;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;background:${C.cream};">
    ${ICON.star(16, C.onCream)}
    <span class="mono" style="font-size:14px;font-weight:600;letter-spacing:1.8px;line-height:1.2;color:${C.onCream};white-space:nowrap;">FOUNDING 20 MEMBER</span>
  </div>`,
  text({ x: 72, y: 252, w: 936, t: 'Lock in the founding', size: 82, weight: 700, lh: 1, ls: -4.6, color: C.cream }),
  text({ x: 72, y: 334, w: 936, t: 'price for life.', size: 82, weight: 700, lh: 1, ls: -4.6, color: C.sage }),
  text({ x: 72, y: 444, w: 850, t: 'Reserved for the first 20 waitlist members who subscribe after their 7-day free trial.', size: 26, lh: 1.42, ls: -0.1, color: C.muted }),
  `<div class="abs" style="left:72px;top:556px;width:936px;display:flex;gap:20px;">${priceCard('monthly')}${priceCard('annual')}</div>`,
  `<div class="abs" style="left:72px;top:892px;width:936px;padding:26px 30px;border-radius:26px;background:${C.stone};border:1px solid ${C.lineStrong};display:flex;flex-direction:column;gap:16px;">
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <span style="font-size:24px;font-weight:600;letter-spacing:-0.3px;line-height:1.2;color:${C.cream};">Founding spots left</span>
      <span class="mono" style="font-size:20px;font-weight:600;letter-spacing:1px;line-height:1.2;color:${C.sage};">20 of 20</span>
    </div>
    <div style="display:flex;gap:20px;">${Array.from({ length: 20 }, () => `<span style="display:block;width:24px;height:24px;border-radius:8px;background:${C.sage};flex:none;"></span>`).join('')}</div>
    <span style="font-size:20px;line-height:1.3;color:${C.soft};">Founding pricing ends when all 20 spots are filled.</span>
  </div>`,
  `<div class="abs" style="left:72px;top:1088px;display:flex;gap:10px;">
    ${pill('7-day free trial', { pad: '10px 16px' })}${pill('Every feature included', { pad: '10px 16px' })}${pill('No payment details to join', { pad: '10px 16px' })}
  </div>`,
  text({ x: 72, y: 1164, t: 'After the founding 20: standard pricing applies.', size: 22, color: C.soft }),
  footer(8),
].join('');

/* ------------------------------- Slide 9 ------------------------------- */
const s9 = [
  glow({ x: 90, y: 40, w: 900, h: 900 }),
  ring({ x: 640, y: -190, w: 700, h: 700 }),
  ring({ x: -230, y: 910, w: 560, h: 560 }),
  box({ x: 618, y: 92, w: 44, h: 44, bg: sageGlow, radius: 9999 }),
  box({ x: 632, y: 106, w: 16, h: 16, bg: C.sage, radius: 9999 }),
  gridLines(),
  brand({ y: 62, logo: 52, size: 31, ls: -0.9, osPad: '5px 10px', osSize: 14, osRadius: 9 }),
  counter(9),
  eyebrow({ y: 248, label: 'THE 2027 WAITLIST', color: C.sage }),
  text({ x: 72, y: 294, w: 936, t: 'Be first in line', size: 104, weight: 700, lh: 0.98, ls: -5.6, color: C.cream }),
  text({ x: 72, y: 396, w: 936, t: 'for a calmer day.', size: 104, weight: 700, lh: 0.98, ls: -5.6, color: C.sage }),
  text({ x: 72, y: 562, w: 900, t: 'Join the 2027 waitlist and save your place. The first 20 members who subscribe after their trial lock founding pricing for life.', size: 27, lh: 1.45, ls: -0.1, color: C.muted }),
  `<div class="abs" style="left:72px;top:724px;display:flex;align-items:center;gap:12px;padding:24px 40px;border-radius:999px;background:${C.cream};box-shadow:0 20px 48px -12px ${shadowDeep};">
    <span style="font-size:32px;font-weight:600;letter-spacing:-0.4px;line-height:1.2;color:${C.onCream};white-space:nowrap;">Join the 2027 waitlist</span>${ICON.arrowRight(30, C.onCream)}
  </div>`,
  `<div class="abs" style="left:72px;top:856px;display:flex;align-items:center;gap:10px;">
    ${ICON.link(22, C.sage)}
    <span style="font-size:26px;font-weight:600;line-height:1.2;color:${C.cream2};">Link in bio</span>
    <span class="mono" style="font-size:22px;font-weight:500;letter-spacing:0.4px;line-height:1.2;color:${C.soft};">tally.so/r/jex1vE</span>
  </div>`,
  `<div class="abs" style="left:72px;top:950px;width:936px;display:flex;gap:16px;">
    ${[['7-day free trial', 'for waitlist members', 301], ['Founding 20', '£3.99/mo or £29.99/yr, locked for life', 301], ['One short form', 'No payment details needed', 302]]
      .map(([v, s, w]) => `<div style="width:${w}px;height:172px;padding:22px 24px;border-radius:24px;background:${chipFill};border:1px solid ${chipLine};display:flex;flex-direction:column;gap:8px;">
        <span style="font-size:25px;font-weight:600;letter-spacing:-0.4px;line-height:1.2;color:${C.cream};">${esc(v)}</span>
        <span style="font-size:20px;line-height:1.35;color:${C.muted};">${esc(s)}</span>
      </div>`).join('')}
  </div>`,
  `<div class="abs" style="left:72px;top:1180px;display:flex;align-items:center;gap:12px;">
    <img src="img/cadence-icon.png" alt="Cadence app icon" style="width:44px;height:44px;border-radius:11px;display:block;">
    <span style="font-size:22px;line-height:1.3;color:${C.muted};">Cadence OS — make space for a well-lived day.</span>
  </div>`,
  footer(9, { arrow: false }),
].join('');

/* ------------------------------- Output -------------------------------- */
const slides = [s1, s2, s3, s4, s5, s6, s7, s8, s9];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'img'), { recursive: true });
mkdirSync(join(OUT, 'fonts'), { recursive: true });
copyFileSync(join(ROOT, 'public/icons/icon-512.png'), join(OUT, 'img/cadence-icon.png'));
for (const f of ['overview.png', 'planning.png', 'study.png', 'habits.png', 'patterns.png', 'mochi-avatar.png']) {
  copyFileSync(join(CROPS, f), join(OUT, 'img', f));
}
copyFileSync(join(ROOT, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), join(OUT, 'fonts/inter.woff2'));
copyFileSync(join(ROOT, 'node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'), join(OUT, 'fonts/jbmono.woff2'));

const css = `
@font-face{font-family:'Inter';src:url('fonts/inter.woff2') format('woff2');font-weight:100 900;font-style:normal;font-display:block}
@font-face{font-family:'JBMono';src:url('fonts/jbmono.woff2') format('woff2');font-weight:100 800;font-style:normal;font-display:block}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1350px;overflow:hidden;background:${C.bg}}
.slide{position:relative;width:1080px;height:1350px;overflow:hidden;background:${C.bg};font-family:'Inter';color:${C.cream};-webkit-font-smoothing:antialiased;font-kerning:normal}
.abs{position:absolute}
.t{white-space:pre-wrap}
.mono{font-family:'JBMono'}
img{display:block}
`;

slides.forEach((inner, i) => {
  const n = String(i + 1).padStart(2, '0');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Cadence carousel ${n}</title><style>${css}</style></head><body><div class="slide">${inner}</div></body></html>`;
  writeFileSync(join(OUT, `slide-${n}.html`), html);
});
console.log(`Built ${slides.length} slides in ${OUT}`);
