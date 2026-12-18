import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { OAUTH_STATE_COOKIE } from "@/lib/constants";

// Starts the GitHub OAuth flow. A random `state` stored in an httpOnly cookie
// protects the callback against login CSRF.
export async function GET() {
  const { GITHUB_CLIENT_ID, APP_URL } = config();
  const state = randomBytes(24).toString("base64url");

  (await cookies()).set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/github",
    maxAge: 600,
  });

  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    redirect_uri: `${APP_URL}/api/auth/github/callback`,
    // "repo" is needed to read package.json from private repos. Phase 2 replaces it with a GitHub App.
    scope: "read:user user:email repo",
    state,
  });
  redirect(`https://github.com/login/oauth/authorize?${params}`);
}
