import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { AssistantChat } from "@/components/AssistantChat";
import { PageHeader } from "@/components/ui";
import { aiConfigured } from "@/lib/ai";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Assistant" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const user = await requireUser();
  const { project } = await searchParams;

  const rows = await db()
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(eq(projects.ownerId, user.id))
    .orderBy(asc(projects.name));

  // Only preselect a project the user actually owns.
  const initialProjectId = rows.find((p) => p.id === project)?.id ?? null;

  return (
    <>
      <PageHeader title="Assistant" subtitle="Ask about services, environment variables and deployments." />
      <AssistantChat projects={rows} initialProjectId={initialProjectId} configured={aiConfigured()} />
    </>
  );
}
