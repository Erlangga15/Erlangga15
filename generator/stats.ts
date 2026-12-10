type Calendar = { weeks: { contributionDays: { date: string; contributionCount: number }[] }[] };
export type RepoLanguages = { isFork: boolean; languages: { edges: { size: number; node: { name: string; color: string | null } }[] } };
export type Language = { name: string; color: string; percent: number };
type GitHubEvent = { type: string; public: boolean; created_at: string; repo: { name: string }; payload: { action?: string; ref_type?: string; pull_request?: { merged?: boolean } } };

export const MUTE = '#8fa1c4';
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthDay = (date: string) => `${MONTHS[new Date(date).getUTCMonth()]} ${new Date(date).getUTCDate()}`;
const days = (calendar: Calendar) => calendar.weeks.flatMap((week) => week.contributionDays);

export function streak(calendar: Calendar) {
  const counts = days(calendar).map((day) => day.contributionCount);
  let best = 0;
  let run = 0;
  for (const n of counts) best = Math.max(best, (run = n > 0 ? run + 1 : 0));
  let i = counts.length - 1;
  if (counts[i] === 0) i--;
  let current = 0;
  while (i >= 0 && counts[i--] > 0) current++;
  return { current, best };
}

export const bestDay = (calendar: Calendar) =>
  days(calendar).reduce((best, day) => (day.contributionCount >= best.count ? { count: day.contributionCount, date: day.date } : best), { count: 0, date: '' });

export const today = (calendar: Calendar) => days(calendar).at(-1)?.contributionCount ?? 0;

export function languages(repos: RepoLanguages[]): Language[] {
  const sizes = new Map<string, { color: string; size: number }>();
  for (const { node, size } of repos.filter((repo) => !repo.isFork).flatMap((repo) => repo.languages.edges)) {
    const entry = sizes.get(node.name) ?? { color: node.color ?? MUTE, size: 0 };
    sizes.set(node.name, { ...entry, size: entry.size + size });
  }
  const sorted = [...sizes].map(([name, { color, size }]) => ({ name, color, size })).sort((a, b) => b.size - a.size);
  const total = sorted.reduce((sum, lang) => sum + lang.size, 0);
  const rest = sorted.slice(5).reduce((sum, lang) => sum + lang.size, 0);
  const top = rest ? [...sorted.slice(0, 5), { name: 'Other', color: MUTE, size: rest }] : sorted;
  return top.map(({ name, color, size }) => ({ name, color, percent: Math.round((size / total) * 1000) / 10 }));
}

const did = (action?: string) => (action === 'opened' ? 'Opened' : action === 'closed' ? 'Closed' : 'Updated');
const VERBS: Record<string, (p: GitHubEvent['payload']) => string> = {
  PushEvent: () => 'Pushed to',
  PullRequestEvent: (p) => (p.action === 'merged' || (p.action === 'closed' && p.pull_request?.merged) ? 'Merged a PR in' : `${did(p.action)} a PR in`),
  PullRequestReviewEvent: () => 'Reviewed a PR in',
  IssuesEvent: (p) => `${did(p.action)} an issue in`,
  IssueCommentEvent: () => 'Commented in',
  CreateEvent: (p) => (p.ref_type === 'repository' ? 'Created' : `Created a ${p.ref_type ?? 'ref'} in`),
  ReleaseEvent: () => 'Released in',
  WatchEvent: () => 'Starred',
  ForkEvent: () => 'Forked',
};

export function activeEvent(events: GitHubEvent[]) {
  const event = events.find((e) => e.type !== 'DeleteEvent');
  if (!event?.public) return 'Quietly questing';
  const verb = VERBS[event.type]?.(event.payload) ?? 'Active in';
  return `${verb} ${event.repo.name} · ${monthDay(event.created_at)}`;
}
