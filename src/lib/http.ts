import "server-only";
import { z } from "zod";
import { config } from "./config";

export class HttpError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** CSRF defence for cookie-authenticated mutations: the Origin header must be this app. */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (origin !== new URL(config().APP_URL).origin) {
    throw new HttpError(403, "Cross-origin request blocked");
  }
}

export function clientIp(req: Request): string | null {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

/** Parse a JSON body with a zod schema. */
export async function readJson<T extends z.ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new HttpError(400, `${first.path.join(".") || "body"}: ${first.message}`, "invalid_body");
  }
  return parsed.data;
}

/** Wrap a route handler so thrown errors become JSON responses. Error bodies never include secrets. */
export function route<C = unknown>(handler: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      // Next.js implements redirect() and notFound() by throwing; those must pass through untouched.
      const digest = (err as { digest?: unknown } | null)?.digest;
      if (typeof digest === "string" && digest.startsWith("NEXT_")) throw err;
      if (err instanceof HttpError) {
        return Response.json({ error: err.message, code: err.code }, { status: err.status });
      }
      console.error("Unhandled route error:", err instanceof Error ? err.message : "unknown error");
      return Response.json({ error: "Internal error" }, { status: 500 });
    }
  };
}
