<p align="center">
  <img src="public/logo.svg" alt="OneStack" width="280" />
</p>

<p align="center"><b>Your whole backend, one dashboard.</b><br/>
Import a GitHub repo, wire up its database, API keys and secrets, and go live, without hopping between five sites.</p>

---

## What it does

1. **Sign in with GitHub** and pick a repository.
2. OneStack **scans the repo** (`package.json`, `.env.example`, Prisma schema) and detects which services it needs: Postgres, Redis, auth, payments, email, storage, AI and more.
3. A **Services** panel opens. Each service offers **One-tap setup** (OneStack creates the resource with your own provider token and stores the connection details) or **Configure manually**.
4. An **Environment variables** editor works per environment (development / preview / production): add, replace, delete, import a `.env` file, or generate random secrets such as `AUTH_SECRET`.
5. **Deploy** pushes the variables to Vercel from the server and starts a production deployment. You can change any value and redeploy at any time.

API keys never live in the browser. They are encrypted on the server (AES-256-GCM, envelope encryption), the UI only ever receives masked hints such as `sk_••••a1f2`, and decryption happens only at deploy time.

## Project status (read this first)

| Part | Status |
| --- | --- |
| Vault encryption, `.env` parser, repo scanner, secret masking | Unit-tested. `npm test` runs 25 tests, all passing. |
| Next.js app, API routes, UI, database schema | Written in full, **not yet compiled or run**. The environment this was generated in had no network access, so dependencies could not be installed. Expect to fix a few type or version errors on first `npm run typecheck`. |
| Neon, Upstash and Vercel adapters | Written from the public API docs and **never called against live accounts**. Check each file's header note and the provider docs before relying on them. |
| Not built yet | Vault key re-wrap job, GitHub App (instead of OAuth), CSP header, team roles, billing, CLI. See [docs/ROADMAP.md](docs/ROADMAP.md). |

> **Go live + Android APK:** see [DEPLOY.md](DEPLOY.md). The server runs on Vercel. The APK is built by the **Build Android APK** GitHub Action (a Capacitor shell in `mobile/` that opens the live site). **Database setup** creates the tables from the schema, and **CI** runs the tests.

## Quick start

Requires Node 22+.

```bash
npm install
cp .env.example .env.local
npm run gen:keys            # prints SESSION_SECRET and ONESTACK_KEYRING, paste into .env.local
# fill in DATABASE_URL (any Postgres, e.g. a free Neon project)
# create a GitHub OAuth app and fill in GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET
#   callback URL: http://localhost:3000/api/auth/github/callback
npm run db:generate
npm run db:migrate
npm run dev
```

Open http://localhost:3000, sign in with GitHub, import a repo.

To use One-tap setup and Deploy, open a project and paste your own tokens when asked (Vercel access token, Neon API key, Upstash email and API key). They are encrypted in the vault and used only on the server.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Animated welcome and GitHub sign-in |
| `/dashboard` | Overview: stats, getting-started checklist, latest deployments and activity |
| `/dashboard/projects` | All projects and the repository import list |
| `/dashboard/projects/[id]` | Services, environment variables, deploy, activity, remove project |
| `/dashboard/assistant` | AI assistant: ask about services, variables and deployments (optional project context) |
| `/dashboard/integrations` | Connect or disconnect Vercel, Neon and Upstash tokens |
| `/dashboard/activity` | Your last 100 actions |
| `/dashboard/settings` | Account, security status, sign out |

## AI assistant

`/dashboard/assistant` is a chat that answers questions about your setup. It is **off until you set two server variables**:

| Variable | Meaning |
| --- | --- |
| `AI_BASE_URL` | Any OpenAI-compatible base URL, the part before `/chat/completions` (for example `https://api.groq.com/openai/v1`). Must be `https` in production. |
| `AI_API_KEY` | That provider's API key. |
| `AI_MODEL` | Optional. Model id for the provider. Defaults to `auto`, which suits a FreeLLMAPI router; set a real model id for other providers. |

How it stays safe:

- The key lives only in the server environment and is sent only from the server. The browser calls `/api/assistant` and never sees it.
- With a project selected, the model receives the project's services, **variable names only** (never values or masked hints) and recent deployment status. Deployment error text is cut to 300 characters and scrubbed for anything that looks like a credential.
- The assistant has no tools. It gives advice and cannot read secrets, change settings or deploy.
- Same-origin check, sign-in required, 20 questions per minute per user (when Upstash is configured), and the audit log records that a question was asked, never its text.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (vault, parser, scanner), uses Node's built-in test runner |
| `npm run gen:keys` | Print fresh `SESSION_SECRET` and `ONESTACK_KEYRING` values |
| `npm run db:generate` / `db:migrate` / `db:studio` | Drizzle migrations and studio |

## Folder structure

```
onestack/
├── public/                     logo.svg, logo-dark.svg, logo-mark.svg, favicon.svg (+ PNG exports in public/png)
├── scripts/generate-keys.mjs   prints fresh secrets
├── docs/                       ARCHITECTURE.md, SECURITY.md, ROADMAP.md
└── src/
    ├── db/                     Drizzle schema and lazy Neon connection
    ├── lib/
    │   ├── vault.ts            AES-256-GCM envelope encryption + key rotation   (tested)
    │   ├── env-parser.ts       .env parse / serialize                            (tested)
    │   ├── scanner.ts          service detection, env drift helpers              (tested)
    │   ├── mask.ts             display-safe secret hints                         (tested)
    │   ├── providers/          one adapter per third-party service (neon, upstash)
    │   ├── vercel.ts           Vercel project, env push, deploy
    │   ├── github.ts           repo listing and file reading
    │   ├── env-service.ts      encrypted env var storage; never returns secret values
    │   ├── credentials.ts      the user's provider tokens, sealed
    │   ├── session.ts          signed httpOnly session cookie
    │   ├── audit.ts            append-only activity log
    │   ├── rate-limit.ts       Upstash Redis fixed-window limiter
    │   └── http.ts             origin check, body validation, error wrapper
    ├── app/
    │   ├── page.tsx            landing and GitHub sign-in
    │   ├── dashboard/          project list, repo import, project page
    │   └── api/                auth, credentials, projects, env, services, secrets, deploy
    └── components/             Logo, EnvEditor, ServicesPanel, DeployPanel, CredentialsForm, ImportButton
```

## Adding a provider

Implement `ProviderAdapter` (`provision` and `destroy`) in a new file under `src/lib/providers/`, register it in `providers/index.ts`, add its token fields to `src/lib/credential-specs.ts`, and point a scanner rule at it with `providerAdapter`. The UI picks it up automatically.

## Logo

`public/logo.svg` (for light backgrounds), `public/logo-dark.svg` (for dark backgrounds), `public/logo-mark.svg` (symbol only) and `public/favicon.svg` (app icon). The React version is `src/components/Logo.tsx`. The wordmark in the SVG files uses the Inter font with system fallbacks; convert the text to outlines in a vector editor before using it in print.
