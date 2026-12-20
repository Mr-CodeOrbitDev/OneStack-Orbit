import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, type User } from "@/db/schema";
import { config } from "./config";
import { HttpError } from "./http";

export const SESSION_COOKIE = "onestack_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const key = () => new TextEncoder().encode(config().SESSION_SECRET);
const isProd = () => process.env.NODE_ENV === "production";

export async function createSession(userId: string): Promise<void> {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(key());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

async function currentUserId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

/** Cached per request, so the dashboard layout and its pages share one database lookup. */
export const getUser = cache(async (): Promise<User | null> => {
  const id = await currentUserId();
  if (!id) return null;
  const [user] = await db().select().from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
});

/** For pages: redirect to the landing page when signed out. */
export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/");
  return user;
}

/** For API routes: respond 401 when signed out. */
export async function requireApiUser(): Promise<User> {
  const user = await getUser();
  if (!user) throw new HttpError(401, "Not signed in");
  return user;
}
