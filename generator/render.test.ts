import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const wellFormed = (xml: string) => {
  const stack: string[] = [];
  for (const [tag, close, name, attrs, selfClose] of xml.matchAll(/<(\/?)([\w:-]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g)) {
    if (close) assert.equal(stack.pop(), name, `penutup ${tag} tidak cocok`);
    else if (!selfClose) stack.push(name);
    assert.ok(!/&(?!#\d+;|amp;|lt;|gt;|quot;|apos;)/.test(attrs), `entitas mentah di ${tag}`);
  }
  assert.deepEqual(stack, [], 'tag belum ditutup');
  const leftover = xml.replace(/<(\/?)([\w:-]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g, '');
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

test('kartu connect mengarah ke email, LinkedIn, portfolio dan Instagram', () => {
  const links = [...readme.matchAll(/<a href="([^"]+)"><img src="assets\/connect-/g)].map(([, href]) => href);
  assert.deepEqual(links, [
    'mailto:angga.hendrika@gmail.com',
    'https://www.linkedin.com/in/erlanggahendrika',
    'https://erlangga.web.id',
    'https://www.instagram.com/erlanggahendrika_portofolio',
  ]);
});
