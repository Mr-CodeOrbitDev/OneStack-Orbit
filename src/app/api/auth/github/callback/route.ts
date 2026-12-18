import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { config } from "@/lib/config";
import { OAUTH_STATE_COOKIE } from "@/lib/constants";
import { clientIp } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { createSession } from "@/lib/session";
import { contexts, seal } from "@/lib/vault";

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

async function signIn(req: Request): Promise<"ok" | "state" | "denied" | "failed"> {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get(OAUTH_STATE_COOKIE)?.value;
  // The cookie was set with a custom path, so it must be deleted with the same path.
  jar.delete({ name: OAUTH_STATE_COOKIE, path: "/api/auth/github" });
  if (!code || !state || !expected || !safeEqual(state, expected)) return "state";

  await rateLimit(`login:${clientIp(req) ?? "unknown"}`, 20, 60);

  const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, APP_URL } = config();
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: GITHUB_CLIENT_ID,
      client_secret: GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${APP_URL}/api/auth/github/callback`,
    }),
  });
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenRes.ok || !tokenData.access_token) return "denied";
  const accessToken = tokenData.access_token;

  const profileRes = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.github+json", "User-Agent": "onestack" },
  });
  if (!profileRes.ok) return "failed";
  const profile = (await profileRes.json()) as {
    id: number;
    login: string;
    name: string | null;
    email: string | null;
    avatar_url: string | null;
  };

  const [user] = await db()
    .insert(users)
    .values({
      githubId: profile.id,
      login: profile.login,
      name: profile.name,
      email: profile.email,
      avatarUrl: profile.avatar_url,
    })
    .onConflictDoUpdate({
      target: users.githubId,
      set: { login: profile.login, name: profile.name, email: profile.email, avatarUrl: profile.avatar_url },
    })
    .returning({ id: users.id });

  // The token is sealed with a context that includes the user id, so it is stored in a second step.
  await db()
    .update(users)
    .set({ githubToken: seal(accessToken, contexts.githubToken(user.id)) })
    .where(eq(users.id, user.id));

  await createSession(user.id);
  await audit({ req, actorId: user.id, action: "auth.login" });
  return "ok";
}

export async function GET(req: Request) {
  let result: Awaited<ReturnType<typeof signIn>>;
  try {
    result = await signIn(req);
  } catch (err) {
    console.error("GitHub sign-in failed:", err instanceof Error ? err.message : "unknown error");
    result = "failed";
  }
  // redirect() works by throwing, so it must stay outside the try/catch above.
  redirect(result === "ok" ? "/dashboard" : `/?error=${result}`);
}
