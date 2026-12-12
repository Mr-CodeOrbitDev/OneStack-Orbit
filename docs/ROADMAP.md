# Roadmap

Durations are rough estimates for one full-time developer.

## Phase 1: MVP (4 to 6 weeks)

- [x] GitHub sign-in, session cookie
- [x] Repo import and service detection
- [x] Env manager: add, replace, delete, import `.env`, generate secrets, per environment
- [x] Encrypted vault with key rotation primitives
- [x] Vercel project creation, env push, deploy and status
- [x] Neon and Upstash one-tap adapters
- [x] Audit log, rate limits, origin checks
- [ ] Run everything against live accounts and fix what breaks
- [ ] Integration tests for the API routes
- [ ] Vault re-wrap admin job

## Phase 2: Safer and smoother (3 to 4 weeks)

- [ ] Move the master key to a KMS
- [ ] GitHub App instead of OAuth `repo` scope
- [ ] Neon branch per environment (dev and preview never touch production data)
- [ ] Queue for provisioning and deploys (Upstash QStash or Inngest)
- [ ] Deployment logs streamed into the dashboard
- [ ] Destroy and rotate actions on services (adapters already have `destroy`)
- [ ] Clean up half-finished provisioning: a `failed` service row can still own a resource at the provider (its id is saved), and retrying would create a second one
- [ ] Nonce-based CSP

## Phase 3: Own the pipeline (4 to 8 weeks)

- [ ] Custom domains and SSL management
- [ ] Rollback to a previous deployment
- [ ] Webhooks: deploy on push to the default branch
- [ ] Preview environments per pull request, each with its own database branch
- [ ] Optional own build and hosting (containers on Fly Machines, or Kubernetes)

## Phase 4: Teams and growth

- [ ] Organizations, roles (owner, developer, viewer), per-environment permissions
- [ ] Approval flow for production changes
- [ ] Billing
- [ ] Provider marketplace: Supabase, Turso, Resend, Clerk, Cloudflare R2, Stripe restricted keys
- [ ] Self-hosted edition

## Improvement ideas

| Idea | What it gives users | Status |
| --- | --- | --- |
| **AI setup agent** | Reads the repo, explains which services are needed and why, fills in what it can | Not started |
| **Env drift detection** | Warns when code reads `process.env.X` but X is not set, or when a variable is never used | `extractEnvUsage()` and `findEnvDrift()` exist and are tested; not yet wired to a repo scan or the UI |
| **Secret rotation** | One click to replace a key and redeploy | Not started |
| **Leak scanner** | Alerts when a key is committed to the repo | Not started |
| **Cost dashboard** | Monthly spend of all connected services in one view | Not started |
| **CLI** (`onestack pull`, `onestack push`) | Sync env with local `.env.local` | Not started |
| **Templates** | "Next.js + Postgres + Redis + Auth" starter stacks | Not started |
| **Shared secret groups** | Reuse one Stripe key across several projects | Not started |
