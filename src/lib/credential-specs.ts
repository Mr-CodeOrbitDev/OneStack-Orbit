// Single source of truth for which provider tokens a user can connect.
// Safe to import from both server and client code (no secrets here, only field names).

export interface CredentialField {
  name: string;
  label: string;
  required: boolean;
}

export interface CredentialSpec {
  label: string;
  fields: CredentialField[];
}

export const CREDENTIAL_SPECS = {
  vercel: {
    label: "Vercel",
    fields: [
      { name: "token", label: "Vercel access token", required: true },
      { name: "teamId", label: "Team ID (optional)", required: false },
    ],
  },
  neon: {
    label: "Neon",
    fields: [{ name: "apiKey", label: "Neon API key", required: true }],
  },
  upstash: {
    label: "Upstash",
    fields: [
      { name: "email", label: "Upstash account email", required: true },
      { name: "apiKey", label: "Upstash API key", required: true },
    ],
  },
} as const satisfies Record<string, CredentialSpec>;

export type ProviderId = keyof typeof CREDENTIAL_SPECS;
export const PROVIDER_IDS = Object.keys(CREDENTIAL_SPECS) as ProviderId[];
