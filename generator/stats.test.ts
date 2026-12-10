import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchData } from './github.ts';
import { activeEvent, bestDay, languages, streak, today } from './stats.ts';

const fixture = JSON.parse(readFileSync(new URL('fixture.json', import.meta.url), 'utf8'));
const { api } = fixture;
const PRIVATE = 'zz-private-vault-91c';
const cal = (...counts: number[]) => ({
  weeks: [{ contributionDays: counts.map((contributionCount, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, contributionCount })) }],
});

test('streak: hari ini 0 tidak memutus, hari ini > 0 ikut dihitung, best di tepi kalender', () => {
  assert.deepEqual(streak(cal(1, 1, 1, 0, 2, 3, 0)), { current: 2, best: 3 });
  assert.deepEqual(streak(cal(0, 1, 0, 4, 5, 6, 7)), { current: 4, best: 4 });
  assert.deepEqual(streak(cal(5, 0, 0, 1)), { current: 1, best: 1 });
  assert.deepEqual(streak(cal(1, 0, 0)), { current: 0, best: 1 });
  assert.deepEqual(streak(cal(0, 0, 0)), { current: 0, best: 0 });
});

test('bestDay: maksimum, tanggal terbaru kalau seri; today: hari terakhir kalender', () => {
  assert.deepEqual(bestDay(cal(3, 9, 1, 9, 2)), { count: 9, date: '2026-01-04' });
  assert.deepEqual(bestDay(cal(9, 1)), { count: 9, date: '2026-01-01' });
  assert.equal(today(cal(3, 9, 0)), 0);
  assert.equal(today(cal(3, 9, 4)), 4);
  assert.equal(today(fixture.calendar), 0);
});

test('languages: 5 teratas + Other, persen 1 desimal berjumlah ±100, fork dibuang, color ikut', () => {
  const langs = languages(api.repos);
  assert.equal(langs.length, 6);
  assert.deepEqual(langs.map((l) => l.name), ['TypeScript', 'Python', 'JavaScript', 'HTML', 'CSS', 'Other']);
  assert.ok(!langs.some((l) => l.name === 'Go'), 'bahasa repo fork ikut');
  assert.ok(Math.abs(langs.reduce((s, l) => s + l.percent, 0) - 100) <= 0.3);
  for (const l of langs) assert.equal(l.percent, Math.round(l.percent * 10) / 10);
  assert.deepEqual(langs[0], { name: 'TypeScript', color: '#3178c6', percent: 65.8 });
  assert.equal(langs[5].color, '#8fa1c4');
  const few = languages([{ isFork: false, languages: { edges: [{ size: 3, node: { name: 'Odd', color: null } }, { size: 1, node: { name: 'Ts', color: '#3178c6' } }] } }]);
  assert.deepEqual(few, [{ name: 'Odd', color: '#8fa1c4', percent: 75 }, { name: 'Ts', color: '#3178c6', percent: 25 }]);
  assert.deepEqual(languages([]), []);
});

test('activeEvent: kata kerja + repo + tanggal "Mon D", DeleteEvent dilewati; event private atau tanpa event menjadi Quietly questing', () => {
  const ev = (type: string, payload = {}, isPublic = true) => [{ type, public: isPublic, created_at: '2026-12-09T23:30:00Z', repo: { name: 'Erlangga15/saku' }, payload }];
  assert.equal(activeEvent(ev('PullRequestEvent', { action: 'opened' })), 'Opened a PR in Erlangga15/saku · Dec 9');
  assert.equal(activeEvent(ev('PullRequestEvent', { action: 'closed', pull_request: { merged: true } })), 'Merged a PR in Erlangga15/saku · Dec 9');
  assert.equal(activeEvent(ev('PullRequestEvent', { action: 'merged' })), 'Merged a PR in Erlangga15/saku · Dec 9');
  const [deleted] = ev('DeleteEvent', { ref_type: 'branch' });
  assert.equal(activeEvent([deleted, deleted, { ...deleted, type: 'PushEvent', created_at: '2026-12-01T08:00:00Z' }]), 'Pushed to Erlangga15/saku · Dec 1');
  assert.equal(activeEvent([deleted]), 'Quietly questing');
  assert.equal(activeEvent(ev('PushEvent')), 'Pushed to Erlangga15/saku · Dec 9');
  assert.equal(activeEvent(ev('SomethingNewEvent')), 'Active in Erlangga15/saku · Dec 9');
  assert.equal(activeEvent(ev('PushEvent', {}, false)), 'Quietly questing');
  assert.equal(activeEvent([]), 'Quietly questing');
  assert.doesNotMatch(activeEvent(ev('PushEvent')), /ago/);
});

type Call = { url: string; token: string; body: string };
const fakeApi = (opts: { viewer?: string; reject?: string; status?: number } = {}) => {
  const calls: Call[] = [];
  const years = Object.fromEntries(Array.from({ length: new Date().getUTCFullYear() - 2007 }, (_, i) => [`y${2008 + i}`, { contributionCalendar: { totalContributions: i ? 0 : fixture.allTime } }]));
  const fetch = async (url: string, init: { headers: Record<string, string>; body?: string }) => {
    const token = init.headers.authorization.replace(/^bearer /, '');
    const body = init.body ?? '';
    calls.push({ url, token, body });
    if (token === opts.reject) return new Response('{"message":"Bad credentials"}', { status: opts.status ?? 401 });
    if (url.endsWith('/users/Erlangga15/events/public?per_page=30')) return Response.json(api.events);
    if (body.includes('viewer { login }')) return Response.json({ data: { viewer: { login: opts.viewer ?? 'Erlangga15' } } });
    if (body.includes('pageInfo')) {
      const { cursor } = JSON.parse(body).variables;
      const all = body.includes('privacy: PUBLIC') ? api.repos.filter((r: { isPrivate: boolean }) => !r.isPrivate) : api.repos;
      const start = cursor ? Number(cursor) : 0;
      const page = { pageInfo: { hasNextPage: start + 3 < all.length, endCursor: String(start + 3) }, nodes: all.slice(start, start + 3) };
      return Response.json({ data: body.includes('viewer') ? { viewer: { repositories: page } } : { user: { repositories: page } } });
    }
    return Response.json({ data: { user: { ...api.user, ...years, contributionsCollection: { contributionCalendar: fixture.calendar }, pinnedItems: { nodes: api.pinned }, repositories: { nodes: fixture.recent } } } });
  };
  return { calls, fetch };
};

