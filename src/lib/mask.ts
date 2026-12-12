/**
 * Display-safe hint for a secret, e.g. "sk_••••a1f2".
 * Short values are fully masked; long values reveal at most a known-style prefix
 * plus the last 4 characters. Never returns the full value.
 */
export function maskValue(value: string): string {
  if (value.length === 0) return "";
  if (value.length < 16) return "••••••••";
  const prefix = /^([A-Za-z]{2,6}_)/.exec(value)?.[1] ?? "";
  return `${prefix}••••${value.slice(-4)}`;
}
