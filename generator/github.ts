import type { Data } from './render.ts';

const REPO = 'name url description primaryLanguage { name } stargazerCount pushedAt isFork';
const years = Array.from({ length: new Date().getUTCFullYear() - 2007 }, (_, i) => 2008 + i);

const QUERY = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } }
    }
    ${years.map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { contributionCalendar { totalContributions } }`).join('\n    ')}
    pinnedItems(first: 6, types: REPOSITORY) { nodes { ... on Repository { ${REPO} isPrivate } } }
    repositories(first: 20, privacy: PUBLIC, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) { nodes { ${REPO} } }
  }
}`;

export async function fetchData(token: string, login: string): Promise<Data> {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-generator' },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`GitHub API HTTP ${res.status}: ${body.slice(0, 300)}`);
  const { data, errors } = JSON.parse(body);
  if (errors?.length || !data?.user) {
    throw new Error(`GitHub API error: ${errors?.map((e: { message: string }) => e.message).join('; ') || `user ${login} not found`}`);
  }
  const user = data.user;
  return {
    now: new Date().toISOString(),
    allTime: years.reduce((sum, y) => sum + user[`y${y}`].contributionCalendar.totalContributions, 0),
    calendar: user.contributionsCollection.contributionCalendar,
    pinned: user.pinnedItems.nodes.filter((repo: { isPrivate: boolean }) => !repo.isPrivate),
    recent: user.repositories.nodes,
  };
}
