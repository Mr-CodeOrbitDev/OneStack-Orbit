# Security model

OneStack stores credentials for other people's infrastructure. Treat it like a password manager that can also deploy.

## Rules the code follows

1. **Secrets never reach the browser.** The API returns masked hints (`sk_••••a1f2`) for secrets; only public (`NEXT_PUBLIC_*`-style) values are returned in full. There is no "reveal" endpoint.
2. **Encrypted at rest.** Every env value, provider token and GitHub token is sealed by `src/lib/vault.ts` before being written. The database never holds plaintext.
3. **Decrypt only where needed.** Plaintext exists in server memory only while pushing to Vercel (`loadPlainEnv`) and while calling a provider API.
4. **Bound to context.** Ciphertext is tied to its project, environment and key (or user and provider). Moving it elsewhere fails authentication.
5. **No secrets in logs or audit.** Audit entries hold key names and environments. Error responses carry status and a short excerpt of the provider's error body, never request headers or values.
6. **Server-only modules.** Anything that touches the vault, database or tokens imports `server-only`, so a client import fails the build.
7. **Ownership checks.** Every project route goes through `getOwnedProject()`. Foreign and unknown ids both return 404.
8. **CSRF.** Session cookie is `httpOnly`, `SameSite=Lax`, `Secure` in production, and every mutation checks that the `Origin` header equals `APP_URL`.
9. **Rate limits** on login, import, env writes, provisioning and deploys (Upstash Redis).
10. **Input validation** with zod on every body. Env key names are restricted to `[A-Za-z_][A-Za-z0-9_]*`.

## Encryption details

- AES-256-GCM, 12-byte random IV, 16-byte tag, for both the secret and its data key.
- Per-secret random 32-byte data key; wrapped under a master key identified by an id in the payload (`os1.<keyId>.<wrappedDek>.<body>`).
- Master keys come from `ONESTACK_KEYRING` (`id:base64,id:base64`, newest first). To rotate: prepend a new key, run a re-wrap pass using `needsRewrap()` / `rewrap()`, then remove the old key.
- Covered by tests: round trip, unicode, unique ciphertext, tamper detection (body and wrapped key), wrong context, wrong keyring, rotation and re-wrap, keyring validation.

## Known gaps (do these before real users)

| Gap | Why it matters | Fix |
| --- | --- | --- |
| Master key lives in an environment variable | Anyone who can read the app's env can decrypt the database | Move to AWS KMS, GCP KMS or HashiCorp Vault; keep `vault.ts` as the interface |
| Re-wrap job is not wired up | Key rotation is possible in the library but there is no admin task that runs it | Add a protected job that iterates `env_variables`, `provider_credentials` and `users` |
| GitHub OAuth with `repo` scope | Broad access to all of the user's repos | Switch to a GitHub App with per-repo installation tokens |
| No Content-Security-Policy | XSS would be more damaging | Add a nonce-based CSP in middleware |
| Provider tokens are powerful | A leak of the vault is a leak of users' Neon/Vercel accounts | Prefer scoped/restricted tokens; show users exactly which scopes are needed |
| No MFA or session revocation list | Stolen cookie works until expiry (7 days) | Add short sessions plus refresh, device list, optional TOTP |
| Audit log is ordinary table data | A DB admin can edit it | Stream to an external append-only store |
| One-tap uses a single resource for all chosen environments | Dev and production could share a database | Neon branch per environment (see roadmap) |
| Adapters untested against live APIs | Wrong request shape could create stray resources | Run each adapter against a sandbox account; add integration tests |

## Reporting

If you find a vulnerability, do not open a public issue. Contact the maintainers privately.
