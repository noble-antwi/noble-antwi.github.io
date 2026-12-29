/* One GitHub request per build, shared by every page that wants to know
   when a repository last moved. An offline build gets an empty map and
   every page still renders; the browser fills the times in later. */

export interface RepoMeta {
  name: string;
  language: string | null;
  pushed_at: string;
  stargazers_count: number;
  html_url: string;
  private: boolean;
  archived: boolean;
}

let pending: Promise<Record<string, RepoMeta> | null> | null = null;

export function repoMeta(): Promise<Record<string, RepoMeta> | null> {
  pending ??= (async () => {
    try {
      const res = await fetch('https://api.github.com/users/noble-antwi/repos?per_page=100&type=owner', { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      return Object.fromEntries(((await res.json()) as RepoMeta[]).map((r) => [r.name, r]));
    } catch {
      return null;
    }
  })();
  return pending;
}

/** repository name -> ISO time of the last push */
export async function pushedTimes(): Promise<Record<string, string>> {
  const meta = await repoMeta();
  return meta ? Object.fromEntries(Object.values(meta).map((r) => [r.name, r.pushed_at])) : {};
}

/** The repository name at the end of a GitHub URL. */
export function repoName(url?: string): string | undefined {
  return url?.replace(/\/$/, '').split('/').pop();
}

/** A build-time date for the fallback text, e.g. "27 Dec 2026". */
export function shortDate(iso?: string): string {
  return iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
}
