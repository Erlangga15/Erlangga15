import { createHash } from 'node:crypto';

type Link = { label: string; value: string; url: string };
type Item = { name: string; rarity: string };
type Config = { name: string; class: string; tagline: string; about: string; inventory: Item[]; connect: Link[] };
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
  calendar: { totalContributions: number; weeks: { contributionDays: { date: string; contributionLevel: Level }[] }[] };
  pinned: Repo[];
  recent: Repo[];
};
type Stats = { level: number; xp: number; xpNext: number };
type Image = { file: string; svg: string; alt: string; width: string; href?: string };

const C = { bg: '#0e1424', panel: '#16203a', line: '#2c3f66', fg: '#e8edf7', mute: '#8fa1c4', amber: '#f4a63a', teal: '#3ec9b4' };
const FONT = `ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', 'Liberation Mono', monospace`;
const ADVANCE = 0.6;
const W = 960;
const XP_PER_LEVEL = 500;
const MAP_URL = 'https://erlangga.web.id';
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
const JEWEL = ['..#..', '.###.', '#####', '.###.', '..#..'];
const CHEST = ['.######.', '#......#', '########', '#..##..#', '#..##..#', '#......#', '########'];
const MARK = ['##', '##', '##', '##', '..', '##'];
const STAR = ['..#..', '..#..', '#####', '.###.', '.#.#.'];
const LOCK = ['..###..', '.#...#.', '.#...#.', '#######', '###.###', '###.###', '#######'];
const RARITY: Record<string, { ink: string; edge: string }> = {
  LEGENDARY: { ink: C.amber, edge: C.amber },
  RARE: { ink: C.teal, edge: C.teal },
  COMMON: { ink: C.mute, edge: C.line },
};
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

const HEADER_CSS =
  FLICKER +
  '.glow{animation:glow 2.3s ease-in-out infinite}' +
  '.late{animation-delay:-0.9s}' +
  '.cursor{animation:blink 1.1s steps(1) infinite}' +
  '@keyframes glow{0%,100%{opacity:0.75}45%{opacity:1}70%{opacity:0.82}}' +
  '@keyframes blink{50%{opacity:0}}' +
  STILL;

