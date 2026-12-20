import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { providerCredentials, type User } from "@/db/schema";
import { HttpError } from "./http";
import { contexts, open, seal } from "./vault";

/** The user's decrypted GitHub access token. */
export function githubTokenFor(user: User): string {
  if (!user.githubToken) throw new HttpError(401, "GitHub is not connected, sign in again", "github_auth");
  return open(user.githubToken, contexts.githubToken(user.id));
}

export async function saveCredentials(
  userId: string,
  provider: string,
  values: Record<string, string>,
): Promise<void> {
  const sealedValues = seal(JSON.stringify(values), contexts.credentials(userId, provider));
  await db()
    .insert(providerCredentials)
    .values({ userId, provider, sealedValues })
    .onConflictDoUpdate({
      target: [providerCredentials.userId, providerCredentials.provider],
      set: { sealedValues, updatedAt: new Date() },
    });
}

/** Decrypted provider tokens, or null if the user has not connected this provider. */
export async function loadCredentials(
  userId: string,
  provider: string,
): Promise<Record<string, string> | null> {
  const [row] = await db()
    .select()
    .from(providerCredentials)
    .where(and(eq(providerCredentials.userId, userId), eq(providerCredentials.provider, provider)))
    .limit(1);
  if (!row) return null;
  return JSON.parse(open(row.sealedValues, contexts.credentials(userId, provider))) as Record<string, string>;
}

/** Which providers the user has connected (names only, no values). */
export async function connectedProviders(userId: string): Promise<string[]> {
  const rows = await db()
    .select({ provider: providerCredentials.provider })
    .from(providerCredentials)
    .where(eq(providerCredentials.userId, userId));
  return rows.map((r) => r.provider);
}

/** Remove the user's stored token for a provider. Resources already created at the provider are left untouched. */
export async function deleteCredentials(userId: string, provider: string): Promise<void> {
  await db()
    .delete(providerCredentials)
    .where(and(eq(providerCredentials.userId, userId), eq(providerCredentials.provider, provider)));
}
