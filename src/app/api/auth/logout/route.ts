import { config } from "@/lib/config";
import { assertSameOrigin, route } from "@/lib/http";
import { destroySession } from "@/lib/session";

export const POST = route(async (req) => {
  assertSameOrigin(req);
  await destroySession();
  // 303 turns the form POST into a GET of the landing page.
  return Response.redirect(new URL("/", config().APP_URL), 303);
});
