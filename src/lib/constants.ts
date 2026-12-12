// Safe to import from both server and client code.

export const ENVIRONMENTS = ["development", "preview", "production"] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

export const ENV_SOURCES = ["manual", "import", "provider", "generated"] as const;
export type EnvSource = (typeof ENV_SOURCES)[number];

export const OAUTH_STATE_COOKIE = "onestack_oauth_state";
