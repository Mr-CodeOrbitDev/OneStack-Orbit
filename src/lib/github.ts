import "server-only";
import { HttpError } from "./http";

const API = "https://api.github.com";

export interface RepoSummary {
  id: number;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  description: string | null;
  pushedAt: string | null;
}

interface GitHubRepo {
  id: number;
  full_name: string;
  private: boolean;
  default_branch: string;
  description: string | null;
  pushed_at: string | null;
}

async function gh(token: string, path: string): Promise<Response> {
  return fetch(`${API}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "onestack",
    },
    cache: "no-store",
  });
}

const toSummary = (r: GitHubRepo): RepoSummary => ({
  id: r.id,
  fullName: r.full_name,
  private: r.private,
  defaultBranch: r.default_branch,
  description: r.description,
  pushedAt: r.pushed_at,
});

export async function listRepos(token: string): Promise<RepoSummary[]> {
  const res = await gh(token, "/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member");
  if (res.status === 401) throw new HttpError(401, "GitHub session expired, sign in again", "github_auth");
  if (!res.ok) throw new HttpError(502, `GitHub returned ${res.status}`);
  return ((await res.json()) as GitHubRepo[]).map(toSummary);
}

export async function getRepo(token: string, fullName: string): Promise<RepoSummary> {
  const res = await gh(token, `/repos/${fullName}`);
  if (res.status === 404) throw new HttpError(404, "Repository not found or not accessible");
  if (!res.ok) throw new HttpError(502, `GitHub returned ${res.status}`);
  return toSummary((await res.json()) as GitHubRepo);
}

/** Read a text file from a repo. Returns null if it does not exist. */
export async function readRepoFile(
  token: string,
  fullName: string,
  path: string,
  ref?: string,
): Promise<string | null> {
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  const res = await gh(token, `/repos/${fullName}/contents/${path}${query}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new HttpError(502, `GitHub returned ${res.status}`);
  const data = (await res.json()) as { content?: string; encoding?: string; type?: string };
  if (data.type !== "file" || data.encoding !== "base64" || !data.content) return null;
  return Buffer.from(data.content, "base64").toString("utf8");
}

/** First existing file among the candidates. */
export async function readFirstRepoFile(
  token: string,
  fullName: string,
  candidates: string[],
  ref?: string,
): Promise<string | null> {
  for (const path of candidates) {
    const content = await readRepoFile(token, fullName, path, ref);
    if (content !== null) return content;
  }
  return null;
}
