import "server-only";
import { neon } from "./neon";
import { upstash } from "./upstash";
import type { ProviderAdapter } from "./types";

const adapters: Record<string, ProviderAdapter> = {
  [neon.id]: neon,
  [upstash.id]: upstash,
};

export function getAdapter(id: string): ProviderAdapter | undefined {
  return adapters[id];
}

export type { ProviderAdapter } from "./types";
