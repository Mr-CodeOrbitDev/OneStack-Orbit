import type { ServiceKind } from "../scanner.ts";

export interface ProvisionInput {
  /** Used as the resource name at the provider. */
  projectName: string;
  /** The user's own token(s) for this provider. */
  credentials: Record<string, string>;
}

export interface ProvisionResult {
  /** The provider's id for the new resource, kept so it can be rotated or destroyed later. */
  externalId: string;
  /** Env vars the resource exposes, e.g. { DATABASE_URL: "postgres://..." }. */
  env: Record<string, string>;
}

/**
 * Every third-party service plugs in by implementing this interface.
 * Adding a provider = one new file in this folder + one line in index.ts.
 */
export interface ProviderAdapter {
  id: string;
  label: string;
  kind: ServiceKind;
  provision(input: ProvisionInput): Promise<ProvisionResult>;
  destroy(externalId: string, credentials: Record<string, string>): Promise<void>;
}
