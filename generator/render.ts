import { createHash } from 'node:crypto';
import { bestDay, streak, today, type Language } from './stats.ts';

type Link = { label: string; value: string; url: string };
type Config = { name: string; class: string; tagline: string; about: string; connect: Link[] };
type Level = 'NONE' | 'FIRST_QUARTILE' | 'SECOND_QUARTILE' | 'THIRD_QUARTILE' | 'FOURTH_QUARTILE';
type Repo = {
  name: string;
  url: string;
  description: string | null;
  primaryLanguage: { name: string } | null;
  stargazerCount: number;
  pushedAt: string;
  isFork: boolean;
};
export type Data = {
  now: string;
  allTime: number;
  calendar: { totalContributions: number; weeks: { contributionDays: { date: string; contributionCount: number; contributionLevel: Level }[] }[] };
  pinned: Repo[];
  recent: Repo[];
  createdAt: string;
  languages: Language[];
  stats: { publicRepos: number; stars: number; pullRequests: number; issues: number };
  event: string;
};
type Stats = { level: number; xp: number; xpNext: number };
type Image = { file: string; svg: string; alt: string; width: string; href?: string };

const C = { bg: '#0e1424', panel: '#16203a', line: '#2c3f66', fg: '#e8edf7', mute: '#8fa1c4', amber: '#f4a63a', teal: '#3ec9b4' };
const FONT = `ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', 'Liberation Mono', monospace`;
const ADVANCE = 0.6;
const W = 960;
const XP_PER_LEVEL = 500;
const PAGE_URL = 'https://erlangga15.github.io/Erlangga15/';
const PAGE_NAME = PAGE_URL.replace(/^https:\/\/|\/$/g, '');
const TILE: Record<Level, string> = {
  NONE: `fill="${C.bg}"`,
  FIRST_QUARTILE: `fill="${C.teal}" fill-opacity="0.3"`,
  SECOND_QUARTILE: `fill="${C.teal}" fill-opacity="0.6"`,
  THIRD_QUARTILE: `fill="${C.teal}"`,
  FOURTH_QUARTILE: `fill="${C.amber}"`,
};

const FLAME = ['...a..', '..aa..', '..aaa.', '.aaaa.', '.afaaa', 'aaffaa', 'affffa', '.affa.'];
const SCONCE = ['mmmmmm', '.mmmm.', '..ll..', '..ll..', '..ll..', '.llll.', 'mmmmmm'];
const SCROLL = ['#######.', '#.....##', '.#....#.', '.#.##.#.', '.#....#.', '.#.##.#.', '##....#.', '.#######'];
const ARROW = ['..###', '...##', '..#.#', '.#...', '#....'];
const GEM = ['.#.', '###', '.#.'];
const CHEST = ['.######.', '#......#', '########', '#..##..#', '#..##..#', '#......#', '########'];
const MARK = ['##', '##', '##', '##', '..', '##'];
const STAR = ['..#..', '..#..', '#####', '.###.', '.#.#.'];
const LOCK = ['..###..', '.#...#.', '.#...#.', '#######', '###.###', '###.###', '#######'];
const HERO = ['..aaaa..', '.aaaaaa.', '.a.aa.a.', '..aaaa..', '.tttttt.', 't.tttt.t', '..tttt..', '..a..a..'];
const MOON = ['....aaa....', '..aaaa.....', '.aaaa......', '.aaa.......', 'aaaa.......', 'aaaa.......', 'aaaa.......', '.aaa.......', '.aaaa......', '..aaaa.....', '....aaa....'];
const KITE = ['...a...', '..ada..', '.aadaa.', 'addddda', '.aadaa.', '..ada..', '...a...', '...t...', '....t..', '...t...', '..t....', '...t...'];
const PLAY = ['#..', '##.', '###', '##.', '#..'];
const ICONS: Record<string, string[]> = {
  email: ['########', '##....##', '#.#..#.#', '#..##..#', '#......#', '#......#', '########'],
  linkedin: ['########', '#.######', '########', '#.#....#', '#.#.##.#', '#.#.##.#', '#.#.##.#', '########'],
  portfolio: ['..####..', '.#.##.#.', '#..##..#', '########', '#..##..#', '.#.##.#.', '..####..'],
  instagram: ['.######.', '#.....##', '#..##..#', '#.#..#.#', '#.#..#.#', '#..##..#', '#......#', '.######.'],
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8);

const svg = (w: number, h: number, body: string, css = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
  `<style>text{font-family:${FONT}}${css}</style>${body}</svg>\n`;

const text = (x: number, y: number, size: number, fill: string, content: string, attrs = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}"${attrs}>${esc(content)}</text>`;

const pixels = (rows: string[], x: number, y: number, size: number, colors: Record<string, string>) =>
  rows.flatMap((row, j) => [...row].map((c, i) =>
    colors[c] ? `<rect x="${x + i * size}" y="${y + j * size}" width="${size}" height="${size}" fill="${colors[c]}"/>` : '',
  )).join('');

const panel = (w: number, h: number, fill = C.panel) =>
  `<rect x="4.5" y="0.5" width="${w - 9}" height="${h - 1}" rx="6" fill="${fill}" stroke="${C.line}"/>`;

const wall = (w: number, h: number, inner = '') =>
  `<defs><clipPath id="frame"><rect x="4" width="${w - 8}" height="${h}" rx="6"/></clipPath>` +
  `<pattern id="bricks" width="64" height="32" patternUnits="userSpaceOnUse">` +
  `<path d="M0 1H64M0 17H64M1 1V17M33 17V33" stroke="${C.panel}" stroke-width="2" fill="none"/></pattern>` +
  `<radialGradient id="glow"><stop offset="0" stop-color="${C.amber}" stop-opacity="0.32"/>` +
  `<stop offset="1" stop-color="${C.amber}" stop-opacity="0"/></radialGradient></defs>` +
  `<g clip-path="url(#frame)"><rect width="${w}" height="${h}" fill="${C.bg}"/>` +
  `<rect width="${w}" height="${h}" fill="url(#bricks)"/>${inner}</g>` +
  panel(w, h, 'none');

const wrap = (words: string, max: number) => {
  const lines = [''];
  for (const word of words.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && last.length + 1 + word.length > max) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
};

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : s);

const FLICKER =
  '.flame{transform-box:fill-box;transform-origin:50% 100%;animation:flicker 1.7s ease-in-out infinite}' +
  '@keyframes flicker{0%,100%{transform:scale(1,1)}30%{transform:scale(0.92,1.06)}55%{transform:scale(1.05,0.95)}80%{transform:scale(0.97,1.03)}}';
const STILL = '@media (prefers-reduced-motion: reduce){*{animation:none!important}}';
const PULSE = '.pulse{animation:pulse 2.4s ease-in-out infinite}@keyframes pulse{50%{opacity:0.4}}';