const withFetch = async <T>(fake: ReturnType<typeof fakeApi>, run: () => Promise<T>) => {
  const original = globalThis.fetch;
  globalThis.fetch = fake.fetch as unknown as typeof fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
};

test('fetchData dengan viewer = pemilik: pagination semua repo, data sama dengan fixture, tanpa nama atau URL repo private', async () => {
  const fake = fakeApi();
  const data = await withFetch(fake, () => fetchData(['tok-A'], 'Erlangga15'));
  const { now, ...rest } = data;
  const { now: _, api: __, ...expected } = fixture;
  assert.deepEqual(rest, expected);
  assert.ok(!Number.isNaN(Date.parse(now)));
  assert.equal(fake.calls.filter((c) => c.body.includes('pageInfo')).length, 3);
  assert.ok(fake.calls.filter((c) => c.body.includes('pageInfo')).every((c) => c.body.includes('viewer') && !c.body.includes('privacy: PUBLIC')));
  const json = JSON.stringify(data);
  assert.ok(JSON.stringify(api).includes(PRIVATE), 'fixture tidak memuat repo private bernama unik');
  assert.ok(!json.includes(PRIVATE), 'nama repo private bocor');
  assert.equal(data.event, 'Opened a PR in Erlangga15/DTI-FrontEndDevelopment · Dec 9');
  assert.equal(data.createdAt, '2019-03-14T08:21:07Z');
});

test('viewer dengan login lain hanya memakai data publik', async () => {
  const fake = fakeApi({ viewer: 'github-actions[bot]' });
  const data = await withFetch(fake, () => fetchData(['tok-B'], 'Erlangga15'));
  const repoCalls = fake.calls.filter((c) => c.body.includes('pageInfo'));
  assert.ok(repoCalls.length > 0 && repoCalls.every((c) => c.body.includes('user(login: $login)') && c.body.includes('privacy: PUBLIC') && !c.body.includes('viewer')));
  assert.deepEqual(data.stats, { ...fixture.stats });
  assert.deepEqual(data.languages, languages(api.repos.filter((r: { isPrivate: boolean }) => !r.isPrivate)));
  assert.notDeepEqual(data.languages, fixture.languages);
});

test('setiap variabel yang dideklarasikan query GraphQL juga dipakai (GitHub menolak variableNotUsed)', async () => {
  for (const viewer of ['Erlangga15', 'github-actions[bot]']) {
    const fake = fakeApi({ viewer });
    await withFetch(fake, () => fetchData(['tok-A'], 'Erlangga15'));
    for (const { body } of fake.calls.filter((c) => c.body)) {
      const { query } = JSON.parse(body);
      const [, head = '', rest] = query.match(/^\s*query\s*(?:\(([^)]*)\))?([\s\S]*)$/);
      for (const [, name] of head.matchAll(/\$(\w+)\s*:/g)) assert.match(rest, new RegExp(`\\$${name}\\b`), `viewer ${viewer}: $${name} tidak dipakai di ${query.split('\n')[1]?.trim()}`);
    }
  }
});

test('query repo meminta bahasa terbesar dulu agar repo dengan >20 bahasa tidak kehilangan yang besar', async () => {
  const fake = fakeApi({ viewer: 'Erlangga15' });
  await withFetch(fake, () => fetchData(['tok-A'], 'Erlangga15'));
  const repoCalls = fake.calls.filter((c) => c.body.includes('pageInfo'));
  assert.ok(repoCalls.length > 0 && repoCalls.every((c) => c.body.includes('languages(first: 20, orderBy: { field: SIZE, direction: DESC })')));
});

test('401 atau 403 pada PROFILE_TOKEN memicu ulang dengan GITHUB_TOKEN beserta peringatan; gagal juga kalau token kedua ditolak', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const fake = fakeApi({ reject: 'tok-A' });
  const data = await withFetch(fake, () => fetchData(['tok-A', 'tok-B'], 'Erlangga15'));
  assert.equal(fake.calls[0].token, 'tok-A');
  assert.ok(fake.calls.slice(1).every((c) => c.token === 'tok-B'));
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(warn.mock.calls[0].arguments[0], 'PROFILE_TOKEN rejected (HTTP 401); retrying with GITHUB_TOKEN.');
  assert.equal(data.stats.pullRequests, fixture.stats.pullRequests);
  const forbidden = fakeApi({ reject: 'tok-A', status: 403 });
  const retried = await withFetch(forbidden, () => fetchData(['tok-A', 'tok-B'], 'Erlangga15'));
  assert.ok(forbidden.calls.slice(1).every((c) => c.token === 'tok-B'));
  assert.equal(warn.mock.calls[1].arguments[0], 'PROFILE_TOKEN rejected (HTTP 403); retrying with GITHUB_TOKEN.');
  assert.equal(retried.stats.pullRequests, fixture.stats.pullRequests);
  await assert.rejects(withFetch(fakeApi({ reject: 'only' }), () => fetchData(['only'], 'Erlangga15')), /HTTP 401/);
});
