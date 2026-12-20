import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { ImportButton } from "@/components/ImportButton";
import { Card, EmptyState, PageHeader, Pill, SectionTitle, secondaryButton } from "@/components/ui";
import { githubTokenFor } from "@/lib/credentials";
import { listRepos, type RepoSummary } from "@/lib/github";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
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
    <>
      <PageHeader
        title="Projects"
        subtitle={`${mine.length} imported`}
        action={
          <a href="#import" className={secondaryButton}>
            Import a repository
          </a>
        }
      />

      {mine.length === 0 ? (
        <EmptyState title="Nothing here yet" text="Pick a repository from the list below to get started." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {mine.map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/projects/${p.id}`} className="block h-full rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 hover:border-indigo-500/60">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="mt-0.5 truncate text-xs text-zinc-500">{p.repoFullName}</div>
                  </div>
                  {p.liveUrl ? <Pill tone="green">Live</Pill> : <Pill>Not deployed</Pill>}
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-zinc-400">
                  {p.framework && <Pill tone="indigo">{p.framework}</Pill>}
                  {p.scan && p.scan.services.length > 0 && <Pill>{p.scan.services.length} service(s)</Pill>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section id="import" className="scroll-mt-20">
        <SectionTitle>Import a repository</SectionTitle>
        {repoError && (
          <p role="alert" className="mb-3 text-sm text-red-400">
            {repoError}
          </p>
        )}
        {!repoError && repos.length === 0 && <p className="text-sm text-zinc-400">No more repositories to import.</p>}
        {repos.length > 0 && (
          <Card className="divide-y divide-zinc-800">
            {repos.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">
                    {r.fullName}
                    {r.private && <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 text-xs font-normal text-zinc-400">private</span>}
                  </div>
                  {r.description && <div className="truncate text-xs text-zinc-500">{r.description}</div>}
                </div>
                <ImportButton repoFullName={r.fullName} />
              </div>
            ))}
          </Card>
        )}
      </section>
    </>
  );
}