const HEADER_CSS =
  FLICKER +
  PULSE +
  '.glow{animation:glow 2.3s ease-in-out infinite}' +
  '.late{animation-delay:-0.9s}' +
  '.cursor{animation:blink 1.1s steps(1) 4}' +
  '@keyframes glow{0%,100%{opacity:0.75}45%{opacity:1}70%{opacity:0.82}}' +
  '@keyframes blink{50%{opacity:0}}' +
  STILL;

const CH = 12 * ADVANCE;
const badgeW = (label: string, value: string, lead = 0) => Math.round(24 + lead + label.length + (label.length + 1 + value.length) * CH);
const badge = (x: number, w: number, label: string, value: string, ink: string, lead = 0) =>
  `<rect x="${x + 0.5}" y="232.5" width="${w - 1}" height="23" rx="3" fill="${C.bg}" stroke="${ink}"/>` +
  `<text x="${x + 12 + lead}" y="248" font-size="12" fill="${C.fg}"><tspan fill="${ink}" font-weight="700" letter-spacing="1">${label}</tspan> ${esc(value)}</text>`;

function statusRow(year: string, shift: string, event: string) {
  const gap = 12;
  const [startW, shiftW] = [badgeW('START', year), badgeW('SHIFT', shift)];
  const max = Math.floor((W - 72 - startW - shiftW - 2 * gap - badgeW('ACTIVE EVENT', '· ', 14)) / CH);
  const [, what = '', when = ''] = event.match(/^(.*?)( · \w{3} \d{1,2})?$/s) ?? [];
  const cut = what.lastIndexOf(' ') + 1;
  const value = `· ${what.slice(0, cut)}${clip(what.slice(cut), max - when.length - cut)}${when}`;
  const eventW = badgeW('ACTIVE EVENT', value, 14);
  const x = Math.round(W / 2 - (startW + shiftW + eventW + 2 * gap) / 2);
  const ex = x + startW + shiftW + 2 * gap;
  return `<g id="status">` +
    badge(x, startW, 'START', year, C.teal) +
    badge(x + startW + gap, shiftW, 'SHIFT', shift, C.teal) +
    badge(ex, eventW, 'ACTIVE EVENT', value, C.amber, 14) +
    `<rect class="pulse" x="${ex + 12}" y="241" width="6" height="6" fill="${C.amber}"/></g>`;
}

