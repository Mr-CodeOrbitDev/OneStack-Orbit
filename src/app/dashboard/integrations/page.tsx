import { ProviderCard } from "@/components/ProviderCard";
import { PageHeader, Pill } from "@/components/ui";
import { CREDENTIAL_SPECS, PROVIDER_IDS, type ProviderId } from "@/lib/credential-specs";
import { connectedProviders } from "@/lib/credentials";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Integrations" };

const INFO: Record<ProviderId, { description: string; tokenUrl: string }> = {
  vercel: {
    description: "Deploy your projects and push environment variables to production.",
    tokenUrl: "https://vercel.com/account/settings/tokens",
  },
  neon: {
    description: "One-tap Postgres databases for the projects that need one.",
    tokenUrl: "https://console.neon.tech/app/settings/api-keys",
  },
  upstash: {
    description: "One-tap Redis for caching and rate limiting.",
    tokenUrl: "https://console.upstash.com/account/api",
  },
};

export default async function IntegrationsPage() {
  const user = await requireUser();
  const connected = await connectedProviders(user.id);

  return (
    <>
      <PageHeader
        title="Integrations"
        subtitle="Your own tokens, encrypted on the server. They are never shown again after saving."
      />

      <ul className="grid gap-4 md:grid-cols-2">
        <li className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-medium">GitHub</h3>
              <p className="mt-1 text-sm text-zinc-400">
                Connected when you signed in as @{user.login}. Used to list and read your repositories.
              </p>
            </div>
            <Pill tone="green">Connected</Pill>
          </div>
        </li>
        {PROVIDER_IDS.map((id) => (
          <ProviderCard
            key={id}
            provider={id}
            label={CREDENTIAL_SPECS[id].label}
            description={INFO[id].description}
            tokenUrl={INFO[id].tokenUrl}
            connected={connected.includes(id)}
          />
        ))}
      </ul>
    </>
  );
}
