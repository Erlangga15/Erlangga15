import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { render } from './render.ts';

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
  assert.match(inventory, /^Inventory of 10 items: JavaScript \(legendary\), TypeScript \(legendary\), .*, FastAPI \(common\)\.$/);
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

test('kursor berkedip berhenti sebelum 5 detik', () => {
  const [, seconds, count] = svgs['header.svg'].match(/\.cursor\{animation:blink ([\d.]+)s steps\(1\) (\d+)\}/) ?? [];
  assert.ok(Number(seconds) * Number(count) < 5);
});

test('SVG tetap well-formed saat teks config memuat & < > " \'', () => {
  const nasty = `Tom & <Jerry> "say" 'hi'`;
  const out = render({ ...data, pinned: [{ ...data.recent[1], name: nasty, description: nasty }], recent: [] }, {
    ...config,
    inventory: [{ name: nasty, rarity: 'RARE' }],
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

test('inventory menggambar setiap item config beserta rarity-nya', () => {
  const svg = svgs['inventory.svg'];
  for (const { name, rarity } of config.inventory) {
    assert.match(svg, new RegExp(`>${name.replace('.', '\\.')}</text>.*?>${rarity}</text>`), name);
  }
  assert.match(svg, />10</);
  assert.throws(() => render(data, { ...config, inventory: [{ name: 'Go', rarity: 'EPIC' }] }), /Go.*EPIC.*LEGENDARY, RARE, COMMON/);
  assert.throws(() => render(data, { ...config, inventory: [{ name: 'Go', rarity: 'toString' }] }), /Go.*toString.*LEGENDARY, RARE, COMMON/);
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

test('workflow: cron 6 jam, workflow_dispatch, push dengan path filter generator, token PROFILE_TOKEN || github.token, izin hanya contents: write', () => {
  for (const value of ['0 */6 * * *', 'workflow_dispatch', 'generator/**', 'secrets.PROFILE_TOKEN || github.token']) {
    assert.ok(workflow.includes(value), value);
  }
  assert.equal(workflow.match(/permissions:/g)?.length, 1);
  assert.equal(workflow.match(/^ +\w+: (?:write|read|none)$/gm)?.join(), '  contents: write');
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
    const changed = step();
    assert.equal(changed.status, 0, changed.stderr);
    assert.notEqual(remoteHead(), before);
    assert.equal(git(dir, '--git-dir=remote.git', 'log', '-1', '--format=%an'), 'github-actions[bot]');
    assert.equal(git(dir, '--git-dir=remote.git', 'ls-tree', '-r', '--name-only', 'HEAD'), 'README.md\nassets/header.svg');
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

const attrsOf = (tag: string) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const roomsOf = (html: string) => [...html.matchAll(/<g [^>]*class="room"[^>]*>/g)].map(([tag]) => attrsOf(tag));
const panelOf = (html: string, room: string) => html.match(new RegExp(`<template id="room-${room}">([\\s\\S]*?)</template>`))?.[1] ?? '';
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('halaman memuat 7 ruang yang bisa difokus, ber-role button dan bernama; Hall terbuka di panel aria-live saat dimuat', () => {
  const rooms = roomsOf(page);
  assert.deepEqual(rooms.map((room) => room['aria-label']), [
    'Quest 1: HexaDash-Template',
    'Quest 2: PortfolioWebsite-ReactVite',
    'Quest 3: DTI-FrontEndDevelopment',
    'Quest 4: DTI-Java-Git',
    'Armory: inventory',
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

test('jumlah per hari tidak mengubah README.md maupun assets', () => {
  const other = structuredClone(data);
  for (const week of other.calendar.weeks) for (const day of week.contributionDays) day.contributionCount += 1000;
  const out = render(other, config);
  assert.notEqual(out.page, page);
  assert.equal(out.readme, readme);
  assert.deepEqual(out.svgs, svgs);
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

test('panel Armory memuat setiap item inventory dengan rarity-nya, Hall memuat bio dan 4 link connect, Arena memuat ringkasan', () => {
  const armory = textOf(panelOf(page, 'armory'));
  assert.match(armory, /10 items/);
  assert.ok(armory.includes(config.inventory.map((item: { name: string; rarity: string }) => `${item.name} ${item.rarity}`).join(' ')), armory);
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
  const out = render({ ...data, pinned: [{ ...data.recent[1], name: nasty, description: nasty }], recent: [] }, {
    ...config,
    inventory: [{ name: nasty, rarity: 'RARE' }],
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
});

const runPage = (html: string, width: number) => {
  const panel = {
    html: html.match(/<section [^>]*id="panel"[^>]*>([\s\S]*?)<\/section>/)?.[1],
    scrolls: [] as unknown[][],
    replaceChildren(node: string) { this.html = node; },
    scrollIntoView(...args: unknown[]) { this.scrolls.push(args); },
    on: {} as Record<string, (event: object) => void>,
    addEventListener(type: string, handler: (event: object) => void) { this.on[type] = handler; },
    nodes: [] as { matches: (selector: string) => boolean }[],
    querySelector(selector: string) { return this.nodes.find((node) => node.matches(selector)) ?? null; },
  };
  const rooms = roomsOf(html).map((attrs) => {
    const handlers: Record<string, (event?: object) => void> = {};
    const current = new Map(attrs['aria-current'] ? [['aria-current', attrs['aria-current']]] : []);
    return {
      dataset: { room: attrs['data-room'] },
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
        id === 'panel' ? panel : { content: { cloneNode: (deep: boolean) => (deep ? panelOf(html, id.replace(/^room-/, '')) : '') } },
    },
    matchMedia: (query: string) => ({ matches: Number(query.match(/max-width:\s*(\d+)px/)?.[1] ?? -1) >= width }),
  });
  const room = (id: string) => rooms.find((r) => r.dataset.room === id)!;
  const opened = () => rooms.filter((r) => r.getAttribute('aria-current') === 'location').map((r) => r.dataset.room);
  return { panel, room, opened };
};

test('klik, Enter dan Space pada ruang mengganti isi panel aria-live dan menandai ruang itu; tombol lain tidak', () => {
  const { panel, room, opened } = runPage(page, 1280);
  for (const id of ['quest-1', 'quest-2', 'quest-3', 'quest-4', 'armory', 'arena', 'hall']) {
    room(id).fire('click');
    assert.equal(panel.html, panelOf(page, id), id);
    assert.deepEqual(opened(), [id]);
  }
  for (const [key, id] of [['Enter', 'armory'], [' ', 'quest-3']]) {
    let prevented = false;
    room(id).fire('keydown', { key, preventDefault: () => { prevented = true; } });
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
  phone.room('arena').fire('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(phone.panel.scrolls.length, 2);
  for (const args of phone.panel.scrolls) assert.ok(!args.some((arg) => (arg as { behavior?: string })?.behavior === 'smooth'), JSON.stringify(args));
  assert.doesNotMatch(page, /scroll-behavior\s*:\s*smooth/);
  const desktop = runPage(page, 1280);
  desktop.room('armory').fire('click');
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

test('halaman hanya memakai warna palet Senja', () => {
  const colors = page.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.ok(colors.length >= 7);
  for (const color of colors) assert.ok(PALETTE.includes(color), color);
  assert.doesNotMatch(page, /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/);
});
