import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { render } from './render.ts';

const root = new URL('../', import.meta.url);
const load = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));

const { svgs, readme } = render(load('fixture.json'), load('config.json'));
mkdirSync(new URL('assets/', root), { recursive: true });
for (const [file, svg] of Object.entries(svgs)) writeFileSync(new URL(`assets/${file}`, root), svg);
writeFileSync(new URL('README.md', root), readme);
