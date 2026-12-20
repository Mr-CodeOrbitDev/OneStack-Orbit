import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, projects } from "@/db/schema";
import { LocalTime } from "@/components/LocalTime";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { actionLabel } from "@/lib/audit-labels";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Activity" };

export default async function ActivityPage() {
  const user = await requireUser();
  const rows = await db()
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      target: auditLogs.target,
      createdAt: auditLogs.createdAt,
      projectId: projects.id,
      projectName: projects.name,
    })
    .from(auditLogs)
    .leftJoin(projects, eq(auditLogs.projectId, projects.id))
    .where(eq(auditLogs.actorId, user.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

  return (
    <>
      <PageHeader title="Activity" subtitle="Your last 100 actions. Secret values are never recorded here." />
      {rows.length === 0 ? (
        <EmptyState title="No activity yet" text="Things you do in OneStack will show up here." />
      ) : (
        <Card className="divide-y divide-zinc-800">
          {rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
              <span className="font-medium">{actionLabel(r.action)}</span>
              {r.target && <span className="font-mono text-xs text-zinc-400">{r.target}</span>}
              {r.projectId && r.projectName && (
                <Link href={`/dashboard/projects/${r.projectId}`} className="text-xs text-indigo-300 hover:underline">
                  {r.projectName}
                </Link>
              )}
              <LocalTime iso={r.createdAt.toISOString()} className="ml-auto text-xs text-zinc-500" />
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
