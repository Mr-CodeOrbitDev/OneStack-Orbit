import { z } from "zod";
import { audit } from "@/lib/audit";
import { CREDENTIAL_SPECS, PROVIDER_IDS, type ProviderId } from "@/lib/credential-specs";
import { deleteCredentials, saveCredentials } from "@/lib/credentials";
import { HttpError, assertSameOrigin, readJson, route } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { requireApiUser } from "@/lib/session";

const body = z.object({
  provider: z.enum(PROVIDER_IDS as [ProviderId, ...ProviderId[]]),
  values: z.record(z.string().max(500)),
});

/** Connect (or replace) the user's token for a provider. Values are sealed and never returned. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  await rateLimit(`cred:${user.id}`, 20, 60);
  const { provider, values } = await readJson(req, body);

  const spec = CREDENTIAL_SPECS[provider];
  const allowed = new Set<string>(spec.fields.map((f) => f.name));
  const clean: Record<string, string> = {};
  for (const [name, raw] of Object.entries(values)) {
    if (!allowed.has(name)) throw new HttpError(400, `Unknown field "${name}"`);
    const value = raw.trim();
    if (value) clean[name] = value;
  }
  for (const field of spec.fields) {
    if (field.required && !clean[field.name]) throw new HttpError(400, `${field.label} is required`);
  }

  await saveCredentials(user.id, provider, clean);
  await audit({ req, actorId: user.id, action: "credentials.set", target: provider });
  return Response.json({ ok: true });
});

const removeBody = z.object({
  provider: z.enum(PROVIDER_IDS as [ProviderId, ...ProviderId[]]),
});

/** Disconnect a provider: deletes the stored token. */
export const DELETE = route(async (req) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { provider } = await readJson(req, removeBody);
  await deleteCredentials(user.id, provider);
  await audit({ req, actorId: user.id, action: "credentials.delete", target: provider });
  return Response.json({ ok: true });
});
