import type { Data } from './render.ts';
import { activeEvent, languages, type RepoLanguages } from './stats.ts';

const REPO = 'name url description primaryLanguage { name } stargazerCount pushedAt isFork';
const years = Array.from({ length: new Date().getUTCFullYear() - 2007 }, (_, i) => 2008 + i);

const QUERY = `query($login: String!) {
  user(login: $login) {
    createdAt
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } }
    }
    ${years.map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { contributionCalendar { totalContributions } }`).join('\n    ')}
    pinnedItems(first: 6, types: REPOSITORY) { nodes { ... on Repository { ${REPO} isPrivate } } }
    repositories(first: 20, privacy: PUBLIC, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) { nodes { ${REPO} } }
  }
}`;

const OWN_REPOS = (viewer: boolean) => `query(${viewer ? '' : '$login: String!, '}$cursor: String) {
  ${viewer ? 'viewer' : 'user(login: $login)'} {
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, after: $cursor${viewer ? '' : ', privacy: PUBLIC'}) {
      pageInfo { hasNextPage endCursor }
      nodes { isPrivate isFork stargazerCount languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } } }
    }
  }
}`;

type OwnRepo = RepoLanguages & { isPrivate: boolean; stargazerCount: number };
const AUTH_FAILED = /^GitHub API HTTP (401|403):/;

async function request(token: string, url: string, init: { method?: string; body?: string } = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-generator' },
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`GitHub API HTTP ${res.status}: ${body.slice(0, 300)}`);
  return JSON.parse(body);
}

const graphql = (token: string, query: string, variables: Record<string, unknown>) =>
  request(token, 'https://api.github.com/graphql', { method: 'POST', body: JSON.stringify({ query, variables }) });

async function ownRepos(token: string, login: string) {
  const { data: who } = await graphql(token, 'query { viewer { login } }', {});
  const viewer = who?.viewer?.login === login;
  const query = OWN_REPOS(viewer);
  const repos: OwnRepo[] = [];
  for (let cursor = null; ;) {
    const { data, errors } = await graphql(token, query, viewer ? { cursor } : { login, cursor });
    const page = (data?.viewer ?? data?.user)?.repositories;
    if (errors?.length || !page) throw new Error(`GitHub API error: ${errors?.map((e: { message: string }) => e.message).join('; ') || 'repositories missing'}`);
    repos.push(...page.nodes);
    if (!page.pageInfo.hasNextPage) return repos;
    cursor = page.pageInfo.endCursor;
  }
}

async function fetchWith(token: string, login: string): Promise<Data> {
  const { data, errors } = await graphql(token, QUERY, { login });
  if (errors?.length || !data?.user) {
    throw new Error(`GitHub API error: ${errors?.map((e: { message: string }) => e.message).join('; ') || `user ${login} not found`}`);
  }
  const user = data.user;
  const repos = (await ownRepos(token, login)).filter((repo) => !repo.isFork);
  const events = await request(token, `https://api.github.com/users/${login}/events/public?per_page=30`);
  return {
    now: new Date().toISOString(),
    allTime: years.reduce((sum, y) => sum + user[`y${y}`].contributionCalendar.totalContributions, 0),
    calendar: user.contributionsCollection.contributionCalendar,
    pinned: user.pinnedItems.nodes.filter((repo: { isPrivate: boolean }) => !repo.isPrivate),
    recent: user.repositories.nodes,
    createdAt: user.createdAt,
    languages: languages(repos),
    stats: {
      publicRepos: repos.filter((repo) => !repo.isPrivate).length,
      stars: repos.reduce((sum, repo) => sum + repo.stargazerCount, 0),
      pullRequests: user.pullRequests.totalCount,
      issues: user.issues.totalCount,
    },
    event: activeEvent(events),
  };
}

export async function fetchData([token, fallback]: string[], login: string): Promise<Data> {
  try {
    return await fetchWith(token, login);
  } catch (error) {
    const status = error instanceof Error && error.message.match(AUTH_FAILED)?.[1];
    if (!fallback || !status) throw error;
    console.warn(`PROFILE_TOKEN rejected (HTTP ${status}); retrying with GITHUB_TOKEN.`);
    return fetchWith(fallback, login);
  }
}
