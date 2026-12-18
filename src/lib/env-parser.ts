/** Parsing and serializing of .env files, plus helpers about env var names. */

export const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface ParsedEnvEntry {
  key: string;
  value: string;
}

export interface ParsedEnv {
  entries: ParsedEnvEntry[];
  errors: { line: number; message: string }[];
}

/** Prefixes that frameworks inline into the browser bundle. Values here are public by design. */
const CLIENT_PREFIXES = ["NEXT_PUBLIC_", "VITE_", "PUBLIC_", "EXPO_PUBLIC_", "REACT_APP_"];

export function isClientExposedKey(key: string): boolean {
  return CLIENT_PREFIXES.some((p) => key.startsWith(p));
}

function findClosingDoubleQuote(s: string): number {
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\") {
      i++; // skip the escaped character
      continue;
    }
    if (s[i] === '"') return i;
  }
  return -1;
}

function unescapeDouble(s: string): string {
  return s.replace(/\\([nrt"\\])/g, (_m, c: string) =>
    c === "n" ? "\n" : c === "r" ? "\r" : c === "t" ? "\t" : c,
  );
}

/** Parse the contents of a .env file. Later duplicates override earlier ones. */
export function parseDotenv(text: string): ParsedEnv {
  const entries = new Map<string, string>();
  const errors: ParsedEnv["errors"] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed);
    if (!match) {
      errors.push({ line: i + 1, message: "Not a KEY=VALUE line" });
      continue;
    }
    const key = match[1];
    const raw = match[2];
    let value: string;

    if (raw.startsWith('"')) {
      let buffer = raw.slice(1);
      let end = findClosingDoubleQuote(buffer);
      let last = i;
      while (end === -1 && last + 1 < lines.length) {
        last++;
        buffer += "\n" + lines[last];
        end = findClosingDoubleQuote(buffer);
      }
      if (end === -1) {
        errors.push({ line: i + 1, message: `Unterminated quoted value for ${key}` });
        break;
      }
      value = unescapeDouble(buffer.slice(0, end));
      i = last;
    } else if (raw.startsWith("'")) {
      const end = raw.indexOf("'", 1);
      if (end === -1) {
        errors.push({ line: i + 1, message: `Unterminated quoted value for ${key}` });
        continue;
      }
      value = raw.slice(1, end);
    } else {
      const hash = raw.search(/\s#/);
      value = (hash === -1 ? raw : raw.slice(0, hash)).trim();
    }
    entries.set(key, value);
  }

  return { entries: [...entries].map(([key, value]) => ({ key, value })), errors };
}

/** Serialize entries into .env text, quoting only when required. */
export function serializeDotenv(entries: ParsedEnvEntry[]): string {
  return (
    entries
      .map(({ key, value }) => {
        const needsQuotes = /[\s#"'\\]/.test(value) || value === "";
        if (!needsQuotes) return `${key}=${value}`;
        const escaped = value
          .replace(/\\/g, "\\\\")
          .replace(/"/g, '\\"')
          .replace(/\n/g, "\\n")
          .replace(/\r/g, "\\r")
          .replace(/\t/g, "\\t");
        return `${key}="${escaped}"`;
      })
      .join("\n") + "\n"
  );
}