function header(data: Stats, config: Config) {
  const h = 240;
  const torch = (cx: number, late: string) =>
    `<circle class="glow${late}" cx="${cx}" cy="92" r="130" fill="url(#glow)"/>` +
    `<g class="flame${late}">${pixels(FLAME, cx - 18, 64, 6, { a: C.amber, f: C.fg })}</g>` +
    pixels(SCONCE, cx - 18, 112, 6, { m: C.mute, l: C.line });
  const name = config.name.toUpperCase();
  const tagWidth = config.tagline.length * 16 * ADVANCE;
  const tagX = W / 2 - (tagWidth + 13) / 2;
  const segments = 20;
  const filled = Math.floor((data.xp / data.xpNext) * segments);
  const barX = W / 2 - (segments * 19 - 3) / 2;
  const bar = Array.from({ length: segments }, (_, i) =>
    `<rect x="${barX + i * 19 + 0.5}" y="204.5" width="15" height="9" fill="${i < filled ? C.teal : C.panel}" stroke="${i < filled ? C.teal : C.line}"/>`,
  ).join('');
  const nameAttrs = ' text-anchor="middle" font-weight="700" letter-spacing="5"';
  return svg(W, h,
    wall(W, h, torch(104, '') + torch(W - 104, ' late')) +
    text(W / 2 + 3, 115, 48, C.line, name, nameAttrs) +
    text(W / 2, 112, 48, C.fg, name, nameAttrs) +
    text(W / 2, 148, 17, C.amber, `LV.${data.level} ${config.class.toUpperCase()}`, ' text-anchor="middle" font-weight="700" letter-spacing="4"') +
    text(tagX, 182, 16, C.mute, config.tagline, ` textLength="${tagWidth}"`) +
    `<rect class="cursor" x="${tagX + tagWidth + 4}" y="168" width="9" height="17" fill="${C.teal}"/>` +
    text(barX - 12, 213, 12, C.teal, 'XP', ' text-anchor="end" font-weight="700" letter-spacing="1"') +
    bar +
    text(barX + segments * 19 + 9, 213, 12, C.mute, `${data.xp} / ${data.xpNext}`),
    HEADER_CSS,
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const count = (n: number) => n.toLocaleString('en-US');

function dungeon(calendar: Data['calendar']) {
  const h = 262;
  const x0 = 70;
  const y0 = 94;
  const step = 16;
  const tile = (x: number, y: number, level: Level) => `<rect x="${x}" y="${y}" width="13" height="13" rx="2" ${TILE[level]}/>`;
  const right = x0 + calendar.weeks.length * step - 3;
  const months = calendar.weeks.map(({ contributionDays: [first] }, i) => {
    const month = new Date(first.date).getUTCMonth();
    const prev = calendar.weeks[i - 1]?.contributionDays[0];
    const fits = x0 + i * step + MONTHS[month].length * 12 * ADVANCE <= right;
    return prev && fits && new Date(prev.date).getUTCMonth() !== month ? text(x0 + i * step, y0 - 10, 12, C.mute, MONTHS[month]) : '';
  }).join('');
  const days = calendar.weeks.flatMap(({ contributionDays }, i) =>
    contributionDays.map((day) => tile(x0 + i * step, y0 + new Date(day.date).getUTCDay() * step, day.contributionLevel)),
  ).join('');
  const levels = Object.keys(TILE) as Level[];
  const legendX = right - 44 - levels.length * step;
  return svg(W, h,
    panel(W, h) +
    `<g class="flame">${pixels(FLAME, 39, 26, 3, { a: C.amber, f: C.fg })}</g>` +
    text(70, 46, 15, C.amber, 'DUNGEON MAP', ' font-weight="700" letter-spacing="3"') +
    `<text x="${right}" y="46" font-size="15" fill="${C.mute}" text-anchor="end">` +
    `<tspan fill="${C.fg}" font-weight="700">${count(calendar.totalContributions)}</tspan> contributions in the last year</text>` +
    months +
    ['Mon', 'Wed', 'Fri'].map((day, i) => text(36, y0 + (i * 2 + 1) * step + 11, 12, C.mute, day)).join('') +
    `<g id="days">${days}</g>` +
    pixels(ARROW, 36, 226, 2, { '#': C.teal }) +
    text(54, 235, 12, C.mute, new URL(MAP_URL).host) +
    text(legendX - 8, 235, 12, C.mute, 'Less', ' text-anchor="end"') +
    `<g id="legend">${levels.map((level, i) => tile(legendX + i * step, 225, level)).join('')}</g>` +
    text(right - 36, 235, 12, C.mute, 'More'),
    FLICKER + STILL,
  );
}

function inventory(items: Item[]) {
  const cols = 5;
  const slotW = 168;
  const slotH = 64;
  const gap = 12;
  const y0 = 74;
  const h = y0 + Math.ceil(items.length / cols) * (slotH + gap) - gap + 30;
  const slots = items.map(({ name, rarity }, i) => {
    const { ink, edge } = RARITY[rarity];
    const x = 36 + (i % cols) * (slotW + gap);
    const y = y0 + Math.floor(i / cols) * (slotH + gap);
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="${slotW - 1}" height="${slotH - 1}" rx="4" fill="${C.bg}" stroke="${edge}"/>` +
      pixels(JEWEL, x + 16, y + 25, 3, { '#': ink }) +
      text(x + 44, y + 28, 15, C.fg, clip(name, 12), ' font-weight="700"') +
      text(x + 44, y + 47, 11, ink, rarity, ' letter-spacing="2"');
  }).join('');
  return svg(W, h,
    panel(W, h) +
    pixels(CHEST, 36, 26, 3, { '#': C.teal }) +
    text(70, 46, 15, C.amber, 'INVENTORY', ' font-weight="700" letter-spacing="3"') +
    `<text x="${W - 36}" y="46" font-size="15" fill="${C.mute}" text-anchor="end">` +
    `<tspan fill="${C.fg}" font-weight="700">${items.length}</tspan> items</text>` +
    slots,
  );
}

const QW = 480;
const QH = 172;
const DAY = 86_400_000;
const PROFILE_REPO = 'Erlangga15';

function quest(name: string, description: string, language: string, stars: number, status: string) {
  const lines = wrap(description, 50);
  const shown = [lines[0], lines.slice(1).join(' ')].filter(Boolean).map((line) => clip(line, 50));
  const ink = status === 'BERJALAN' ? C.teal : C.mute;
  const badgeW = Math.round(status.length * 8.6 + 20);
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
    `<rect x="${454 - badgeW + 0.5}" y="128.5" width="${badgeW - 1}" height="23" rx="3" fill="none" stroke="${ink}"/>` +
    text(454 - badgeW / 2, 144, 11, ink, status, ' text-anchor="middle" letter-spacing="2"'),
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

const questImage = (repo: Repo | undefined, now: string, file: string): Image => {
  if (!repo) return { file, svg: locked(), alt: 'Locked quest: no public repo in this slot yet.', width: '50%' };
  const description = repo.description?.trim() || 'No description';
  const language = repo.primaryLanguage?.name ?? 'No language';
  const status = Date.parse(now) - Date.parse(repo.pushedAt) <= 30 * DAY ? 'BERJALAN' : 'SELESAI';
  const stars = `${count(repo.stargazerCount)} star${repo.stargazerCount === 1 ? '' : 's'}`;
  return {
    file,
    svg: quest(repo.name, description, language, repo.stargazerCount, status),
    alt: `Quest ${repo.name}: ${status}. ${description.replace(/\.$/, '')}. ${language}, ${stars}.`,
    width: '50%',
    href: repo.url,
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

const tag = ({ file, svg, alt, width, href }: Image) => {
  const img = `<img src="assets/${file}?v=${hash(svg)}" width="${width}" alt="${esc(alt)}">`;
  return href ? `<a href="${esc(href)}">${img}</a>` : img;
};

export function render(data: Data, config: Config) {
  const longest = Math.max(...config.connect.map((link) => link.value.length));
  const valueSize = Math.min(14, Math.floor((204 / (longest * ADVANCE)) * 10) / 10);
  const stats = { level: Math.floor(data.allTime / XP_PER_LEVEL) + 1, xp: data.allTime % XP_PER_LEVEL, xpNext: XP_PER_LEVEL };
  for (const { name, rarity } of config.inventory) {
    if (!Object.hasOwn(RARITY, rarity)) throw new Error(`config.json: inventory item ${name} has rarity ${rarity}; use one of ${Object.keys(RARITY).join(', ')}.`);
  }
  const fill = data.recent.filter((repo) => !repo.isFork && repo.name !== PROFILE_REPO);
  const picked = [...new Map([...data.pinned, ...fill].map((repo) => [repo.url, repo])).values()].slice(0, 4);
  const quests = [0, 1, 2, 3].map((i) => questImage(picked[i], data.now, `quest-${i + 1}.svg`));
  const rows: Image[][] = [
    [{
      file: 'header.svg',
      svg: header(stats, config),
      alt: `${config.name}, level ${stats.level} ${config.class}. ${config.tagline}. XP ${stats.xp} of ${stats.xpNext} to level ${stats.level + 1}.`,
      width: '100%',
    }],
    [{
      file: 'dungeon.svg',
      svg: dungeon(data.calendar),
      alt: `Dungeon map of ${config.name}'s GitHub activity: ${count(data.calendar.totalContributions)} contributions in the last year. Opens ${new URL(MAP_URL).host}.`,
      width: '100%',
      href: MAP_URL,
    }],
    [{
      file: 'inventory.svg',
      svg: inventory(config.inventory),
      alt: `Inventory of ${config.inventory.length} items: ${config.inventory.map((item) => `${item.name} (${item.rarity.toLowerCase()})`).join(', ')}.`,
      width: '100%',
    }],
    quests.slice(0, 2),
    quests.slice(2),
    [{ file: 'about.svg', svg: about(config), alt: `About ${config.name}: ${config.about}`, width: '100%' }],
    config.connect.map((link) => {
      const key = link.label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return { file: `connect-${key}.svg`, svg: connect(link, key, valueSize), alt: `${link.label}: ${link.value}`, width: '25%', href: link.url };
    }),
    [{ file: 'footer.svg', svg: footer(), alt: FOOTER, width: '100%' }],
  ];
  const images = rows.flat();
  return {
    svgs: Object.fromEntries(images.map((image) => [image.file, image.svg])),
    readme: rows.map((row) => `<p align="center">${row.map(tag).join('')}</p>`).join('\n\n') + '\n',
  };
}
