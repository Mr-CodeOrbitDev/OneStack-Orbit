# OneStack architecture

## Overview

OneStack is a control plane. It does not host your app or run your database. It orchestrates the services you already use (GitHub, Vercel, Neon, Upstash) through their APIs, using **your own tokens**, and keeps every credential in one encrypted vault.

```
 Browser (React UI)
   │  masked hints only, never secret values
   ▼
 Next.js app on Vercel
   ├─ Server Components: pages read the DB directly
   ├─ Route Handlers:    mutations (origin check, zod validation, rate limit, audit)
   │      │
   │      ├─ vault.ts ───────── AES-256-GCM envelope encryption (master keys from env / KMS)
   │      ├─ Postgres (Neon) ── users, projects, services, env_variables(sealed), deployments, audit_logs
   │      ├─ Redis (Upstash) ── rate limiting
   │      └─ Provider adapters ─ GitHub · Vercel · Neon · Upstash · (more)
   ▼
 Your app, deployed on Vercel with its env vars injected at deploy time
```

## Core flows

### 1. Import a repository
`POST /api/projects` → read the repo with the user's GitHub token → fetch `package.json`, `.env.example`, `prisma/schema.prisma` from the default branch → `scanProject()` → store the result as `projects.scan` (detected services and required keys, no secret values).

### 2. One-tap service setup
`POST /api/projects/:id/services`
1. Look up the detected service and its adapter (e.g. `postgres` → `neon`).
2. Load the user's sealed provider token. If missing, return `credentials_required` and the UI shows the token form.
3. Refuse if the service is already provisioning or ready (real resources cost money).
4. Insert a `services` row (`provisioning`), call `adapter.provision()`.
5. Save the provider's resource id immediately (so a half-finished setup can be cleaned up), then write each returned variable to the chosen environments as an encrypted env var.
6. Mark `ready`, or `failed` with a short error.

### 3. Manual configuration
`PUT /api/projects/:id/env` (single variable, one or more environments), `POST .../env/import` (paste a `.env` file), `POST .../secrets` (generate `AUTH_SECRET`-style values on the server). All of them go through `upsertEnvVar()`, which seals the value before it reaches the database.

### 4. Deploy
`POST /api/projects/:id/deploy`
1. Create the Vercel project on first deploy (linked to the GitHub repo).
2. Decrypt all env vars on the server and push them to Vercel (`sensitive` type where Vercel allows it).
3. Create a production deployment, store it in `deployments`.
4. `GET .../deploy` refreshes in-flight deployments from Vercel.

## Data model

| Table | Purpose |
| --- | --- |
| `users` | GitHub identity. The GitHub token is sealed. |
| `provider_credentials` | The user's tokens for Vercel / Neon / Upstash, sealed JSON, one row per provider. |
| `projects` | An imported repo, its framework preset, scan result, Vercel project id, live URL. |
| `services` | Resources created through one-tap setup, with the provider's resource id and status. |
| `env_variables` | `(project, environment, key)` unique. `sealed_value` is the vault payload; `masked_hint` is what the UI shows. |
| `deployments` | Deployment history and status. |
| `audit_logs` | Who changed what and when. Key names only, never values. |

Environments are `development`, `preview` and `production`. A variable exists per environment.

## Design decisions

- **Vercel-first MVP.** Hosting is the hardest part to build. Orchestrating Vercel's API gets a working product in weeks; custom hosting can come later.
- **Bring your own tokens.** OneStack creates resources in the user's own Neon, Upstash and Vercel accounts. Billing and ownership stay with the user, and OneStack never holds their data.
- **Secrets are write-only from the browser.** The UI can set, replace and delete a value but cannot read it back. This removes a whole class of leaks (XSS, shoulder surfing, screenshots).
- **Envelope encryption.** Each secret has its own data key, wrapped by a master key. Rotating the master key re-wraps small keys instead of re-encrypting every secret.
- **Context binding.** The project, environment and key name are authenticated data in the encryption, so ciphertext copied to another row fails to decrypt.
- **Public vs secret.** `NEXT_PUBLIC_*`, `VITE_*` and similar prefixes end up in the browser bundle by design, so they are stored as public and shown in full; everything else is secret and masked.
- **Background jobs.** The first version provisions inside the request. A queue is needed once provisioning takes longer than a request allows. BullMQ needs a long-running worker process, which does not fit Vercel's serverless model, so on Vercel use Upstash QStash or Inngest instead; BullMQ is fine if you later run workers on a VM or Fly.io.
- **Metadata database.** Uses `drizzle-orm/neon-http`, which suits serverless but does not support interactive transactions. Switch to `node-postgres` or Neon's websocket driver if you need them.

## Adding a provider

`ProviderAdapter` in `src/lib/providers/types.ts`:

```ts
interface ProviderAdapter {
  id: string;
  label: string;
  kind: ServiceKind;
  provision(input: { projectName: string; credentials: Record<string, string> }): Promise<{
    externalId: string;
    env: Record<string, string>;
  }>;
  destroy(externalId: string, credentials: Record<string, string>): Promise<void>;
}
```

Candidates: Supabase, Turso, PlanetScale, Resend, Clerk, Stripe (restricted keys), Cloudflare R2, Vercel Blob.
