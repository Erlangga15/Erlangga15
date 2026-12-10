import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { render, walk } from './render.ts';

const load = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const config = load('config.json');
const data = load('fixture.json');
const { svgs, readme, page } = render(data, config);

const images = [...readme.matchAll(/<img src="assets\/([\w-]+\.svg)\?v=[0-9a-f]{8}" width="[\d%]+" alt="([^"]+)">/g)]
  .map(([, file, alt]) => ({ file, alt }));

test('README memuat header, dungeon, inventory, 4 quest, about, 4 connect dan footer berurutan dengan alt yang bermakna', () => {
  assert.deepEqual(images.map((i) => i.file), [
    'header.svg',
    'dungeon.svg',
    'inventory.svg',
    'quest-1.svg',
    'quest-2.svg',
    'quest-3.svg',
    'quest-4.svg',
    'about.svg',
    'connect-email.svg',
    'connect-linkedin.svg',
    'connect-portfolio.svg',
    'connect-instagram.svg',
    'footer.svg',
  ]);
  assert.deepEqual(Object.keys(svgs).sort(), images.map((i) => i.file).sort());
  const [header, dungeon, inventory, , , , , about, email, linkedin, portfolio, instagram, footer] = images.map((i) => i.alt);
  assert.equal(inventory, 'Inventory. Languages by code size: TypeScript 65.8%, Python 15.2%, JavaScript 11.4%, HTML 4.3%, CSS 2.7%, Other 0.7%. ' +
    'Character stats: Level 6 (Web Developer), Quests 5 (public repos), Gold 2 (stars earned), Pull requests 340, Issues opened 32.');
  assert.match(header, /Erlangga Hendrika, level 6 Web Developer/);
  assert.match(header, /XP 76 of 500/);
  assert.match(dungeon, /2,233 contributions in the last year/);
  assert.match(about, /^About Erlangga Hendrika: Web developer from Indonesia/);
  assert.equal(email, 'Email: angga.hendrika@gmail.com');
  assert.equal(linkedin, 'LinkedIn: in/erlanggahendrika');
  assert.equal(portfolio, 'Portfolio: erlangga.web.id');
  assert.equal(instagram, 'Instagram: @erlanggahendrika_portofolio');
  assert.match(footer, /Thanks for stopping by/);
});

test('README hanya berisi baris gambar SVG dari assets/, tanpa teks atau badge lain', () => {
  assert.equal(readme.match(/<img /g)?.length, images.length);
  const rest = readme.replace(/<p align="center">((?:<a href="[^"]+">)?<img [^>]+>(?:<\/a>)?)+<\/p>/g, '');
  assert.equal(rest.trim(), '');
});

const TAG = /<(\/?)([\w:-]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;

const wellFormed = (xml: string) => {
  const stack: string[] = [];
  for (const [tag, close, name, , selfClose] of xml.matchAll(TAG)) {
    if (close) assert.equal(stack.pop(), name, `penutup ${tag} tidak cocok`);
    else if (!selfClose) stack.push(name);
  }
  assert.deepEqual(stack, [], 'tag belum ditutup');
  assert.ok(!/&(?!#\d+;|amp;|lt;|gt;|quot;|apos;)/.test(xml), 'entitas mentah');
  const leftover = xml.replace(TAG, '');
  assert.ok(!/[<>]/.test(leftover), 'markup rusak');
};

const PALETTE = ['#0e1424', '#16203a', '#2c3f66', '#e8edf7', '#8fa1c4', '#f4a63a', '#3ec9b4'];
const LANG_COLORS: string[] = data.languages.map((l: { color: string }) => l.color.toLowerCase()).filter((c: string) => !PALETTE.includes(c));

const withoutLanguageColors = (markup: string, element: (color: string) => RegExp) => {
  assert.ok(LANG_COLORS.length >= 5);
  for (const color of LANG_COLORS) {
    assert.equal(markup.split(color).length - 1, 2, `${color} hanya boleh dipakai swatch dan bar bahasa`);
    assert.equal(markup.match(element(color))?.length, 2, `${color} harus berada di swatch dan bar`);
    markup = markup.replace(element(color), '');
  }
  return markup;
};
const PRIVATE = 'zz-private-vault-91c';

test('setiap SVG well-formed, hanya memakai palet Senja, dan animasinya mati pada reduced motion', () => {
  for (const [file, raw] of Object.entries(svgs)) {
    assert.match(raw, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*>[\s\S]*<\/svg>\n$/, file);
    wellFormed(raw);
    const svg = file === 'inventory.svg' ? withoutLanguageColors(raw, (c) => new RegExp(`<rect [^>]*fill="${c}"/>`, 'g')) : raw;
    for (const color of svg.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []) assert.ok(PALETTE.includes(color), `${file}: ${color}`);
    for (const [, value] of svg.matchAll(/(?:fill|stroke|stop-color)[=:]"?([^";}]+)/g)) {
      assert.match(value, /^(#[0-9a-f]{6}|none|url\(#\w+\))$/, `${file}: ${value}`);
    }
    if (/animation/.test(svg)) {
      assert.match(svg, /@media \(prefers-reduced-motion: reduce\)\{\*\{animation:none!important\}\}/, file);
    }
  }
  assert.match(svgs['header.svg'], /@keyframes/);
});

const statusOf = (svg: string) => svg.match(/<g id="status">(.*?)<\/g>/)?.[1] ?? '';
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const STATUS = 'START 2019 SHIFT Web Developer ACTIVE EVENT · Opened a PR in Erlangga15/DTI-FrontEndDevelopment · Dec 9';

test('header memuat baris status START, SHIFT dan ACTIVE EVENT bertanggal "Mon D" tanpa "ago"; alt README memuat ketiganya', () => {
  assert.equal(textOf(statusOf(svgs['header.svg'])), STATUS);
  assert.doesNotMatch(svgs['header.svg'], /\bago\b/);
  assert.match(images[0].alt, /\. Start 2019, shift Web Developer\. Active event: Opened a PR in Erlangga15\/DTI-FrontEndDevelopment · Dec 9\.$/);
  const quiet = render({ ...data, event: 'Quietly questing' }, config);
  assert.equal(textOf(statusOf(quiet.svgs['header.svg'])), 'START 2019 SHIFT Web Developer ACTIVE EVENT · Quietly questing');
});

test('baris status di dalam header, di bawah bar XP, badge tidak bertumpuk; event panjang dipotong dengan tanggal tetap tampil, elemen lain tidak bergeser', () => {
  const long = `Opened a PR in Erlangga15/${'a-really-long-repository-name-'.repeat(4)}end · Dec 10`;
  const outside = (svg: string) => svg.replace(statusOf(svg), '');
  for (const event of [data.event, long, 'Quietly questing']) {
    const svg = render({ ...data, event }, config).svgs['header.svg'];
    const h = Number(svg.match(/^<svg [^>]*height="(\d+)"/)?.[1]);
    const row = statusOf(svg);
    const badges = [...row.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="3"/g)].map((m) => m.slice(1).map(Number));
    const texts = [...row.matchAll(/<text x="([\d.]+)"[^>]*>(.*?)<\/text>/g)].map(([, x, content]) => [Number(x), textOf(content)] as const);
    assert.equal(badges.length, 3, event);
    assert.equal(texts.length, 3, event);
    badges.forEach(([x, y, w, bh], i) => {
      assert.ok(x >= 36 && x + w <= 924, `${event}: badge ${i} keluar sisi (${x}..${x + w})`);
      assert.ok(y > 213.5 + 8 && y + bh <= h - 12, `${event}: badge ${i} y=${y} menimpa bar XP atau tepi bawah`);
      if (i) assert.ok(badges[i - 1][0] + badges[i - 1][2] < x, `${event}: badge ${i} menimpa badge sebelumnya`);
      const [tx, content] = texts[i];
      assert.ok(tx > x && tx + content.length * 12 * 0.6 + 12 <= x + w, `${event}: teks ${content} keluar dari badge`);
    });
    assert.equal(outside(svg), outside(svgs['header.svg']), `${event}: elemen lain di header ikut berubah`);
  }
  const clipped = textOf(statusOf(render({ ...data, event: long }, config).svgs['header.svg']));
  assert.match(clipped, /^START 2019 SHIFT Web Developer ACTIVE EVENT · Opened a PR in Erlangga15\/a-really-long-[\w-]+… · Dec 10$/);
  assert.match(svgs['header.svg'], /<text x="480" y="148" [^>]*>LV\.6 WEB DEVELOPER</);
  assert.match(svgs['header.svg'], /<rect x="[\d.]+" y="204\.5" width="15" height="9"/);
});

test('titik ACTIVE EVENT berdenyut pelan lewat opacity saja dan diam pada reduced motion, di header SVG dan halaman', () => {
  const svg = svgs['header.svg'];
  assert.match(statusOf(svg), /<rect class="pulse" [^>]*fill="#f4a63a"\/>/);
  for (const css of [svg, page.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '']) {
    const [, seconds] = css.match(/\.pulse\{animation:pulse ([\d.]+)s ease-in-out infinite\}/) ?? [];
    assert.ok(Number(seconds) >= 2, `denyut ${seconds}s terlalu cepat`);
    assert.equal(css.match(/@keyframes pulse\{([^{}]*\{[^}]*\})+\}/)?.[0], '@keyframes pulse{50%{opacity:0.4}}');
    assert.ok(css.includes('@media (prefers-reduced-motion: reduce){*{animation:none!important}}'));
  }
});

test('header halaman memuat baris status yang sama sebagai teks, di bawah tagline', () => {
  const header = page.match(/<header>([\s\S]*?)<\/header>/)?.[1] ?? '';
  assert.match(textOf(header), new RegExp(`${config.tagline} ${STATUS} Pick a room`));
  assert.match(header, /<span class="pulse" aria-hidden="true"><\/span>/);
});

test('kursor berkedip berhenti sebelum 5 detik', () => {
  const [, seconds, count] = svgs['header.svg'].match(/\.cursor\{animation:blink ([\d.]+)s steps\(1\) (\d+)\}/) ?? [];
  assert.ok(Number(seconds) * Number(count) < 5);
});

test('SVG tetap well-formed saat teks config memuat & < > " \'', () => {
  const nasty = `Tom & <Jerry> "say" 'hi'`;
  const out = render({ ...data, pinned: [{ ...data.recent[1], name: nasty, description: nasty }], recent: [], languages: [{ name: nasty, color: 'red"/><script>', percent: 100 }] }, {
    ...config,
    name: nasty,
    class: nasty,
    tagline: nasty,
    about: nasty,
    connect: config.connect.map((link: { value: string }) => ({ ...link, value: nasty })),
  });
  for (const svg of Object.values(out.svgs)) wellFormed(svg);
  assert.match(out.svgs['inventory.svg'], /<rect [^>]*fill="#8fa1c4"\/>/, 'warna bahasa tidak valid jatuh ke mute');
});

test('nama file connect tetap aman saat label memuat / dan "', () => {
  const out = render(data, {
    ...config,
    connect: config.connect.map((link: { label: string }) => ({ ...link, label: `${link.label} / "x"` })),
  });
  for (const file of Object.keys(out.svgs)) assert.match(file, /^[a-z0-9-]+\.svg$/);
});

test('setiap kartu connect menggambar ikon pikselnya', () => {
  for (const file of Object.keys(svgs).filter((f) => f.startsWith('connect-'))) {
    assert.match(svgs[file], /<rect x="\d+" y="\d+" width="3" height="3" fill="#3ec9b4"\/>/, file);
  }
});

test('kartu connect mengarah ke email, LinkedIn, portfolio dan Instagram', () => {
  const links = [...readme.matchAll(/<a href="([^"]+)"><img src="assets\/connect-/g)].map(([, href]) => href);
  assert.deepEqual(links, [
    'mailto:angga.hendrika@gmail.com',
    'https://www.linkedin.com/in/erlanggahendrika',
    'https://erlangga.web.id',
    'https://www.instagram.com/erlanggahendrika_portofolio',
  ]);
});

