import type { ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { Credit } from "@/components/Credit";
import { LocalTime } from "@/components/LocalTime";
import { Card, PageHeader, Pill, SectionTitle } from "@/components/ui";
import { aiConfigured, aiProviders } from "@/lib/ai";
import { config } from "@/lib/config";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Settings" };

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
      <span className="text-zinc-400">{label}</span>
      <span className="min-w-0 truncate text-right">{children}</span>
    </div>
  );
}

export default async function SettingsPage() {
  const user = await requireUser();
  const cfg = config();
  const rateLimited = Boolean(cfg.UPSTASH_REDIS_REST_URL && cfg.UPSTASH_REDIS_REST_TOKEN);

  return (
    <>
      <PageHeader title="Settings" />

      <Card className="flex items-center gap-4 p-5">
        <Avatar login={user.login} url={user.avatarUrl} size={56} />
        <div className="min-w-0">
          <div className="truncate text-lg font-semibold">{user.name ?? user.login}</div>
          <div className="truncate text-sm text-zinc-400">@{user.login}</div>
        </div>
        <form action="/api/auth/logout" method="post" className="ml-auto">
          <button className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800">Sign out</button>
        </form>
      </Card>

      <SectionTitle>Account</SectionTitle>
      <Card className="divide-y divide-zinc-800">
        <Row label="GitHub username">{user.login}</Row>
        <Row label="Email">{user.email ?? "Not public on GitHub"}</Row>
        <Row label="Member since">
          <LocalTime iso={user.createdAt.toISOString()} />
        </Row>
      </Card>

      <SectionTitle>Security</SectionTitle>
      <Card className="divide-y divide-zinc-800">
        <Row label="Secret storage">AES-256-GCM vault</Row>
        <Row label="Secrets shown in the browser">Never (masked hints only)</Row>
        <Row label="Session length">7 days</Row>
        <Row label="Rate limiting">{rateLimited ? <Pill tone="green">On</Pill> : <Pill tone="amber">Off (no Upstash)</Pill>}</Row>
      </Card>

      <SectionTitle>App</SectionTitle>
      <Card className="divide-y divide-zinc-800">
        <Row label="Site address">{cfg.APP_URL}</Row>
        <Row label="AI assistant">
          {aiConfigured() ? (
            <Pill tone="green">On: {aiProviders().join(", ")}</Pill>
          ) : (
            <Pill tone="amber">Off (add GEMINI_API_KEY, GROQ_API_KEY or OPENROUTER_API_KEY)</Pill>
          )}
        </Row>
        <Row label="Install on your phone">Browser menu → Install app</Row>
      </Card>

      <Credit className="mt-10 text-center" />
    </>
  );
}
