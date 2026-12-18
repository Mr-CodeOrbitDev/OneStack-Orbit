/** Build an Error from a failed provider response. Only status and a short body excerpt are kept. */
export async function providerError(provider: string, res: Response): Promise<Error> {
  let detail = "";
  try {
    detail = (await res.text()).slice(0, 300);
  } catch {
    // ignore unreadable bodies
  }
  return new Error(`${provider} responded ${res.status}${detail ? `: ${detail}` : ""}`);
}

/** Short, URL-safe, lowercase resource name derived from a project name. */
export function resourceName(projectName: string): string {
  const slug = projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `onestack-${slug || "app"}`;
}