test('level dan bar XP dihitung dari total kontribusi sepanjang akun, 500 XP per level', () => {
  for (const [allTime, level, xp] of [[2576, 6, 76], [0, 1, 0], [499, 1, 499], [500, 2, 0]]) {
    const out = render({ ...data, allTime }, config);
    assert.match(out.readme, new RegExp(`level ${level} Web Developer\\. .* XP ${xp} of 500 to level ${level + 1}\\.`), `total ${allTime}`);
    assert.match(out.svgs['header.svg'], new RegExp(`>LV\\.${level} WEB DEVELOPER<`), `total ${allTime}`);
    assert.match(out.svgs['header.svg'], new RegExp(`>${xp} / 500<`), `total ${allTime}`);
  }
});

test('bar XP header terisi sebanding dengan sisa XP, 20 segmen', () => {
  for (const [allTime, filled] of [[2576, 3], [0, 0], [500, 0], [1250, 10], [999, 19]]) {
    const segments = [...render({ ...data, allTime }, config).svgs['header.svg'].matchAll(/<rect [^>]*width="15" height="9" fill="(#[0-9a-f]{6})"/g)];
    assert.equal(segments.length, 20, `total ${allTime}`);
    assert.equal(segments.filter(([, fill]) => fill === '#3ec9b4').length, filled, `total ${allTime}`);
  }
});

