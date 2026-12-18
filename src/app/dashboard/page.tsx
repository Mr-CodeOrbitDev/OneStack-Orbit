import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { ImportButton } from "@/components/ImportButton";
import { Logo } from "@/components/Logo";
import { githubTokenFor } from "@/lib/credentials";
import { listRepos, type RepoSummary } from "@/lib/github";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Projects" };

export default async function DashboardPage() {
  const user = await requireUser();
  const mine = await db().select().from(projects).where(eq(projects.ownerId, user.id)).orderBy(desc(projects.createdAt));
  const imported = new Set(mine.map((p) => p.repoFullName));

  let repos: RepoSummary[] = [];
  let repoError: string | null = null;
  try {
    repos = (await listRepos(githubTokenFor(user))).filter((r) => !imported.has(r.fullName));
  } catch (e) {
    repoError = e instanceof Error ? e.message : "Could not load your repositories";
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <form action="/api/auth/logout" method="post" className="flex items-center gap-3 text-sm text-zinc-400">
          <span>{user.login}</span>
          <button className="rounded-md border border-zinc-700 px-2.5 py-1 hover:bg-zinc-800">Sign out</button>
        </form>
      </header>

      <section className="mt-10">
        <h1 className="text-xl font-semibold">Your projects</h1>
        {mine.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-400">Nothing here yet. Import a repository below to get started.</p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {mine.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/dashboard/projects/${p.id}`}
                  className="block rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 hover:border-indigo-500/60"
                >
                  <div className="font-medium">{p.name}</div>
                  <div className="mt-0.5 text-xs text-zinc-500">{p.repoFullName}</div>
                  <div className="mt-3 text-xs text-zinc-400">
                    {p.liveUrl ? <span className="text-emerald-400">Live</span> : "Not deployed"}
                    {p.scan && p.scan.services.length > 0 && <> · {p.scan.services.length} service(s) detected</>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold">Import a repository</h2>
        {repoError && <p role="alert" className="mt-3 text-sm text-red-400">{repoError}</p>}
        {!repoError && repos.length === 0 && (
          <p className="mt-3 text-sm text-zinc-400">No more repositories to import.</p>
        )}
        <ul className="mt-4 divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-900/40">
          {repos.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {r.fullName}
                  {r.private && <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 text-xs font-normal text-zinc-400">private</span>}
                </div>
                {r.description && <div className="truncate text-xs text-zinc-500">{r.description}</div>}
              </div>
              <ImportButton repoFullName={r.fullName} />
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
