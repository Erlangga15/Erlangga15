import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { render } from './render.ts';

const load = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const config = load('config.json');
const data = load('fixture.json');
const { svgs, readme } = render(data, config);

const images = [...readme.matchAll(/<img src="assets\/([\w-]+\.svg)\?v=[0-9a-f]{8}" width="[\d%]+" alt="([^"]+)">/g)]
  .map(([, file, alt]) => ({ file, alt }));

test('README memuat header, dungeon, about, 4 connect dan footer berurutan dengan alt yang bermakna', () => {
  assert.deepEqual(images.map((i) => i.file), [
    'header.svg',
    'dungeon.svg',
    'about.svg',
    'connect-email.svg',
    'connect-linkedin.svg',
    'connect-portfolio.svg',
    'connect-instagram.svg',
    'footer.svg',
  ]);
  assert.deepEqual(Object.keys(svgs).sort(), images.map((i) => i.file).sort());
  const [header, dungeon, about, email, linkedin, portfolio, instagram, footer] = images.map((i) => i.alt);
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

test('setiap SVG well-formed, hanya memakai palet Senja, dan animasinya mati pada reduced motion', () => {
  for (const [file, svg] of Object.entries(svgs)) {
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*>[\s\S]*<\/svg>\n$/, file);
    wellFormed(svg);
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

test('SVG tetap well-formed saat teks config memuat & < > " \'', () => {
  const nasty = `Tom & <Jerry> "say" 'hi'`;
  const out = render(data, {
    ...config,
    name: nasty,
    class: nasty,
    tagline: nasty,
    about: nasty,
    connect: config.connect.map((link: { value: string }) => ({ ...link, value: nasty })),
  });
  for (const svg of Object.values(out.svgs)) wellFormed(svg);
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
  assert.match(svg, />Less</);
  assert.match(svg, />More</);
  assert.match(svg, />2,233<\/tspan> contributions in the last year</);
});

test('label bulan peta dungeon tidak melewati tepi kanan grid', () => {
  const svg = svgs['dungeon.svg'];
  const right = Math.max(...[...svg.matchAll(/<rect x="(\d+)" y="\d+" width="13"/g)].map(([, x]) => Number(x) + 13));
  const labels = [...svg.matchAll(/<text x="(\d+)" y="84" font-size="12"[^>]*>(\w+)</g)];
  assert.ok(labels.length >= 10, `${labels.length} label`);
  for (const [, x, month] of labels) assert.ok(Number(x) + month.length * 12 * 0.6 <= right, `${month} di x=${x}`);
});

test('peta dungeon di README mengarah ke https://erlangga.web.id', () => {
  assert.match(readme, /<a href="https:\/\/erlangga\.web\.id"><img src="assets\/dungeon\.svg\?v=[0-9a-f]{8}"/);
});

const runMain = (args: string[], env: Record<string, string>, preload = '') => {
  const dir = mkdtempSync(join(tmpdir(), 'profile-'));
  cpSync(new URL('.', import.meta.url), join(dir, 'generator'), { recursive: true });
  const flags = preload ? ['--import', `data:text/javascript,${encodeURIComponent(preload)}`] : [];
  const run = spawnSync(process.execPath, [...flags, join(dir, 'generator', 'main.ts'), ...args], {
    encoding: 'utf8',
    env: { ...process.env, PROFILE_TOKEN: '', GITHUB_TOKEN: '', ...env },
  });
  return { dir, run };
};

test('node main.ts --fixture menulis semua SVG ke assets/ dan README.md dari fixture', () => {
  const { dir, run } = runMain(['--fixture'], {});
  try {
    assert.equal(run.status, 0, run.stderr);
    assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), readme);
    assert.deepEqual(readdirSync(join(dir, 'assets')).sort(), Object.keys(svgs).sort());
    for (const [file, svg] of Object.entries(svgs)) assert.equal(readFileSync(join(dir, 'assets', file), 'utf8'), svg, file);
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