test('peta dungeon menggambar satu petak per hari dengan 5 level warna yang sama dengan legendanya', () => {
  const svg = svgs['dungeon.svg'];
  const days = data.calendar.weeks.flatMap((week: { contributionDays: unknown[] }) => week.contributionDays);
  const tiles = [...(svg.match(/<g id="days"[^>]*>(.*?)<\/g>/)?.[1] ?? '').matchAll(/<rect [^>]*?(fill="[^"]+"[^>]*?)\/>/g)].map(([, style]) => style);
  const legend = [...(svg.match(/<g id="legend">(.*?)<\/g>/)?.[1] ?? '').matchAll(/<rect [^>]*?(fill="[^"]+"[^>]*?)\/>/g)].map(([, style]) => style);
  assert.ok(tiles.length >= 364 && tiles.length <= 371, `${tiles.length} petak`);
  assert.equal(tiles.length, days.length);
  assert.equal(new Set(legend).size, 5);
  const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
  days.forEach((day: { date: string; contributionLevel: string }, i: number) =>
    assert.equal(tiles[i], legend[LEVELS.indexOf(day.contributionLevel)], day.date));
  assert.match(svg, />No commits</);
  assert.match(svg, />More</);
  assert.match(svg, /<rect x="37" y="(\d+)" width="13" height="13" rx="2" fill="#f4a63a"\/><rect x="35" y="\d+" width="17" height="17" rx="3" fill="none" stroke="#f4a63a" stroke-width="2"\/><text [^>]*>Best day</, 'contoh best day = petak level tertinggi berbingkai amber');
  assert.match(svg, />Hero = me walking my streak</);
  assert.match(svg, />2,233<\/tspan> contributions in the last year</);
});

test('label bulan peta dungeon tidak melewati tepi kanan grid', () => {
  const svg = svgs['dungeon.svg'];
  const right = Math.max(...[...svg.matchAll(/<rect x="(\d+)" y="\d+" width="13"/g)].map(([, x]) => Number(x) + 13));
  const labels = [...svg.matchAll(/<text x="(\d+)" y="\d+" font-size="12"[^>]*>(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)</g)];
  assert.ok(labels.length >= 10, `${labels.length} label`);
  for (const [, x, month] of labels) assert.ok(Number(x) + month.length * 12 * 0.6 <= right, `${month} di x=${x}`);
});

test('header dan peta dungeon di README mengarah ke halaman Pages, alt dan label dungeon menyebut tujuannya', () => {
  for (const file of ['header', 'dungeon']) {
    assert.match(readme, new RegExp(`<a href="https://erlangga15\\.github\\.io/Erlangga15/"><img src="assets/${file}\\.svg\\?v=[0-9a-f]{8}"`), file);
  }
  assert.match(images[1].alt, /Opens the interactive dungeon map at erlangga15\.github\.io\/Erlangga15\.$/);
  assert.match(svgs['dungeon.svg'], />erlangga15\.github\.io\/Erlangga15</);
  assert.ok(!svgs['dungeon.svg'].includes('erlangga.web.id'));
});

const STAT_ROWS = [['LEVEL', '6'], ['QUESTS', '5'], ['GOLD', '2'], ['PULL REQUESTS', '340'], ['ISSUES OPENED', '32']];

const panelsOf = (svg: string) => {
  const h = Number(svg.match(/viewBox="0 0 \d+ (\d+)"/)?.[1]);
  return svg.split(/(?=<g transform="translate\(\d+\)">)/).map((part) => ({
    h,
    edge: Number(part.match(/<rect x="4\.5" y="0\.5" width="([\d.]+)"/)?.[1]) + 4.5,
    texts: [...part.matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)"([^>]*)>(.*?)<\/text>/g)].map(([, x, y, size, attrs, inner]) => {
      const spacing = (a: string) => Number(a.match(/letter-spacing="([\d.]+)"/)?.[1] ?? 0);
      const width = [...`<tspan${attrs}>${inner.replace(/<\/tspan>/g, '')}`.matchAll(/<tspan([^>]*)>([^<]*)/g)]
        .reduce((sum, [, a, s]) => sum + s.replace(/&#\d+;/g, '_').length * (Number(size) * 0.6 + spacing(a)), 0);
      const x0 = Number(x) - (attrs.includes('text-anchor="end"') ? width : attrs.includes('text-anchor="middle"') ? width / 2 : 0);
      return { text: inner, x0, x1: x0 + width, top: Number(y) - Number(size) * 0.8, bottom: Number(y) + Number(size) * 0.25 };
    }),
    shapes: [...part.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"(?: rx="\d+")? fill="#(?:0e1424|f4a63a)"\/>/g)]
      .map(([tag, x, y, w, h]) => ({ text: tag, x0: Number(x), x1: Number(x) + Number(w), top: Number(y), bottom: Number(y) + Number(h) })),
  }));
};

test('inventory: BACKPACK berisi baris bahasa dengan swatch, bar dan persen 1 desimal; CHARACTER STATS berisi 5 stat beramber; tanpa rarity', () => {
  const svg = svgs['inventory.svg'];
  assert.match(svg, />BACKPACK</);
  assert.match(svg, />languages by code size</);
  assert.match(svg, />CHARACTER STATS</);
  assert.doesNotMatch(svg, /legendary|rare\b|common|rarity|items/i);
  for (const { name, color, percent } of data.languages) {
    assert.match(svg, new RegExp(`fill="${color.toLowerCase()}"/>[^]*?>${name}</text>[^]*?fill="${color.toLowerCase()}"/>[^]*?>${percent.toFixed(1)}%</text>`), name);
  }
  assert.equal(svg.match(/>\d+\.\d%</g)?.length, 6);
  for (const [label, value] of STAT_ROWS) {
    assert.match(svg, new RegExp(`>${label}(?:<tspan[^>]*>[^<]*</tspan>)?</text>(?:<rect [^>]*/>)*<text [^>]*fill="#f4a63a"[^>]*>${value}</text>`), label);
  }
  assert.match(svg, />LEVEL<tspan[^>]*> · Web Developer<\/tspan>/);
});

test('inventory: tidak ada teks yang keluar panel atau saling tumpuk, juga dengan nama bahasa, class dan angka panjang', () => {
  const long = render({
    ...data,
    languages: ['Common Workflow Language', 'Visual Basic .NET', 'Jupyter Notebook', 'Objective-C++', 'Rich Text Format', 'Other']
      .map((name, i) => ({ name, color: '#3178c6', percent: i ? 0.1 : 100 })),
    stats: { publicRepos: 1234567, stars: 1234567, pullRequests: 1234567, issues: 1234567 },
    allTime: 999_999_999,
  }, { ...config, class: 'Principal Distributed Systems Engineer' });
  for (const svg of [svgs['inventory.svg'], long.svgs['inventory.svg']]) {
    const panels = panelsOf(svg);
    assert.equal(panels.length, 2);
    assert.ok(panels.flatMap((p) => p.texts).length >= 3 + 6 * 2 + 5 * 2);
    fits(panels);
  }
});

const fits = (panels: ReturnType<typeof panelsOf>) => {
  for (const { h, edge, texts, shapes } of panels) {
    for (const a of texts) {
      assert.ok(a.x0 >= 4.5 + 16 && a.x1 <= edge - 16 && a.top >= 8 && a.bottom <= h - 8, `${a.text} keluar panel: x ${a.x0}..${a.x1} dari ${edge}, y ${a.top}..${a.bottom} dari ${h}`);
      for (const b of [...texts, ...shapes]) {
        if (b === a || b.bottom <= a.top || a.bottom <= b.top) continue;
        assert.ok(a.x1 + 4 <= b.x0 || b.x1 + 4 <= a.x0, `${a.text} menumpuk ${b.text}`);
      }
    }
  }
};

type Cell = { date: string; contributionCount: number; contributionLevel: string };
const calendarWith = (counts: (day: Cell, i: number, all: Cell[]) => number) => {
  const other = structuredClone(data);
  const all: Cell[] = other.calendar.weeks.flatMap((week: { contributionDays: Cell[] }) => week.contributionDays);
  all.forEach((day, i) => { day.contributionCount = counts(day, i, all); });
  return other;
};
const groupOf = (svg: string, id: string) => {
  const start = svg.indexOf(`<g id="${id}"`);
  let depth = 0;
  for (const m of start < 0 ? [] : svg.slice(start).matchAll(/<(\/?)g\b[^>]*?(\/?)>/g)) {
    if (m[2]) continue;
    depth += m[1] ? -1 : 1;
    if (!depth) return svg.slice(start, start + m.index + m[0].length);
  }
  return '';
};
const tileAt = (svg: string, date: string) => {
  const all = data.calendar.weeks.flatMap((week: { contributionDays: Cell[] }) => week.contributionDays);
  const rects = [...(svg.match(/<g id="days"[^>]*>(.*?)<\/g>/)?.[1] ?? '').matchAll(/<rect x="(\d+)" y="(\d+)"/g)];
  const [, x, y] = rects[all.findIndex((day: Cell) => day.date === date)];
  return [Number(x), Number(y)];
};
const keyframesOf = (svg: string) => [...svg.matchAll(/@keyframes (\w+)\{((?:[^{}]*\{[^}]*\})+)\}/g)].map(([, name, body]) => ({ name, body }));

test('dungeon varian A: pita langit berisi bintang berkelip, bintang jatuh tiap ±9 dtk, layang-layang ±40 dtk, bulan, kastil berobor dan tombol EXPLORE berkilap', () => {
  const svg = svgs['dungeon.svg'];
  const sky = groupOf(svg, 'sky');
  assert.ok(sky, 'pita langit tidak ada');
  const stars = [...groupOf(sky, 'stars').matchAll(/<g class="(t\d)">(.*?)<\/g>/g)];
  assert.ok(stars.length >= 3, 'bintang tidak dibagi ke beberapa irama kelip');
  assert.ok(stars.flatMap(([, , g]) => g.match(/<rect [^>]*width="2" height="2"/g) ?? []).length >= 30, 'kurang dari 30 bintang');
  const css = svg.match(/<style>(.*?)<\/style>/)?.[1] ?? '';
  for (const [, cls] of stars) assert.match(css, new RegExp(`\\.${cls}\\{animation:\\w+ [\\d.]+s`), cls);
  assert.match(groupOf(sky, 'shooting'), /class="shoot"[^>]*opacity="0"/, 'bintang jatuh harus tak terlihat saat diam');
  assert.match(css, /\.shoot\{animation:shoot 9s /);
  const kite = groupOf(sky, 'kite');
  assert.match(kite, /fill="#f4a63a"/);
  assert.match(kite, /fill="#3ec9b4"/);
  assert.match(css, /\.drift\{animation:drift 40s linear/);
  assert.ok((groupOf(sky, 'moon').match(/fill="#f4a63a"/g)?.length ?? 0) >= 12, 'bulan sabit amber');
  const castle = groupOf(sky, 'castle');
  assert.match(castle, /<path [^>]*fill="#16203a"/);
  assert.match(castle, /<g class="flame">/, 'obor memakai flame');
  const button = groupOf(sky, 'explore');
  assert.match(button, />EXPLORE THE DUNGEON</);
  assert.match(button, /<rect [^>]*stroke="#3ec9b4"/);
  assert.match(button, /<g clip-path="url\(#button\)"><path class="sheen"/);
  assert.match(svg, /<clipPath id="button">/);
  const [, period] = css.match(/\.sheen\{animation:sheen ([\d.]+)s ease-in-out infinite\}/) ?? [];
  const [, rest] = keyframesOf(svg).find((f) => f.name === 'sheen')?.body.match(/^0%,(\d+)%\{transform:translate\(0,0\)\}100%\{/) ?? [];
  assert.ok(Math.abs(Number(period) - 10) <= 0.5, `kilap muncul tiap ${period} dtk, bukan ±10 dtk`);
  assert.ok(Math.abs(((100 - Number(rest)) / 100) * Number(period) - 2.4) <= 0.1, `sapuan kilap ${rest}% dari ${period} dtk, bukan ±2,4 dtk`);
});

test('dungeon: setiap animasi hanya opacity atau translate/scale 2D, tanpa SMIL, dan semuanya mati pada reduced motion', () => {
  const svg = svgs['dungeon.svg'];
  const frames = keyframesOf(svg);
  assert.ok(frames.length >= 6, frames.map((f) => f.name).join());
  for (const { name, body } of frames) {
    for (const [, prop, value] of body.matchAll(/([\w-]+):([^;}]+)/g)) {
      assert.ok(prop === 'opacity' || prop === 'transform', `${name}: ${prop}`);
      if (prop === 'transform') assert.match(value, /^(?:(?:translate|scale)\(-?[\d.]+(?:px)?(?:,-?[\d.]+(?:px)?)?\)\s?)+$/, `${name}: ${value}`);
    }
  }
  assert.doesNotMatch(svg, /<animate|<set |rotate|perspective|translate3d|scale3d|skew|matrix/i);
  assert.ok(svg.includes('@media (prefers-reduced-motion: reduce){*{animation:none!important}}'));
});

test('dungeon: best day dibingkai amber yang berdenyut', () => {
  const svg = svgs['dungeon.svg'];
  const [x, y] = tileAt(svg, '2026-08-11');
  assert.match(svg, new RegExp(`<rect class="pulse" x="${x - 2}" y="${y - 2}" width="17" height="17" rx="3" fill="none" stroke="#f4a63a" stroke-width="2"/>`));
  assert.match(svg, /\.pulse\{animation:pulse [\d.]+s ease-in-out infinite\}/);
});

test('dungeon: hero 8×8 yang sama dengan halaman berjalan per tile ±500 ms menyusuri streak sampai hari ini; streak 0 berdiri di hari ini', () => {
  const heroOf = (svg: string) => {
    const sprite = svg.match(/<g class="stride">(.*?)<\/g>/)?.[1] ?? '';
    const px = [...sprite.matchAll(/<rect x="(\d+)" y="(\d+)" width="2" height="2" fill="(#\w+)"\/>/g)].map(([, x, y, fill]) => [Number(x), Number(y), fill] as const);
    const [left, top] = [Math.min(...px.map((p) => p[0])), Math.min(...px.map((p) => p[1]))];
    return { left, top, shape: px.map(([x, y, fill]) => `${(x - left) / 2},${(y - top) / 2},${fill}`).sort() };
  };
  const pageHero = page.match(/<g id="hero"[^>]*>(.*?)<\/g>/)?.[1] ?? '';
  const shape = [...pageHero.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1" fill="(#\w+)"\/>/g)].map(([, x, y, fill]) => `${x},${y},${fill}`).sort();
  const onTile = (svg: string, date: string) => {
    const hero = heroOf(svg);
    const [x, y] = tileAt(svg, date);
    assert.deepEqual(hero.shape, shape, 'sprite beda dengan hero halaman');
    assert.ok(Math.abs(hero.left + 8 - (x + 6.5)) <= 1 && Math.abs(hero.top + 8 - (y + 6.5)) <= 1, `hero ${hero.left},${hero.top} tidak di petak ${date} ${x},${y}`);
  };
  const svg = svgs['dungeon.svg'];
  onTile(svg, '2026-12-10');
  const [, seconds] = svg.match(/\.stride\{animation:stride ([\d.]+)s steps\(1(?:,\s?end)?\) infinite\}/) ?? [];
  const frames = [...(keyframesOf(svg).find((f) => f.name === 'stride')?.body ?? '').matchAll(/([\d.]+)%\{transform:translate\((-?\d+)px,(-?\d+)px\)\}/g)]
    .map(([, at, dx, dy]) => [Number(at), Number(dx), Number(dy)]);
  const [tx, ty] = tileAt(svg, '2026-12-10');
  const walked = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].map((date) => tileAt(svg, date)).map(([x, y]) => [x - tx, y - ty]);
  assert.deepEqual(frames.slice(0, walked.length).map(([, dx, dy]) => [dx, dy]), walked, 'jalur streak 4 hari + hari ini');
  assert.deepEqual(frames.at(-1), [100, 0, 0], 'loop berakhir di hari ini');
  for (let i = 1; i < walked.length; i++) {
    assert.ok(Math.abs(((frames[i][0] - frames[i - 1][0]) / 100) * Number(seconds) - 0.5) < 0.01, `langkah ${i} tidak ±500 ms`);
  }
  const still = render(calendarWith((day, i, all) => (i >= all.length - 2 ? 0 : day.contributionCount)), config).svgs['dungeon.svg'];
  onTile(still, '2026-12-10');
  assert.ok(!keyframesOf(still).some((f) => f.name === 'stride'), 'streak 0 tidak boleh berjalan');
});

test('dungeon: 4 kartu XP, STREAK (best), BEST DAY dan TODAY di bawah grid dan legenda dengan angka dari fungsi stats', () => {
  const svg = svgs['dungeon.svg'];
  assert.equal(textOf(groupOf(svg, 'cards')),
    'XP 2,233 contributions STREAK 4 days in a row (best 12) BEST DAY 30 on Aug 11 TODAY 0 contributions');
  const cards = [...groupOf(svg, 'cards').matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="[\d.]+" rx="4"/g)].map((m) => m.slice(1).map(Number));
  assert.equal(cards.length, 4);
  const legendY = Number(svg.match(/<g id="legend"><rect x="\d+" y="(\d+)"/)?.[1]);
  for (const [, y] of cards) assert.ok(y > legendY + 13, 'kartu harus di bawah legenda');
  const one = render(calendarWith((day, i, all) => (i === all.length - 1 ? 1 : day.date === '2026-12-09' ? 0 : day.contributionCount)), config).svgs['dungeon.svg'];
  assert.equal(textOf(groupOf(one, 'cards')).replace(/^XP [\d,]+ contributions /, ''),
    'STREAK 1 day in a row (best 12) BEST DAY 30 on Aug 11 TODAY 1 contribution');
});

test('dungeon: tidak ada teks yang keluar panel atau saling tumpuk, juga dengan angka besar', () => {
  const busy = calendarWith(() => 99_999);
  busy.calendar.totalContributions = 9_999_999;
  const big = render(busy, config);
  for (const svg of [svgs['dungeon.svg'], big.svgs['dungeon.svg']]) {
    const panels = panelsOf(svg);
    assert.equal(panels.length, 1);
    assert.ok(panels[0].texts.length >= 4 * 3 + 6);
    fits(panels);
  }
  assert.match(textOf(groupOf(big.svgs['dungeon.svg'], 'cards')), /^XP 9,999,999 contributions STREAK 369 days in a row \(best 369\) BEST DAY 99,999 on Dec 10 TODAY 99,999 contributions$/);
});

test('dungeon: pita langit, tombol dan 4 kartu di dalam panel; teks yang menyentuh kotak muat di dalamnya; petak tidak menimpa kotak', () => {
  const busy = calendarWith(() => 99_999);
  busy.calendar.totalContributions = 9_999_999;
  for (const svg of [svgs['dungeon.svg'], render(busy, config).svgs['dungeon.svg']]) {
    const [{ h, edge, texts }] = panelsOf(svg);
    const boxOf = ([x, y, w, bh]: number[]) => ({ x0: x, x1: x + w, top: y, bottom: y + bh });
    const boxes = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="[34]" fill="#(?:0e1424|16203a)" stroke="#\w+"\/>/g)]
      .map((m) => boxOf(m.slice(1).map(Number)));
    assert.equal(boxes.length, 6, 'pita langit, tombol EXPLORE dan 4 kartu');
    const hits = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>) => a.x0 < b.x1 && b.x0 < a.x1 && a.top < b.bottom && b.top < a.bottom;
    for (const box of boxes) {
      assert.ok(box.x0 >= 4.5 + 8 && box.x1 <= edge - 8 && box.top >= 8 && box.bottom <= h - 8, `kotak ${box.x0}..${box.x1} × ${box.top}..${box.bottom} keluar panel`);
      for (const t of texts.filter((t) => hits(t, box))) {
        assert.ok(t.x0 >= box.x0 + 4 && t.x1 <= box.x1 - 4 && t.top >= box.top + 2 && t.bottom <= box.bottom - 2, `${t.text} terpotong tepi kotak ${box.x0}..${box.x1} × ${box.top}..${box.bottom}`);
      }
      const tiles = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="13" height="13"/g)].map((m) => boxOf([Number(m[1]), Number(m[2]), 13, 13]));
      assert.ok(!tiles.some((tile) => hits(tile, box)), `petak menimpa kotak ${box.x0},${box.top}`);
    }
    const cards = boxes.filter((box) => box.top > 300);
    assert.equal(cards.length, 4);
    cards.slice(1).forEach((card, i) => assert.ok(cards[i].x1 + 4 <= card.x0, `kartu ${i + 1} menimpa kartu berikutnya`));
  }
});

test('alt dungeon di README memuat XP, streak (best), best day dan today', () => {
  assert.match(images[1].alt, /2,233 contributions in the last year\. XP 2,233 contributions, Streak 4 days in a row \(best 12\), Best day 30 on Aug 11, Today 0 contributions\. Opens/);
});

test('kalender kosong: best day "none yet" di kartu, alt dan Arena; bahasa kosong: alt inventory "none yet"', () => {
  const empty = render({ ...calendarWith(() => 0), languages: [] }, config);
  assert.match(textOf(groupOf(empty.svgs['dungeon.svg'], 'cards')), /BEST DAY 0 none yet TODAY/);
  assert.match(empty.readme, /Best day 0 none yet, Today/);
  assert.match(textOf(panelOf(empty.page, 'arena').match(/<dl class="cards">([\s\S]*?)<\/dl>/)?.[1] ?? ''), /Best day 0 none yet Today/);
  assert.match(empty.readme, /Languages by code size: none yet\. Character stats/);
});

test('Arena menampilkan 4 kartu yang sama sebagai HTML di atas grid', () => {
  const arena = panelOf(page, 'arena');
  const cards = arena.match(/<dl class="cards">([\s\S]*?)<\/dl>/)?.[1] ?? '';
  assert.equal(textOf(cards), 'XP 2,233 contributions Streak 4 days in a row (best 12) Best day 30 on Aug 11 Today 0 contributions');
  assert.equal(cards.match(/<div><dt>[^<]+<\/dt><dd><b>[\d,]+<\/b> [^<]+<\/dd><\/div>/g)?.length, 4);
  assert.ok(arena.indexOf('class="cards"') < arena.indexOf('role="grid"'), 'kartu harus di atas grid');
  assert.match(page, /\.cards\{/);
});

test('nama repo private dari fixture tidak muncul di README, assets maupun halaman', () => {
  assert.ok(JSON.stringify(data.api).includes(PRIVATE), 'fixture tidak memuat repo private');
  for (const out of [readme, page, ...Object.values(svgs)]) assert.ok(!out.includes(PRIVATE));
});

const repo = (name: string, extra: object = {}) => ({
  name,
  url: `https://github.com/Erlangga15/${name}`,
  description: `${name} description`,
  primaryLanguage: { name: 'TypeScript' },
  stargazerCount: 3,
  pushedAt: '2026-12-01T00:00:00Z',
  isFork: false,
  ...extra,
});

const quests = (out: { readme: string }) =>
  [...out.readme.matchAll(/(<a href="([^"]+)">)?<img src="assets\/quest-\d\.svg\?v=[0-9a-f]{8}" width="50%" alt="([^"]+)">/g)]
    .map(([, , href, alt]) => ({ href, alt }));

test('pinned kosong: quest diisi 4 repo publik terbaru tanpa fork dan tanpa repo profil Erlangga15', () => {
  assert.deepEqual(quests({ readme }).map((q) => q.href), [
    'https://github.com/Erlangga15/HexaDash-Template',
    'https://github.com/Erlangga15/PortfolioWebsite-ReactVite',
    'https://github.com/Erlangga15/DTI-FrontEndDevelopment',
    'https://github.com/Erlangga15/DTI-Java-Git',
  ]);
});

test('pinned repo tampil dulu, kekurangannya diisi repo terbaru tanpa duplikat', () => {
  const out = render({ ...data, pinned: [data.recent[1], repo('Pinned-Fork', { isFork: true })] }, config);
  assert.deepEqual(quests(out).map((q) => q.href?.split('/').pop()), ['HexaDash-Template', 'Pinned-Fork', 'PortfolioWebsite-ReactVite', 'DTI-FrontEndDevelopment']);
});

test('hanya 2 repo yang memenuhi syarat: 2 kartu repo dan 2 kartu Locked quest tanpa link', () => {
  const out = render({ ...data, recent: data.recent.slice(0, 4) }, config);
  const [a, b, c, d] = quests(out);
  assert.equal(a.href, 'https://github.com/Erlangga15/HexaDash-Template');
  assert.equal(b.href, 'https://github.com/Erlangga15/PortfolioWebsite-ReactVite');
  for (const locked of [c, d]) {
    assert.equal(locked.href, undefined);
    assert.match(locked.alt, /^Locked quest/);
  }
  assert.match(out.svgs['quest-3.svg'], />Locked quest</);
  assert.doesNotMatch(out.svgs['quest-3.svg'], /BERJALAN|SELESAI/);
});

test('kartu quest: deskripsi panjang dipotong dengan elipsis, kosong jadi No description, status mengikuti batas 30 hari', () => {
  const long = 'A very long description that keeps going well past the two lines a quest card can hold, so it must be cut short with an ellipsis instead of overflowing.';
  const out = render({
    ...data,
    pinned: [
      repo('Long', { description: long, pushedAt: '2026-11-10T06:00:00Z' }),
      repo('Empty', { description: null, pushedAt: '2026-11-10T05:59:59Z' }),
      repo('Blank', { description: '   ' }),
    ],
  }, config);
  const longSvg = out.svgs['quest-1.svg'];
  assert.match(longSvg, />the two lines a quest card can hold, so it must…<\/text>/);
  assert.doesNotMatch(longSvg, /overflowing/);
  assert.match(longSvg, />BERJALAN</);
  assert.match(out.svgs['quest-2.svg'], />No description</);
  assert.match(out.svgs['quest-2.svg'], />SELESAI</);
  assert.match(out.svgs['quest-3.svg'], />No description</);
  assert.match(quests(out)[0].alt, /^Quest Long: BERJALAN\. A very long description/);
  assert.match(quests(out)[1].alt, /^Quest Empty: SELESAI\. No description\. TypeScript, 3 stars\.$/);
});

test('kartu quest repo menampilkan nama, bahasa dan bintang', () => {
  const svg = render({ ...data, pinned: [repo('Starry', { stargazerCount: 1234, primaryLanguage: null })] }, config).svgs['quest-1.svg'];
  assert.match(svg, />Starry</);
  assert.match(svg, />1,234</);
  assert.match(svg, />No language</);
});

const runMain = (args: string[], env: Record<string, string>, preload = '', setup?: (dir: string) => void) => {
  const dir = mkdtempSync(join(tmpdir(), 'profile-'));
  cpSync(new URL('.', import.meta.url), join(dir, 'generator'), { recursive: true });
  setup?.(dir);
  const flags = preload ? ['--import', `data:text/javascript,${encodeURIComponent(preload)}`] : [];
  const run = spawnSync(process.execPath, [...flags, join(dir, 'generator', 'main.ts'), ...args], {
    encoding: 'utf8',
    env: { ...process.env, PROFILE_TOKEN: '', GITHUB_TOKEN: '', ...env },
  });
  return { dir, run };
};

test('node main.ts --fixture menulis semua SVG ke assets/, README.md dan site/index.html dari fixture; site/ di-.gitignore', () => {
  const { dir, run } = runMain(['--fixture'], {});
  try {
    assert.equal(run.status, 0, run.stderr);
    assert.equal(readFileSync(join(dir, 'site', 'index.html'), 'utf8'), page);
    assert.ok(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8').split('\n').includes('site/'));
    assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), readme);
    assert.deepEqual(readdirSync(join(dir, 'assets')).sort(), Object.keys(svgs).sort());
    for (const [file, svg] of Object.entries(svgs)) assert.equal(readFileSync(join(dir, 'assets', file), 'utf8'), svg, file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const staleAssets = (dir: string) => {
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'connect-old.svg'), 'old');
  writeFileSync(join(dir, 'README.md'), 'old');
};

test('render berhasil menghapus SVG lama di assets/ yang tidak lagi dibuat', () => {
  const { dir, run } = runMain(['--fixture'], {}, '', staleAssets);
  try {
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(readdirSync(join(dir, 'assets')).sort(), Object.keys(svgs).sort());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('render gagal membiarkan assets/ dan README.md lama utuh', () => {
  const { dir, run } = runMain([], {}, '', staleAssets);
  try {
    assert.notEqual(run.status, 0);
    assert.deepEqual(readdirSync(join(dir, 'assets')), ['connect-old.svg']);
    assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), 'old');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const workflow = readFileSync(new URL('../.github/workflows/profile.yml', import.meta.url), 'utf8');

test('workflow: cron 6 jam, workflow_dispatch, push dengan path filter generator, token PROFILE_TOKEN || github.token, izin hanya contents, pages dan id-token write', () => {
  for (const value of ['0 */6 * * *', 'workflow_dispatch', 'generator/**', 'secrets.PROFILE_TOKEN || github.token']) {
    assert.ok(workflow.includes(value), value);
  }
  assert.equal(workflow.match(/permissions:/g)?.length, 1);
  assert.equal(workflow.match(/^ +[\w-]+: (?:write|read|none)$/gm)?.join(), '  contents: write,  pages: write,  id-token: write');
});

test('workflow: setiap run membangun site/ lalu mengunggah dan men-deploy-nya ke GitHub Pages lewat environment github-pages', () => {
  assert.doesNotMatch(workflow, /^\s+(?:-\s+)?if:/m);
  const order = ['node generator/main.ts', 'name: Commit changes', 'actions/upload-pages-artifact@v5', 'actions/deploy-pages@v5'];
  const at = order.map((value) => workflow.indexOf(value));
  assert.ok(at.every((i) => i > 0), order.filter((_, i) => at[i] < 0).join());
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  assert.match(workflow, /upload-pages-artifact@v5\n\s+with:\n\s+path: site\/?\n/);
  assert.match(workflow, /environment:\n\s+name: github-pages\n\s+url: \$\{\{ steps\.deployment\.outputs\.page_url \}\}/);
  assert.match(workflow, /id: deployment\n\s+uses: actions\/deploy-pages@v5/);
});

test('workflow: checkout mengambil ujung branch agar run antrean tidak ditolak saat push', () => {
  for (const value of ['actions/checkout@v5', 'ref: ${{ github.ref_name }}', 'concurrency: profile']) {
    assert.ok(workflow.includes(value), value);
  }
});

test('workflow: Node 24 lewat setup-node@v5, test jalan sebelum generator', () => {
  assert.ok(workflow.includes('actions/setup-node@v5'));
  assert.match(workflow, /node-version: ["']?24["']?$/m);
  assert.ok(workflow.indexOf('node --test') < workflow.indexOf('node generator/main.ts'));
  assert.ok(workflow.indexOf('node --test') > 0);
});

test('langkah commit workflow dilewati tanpa diff, dan commit serta push saat assets/ berubah', () => {
  const block = workflow.match(/- name: Commit changes\n( +)run: \|\n((?:\1  .*\n?)+)/);
  assert.ok(block, 'langkah Commit changes tidak ditemukan');
  const script = block[2].replace(new RegExp(`^${block[1]}  `, 'gm'), '');
  const dir = mkdtempSync(join(tmpdir(), 'workflow-'));
  const git = (cwd: string, ...args: string[]) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const step = () => spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], { cwd: work, encoding: 'utf8' });
  const work = join(dir, 'work');
  try {
    git(dir, 'init', '-q', '--bare', 'remote.git');
    git(dir, 'clone', '-q', 'remote.git', 'work');
    mkdirSync(join(work, 'assets'));
    writeFileSync(join(work, 'assets', 'header.svg'), 'a');
    writeFileSync(join(work, 'assets', 'connect-old.svg'), 'old');
    writeFileSync(join(work, 'README.md'), 'r');
    writeFileSync(join(work, '.gitignore'), 'site/\n');
    git(work, 'add', '-A');
    git(work, 'commit', '-qm', 'init');
    git(work, 'push', '-q', '-u', 'origin', 'HEAD');
    const remoteHead = () => git(dir, '--git-dir=remote.git', 'rev-parse', 'HEAD');
    const before = remoteHead();

    const idle = step();
    assert.equal(idle.status, 0, idle.stderr);
    assert.match(idle.stdout, /No changes\./);
    assert.equal(remoteHead(), before);

    writeFileSync(join(work, 'assets', 'header.svg'), 'b');
    rmSync(join(work, 'assets', 'connect-old.svg'));
    mkdirSync(join(work, 'site'));
    writeFileSync(join(work, 'site', 'index.html'), 'page');
    writeFileSync(join(work, 'stray.txt'), 'x');
    const changed = step();
    assert.equal(changed.status, 0, changed.stderr);
    assert.notEqual(remoteHead(), before);
    assert.equal(git(dir, '--git-dir=remote.git', 'log', '-1', '--format=%an'), 'github-actions[bot]');
    assert.equal(git(dir, '--git-dir=remote.git', 'ls-tree', '-r', '--name-only', 'HEAD'), '.gitignore\nREADME.md\nassets/header.svg');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tanpa token atau saat API gagal, main.ts keluar non-zero dengan pesan jelas tanpa menyentuh README', () => {
  const cases = [
    { env: {}, preload: '', message: /PROFILE_TOKEN or GITHUB_TOKEN/ },
    { env: { GITHUB_TOKEN: 't' }, preload: `globalThis.fetch=async()=>new Response('{"message":"Bad credentials"}',{status:401})`, message: /HTTP 401.*Bad credentials/ },
    { env: { PROFILE_TOKEN: 't' }, preload: `globalThis.fetch=async()=>Response.json({data:{user:null},errors:[{message:'Could not resolve to a User'}]})`, message: /Could not resolve to a User/ },
    { env: { PROFILE_TOKEN: 't' }, preload: `globalThis.fetch=async()=>Response.json({data:{user:null},errors:[]})`, message: /user Erlangga15 not found/ },
    { env: { PROFILE_TOKEN: 't' }, preload: `globalThis.fetch=async()=>{throw new TypeError('fetch failed',{cause:new Error('getaddrinfo ENOTFOUND')})}`, message: /fetch failed.*ENOTFOUND/ },
  ];
  for (const { env, preload, message } of cases) {
    const { dir, run } = runMain([], env, preload);
    try {
      assert.notEqual(run.status, 0, `${message}: ${run.stdout}`);
      assert.match(run.stderr, message);
      assert.match(run.stderr, /README\.md and assets\/ were not changed/);
      assert.ok(!existsSync(join(dir, 'README.md')), 'README ditulis');
      assert.ok(!existsSync(join(dir, 'assets')), 'assets ditulis');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('workflow meneruskan GITHUB_TOKEN ke generator, dan main.ts mencoba ulang dengan GITHUB_TOKEN saat PROFILE_TOKEN ditolak 401', () => {
  assert.match(workflow, /- run: node generator\/main\.ts\n\s+env:\n(?:\s+\w+: .*\n)*?\s+GITHUB_TOKEN: \$\{\{ github\.token \}\}\n/);
  const preload = `globalThis.fetch=async(url,init)=>{const t=init.headers.authorization;console.error('token='+t);return new Response('nope',{status:t==='bearer bad'?401:503})}`;
  const { dir, run } = runMain([], { PROFILE_TOKEN: 'bad', GITHUB_TOKEN: 'good' }, preload);
  try {
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /token=bearer bad\n[\s\S]*PROFILE_TOKEN rejected \(HTTP 401\); retrying with GITHUB_TOKEN\.\n[\s\S]*token=bearer good\n[\s\S]*HTTP 503/);
    assert.ok(!existsSync(join(dir, 'README.md')), 'README ditulis');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const attrsOf = (tag: string) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const roomsOf = (html: string) => [...html.matchAll(/<g [^>]*class="room"[^>]*>/g)].map(([tag]) => attrsOf(tag));
const panelOf = (html: string, room: string) => html.match(new RegExp(`<template id="room-${room}">([\\s\\S]*?)</template>`))?.[1] ?? '';

test('halaman memuat 7 ruang yang bisa difokus, ber-role button dan bernama; Hall terbuka di panel aria-live saat dimuat', () => {
  const rooms = roomsOf(page);
  assert.deepEqual(rooms.map((room) => room['aria-label']), [
    'Quest 1: HexaDash-Template',
    'Quest 2: PortfolioWebsite-ReactVite',
    'Quest 3: DTI-FrontEndDevelopment',
    'Quest 4: DTI-Java-Git',
    'Armory: languages and stats',
    'Hall: about and connect',
    'Arena: contributions',
  ]);
  for (const room of rooms) {
    assert.equal(room.role, 'button', room['aria-label']);
    assert.equal(room.tabindex, '0', room['aria-label']);
    assert.ok(panelOf(page, room['data-room']), `panel ${room['data-room']}`);
  }
  assert.deepEqual(rooms.filter((room) => room['aria-current'] === 'location').map((room) => room['data-room']), ['hall']);
  const [section, content] = page.match(/<section [^>]*id="panel"[^>]*>([\s\S]*?)<\/section>/) ?? [];
  assert.equal(attrsOf(section)['aria-live'], 'polite');
  assert.equal(content, panelOf(page, 'hall'));
});

test('panel quest memuat nama, deskripsi, bahasa, bintang, status dan link repo; slot kosong jadi Locked quest tanpa link', () => {
  assert.match(textOf(panelOf(page, 'quest-1')), /HexaDash-Template.*No description.*TypeScript.*0 stars.*SELESAI/);
  const out = render({ ...data, pinned: [repo('Starry', { stargazerCount: 1234 })], recent: [] }, config).page;
  const starry = panelOf(out, 'quest-1');
  assert.match(textOf(starry), /Starry.*Starry description.*TypeScript.*1,234 stars.*BERJALAN/);
  assert.match(starry, /<a [^>]*href="https:\/\/github\.com\/Erlangga15\/Starry"[^>]*>Open Starry on <span class="nw">GitHub<svg [\s\S]*?<\/svg><\/span><\/a>/);
  assert.match(starry, /<li [^>]*lang="id"[^>]*>BERJALAN<\/li>/);
  assert.match(panelOf(page, 'quest-1'), /<li [^>]*lang="id"[^>]*>SELESAI<\/li>/);
  const locked = panelOf(out, 'quest-2');
  assert.match(textOf(locked), /Locked quest/);
  assert.doesNotMatch(locked, /<a |BERJALAN|SELESAI/);
  assert.equal(roomsOf(out)[1]['aria-label'], 'Quest 2: locked');
});

type Day = { date: string; contributionCount: number; contributionLevel: string };
const days: Day[] = data.calendar.weeks.flatMap((week: { contributionDays: Day[] }) => week.contributionDays);
const cellsOf = (html: string) => [...html.matchAll(/<rect [^>]*role="gridcell"[^>]*>/g)].map(([tag]) => attrsOf(tag));
const dateOf = (cell: Record<string, string>) => cell['aria-label'].split(' on ')[1];

test('panel Arena menggambar grid setahun: 7 baris hari × kolom minggu, satu petak per hari bertanggal dan berjumlah, plus total setahun', () => {
  const arena = panelOf(page, 'arena');
  assert.match(arena, /<svg [^>]*role="grid"[^>]*aria-label="[^"]+" aria-live="off"/, '369 label petak tidak boleh ikut diumumkan panel aria-live');
  const rows = [...arena.matchAll(/<g role="row">([\s\S]*?)<\/g>/g)].map(([, row]) => cellsOf(row));
  assert.equal(rows.length, 7);
  rows.forEach((row, weekday) => row.forEach((cell) => assert.equal(new Date(dateOf(cell)).getUTCDay(), weekday, dateOf(cell))));
  const cells = new Map(rows.flat().map((cell) => [dateOf(cell), cell]));
  assert.equal(cells.size, days.length);
  assert.ok(days.some((day) => day.contributionCount === 1) && days.some((day) => day.contributionCount > 1));
  const tiles = [...(svgs['dungeon.svg'].match(/<g id="days"[^>]*>(.*?)<\/g>/)?.[1] ?? '').matchAll(/<rect [^>]*?(fill="[^"]+"[^>]*?)\/>/g)].map(([, style]) => style);
  const columns = data.calendar.weeks.map((week: { contributionDays: Day[] }) => [...new Set(week.contributionDays.map((day) => {
    const cell = cells.get(day.date)!;
    assert.equal(cell['aria-label'], `${day.contributionCount} contribution${day.contributionCount === 1 ? '' : 's'} on ${day.date}`);
    const style = `fill="${cell.fill}"${cell['fill-opacity'] ? ` fill-opacity="${cell['fill-opacity']}"` : ''}`;
    assert.equal(style, tiles[days.indexOf(day)], `${day.date} beda warna dengan README`);
    return `${cell.x},${Number(cell.y) - new Date(day.date).getUTCDay() * 16}`;
  }))]);
  for (const column of columns) assert.equal(column.length, 1, `satu minggu harus satu kolom: ${column}`);
  assert.equal(new Set(columns.flat()).size, data.calendar.weeks.length);
  assert.match(textOf(arena), /2,233 contributions in the last year/);
});

test('jumlah per hari hanya mengubah kartu ringkasan; warna petak dungeon dan SVG lain tetap', () => {
  const other = structuredClone(data);
  for (const week of other.calendar.weeks) for (const day of week.contributionDays) day.contributionCount += 1000;
  const out = render(other, config);
  assert.notEqual(out.page, page);
  assert.equal(groupOf(out.svgs['dungeon.svg'], 'days'), groupOf(svgs['dungeon.svg'], 'days'));
  assert.notEqual(groupOf(out.svgs['dungeon.svg'], 'cards'), groupOf(svgs['dungeon.svg'], 'cards'));
  for (const file of Object.keys(svgs).filter((f) => f !== 'dungeon.svg')) assert.equal(out.svgs[file], svgs[file], file);
});

test('petak dan legenda dungeon tetap <rect> 13×13 rx 2 tanpa atribut grid halaman', () => {
  const rects = (svgs['dungeon.svg'].match(/<g id="(?:days|legend)"[^>]*>.*?<\/g>/g) ?? []).join('').match(/<rect [^>]*\/>/g) ?? [];
  assert.equal(rects.length, days.length + 5);
  for (const rect of rects) assert.match(rect, /^<rect x="\d+" y="\d+" width="13" height="13" rx="2" fill="#[0-9a-f]{6}"( fill-opacity="0\.[36]")?\/>$/);
});

test('query GraphQL meminta contributionCount per hari', () => {
  const { dir, run } = runMain([], { PROFILE_TOKEN: 't' }, `globalThis.fetch=async(url,init)=>{console.error(init.body);return new Response('down',{status:503})}`);
  rmSync(dir, { recursive: true, force: true });
  assert.match(run.stderr, /contributionDays \{ date contributionCount contributionLevel \}/);
});

test('panel Armory memuat bahasa dan stat yang sama dengan README sebagai teks; swatch dan bar aria-hidden; config tanpa inventory', () => {
  const armory = panelOf(page, 'armory');
  assert.equal(textOf(armory), 'Armory Backpack Languages by code size TypeScript 65.8% Python 15.2% JavaScript 11.4% HTML 4.3% CSS 2.7% Other 0.7% ' +
    'Character stats Level · Web Developer 6 Quests · public repos 5 Gold · stars earned 2 Pull requests 340 Issues opened 32');
  assert.equal(armory.match(/<span class="sw" aria-hidden="true"/g)?.length, 6);
  assert.equal(armory.match(/<span class="bar" aria-hidden="true"><span style="width:[\d.]+%;background:#[0-9a-f]{6}"><\/span><\/span>/g)?.length, 6);
  assert.doesNotMatch(armory, /rarity|items/i);
  assert.ok(!Object.hasOwn(config, 'inventory'), 'config.json masih punya inventory');
});

test('panel Hall memuat bio dan 4 link connect, Arena memuat ringkasan', () => {
  const hall = panelOf(page, 'hall');
  assert.ok(textOf(hall).includes(config.about));
  assert.deepEqual([...hall.matchAll(/<a [^>]*href="([^"]+)"/g)].map(([, href]) => href), config.connect.map((link: { url: string }) => link.url));
  for (const { value } of config.connect) assert.ok(textOf(hall).includes(value), value);
  const arena = textOf(panelOf(page, 'arena'));
  assert.match(arena, /2,233/);
  assert.match(arena, /Level 6\b/);
  assert.match(arena, /XP 76 \/ 500/);
});

test('halaman meng-escape teks config dan repo yang memuat & < > " \'', () => {
  const nasty = `Tom & <Jerry> "say" 'hi'`;
  const out = render({ ...data, pinned: [{ ...data.recent[1], name: nasty, description: nasty }], recent: [], languages: [{ name: nasty, color: '#fff;x:url(y)', percent: 100 }] }, {
    ...config,
    name: nasty,
    class: nasty,
    tagline: nasty,
    about: nasty,
    connect: config.connect.map((link: object) => ({ ...link, label: nasty, value: nasty })),
  }).page;
  const markup = out.replace(/<script>[\s\S]*?<\/script>/, '');
  assert.doesNotMatch(markup, /<Jerry>|"say"|'hi'|&(?!#\d+;)/);
  const safe = 'Tom &#38; &#60;Jerry&#62; &#34;say&#34; &#39;hi&#39;';
  assert.ok(out.match(/<title>(.*?)<\/title>/)?.[1].includes(safe));
  for (const room of ['quest-1', 'armory', 'hall']) assert.ok(panelOf(out, room).includes(safe), room);
  assert.ok(!out.includes('url(y)'), 'warna bahasa tidak valid masuk ke style');
});

const runPage = (html: string, width: number, reduce = false) => {
  const hero = {
    moves: [] as string[],
    setAttribute(key: string, value: string) { if (key === 'transform' && this.moves.at(-1) !== value) this.moves.push(value); },
  };
  const panel = {
    html: html.match(/<section [^>]*id="panel"[^>]*>([\s\S]*?)<\/section>/)?.[1],
    scrolls: [] as unknown[][],
    switchedAt: [] as number[],
    replaceChildren(node: string) { this.html = node; this.switchedAt.push(hero.moves.length); },
    scrollIntoView(...args: unknown[]) { this.scrolls.push(args); },
    on: {} as Record<string, (event: object) => void>,
    addEventListener(type: string, handler: (event: object) => void) { this.on[type] = handler; },
    nodes: [] as { matches: (selector: string) => boolean }[],
    querySelector(selector: string) { return this.nodes.find((node) => node.matches(selector)) ?? null; },
  };
  const timers: { fn: () => void; ms: number }[] = [];
  const delays: number[] = [];
  const run = () => {
    for (let timer = timers.shift(); timer; timer = timers.shift()) {
      delays.push(timer.ms);
      timer.fn();
    }
  };
  const rooms = roomsOf(html).map((attrs) => {
    const handlers: Record<string, (event?: object) => void> = {};
    const current = new Map(attrs['aria-current'] ? [['aria-current', attrs['aria-current']]] : []);
    return {
      dataset: { room: attrs['data-room'], at: attrs['data-at'] },
      setAttribute: (key: string, value: string) => current.set(key, value),
      removeAttribute: (key: string) => current.delete(key),
      getAttribute: (key: string) => current.get(key) ?? null,
      addEventListener: (type: string, handler: (event?: object) => void) => { handlers[type] = handler; },
      fire: (type: string, event: object = {}) => handlers[type]?.(event),
    };
  });
  runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '', {
    document: {
      querySelectorAll: (selector: string) => (selector === '.room' ? rooms : []),
      getElementById: (id: string) =>
        id === 'panel' ? panel : id === 'hero' ? hero : { content: { cloneNode: (deep: boolean) => (deep ? panelOf(html, id.replace(/^room-/, '')) : '') } },
    },
    matchMedia: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduce : Number(query.match(/max-width:\s*(\d+)px/)?.[1] ?? -1) >= width,
    }),
    setTimeout: (fn: () => void, ms: number) => timers.push({ fn, ms }),
  });
  const room = (id: string) => rooms.find((r) => r.dataset.room === id)!;
  const opened = () => rooms.filter((r) => r.getAttribute('aria-current') === 'location').map((r) => r.dataset.room);
  return { panel, room, opened, hero, timers, delays, run };
};

const spotOf = (id: string) => roomsOf(page).find((room) => room['data-room'] === id)?.['data-at'].split(' ').map(Number) ?? [];

test('jalur karakter: setiap langkah bergeser tepat satu tile pada satu sumbu lewat koridor dan berakhir di ruang tujuan', () => {
  assert.deepEqual(walk([4, 4], [5, 15], 9), [[4, 5], [4, 6], [4, 7], [4, 8], [4, 9], [5, 9], [5, 10], [5, 11], [5, 12], [5, 13], [5, 14], [5, 15]]);
  assert.deepEqual(walk([16, 15], [16, 15], 9), []);
  const spots = roomsOf(page).map((room) => room['data-at'].split(' ').map(Number));
  assert.equal(new Set(spots.map(String)).size, 7);
  for (const from of spots) {
    for (const to of spots.filter((spot) => spot !== from)) {
      const steps = walk(from, to, 9);
      const name = `${from} → ${to}`;
      assert.deepEqual(steps.at(-1), to, name);
      steps.reduce((prev, tile) => {
        assert.equal(Math.abs(tile[0] - prev[0]) + Math.abs(tile[1] - prev[1]), 1, `${name}: ${prev} → ${tile}`);
        return tile;
      }, from);
      for (const [x, y] of steps) assert.ok(y === 9 || x === from[0] || x === to[0], `${name}: ${x},${y} di luar koridor`);
    }
  }
});

test('karakter sprite 8×8 teal dan amber berdiri di Hall saat halaman dimuat, di atas ruang dan tidak menangkap klik', () => {
  const map = page.match(/<svg class="map"[\s\S]*?<\/svg>(?=\n<section)/)?.[0] ?? '';
  const [, attrs, sprite] = map.match(/<g ([^>]*id="hero"[^>]*)>(.*?)<\/g><\/svg>$/) ?? [];
  assert.ok(attrs, 'hero bukan elemen terakhir di peta');
  const hero = attrsOf(attrs);
  assert.equal(hero['aria-hidden'], 'true');
  assert.equal(hero['pointer-events'], 'none');
  const [x, y] = hero.transform.match(/^translate\((\d+) (\d+)\)$/)?.slice(1).map(Number) ?? [];
  const [wx, wy, ww, wh] = map.match(/data-room="hall"[^>]*>.*?class="wall" x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/)?.slice(1).map(Number) ?? [];
  assert.ok(x >= wx && x + 8 <= wx + ww && y >= wy && y + 8 <= wy + wh, `hero ${x},${y} di luar Hall ${wx},${wy}`);
  assert.deepEqual(spotOf('hall').map((tile) => tile * 10 + 1), [x, y]);
  const pixels = [...sprite.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1" fill="(#\w+)"\/>/g)];
  assert.equal(pixels.length, sprite.match(/<rect /g)?.length);
  assert.deepEqual([...new Set(pixels.map(([, , , fill]) => fill))].sort(), ['#3ec9b4', '#f4a63a']);
  for (const axis of [1, 2]) {
    const values = pixels.map((p) => Number(p[axis]));
    assert.deepEqual([Math.min(...values), Math.max(...values)], [0, 7], `sumbu ${axis}`);
  }
});

test('memilih ruang: karakter berjalan per tile ±400 ms (≤ 60 ms per langkah), panel berganti saat sampai, klik selama berjalan diabaikan', () => {
  const view = runPage(page, 1280);
  view.room('quest-1').fire('click');
  assert.equal(view.panel.html, panelOf(page, 'hall'));
  view.room('arena').fire('click');
  view.room('armory').fire('keydown', { key: 'Enter', preventDefault() {} });
  view.run();
  const path = walk(spotOf('hall'), spotOf('quest-1'), 9);
  assert.deepEqual(view.hero.moves, path.map(([x, y]) => `translate(${x * 10 + 1} ${y * 10 + 1})`));
  assert.deepEqual(view.panel.switchedAt, [path.length]);
  assert.equal(view.panel.html, panelOf(page, 'quest-1'));
  assert.deepEqual(view.opened(), ['quest-1']);
  assert.ok(view.delays.every((ms) => ms > 0 && ms <= 60), String(view.delays));
  const total = view.delays.reduce((a, b) => a + b, 0);
  assert.ok(total >= 350 && total <= 450, `${total} ms`);
  view.room('arena').fire('click');
  view.run();
  assert.equal(view.hero.moves.at(-1), 'translate(271 151)');
  assert.deepEqual(view.opened(), ['arena']);
});

test('dengan prefers-reduced-motion: reduce karakter langsung berada di ruang tujuan tanpa langkah antara', () => {
  const view = runPage(page, 1280, true);
  view.room('quest-4').fire('click');
  assert.deepEqual(view.hero.moves, ['translate(281 41)']);
  assert.deepEqual(view.timers, []);
  assert.equal(view.panel.html, panelOf(page, 'quest-4'));
  assert.deepEqual(view.opened(), ['quest-4']);
});

test('klik, Enter dan Space pada ruang mengganti isi panel aria-live dan menandai ruang itu; tombol lain tidak', () => {
  const { panel, room, opened, run } = runPage(page, 1280);
  for (const id of ['quest-1', 'quest-2', 'quest-3', 'quest-4', 'armory', 'arena', 'hall']) {
    room(id).fire('click');
    run();
    assert.equal(panel.html, panelOf(page, id), id);
    assert.deepEqual(opened(), [id]);
  }
  for (const [key, id] of [['Enter', 'armory'], [' ', 'quest-3']]) {
    let prevented = false;
    room(id).fire('keydown', { key, preventDefault: () => { prevented = true; } });
    run();
    assert.equal(panel.html, panelOf(page, id), JSON.stringify(key));
    assert.deepEqual(opened(), [id]);
    assert.ok(prevented, `${JSON.stringify(key)} tidak men-scroll halaman`);
  }
  for (const key of ['a', 'Tab', 'Escape']) room('arena').fire('keydown', { key, preventDefault: () => assert.fail(key) });
  assert.equal(panel.html, panelOf(page, 'quest-3'));
  assert.deepEqual(opened(), ['quest-3']);
});

test('di lebar 390 px memilih ruang men-scroll panel ke tampilan tanpa animasi; di 1280 px tidak men-scroll', () => {
  const phone = runPage(page, 390);
  phone.room('armory').fire('click');
  phone.run();
  phone.room('arena').fire('keydown', { key: 'Enter', preventDefault() {} });
  phone.run();
  assert.equal(phone.panel.scrolls.length, 2);
  for (const args of phone.panel.scrolls) assert.ok(!args.some((arg) => (arg as { behavior?: string })?.behavior === 'smooth'), JSON.stringify(args));
  assert.doesNotMatch(page, /scroll-behavior\s*:\s*smooth/);
  const desktop = runPage(page, 1280);
  desktop.room('armory').fire('click');
  desktop.run();
  assert.deepEqual(desktop.panel.scrolls, []);
});

test('hover, fokus dan tombol panah pada petak Arena menampilkan jumlah dan tanggalnya; hanya satu petak di urutan Tab', () => {
  const { panel } = runPage(page, 1280);
  panel.html = panelOf(page, 'arena');
  assert.match(panel.html, /<div class="cal-foot" aria-hidden="true"><p class="day">Pick a day to see its count\.<\/p>/);
  const readout = { textContent: '', matches: (selector: string) => selector === '.day' };
  type Cell = { tabIndex: number; parentNode: { firstElementChild?: Cell; lastElementChild?: Cell }; getAttribute(key: string): string | null; matches(selector: string): boolean; focus(): void };
  const cells = [...panel.html.matchAll(/<g role="row">([\s\S]*?)<\/g>/g)].flatMap(([, row]) => {
    const parentNode: Cell['parentNode'] = {};
    const children = cellsOf(row).map((attrs): Cell => ({
      tabIndex: Number(attrs.tabindex),
      parentNode,
      getAttribute(key) { return key === 'tabindex' ? String(this.tabIndex) : attrs[key] ?? null; },
      matches(selector) { return [...selector.matchAll(/\[([\w-]+)="?([^"\]]*)"?\]/g)].every(([, key, value]) => this.getAttribute(key) === value); },
      focus() { panel.on.focusin({ target: this }); },
    }));
    Object.assign(parentNode, { firstElementChild: children[0], lastElementChild: children.at(-1) });
    return children;
  });
  panel.nodes = [readout, ...cells];
  const on = (date: string) => cells.find((cell) => cell.getAttribute('aria-label')!.endsWith(` on ${date}`))!;
  const tabbable = () => cells.filter((cell) => cell.tabIndex === 0).map((cell) => cell.getAttribute('aria-label'));
  assert.deepEqual(tabbable(), ['0 contributions on 2026-12-10']);

  panel.on.pointerover({ target: on('2026-01-01') });
  assert.equal(readout.textContent, '3 contributions on 2026-01-01');
  panel.on.pointerover({ target: { getAttribute: () => null } });
  assert.equal(readout.textContent, '3 contributions on 2026-01-01');

  on('2026-01-01').focus();
  assert.deepEqual(tabbable(), ['3 contributions on 2026-01-01']);
  const press = (key: string, mods = {}) => {
    let prevented = false;
    panel.on.keydown({ key, ...mods, target: cells.find((cell) => cell.tabIndex === 0), preventDefault: () => { prevented = true; } });
    return prevented;
  };
  for (const [key, mod] of [['ArrowLeft', 'altKey'], ['ArrowRight', 'metaKey'], ['Home', 'ctrlKey'], ['End', 'ctrlKey']]) {
    assert.ok(!press(key, { [mod]: true }), `${mod}+${key} milik browser`);
    assert.deepEqual(tabbable(), ['3 contributions on 2026-01-01'], `${mod}+${key}`);
  }
  assert.ok(press('ArrowRight', { shiftKey: true }), 'Shift tetap menggerakkan grid');
  assert.equal(dateOf({ 'aria-label': readout.textContent }), '2026-01-08', 'Shift+ArrowRight');
  on('2026-01-01').focus();
  for (const [key, date] of [['ArrowRight', '2026-01-08'], ['ArrowDown', '2026-01-09'], ['ArrowUp', '2026-01-08'], ['ArrowLeft', '2026-01-01']]) {
    assert.ok(press(key), key);
    assert.equal(dateOf({ 'aria-label': readout.textContent }), date, key);
    assert.deepEqual(tabbable(), [readout.textContent], key);
  }
  on('2025-12-07').focus();
  assert.ok(press('ArrowLeft'));
  assert.ok(press('ArrowUp'));
  assert.equal(readout.textContent, '9 contributions on 2025-12-07');
  for (const [date, key] of [['2026-01-03', 'ArrowDown'], ['2026-01-04', 'ArrowUp']]) {
    on(date).focus();
    assert.ok(press(key), key);
    assert.equal(dateOf({ 'aria-label': readout.textContent }), date, `${key} tidak keluar dari kolom minggu ${date}`);
  }
  on('2026-06-10').focus();
  for (const [key, date] of [['Home', '2025-12-10'], ['End', '2026-12-09']]) {
    assert.ok(press(key), key);
    assert.equal(dateOf({ 'aria-label': readout.textContent }), date, `${key} ke petak ${key === 'Home' ? 'pertama' : 'terakhir'} baris Rabu`);
  }
  assert.ok(!press('a'));
});

test('halaman hanya memakai warna palet Senja, kecuali swatch dan bar bahasa', () => {
  const colors = withoutLanguageColors(page, (c) => new RegExp(`<span (?:class="sw" aria-hidden="true"|class="bar" aria-hidden="true"><span) style="(?:width:[\\d.]+%;)?background:${c}"`, 'g'))
    .match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.ok(colors.length >= 7);
  for (const color of colors) assert.ok(PALETTE.includes(color), color);
  assert.doesNotMatch(page, /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/);
});

test('ukuran huruf dasar halaman mengikuti setelan browser, tidak dikunci px', () => {
  assert.match(page, /html\{[^}]*font:100%\/1\.6 /);
});
