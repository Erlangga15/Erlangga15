import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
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

test('README memuat header, about, 4 connect dan footer berurutan dengan alt yang bermakna', () => {
  assert.deepEqual(images.map((i) => i.file), [
    'header.svg',
    'about.svg',
    'connect-email.svg',
    'connect-linkedin.svg',
    'connect-portfolio.svg',
    'connect-instagram.svg',
    'footer.svg',
  ]);
  assert.deepEqual(Object.keys(svgs).sort(), images.map((i) => i.file).sort());
  const [header, about, email, linkedin, portfolio, instagram, footer] = images.map((i) => i.alt);
  assert.match(header, /Erlangga Hendrika, level 6 Web Developer/);
  assert.match(header, /XP 76 of 500/);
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
  for (const [tag, close, name, attrs, selfClose] of xml.matchAll(TAG)) {
    if (close) assert.equal(stack.pop(), name, `penutup ${tag} tidak cocok`);
    else if (!selfClose) stack.push(name);
    assert.ok(!/&(?!#\d+;|amp;|lt;|gt;|quot;|apos;)/.test(attrs), `entitas mentah di ${tag}`);
  }
  assert.deepEqual(stack, [], 'tag belum ditutup');
  const leftover = xml.replace(TAG, '');
  assert.ok(!/[<>]|&(?!#\d+;|amp;|lt;|gt;|quot;|apos;)/.test(leftover), 'markup rusak');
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

test('node main.ts menulis semua SVG ke assets/ dan README.md dari fixture', () => {
  const dir = mkdtempSync(join(tmpdir(), 'profile-'));
  try {
    cpSync(new URL('.', import.meta.url), join(dir, 'generator'), { recursive: true });
    const run = spawnSync(process.execPath, [join(dir, 'generator', 'main.ts')], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), readme);
    assert.deepEqual(readdirSync(join(dir, 'assets')).sort(), Object.keys(svgs).sort());
    for (const [file, svg] of Object.entries(svgs)) assert.equal(readFileSync(join(dir, 'assets', file), 'utf8'), svg, file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
