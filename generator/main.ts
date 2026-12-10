import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fetchData } from './github.ts';
import { LOGIN, render } from './render.ts';

const root = new URL('../', import.meta.url);
const load = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));

async function data() {
  if (process.argv.includes('--fixture')) return load('fixture.json');
  const tokens = [...new Set([process.env.PROFILE_TOKEN, process.env.GITHUB_TOKEN].filter((t): t is string => !!t))];
  if (!tokens.length) throw new Error('No GitHub token: set PROFILE_TOKEN or GITHUB_TOKEN (or pass --fixture to render offline).');
  return fetchData(tokens, LOGIN);
}

let result;
try {
  result = render(await data(), load('config.json'));
} catch (error) {
  const cause = error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : '';
  console.error(`${error instanceof Error ? error.message : error}${cause}\nREADME.md and assets/ were not changed.`);
  process.exit(1);
}
rmSync(new URL('assets/', root), { recursive: true, force: true });
mkdirSync(new URL('assets/', root), { recursive: true });
for (const [file, svg] of Object.entries(result.svgs)) writeFileSync(new URL(`assets/${file}`, root), svg);
writeFileSync(new URL('README.md', root), result.readme);
mkdirSync(new URL('site/', root), { recursive: true });
writeFileSync(new URL('site/index.html', root), result.page);
