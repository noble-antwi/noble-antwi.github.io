/* Turns every <time data-repo-time data-repo="name"> into "3 days ago",
   using the build's snapshot first and then a fresh answer from GitHub.
   Shares the Now page's cache key, so a visitor costs at most one
   request per ten minutes across the whole site. */

const KEY = 'labs-live';

function ago(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  if (s < 86400 * 45) return rtf.format(-Math.round(s / 86400), 'day');
  return rtf.format(-Math.round(s / (86400 * 30)), 'month');
}

function paint(pushed: Record<string, string>): void {
  document.querySelectorAll<HTMLTimeElement>('time[data-repo-time]').forEach((t) => {
    const fresh = pushed[t.dataset.repo ?? ''];
    const iso = fresh && fresh > (t.dateTime || '') ? fresh : t.dateTime;
    if (!iso) return;
    t.dateTime = iso;
    t.textContent = `${t.dataset.prefix ?? ''}${ago(iso)}`;
    t.title = new Date(iso).toLocaleString();
    const days = (Date.now() - new Date(iso).getTime()) / 86400000;
    t.dataset.age = days < 3 ? 'hot' : days < 21 ? 'warm' : 'cold';
  });
}

export async function startRepoTimes(): Promise<void> {
  if (!document.querySelector('time[data-repo-time]')) return;
  paint({});
  try {
    const hit = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (hit && Date.now() - hit.at < 600000) { paint(hit.pushed); return; }
  } catch { /* private mode */ }
  try {
    const res = await fetch('https://api.github.com/users/noble-antwi/repos?sort=pushed&per_page=40');
    if (!res.ok) return;
    const pushed = Object.fromEntries(((await res.json()) as { name: string; pushed_at: string }[]).map((r) => [r.name, r.pushed_at]));
    paint(pushed);
    try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), pushed })); } catch { /* private mode */ }
  } catch { /* GitHub unreachable: the build's dates stay */ }
}
