// Writes capacitor.config.json from the APP_URL environment variable.
// The app is only a shell: it opens the live website, so the website can be updated without a new APK.
import { writeFileSync } from "node:fs";

const raw = (process.env.APP_URL ?? "").trim();
if (!raw) {
  console.error("APP_URL is empty. Give the live site URL when running the workflow, or set a repository variable named APP_URL.");
  process.exit(1);
}

let url;
try {
  url = new URL(raw);
} catch {
  console.error(`APP_URL is not a valid URL: ${raw}`);
  process.exit(1);
}
if (url.protocol !== "https:") {
  console.error("APP_URL must start with https:// (Android blocks plain http).");
  process.exit(1);
}

const origin = url.origin; // no trailing slash, no path
const config = {
  appId: "app.onestack.orbit",
  appName: "OneStack",
  webDir: "www",
  server: {
    url: `${origin}/dashboard`,
    cleartext: false,
    // GitHub sign-in must stay inside the app; otherwise Android opens it in the browser and the login never comes back.
    allowNavigation: [url.hostname, "github.com", "*.github.com", "*.githubusercontent.com"],
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#09090b",
  },
};

writeFileSync("capacitor.config.json", JSON.stringify(config, null, 2) + "\n");
console.log(`capacitor.config.json written for ${origin}`);