function header(stats: Stats, config: Config, { createdAt, event }: Data) {
  const h = 276;
  const torch = (cx: number, late: string) =>
    `<circle class="glow${late}" cx="${cx}" cy="92" r="130" fill="url(#glow)"/>` +
    `<g class="flame${late}">${pixels(FLAME, cx - 18, 64, 6, { a: C.amber, f: C.fg })}</g>` +
    pixels(SCONCE, cx - 18, 112, 6, { m: C.mute, l: C.line });
  const name = config.name.toUpperCase();
  const tagWidth = config.tagline.length * 16 * ADVANCE;
  const tagX = W / 2 - (tagWidth + 13) / 2;
  const segments = 20;
  const filled = Math.floor((stats.xp / stats.xpNext) * segments);
  const barX = W / 2 - (segments * 19 - 3) / 2;
  const bar = Array.from({ length: segments }, (_, i) =>
    `<rect x="${barX + i * 19 + 0.5}" y="204.5" width="15" height="9" fill="${i < filled ? C.teal : C.panel}" stroke="${i < filled ? C.teal : C.line}"/>`,
  ).join('');
  const nameAttrs = ' text-anchor="middle" font-weight="700" letter-spacing="5"';
  return svg(W, h,
    wall(W, h, torch(104, '') + torch(W - 104, ' late')) +
    text(W / 2 + 3, 115, 48, C.line, name, nameAttrs) +
    text(W / 2, 112, 48, C.fg, name, nameAttrs) +
    text(W / 2, 148, 17, C.amber, `LV.${stats.level} ${config.class.toUpperCase()}`, ' text-anchor="middle" font-weight="700" letter-spacing="4"') +
    text(tagX, 182, 16, C.mute, config.tagline, ` textLength="${tagWidth}"`) +
    `<rect class="cursor" x="${tagX + tagWidth + 4}" y="168" width="9" height="17" fill="${C.teal}"/>` +
    text(barX - 12, 213, 12, C.teal, 'XP', ' text-anchor="end" font-weight="700" letter-spacing="1"') +
    bar +
    text(barX + segments * 19 + 9, 213, 12, C.mute, `${stats.xp} / ${stats.xpNext}`) +
    statusRow(createdAt.slice(0, 4), config.class, event),
    HEADER_CSS,
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const count = (n: number) => n.toLocaleString('en-US');
const tile = (x: number, y: number, level: Level, attrs = '') => `<rect${attrs} x="${x}" y="${y}" width="13" height="13" rx="2" ${TILE[level]}/>`;

const plural = (n: number, word: string) => (n === 1 ? word : `${word}s`);
const monthDay = (date: string) => `${MONTHS[new Date(date).getUTCMonth()]} ${new Date(date).getUTCDate()}`;

const tally = (calendar: Data['calendar']) => {
  const { current, best } = streak(calendar);
  const top = bestDay(calendar);
  const now = today(calendar);
  return [
    { label: 'XP', value: calendar.totalContributions, note: plural(calendar.totalContributions, 'contribution') },
    { label: 'Streak', value: current, note: `${plural(current, 'day')} in a row (best ${count(best)})` },
    { label: 'Best day', value: top.count, note: `on ${monthDay(top.date)}` },
    { label: 'Today', value: now, note: plural(now, 'contribution') },
  ];
};

const SKY_CSS =
  '.t1{animation:twinkle 3.2s ease-in-out infinite}.t2{animation:twinkle 4.4s ease-in-out -1.5s infinite}.t3{animation:twinkle 5.8s ease-in-out -3s infinite}' +
  '@keyframes twinkle{50%{opacity:0.25}}' +
  '.shoot{animation:shoot 9s linear 2s infinite}' +
  '@keyframes shoot{0%,86%{opacity:0;transform:translate(0,0)}89%{opacity:1}96%,100%{opacity:0;transform:translate(-150px,60px)}}' +
  '.drift{animation:drift 40s linear -13s infinite}@keyframes drift{0%{transform:translate(-340px,0)}100%{transform:translate(680px,0)}}' +
  '.bob{animation:bob 3.6s ease-in-out infinite}@keyframes bob{50%{transform:translate(0,5px)}}' +
  '.sheen{animation:sheen 4.8s ease-in-out infinite}@keyframes sheen{0%,50%{transform:translate(0,0)}100%{transform:translate(290px,0)}}';

const STARS = Array.from({ length: 120 }, (_, i) => [24 + Math.round(((i * 0.7548777) % 1) * 908), 66 + Math.round(((i * 0.5698403) % 1) * 94)])
  .filter(([x, y]) => (x > 280 || y < 96) && (x < 846 || y > 110) && (x < 520 || y < 118) && (x < 712 || x > 800 || y < 72))
  .slice(0, 42);

function sky() {
  const button = { x: 36, y: 104, w: 218, h: 30 };
  return `<defs><clipPath id="band"><rect x="20" y="62" width="920" height="104" rx="4"/></clipPath>` +
    `<clipPath id="button"><rect x="${button.x}" y="${button.y}" width="${button.w}" height="${button.h}" rx="3"/></clipPath>` +
    `<linearGradient id="tail"><stop offset="0" stop-color="${C.fg}"/><stop offset="1" stop-color="${C.fg}" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="glow"><stop offset="0" stop-color="${C.amber}" stop-opacity="0.3"/><stop offset="1" stop-color="${C.amber}" stop-opacity="0"/></radialGradient></defs>` +
    `<g id="sky"><rect x="20.5" y="62.5" width="919" height="103" rx="4" fill="${C.bg}" stroke="${C.line}"/><g clip-path="url(#band)">` +
    `<g id="stars">${[1, 2, 3].map((k) => `<g class="t${k}">` +
      STARS.filter((_, i) => i % 3 === k - 1).map(([x, y]) => `<rect x="${x}" y="${y}" width="2" height="2" fill="${C.fg}"/>`).join('') + '</g>').join('')}</g>` +
    `<g id="shooting"><path class="shoot" d="M520 72l24-9.6" stroke="url(#tail)" stroke-width="2" stroke-linecap="round" opacity="0"/></g>` +
    `<g id="moon">${pixels(MOON, 858, 72, 3, { a: C.amber })}</g>` +
    `<g id="kite"><g class="drift"><g class="bob">${pixels(KITE, 300, 68, 2, { a: C.amber, d: C.bg, t: C.teal })}</g></g></g>` +
    `<g id="castle"><circle cx="784" cy="86" r="26" fill="url(#glow)"/>` +
    `<path d="M724 136V92h4v4h4v-4h8v14h4v-4h4v4h4v-4h4v4h4v-4h4v4h4v-4h4v4h4V92h8v4h4v-4h4V136Z" fill="${C.panel}" stroke="${C.line}"/>` +
    `<path d="M753 136v-14a5 5 0 0 1 10 0v14z" fill="${C.bg}"/>` +
    `<rect x="731" y="104" width="2" height="5" fill="${C.amber}"/><rect x="783" y="104" width="2" height="5" fill="${C.amber}"/>` +
    `<g class="flame">${pixels(FLAME, 778, 76, 2, { a: C.amber, f: C.fg })}</g>` +
    `<path d="M500 170C590 150 660 128 758 128C860 128 900 142 944 152V170Z" fill="${C.panel}" stroke="${C.line}"/></g>` +
    `<g id="explore"><rect x="${button.x + 0.5}" y="${button.y + 0.5}" width="${button.w - 1}" height="${button.h - 1}" rx="3" fill="${C.panel}" stroke="${C.teal}"/>` +
    text(button.x + 14, button.y + 19, 12, C.teal, 'EXPLORE THE DUNGEON', ' font-weight="700" letter-spacing="2"') +
    pixels(PLAY, button.x + button.w - 20, button.y + 10, 2, { '#': C.teal }) +
    `<g clip-path="url(#button)"><path class="sheen" d="M${button.x - 44} ${button.y + button.h}l12-${button.h}h16l-12 ${button.h}z" fill="${C.fg}" fill-opacity="0.18"/></g>` +
    pixels(ARROW, 36, 143, 2, { '#': C.teal }) +
    text(54, 152, 12, C.mute, PAGE_NAME) + '</g>' +
    '</g></g>';
}

function dungeon(calendar: Data['calendar'], cards: ReturnType<typeof tally>) {
  const h = 454;
  const x0 = 70;
  const y0 = 196;
  const step = 16;
  const right = x0 + calendar.weeks.length * step - 3;
  const months = calendar.weeks.map(({ contributionDays: [first] }, i) => {
    const month = new Date(first.date).getUTCMonth();
    const prev = calendar.weeks[i - 1]?.contributionDays[0];
    const fits = x0 + i * step + MONTHS[month].length * 12 * ADVANCE <= right;
    return prev && fits && new Date(prev.date).getUTCMonth() !== month ? text(x0 + i * step, y0 - 10, 12, C.mute, MONTHS[month]) : '';
  }).join('');
  const cells = calendar.weeks.flatMap(({ contributionDays }, i) =>
    contributionDays.map((day) => ({ ...day, x: x0 + i * step, y: y0 + new Date(day.date).getUTCDay() * step })),
  );
  const best = bestDay(calendar);
  const peak = best.count ? cells.find((day) => day.date === best.date) : undefined;
  const home = cells[cells.length - 1];
  const path = cells.slice(-(streak(calendar).current + (today(calendar) ? 0 : 1)));
  const loop = (path.length - 1) / 2 + 2;
  const stride = path.length > 1
    ? `.stride{animation:stride ${loop}s steps(1) infinite}@keyframes stride{` +
      path.map((day, i) => `${+((i * 50) / loop).toFixed(3)}%{transform:translate(${day.x - home.x}px,${day.y - home.y}px)}`).join('') +
      '100%{transform:translate(0px,0px)}}'
    : '';
  const levels = Object.keys(TILE) as Level[];
  const legendY = 321;
  const legendX = right - 44 - levels.length * step;
  const cardY = 350;
  const [cardW, gap] = [210, 13];
  return svg(W, h,
    panel(W, h) +
    `<g class="flame">${pixels(FLAME, 39, 26, 3, { a: C.amber, f: C.fg })}</g>` +
    text(70, 46, 15, C.amber, 'DUNGEON MAP', ' font-weight="700" letter-spacing="3"') +
    `<text x="${right}" y="46" font-size="15" fill="${C.mute}" text-anchor="end">` +
    `<tspan fill="${C.fg}" font-weight="700">${count(calendar.totalContributions)}</tspan> contributions in the last year</text>` +
    sky() +
    months +
    ['Mon', 'Wed', 'Fri'].map((day, i) => text(36, y0 + (i * 2 + 1) * step + 11, 12, C.mute, day)).join('') +
    `<g id="days">${cells.map((day) => tile(day.x, day.y, day.contributionLevel)).join('')}</g>` +
    (peak ? `<rect class="pulse" x="${peak.x - 2}" y="${peak.y - 2}" width="17" height="17" rx="3" fill="none" stroke="${C.amber}" stroke-width="2"/>` : '') +
    `<g id="hero"><g class="stride"><rect x="${home.x - 3}" y="${home.y - 3}" width="18" height="18" rx="3" fill="${C.bg}"/>` +
    `${pixels(HERO, home.x - 2, home.y - 2, 2, { a: C.amber, t: C.teal })}</g></g>` +
    tile(37, legendY, 'NONE') +
    `<rect x="35" y="${legendY - 2}" width="17" height="17" rx="3" fill="none" stroke="${C.amber}" stroke-width="2"/>` +
    text(60, legendY + 10, 12, C.mute, 'Best day') +
    pixels(HERO, 140, legendY - 2, 2, { a: C.amber, t: C.teal }) +
    text(164, legendY + 10, 12, C.mute, 'Hero = me walking my streak') +
    text(legendX - 8, legendY + 10, 12, C.mute, 'No commits', ' text-anchor="end"') +
    `<g id="legend">${levels.map((level, i) => tile(legendX + i * step, legendY, level)).join('')}</g>` +
    text(right - 36, legendY + 10, 12, C.mute, 'More') +
    `<g id="cards">${cards.map(({ label, value, note }, i) => {
      const x = 36 + i * (cardW + gap);
      return `<rect x="${x + 0.5}" y="${cardY + 0.5}" width="${cardW - 1}" height="79" rx="4" fill="${C.bg}" stroke="${C.line}"/>` +
        text(x + 16, cardY + 22, 11, C.amber, label.toUpperCase(), ' font-weight="700" letter-spacing="2"') +
        text(x + 16, cardY + 50, 22, C.fg, count(value), ' font-weight="700"') +
        text(x + 16, cardY + 68, 12, C.mute, note);
    }).join('')}</g>`,
    FLICKER + PULSE + SKY_CSS + stride + STILL,
  );
}

type Stat = { label: string; note?: string; value: number; star?: boolean };

const characterStats = (data: Data, stats: Stats, config: Config): Stat[] => [
  { label: 'Level', note: config.class, value: stats.level },
  { label: 'Quests', note: 'public repos', value: data.stats.publicRepos },
  { label: 'Gold', note: 'stars earned', value: data.stats.stars, star: true },
  { label: 'Pull requests', value: data.stats.pullRequests },
  { label: 'Issues opened', value: data.stats.issues },
];

const swatch = (color: string) => (/^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : C.mute);
const percent = (n: number) => `${n.toFixed(1)}%`;

function inventory(languages: Language[], rows: Stat[]) {
  const h = 266;
  const [left, right, gap] = [554, 399, 7];
  const bar = { x: 204, w: 252 };
  const backpack = languages.map(({ name, color, percent: p }, i) => {
    const y = 86 + i * 30;
    return `<rect x="36" y="${y - 10}" width="10" height="10" fill="${swatch(color)}"/>` +
      text(56, y, 14, C.fg, clip(name, 16)) +
      `<rect x="${bar.x}" y="${y - 9}" width="${bar.w}" height="8" rx="2" fill="${C.bg}"/>` +
      `<rect x="${bar.x}" y="${y - 9}" width="${Math.max(2, Math.round(bar.w * p) / 100)}" height="8" rx="2" fill="${swatch(color)}"/>` +
      text(left - 36, y, 14, C.fg, percent(p), ' text-anchor="end" font-weight="700"');
  }).join('');
  const end = right - 36;
  const sheet = rows.map(({ label, note, value, star }, i) => {
    const y = 86 + i * 37;
    const shown = count(value);
    return `<text x="36" y="${y}" font-size="13" fill="${C.mute}" letter-spacing="2">${esc(label.toUpperCase())}` +
      `${note ? `<tspan letter-spacing="0"> · ${esc(clip(note, 16))}</tspan>` : ''}</text>` +
      (star ? pixels(STAR, end - shown.length * 9 - 16, y - 10, 2, { '#': C.amber }) : '') +
      text(end, y, 15, C.amber, shown, ' text-anchor="end" font-weight="700"') +
      (i < rows.length - 1 ? `<path d="M36 ${y + 14.5}H${end}" stroke="${C.line}"/>` : '');
  }).join('');
  return svg(W, h,
    panel(left, h) +
    pixels(CHEST, 36, 26, 3, { '#': C.teal }) +
    text(70, 46, 15, C.amber, 'BACKPACK', ' font-weight="700" letter-spacing="3"') +
    text(left - 36, 46, 13, C.mute, 'languages by code size', ' text-anchor="end"') +
    backpack +
    `<g transform="translate(${left + gap})">` +
    panel(right, h) +
    pixels(HERO, 36, 22, 3, { a: C.amber, t: C.teal }) +
    text(70, 46, 15, C.amber, 'CHARACTER STATS', ' font-weight="700" letter-spacing="3"') +
    sheet + '</g>',
  );
}

const QW = 480;
const QH = 172;
const DAY = 86_400_000;
export const LOGIN = 'Erlangga15';

function quest(name: string, description: string, language: string, stars: number, status: string) {
  const lines = wrap(description, 50);
  const shown = [lines[0], lines.slice(1).join(' ')].filter(Boolean).map((line) => clip(line, 50));
  const ink = status === 'BERJALAN' ? C.teal : C.mute;
  const statusW = Math.round(status.length * 8.6 + 20);
  const starX = Math.round(44 + language.length * 13 * ADVANCE + 24);
  return svg(QW, QH,
    panel(QW, QH) +
    pixels(MARK, 26, 27, 3, { '#': C.amber }) +
    text(44, 44, 18, C.fg, clip(name, 36), ' font-weight="700"') +
    shown.map((line, i) => text(26, 80 + i * 22, 14, C.mute, line)).join('') +
    `<path d="M26 116.5H454" stroke="${C.line}"/>` +
    `<rect x="26" y="135" width="10" height="10" fill="${C.teal}"/>` +
    text(44, 144, 13, C.mute, language) +
    pixels(STAR, starX, 135, 2, { '#': C.amber }) +
    text(starX + 16, 144, 13, C.fg, count(stars)) +
    `<rect x="${454 - statusW + 0.5}" y="128.5" width="${statusW - 1}" height="23" rx="3" fill="none" stroke="${ink}"/>` +
    text(454 - statusW / 2, 144, 11, ink, status, ' text-anchor="middle" letter-spacing="2"'),
  );
}

function locked() {
  return svg(QW, QH,
    `<rect x="4.5" y="0.5" width="${QW - 9}" height="${QH - 1}" rx="6" fill="${C.bg}" stroke="${C.line}" stroke-dasharray="6 5"/>` +
    pixels(LOCK, QW / 2 - 10.5, 46, 3, { '#': C.line }) +
    text(QW / 2, 110, 16, C.mute, 'Locked quest', ' text-anchor="middle" font-weight="700" letter-spacing="1"') +
    text(QW / 2, 134, 13, C.mute, 'A new public repo unlocks this slot', ' text-anchor="middle"'),
  );
}

type Quest = { name: string; url: string; description: string; language: string; stars: number; status: string };

const questOf = (repo: Repo, now: string): Quest => ({
  name: repo.name,
  url: repo.url,
  description: repo.description?.trim() || 'No description',
  language: repo.primaryLanguage?.name ?? 'No language',
  stars: repo.stargazerCount,
  status: Date.parse(now) - Date.parse(repo.pushedAt) <= 30 * DAY ? 'BERJALAN' : 'SELESAI',
});

const stars = (n: number) => `${count(n)} star${n === 1 ? '' : 's'}`;

const questImage = (q: Quest | undefined, file: string): Image => {
  if (!q) return { file, svg: locked(), alt: 'Locked quest: no public repo in this slot yet.', width: '50%' };
  return {
    file,
    svg: quest(q.name, q.description, q.language, q.stars, q.status),
    alt: `Quest ${q.name}: ${q.status}. ${q.description.replace(/\.$/, '')}. ${q.language}, ${stars(q.stars)}.`,
    width: '50%',
    href: q.url,
  };
};

function about(config: Config) {
  const lines = wrap(config.about, 80);
  const h = 92 + lines.length * 30;
  return svg(W, h,
    panel(W, h) +
    pixels(SCROLL, 36, 26, 3, { '#': C.teal }) +
    text(70, 46, 15, C.amber, 'ABOUT', ' font-weight="700" letter-spacing="3"') +
    lines.map((line, i) => text(36, 94 + i * 30, 18, C.fg, line)).join(''),
  );
}

const linkKey = (link: Link) => link.label.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function connect(link: Link, key: string, valueSize: number) {
  const w = 240;
  const h = 100;
  return svg(w, h,
    panel(w, h) +
    pixels(ICONS[key] ?? [], 18, 18, 3, { '#': C.teal }) +
    text(52, 36, 14, C.amber, link.label.toUpperCase(), ' font-weight="700" letter-spacing="2"') +
    pixels(ARROW, w - 30, 18, 2, { '#': C.mute }) +
    text(18, 74, valueSize, C.fg, link.value),
  );
}

const FOOTER = 'Thanks for stopping by, traveler. Progress saved.';

function footer() {
  const h = 64;
  const half = (FOOTER.length * 14 * ADVANCE) / 2;
  return svg(W, h,
    wall(W, h) +
    pixels(GEM, W / 2 - half - 24, 28, 3, { '#': C.amber }) +
    text(W / 2, 37, 14, C.mute, FOOTER, ` text-anchor="middle" textLength="${half * 2}"`) +
    pixels(GEM, W / 2 + half + 15, 28, 3, { '#': C.amber }),
  );
}

export const walk: (from: number[], to: number[], row: number) => number[][] = ([x, y], [tx, ty], row) => {
  const steps = [];
  for (const [ax, ay] of x === tx ? [[tx, ty]] : [[x, row], [tx, row], [tx, ty]]) {
    while (x !== ax || y !== ay) {
      x += Math.sign(ax - x);
      y += Math.sign(ay - y);
      steps.push([x, y]);
    }
  }
  return steps;
};

const T = 10;
const CORRIDOR = 9;
const ROOM_H = 6;
const STACK = 560;
type Room = { id: string; label: string; name: string; x: number; y: number; w: number; icon: [string[], Record<string, string>]; body: string; dashed?: boolean };

const px = (rows: string[], colors: Record<string, string>) =>
  `<svg class="px" width="${rows[0].length * 3}" height="${rows.length * 3}" viewBox="0 0 ${rows[0].length} ${rows.length}" aria-hidden="true">` +
  `${pixels(rows, 0, 0, 1, colors)}</svg>`;

const heading = (icon: string, title: string) => `<h2>${icon}<span>${esc(title)}</span></h2>`;

const questBody = (q: Quest | undefined) =>
  q
    ? heading(px(MARK, { '#': C.amber }), q.name) +
      `<p class="desc">${esc(q.description)}</p>` +
      `<ul class="meta"><li><span class="lang"></span>${esc(q.language)}</li>` +
      `<li>${px(STAR, { '#': C.amber })}${stars(q.stars)}</li>` +
      `<li lang="id" class="status${q.status === 'BERJALAN' ? ' live' : ''}">${q.status}</li></ul>` +
      `<a class="go" href="${esc(q.url)}">Open ${esc(q.name)} on <span class="nw">GitHub${px(ARROW, { '#': C.teal })}</span></a>`
    : heading(px(LOCK, { '#': C.mute }), 'Locked quest') + '<p class="desc">A new public repo unlocks this slot.</p>';

const contributions = (n: number) => `${count(n)} contribution${n === 1 ? '' : 's'}`;

function calendarGrid({ totalContributions, weeks }: Data['calendar']) {
  const bands = 3;
  const per = Math.ceil(weeks.length / bands);
  const [gut, top, band] = [34, 20, 20 + 7 * 16 + 14];
  const at = (i: number) => [gut + (i % per) * 16, Math.floor(i / per) * band + top];
  const month = (i: number) => new Date(weeks[Math.min(i, weeks.length - 1)].contributionDays[0].date).getUTCMonth();
  const labels = weeks.map((_, i) => {
    const [x, y] = at(i);
    const show = i % per ? month(i) !== month(i - 1) : month(i) === month(i + 2);
    return show && x + MONTHS[month(i)].length * 14 * ADVANCE <= gut + per * 16 ? text(x, y - 7, 14, C.mute, MONTHS[month(i)]) : '';
  }).join('') + Array.from({ length: bands }, (_, b) => ['Mon', 'Wed', 'Fri'].map((day, j) => text(0, b * band + top + (j * 2 + 1) * 16 + 11, 13, C.mute, day)).join('')).join('');
  const last = weeks.at(-1)?.contributionDays.at(-1)?.date;
  const rows = [0, 1, 2, 3, 4, 5, 6].map((weekday) => '<g role="row">' + weeks.flatMap(({ contributionDays }, i) =>
    contributionDays.filter(({ date }) => new Date(date).getUTCDay() === weekday).map(({ date, contributionCount, contributionLevel }) => {
      const [x, y] = at(i);
      return tile(x, y + weekday * 16, contributionLevel,
        ` role="gridcell" tabindex="${date === last ? 0 : -1}" data-date="${esc(date)}" aria-label="${esc(`${contributions(contributionCount)} on ${date}`)}"`);
    })).join('') + '</g>');
  return `<p class="desc total"><b>${count(totalContributions)}</b> contributions in the last year</p>` +
    `<svg class="cal" viewBox="0 0 ${gut + per * 16 - 3} ${bands * band - 14}" role="grid" aria-label="Contributions per day in the last year" aria-live="off">` +
    `<g aria-hidden="true">${labels}</g>${rows.join('')}</svg>` +
    `<div class="cal-foot" aria-hidden="true"><p class="day">Pick a day to see its count.</p><p class="key">Less<svg viewBox="0 0 77 13">` +
    (Object.keys(TILE) as Level[]).map((level, i) => tile(i * 16, 0, level)).join('') +
    '</svg>More</p></div>';
}

const GRID_JS =
  `{const cellOf=(el)=>el.getAttribute('role')==='gridcell'?el:null;` +
  `const read=(cell)=>{panel.querySelector('.day').textContent=cell.getAttribute('aria-label')};` +
  `panel.addEventListener('pointerover',(event)=>{const cell=cellOf(event.target);if(cell)read(cell)});` +
  `panel.addEventListener('focusin',(event)=>{const cell=cellOf(event.target);if(!cell)return;` +
  `panel.querySelector('[role="gridcell"][tabindex="0"]').tabIndex=-1;cell.tabIndex=0;read(cell)});` +
  `const STEP={ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1};` +
  `panel.addEventListener('keydown',(event)=>{const cell=cellOf(event.target),step=STEP[event.key];if(!cell||event.altKey||event.ctrlKey||event.metaKey)return;` +
  `if(event.key==='Home'||event.key==='End'){event.preventDefault();cell.parentNode[event.key==='Home'?'firstElementChild':'lastElementChild'].focus();return}` +
  `if(!step)return;event.preventDefault();` +
  `const day=new Date(cell.getAttribute('data-date'));if(Math.abs(step)===1&&day.getUTCDay()===(step>0?6:0))return;` +
  `day.setUTCDate(day.getUTCDate()+step);panel.querySelector('[data-date="'+day.toISOString().slice(0,10)+'"]')?.focus()})}`;

const armory = (languages: Language[], rows: Stat[]) =>
  heading(px(CHEST, { '#': C.teal }), 'Armory') +
  `<h3>Backpack</h3><p class="desc">Languages by code size</p><ul class="langs">` +
  languages.map(({ name, color, percent: p }) =>
    `<li><span class="sw" aria-hidden="true" style="background:${swatch(color)}"></span><span>${esc(name)}</span><b>${percent(p)}</b>` +
    `<span class="bar" aria-hidden="true"><span style="width:${p}%;background:${swatch(color)}"></span></span></li>`,
  ).join('') + '</ul>' +
  `<h3>Character stats</h3><dl class="stats gold">` +
  rows.map(({ label, note, value, star }) =>
    `<div><dt>${esc(label)}${note ? ` · ${esc(note)}` : ''}</dt><dd>${star ? px(STAR, { '#': C.amber }) : ''}${count(value)}</dd></div>`,
  ).join('') + '</dl>';

function page(config: Config, stats: Stats, quests: (Quest | undefined)[], { calendar, createdAt, event }: Data, armoryBody: string) {
  const rooms: Room[] = [
    ...quests.map((q, i) => ({
      id: `quest-${i + 1}`,
      label: `Quest ${i + 1}`,
      name: `Quest ${i + 1}: ${q ? q.name : 'locked'}`,
      x: 1 + i * 8,
      y: 1,
      w: 7,
      icon: (q ? [MARK, { '#': C.amber }] : [LOCK, { '#': C.line }]) as Room['icon'],
      body: questBody(q),
      dashed: !q,
    })),
    {
      id: 'armory', label: 'Armory', name: 'Armory: languages and stats', x: 1, y: 12, w: 9,
      icon: [CHEST, { '#': C.teal }],
      body: armoryBody,
    },
    {
      id: 'hall', label: 'Hall', name: 'Hall: about and connect', x: 12, y: 12, w: 9,
      icon: [SCROLL, { '#': C.teal }],
      body: heading(px(SCROLL, { '#': C.teal }), 'Hall') +
        `<p>${esc(config.about)}</p><h3>Connect</h3><ul class="links">` +
        config.connect.map((link) => {
          const icon = ICONS[linkKey(link)];
          return `<li><a href="${esc(link.url)}">${icon ? px(icon, { '#': C.teal }) : ''}` +
            `<span><b>${esc(link.label)}</b>${esc(link.value)}</span></a></li>`;
        }).join('') + '</ul>',
    },
    {
      id: 'arena', label: 'Arena', name: 'Arena: contributions', x: 23, y: 12, w: 9,
      icon: [FLAME, { a: C.amber, f: C.fg }],
      body: heading(px(FLAME, { a: C.amber, f: C.fg }), 'Arena') +
        `<dl class="cards">${tally(calendar).map(({ label, value, note }) => `<div><dt>${label}</dt><dd><b>${count(value)}</b> ${note}</dd></div>`).join('')}</dl>` +
        calendarGrid(calendar) +
        `<dl class="stats">` +
        `<div><dt>Level</dt><dd>${stats.level} ${esc(config.class)}</dd></div>` +
        `<div><dt>XP</dt><dd>${stats.xp} / ${stats.xpNext}</dd></div></dl>` +
        `<svg class="xp" viewBox="0 0 79 3" aria-hidden="true">` +
        Array.from({ length: 20 }, (_, i) =>
          `<rect x="${i * 4}" width="3" height="3" fill="${i < Math.floor((stats.xp / stats.xpNext) * 20) ? C.teal : C.line}"/>`,
        ).join('') + '</svg>' +
        `<p class="desc">${stats.xpNext - stats.xp} XP to level ${stats.level + 1}</p>`,
    },
  ];
  const doors = rooms.map((r) => r.x + Math.floor(r.w / 2));
  const spots = rooms.map((r, i) => [doors[i], r.y + 3]);
  const start = spots[rooms.findIndex((r) => r.id === 'hall')];
  const map =
    `<svg class="map" viewBox="0 0 ${33 * T} ${19 * T}" role="group" aria-label="Dungeon map" shape-rendering="crispEdges">` +
    `<defs><pattern id="floor" width="${T}" height="${T}" patternUnits="userSpaceOnUse">` +
    `<rect width="${T}" height="${T}" fill="${C.panel}"/><rect width="1" height="1" fill="${C.line}"/></pattern></defs>` +
    `<g fill="url(#floor)"><rect x="${Math.min(...doors) * T}" y="${CORRIDOR * T}" width="${(Math.max(...doors) - Math.min(...doors) + 1) * T}" height="${T}"/>` +
    rooms.map((r, i) => `<rect x="${doors[i] * T}" y="${(r.y < CORRIDOR ? r.y + ROOM_H : CORRIDOR + 1) * T}" width="${T}" height="${2 * T}"/>`).join('') +
    '</g>' +
    rooms.map((r, i) => {
      const [x, y, w, h] = [r.x * T, r.y * T, r.w * T, ROOM_H * T];
      const [rows, colors] = r.icon;
      return `<g class="room" data-room="${r.id}" data-at="${spots[i].join(' ')}" role="button" tabindex="0" aria-label="${esc(r.name)}"${r.id === 'hall' ? ' aria-current="location"' : ''}>` +
        `<rect class="ring" x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}"/>` +
        `<rect class="wall" x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#floor)"${r.dashed ? ' stroke-dasharray="4 3"' : ''}/>` +
        pixels(rows, x + (w - rows[0].length * 2) / 2, y + 12, 2, colors) +
        `<text x="${x + w / 2}" y="${y + h - 11}" text-anchor="middle">${esc(r.label.toUpperCase())}</text></g>`;
    }).join('') +
    `<g id="hero" transform="translate(${start[0] * T + 1} ${start[1] * T + 1})" aria-hidden="true" pointer-events="none">` +
    `${pixels(HERO, 0, 0, 1, { a: C.amber, t: C.teal })}</g></svg>`;
  const css =
    `:root{${Object.entries(C).map(([k, v]) => `--${k}:${v}`).join(';')};color-scheme:dark}` +
    `*{box-sizing:border-box}` +
    `html{background:var(--bg);color:var(--fg);font:100%/1.6 ${FONT};scrollbar-color:var(--line) var(--bg);-webkit-text-size-adjust:100%}` +
    `body{margin:0 auto;max-width:1120px;padding:clamp(20px,5vw,48px) clamp(16px,4vw,40px)}` +
    `::selection{background:var(--amber);color:var(--bg)}` +
    `a{color:var(--teal);text-underline-offset:3px}` +
    `:focus-visible{outline:2px solid var(--amber);outline-offset:3px}` +
    `header{margin-bottom:clamp(20px,4vw,32px)}` +
    `h1{margin:0;font-size:clamp(1.6rem,5vw,2.6rem);line-height:1.15;letter-spacing:.08em;text-transform:uppercase;text-wrap:balance}` +
    `.class{margin:10px 0 0;color:var(--amber);font-weight:700;letter-spacing:.2em;font-size:.85rem}` +
    `.tagline,.hint,.desc,footer{color:var(--mute)}` +
    `.tagline{margin:4px 0 0}` +
    `.badges{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 0;font-size:.8rem}` +
    `.badges li{padding:4px 10px;border:1px solid var(--teal);border-radius:3px;overflow-wrap:anywhere}` +
    `.badges b{color:var(--teal);letter-spacing:.1em}.badges .event{border-color:var(--amber)}.badges .event b{color:var(--amber)}` +
    `.pulse{display:inline-block;width:.5em;height:.5em;margin-right:.6em;background:var(--amber)}${PULSE}${STILL}` +
    `.hint{margin:16px 0 0;font-size:.85rem}` +
    `main{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:20px;align-items:start}` +
    `@media (max-width:${STACK}px){main{grid-template-columns:minmax(0,1fr)}}` +
    `@media (min-width:${STACK + 1}px){.map{position:sticky;top:20px}}` +
    `.map{display:block;width:100%;height:auto;background:var(--bg);border:1px solid var(--line);border-radius:6px}` +
    `.room{cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent}` +
    `.room .wall{stroke:var(--line);stroke-width:2}` +
    `.room text{fill:var(--mute);font:700 10px ${FONT};letter-spacing:1px;pointer-events:none;user-select:none}` +
    `.room .ring{fill:none;stroke:var(--amber);stroke-width:2;visibility:hidden}` +
    `.room:hover .wall{stroke:var(--mute)}.room:hover text{fill:var(--fg)}` +
    `.room[aria-current=location] .wall{stroke:var(--teal)}.room[aria-current=location] text{fill:var(--teal)}` +
    `.room:focus-visible .ring{visibility:visible}` +
    `.panel{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:clamp(18px,3vw,26px);overflow-wrap:anywhere;scroll-margin-top:16px}` +
    `.panel>:first-child{margin-top:0}.panel>:last-child{margin-bottom:0}` +
    `.px{height:1em;width:auto;flex:none}` +
    `h2{display:flex;gap:12px;align-items:center;margin:0 0 12px;font-size:1.25rem;line-height:1.3}` +
    `h2 .px{height:1.2em}` +
    `h3{margin:24px 0 10px;color:var(--amber);font-size:.8rem;letter-spacing:.2em;text-transform:uppercase}` +
    `.panel p{margin:0 0 16px}` +
    `ul{list-style:none;margin:0;padding:0}` +
    `.meta{display:flex;flex-wrap:wrap;gap:10px 20px;align-items:center;margin:0 0 20px;padding-top:16px;border-top:1px solid var(--line);color:var(--mute)}` +
    `.meta li{display:flex;gap:8px;align-items:center}` +
    `.lang{width:.6em;height:.6em;background:var(--teal)}` +
    `.status{padding:2px 8px;border:1px solid var(--mute);border-radius:3px;font-size:.75rem;letter-spacing:.15em}` +
    `.status.live{border-color:var(--teal);color:var(--teal)}` +
    `.go{font-weight:700}` +
    `.go .px{height:.7em;margin-left:8px}.nw{white-space:nowrap}` +
    `.langs{display:grid;gap:14px;margin:0 0 8px}` +
    `.langs li{display:grid;grid-template-columns:auto minmax(0,1fr) auto;column-gap:10px;align-items:center}` +
    `.sw{width:.7em;height:.7em;border-radius:2px}` +
    `.bar{grid-column:1/-1;height:6px;margin-top:6px;background:var(--bg);border-radius:2px;overflow:hidden}.bar span{display:block;height:100%;min-width:2px}` +
    `.stats.gold dt{flex:0 1 auto}.gold dd{flex:none;color:var(--amber)}.gold .px{height:.8em;margin-right:8px}` +
    `.links{display:grid;gap:8px}` +
    `.links a{display:flex;gap:14px;align-items:center;padding:10px 12px;background:var(--bg);border:1px solid var(--line);border-radius:4px;color:var(--fg);text-decoration:none}` +
    `.links a:hover{border-color:var(--teal)}` +
    `.links .px{height:1.3em}` +
    `.links b{display:block;color:var(--amber);font-size:.75rem;letter-spacing:.15em;text-transform:uppercase}` +
    `.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9.5rem),1fr));gap:8px;margin:0 0 20px}` +
    `.cards div{padding:10px 12px;background:var(--bg);border:1px solid var(--line);border-radius:4px}` +
    `.cards dt{color:var(--amber);font-size:.75rem;font-weight:700;letter-spacing:.15em;text-transform:uppercase}` +
    `.cards dd{margin:2px 0 0;color:var(--mute);font-size:.85rem}.cards b{display:block;color:var(--fg);font-size:1.4rem;line-height:1.3}` +
    `.total{text-wrap:balance}.total b{color:var(--fg)}` +
    `.cal{display:block;width:100%;height:auto}` +
    `.cal [role=gridcell]{outline:none;stroke-width:2px;vector-effect:non-scaling-stroke;-webkit-tap-highlight-color:transparent}` +
    `.cal [role=gridcell]:hover{stroke:var(--mute)}` +
    `.cal [role=gridcell]:focus-visible{stroke:var(--amber)}.cal [fill="${C.amber}"]:focus-visible{stroke:var(--fg)}` +
    `.cal-foot{display:flex;flex-wrap:wrap-reverse;justify-content:space-between;gap:4px 16px;margin:10px 0 20px;font-size:.85rem}` +
    `.cal-foot p{margin:0}.key{display:flex;gap:6px;align-items:center;color:var(--mute)}.key svg{height:.8em;width:auto}` +
    `.stats{margin:0 0 16px;border-top:1px solid var(--line)}.stats div{display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid var(--line)}` +
    `.stats dt{color:var(--mute);flex:none}.stats dd{margin:0;font-weight:700;text-align:end}` +
    `.xp{display:block;width:100%;height:auto;margin:0 0 8px}` +
    `footer{margin-top:clamp(28px,5vw,48px);font-size:.85rem}`;
  const script =
    `const panel=document.getElementById('panel');const rooms=[...document.querySelectorAll('.room')];const hero=document.getElementById('hero');` +
    `const stacked=matchMedia('(max-width: ${STACK}px)');const still=matchMedia('(prefers-reduced-motion: reduce)');` +
    `const walk=${walk};let at=${JSON.stringify(start)};let busy=false;` +
    `const place=([x,y])=>hero.setAttribute('transform','translate('+(x*${T}+1)+' '+(y*${T}+1)+')');` +
    `const show=(room)=>{for(const r of rooms){if(r===room)r.setAttribute('aria-current','location');else r.removeAttribute('aria-current')}` +
    `panel.replaceChildren(document.getElementById('room-'+room.dataset.room).content.cloneNode(true));` +
    `if(stacked.matches)panel.scrollIntoView()};` +
    `const go=(steps,room,ms)=>{if(!steps.length){busy=false;return show(room)}place(steps.shift());setTimeout(()=>go(steps,room,ms),ms)};` +
    `const open=(room)=>{if(busy)return;const to=room.dataset.at.split(' ').map(Number);const steps=walk(at,to,${CORRIDOR});at=to;` +
    `if(still.matches){place(to);show(room)}else{busy=true;go(steps,room,Math.min(60,400/steps.length))}};` +
    `for(const room of rooms){room.addEventListener('click',()=>open(room));` +
    `room.addEventListener('keydown',(event)=>{if(event.key!=='Enter'&&event.key!==' ')return;event.preventDefault();open(room)})}`;
  return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    `<title>${esc(config.name)} · Dungeon map</title>\n` +
    `<meta name="description" content="${esc(`${config.name}, ${config.class}. ${config.tagline}.`)}">\n` +
    `<meta name="theme-color" content="${C.bg}">\n<style>${css}</style>\n</head>\n<body>\n` +
    `<header><h1>${esc(config.name)}</h1><p class="class">LV.${stats.level} ${esc(config.class.toUpperCase())}</p>` +
    `<p class="tagline">${esc(config.tagline)}</p>` +
    `<ul class="badges"><li><b>START</b> ${esc(createdAt.slice(0, 4))}</li><li><b>SHIFT</b> ${esc(config.class)}</li>` +
    `<li class="event"><span class="pulse" aria-hidden="true"></span><b>ACTIVE EVENT</b> · ${esc(event)}</li></ul>` +
    `<p class="hint">Pick a room on the map to explore it.</p></header>\n` +
    `<main>${map}\n<section id="panel" class="panel" aria-live="polite">${rooms.find((r) => r.id === 'hall')?.body}</section></main>\n` +
    rooms.map((r) => `<template id="room-${r.id}">${r.body}</template>`).join('\n') + '\n' +
    `<footer><p>${FOOTER} <a href="https://github.com/${LOGIN}">Back to github.com/${LOGIN}</a></p></footer>\n` +
    `<script>${script}${GRID_JS}</script>\n</body>\n</html>\n`;
}

const tag = ({ file, svg, alt, width, href }: Image) => {
  const img = `<img src="assets/${file}?v=${hash(svg)}" width="${width}" alt="${esc(alt)}">`;
  return href ? `<a href="${esc(href)}">${img}</a>` : img;
};

export function render(data: Data, config: Config) {
  const longest = Math.max(...config.connect.map((link) => link.value.length));
  const valueSize = Math.min(14, Math.floor((204 / (longest * ADVANCE)) * 10) / 10);
  const stats = { level: Math.floor(data.allTime / XP_PER_LEVEL) + 1, xp: data.allTime % XP_PER_LEVEL, xpNext: XP_PER_LEVEL };
  const sheet = characterStats(data, stats, config);
  const cards = tally(data.calendar);
  const fill = data.recent.filter((repo) => !repo.isFork && repo.name !== LOGIN);
  const picked = [...new Map([...data.pinned, ...fill].map((repo) => [repo.url, repo])).values()].slice(0, 4);
  const slots = [0, 1, 2, 3].map((i) => picked[i] && questOf(picked[i], data.now));
  const quests = slots.map((q, i) => questImage(q, `quest-${i + 1}.svg`));
  const rows: Image[][] = [
    [{
      file: 'header.svg',
      svg: header(stats, config, data),
      alt: `${config.name}, level ${stats.level} ${config.class}. ${config.tagline}. XP ${stats.xp} of ${stats.xpNext} to level ${stats.level + 1}. ` +
        `Start ${data.createdAt.slice(0, 4)}, shift ${config.class}. Active event: ${data.event}.`,
      width: '100%',
      href: PAGE_URL,
    }],
    [{
      file: 'dungeon.svg',
      svg: dungeon(data.calendar, cards),
      alt: `Dungeon map of ${config.name}'s GitHub activity: ${count(data.calendar.totalContributions)} contributions in the last year. ` +
        `${cards.map(({ label, value, note }) => `${label} ${count(value)} ${note}`).join(', ')}. Opens the interactive dungeon map at ${PAGE_NAME}.`,
      width: '100%',
      href: PAGE_URL,
    }],
    [{
      file: 'inventory.svg',
      svg: inventory(data.languages, sheet),
      alt: `Inventory. Languages by code size: ${data.languages.map((l) => `${l.name} ${percent(l.percent)}`).join(', ')}. ` +
        `Character stats: ${sheet.map(({ label, note, value }) => `${label} ${count(value)}${note ? ` (${note})` : ''}`).join(', ')}.`,
      width: '100%',
    }],
    quests.slice(0, 2),
    quests.slice(2),
    [{ file: 'about.svg', svg: about(config), alt: `About ${config.name}: ${config.about}`, width: '100%' }],
    config.connect.map((link) => {
      const key = linkKey(link);
      return { file: `connect-${key}.svg`, svg: connect(link, key, valueSize), alt: `${link.label}: ${link.value}`, width: '25%', href: link.url };
    }),
    [{ file: 'footer.svg', svg: footer(), alt: FOOTER, width: '100%' }],
  ];
  const images = rows.flat();
  return {
    svgs: Object.fromEntries(images.map((image) => [image.file, image.svg])),
    readme: rows.map((row) => `<p align="center">${row.map(tag).join('')}</p>`).join('\n\n') + '\n',
    page: page(config, stats, slots, data, armory(data.languages, sheet)),
  };
}
