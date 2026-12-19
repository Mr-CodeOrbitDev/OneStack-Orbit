// Runs after `npx cap add android`. Applies the OneStack icon and colours to the generated project.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const root = new URL("../", import.meta.url).pathname;
const res = join(root, "android/app/src/main/res");
const png = (name) => join(root, "..", "public", "png", name);

if (!existsSync(res)) {
  console.error(`Android project not found at ${res}. Did "npx cap add android" run?`);
  process.exit(1);
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

for (const [name, scale] of Object.entries(DENSITIES)) {
  const dir = join(res, `mipmap-${name}`);
  if (!existsSync(dir)) continue;
  const legacy = Math.round(48 * scale);
  const foreground = Math.round(108 * scale);
  // Old-style icons (Android 7 and below, and the fallback)
  for (const file of ["ic_launcher.png", "ic_launcher_round.png"]) {
    await sharp(png("icon-512.png")).resize(legacy, legacy).png().toFile(join(dir, file));
  }
  // Adaptive icon layer (Android 8+). The maskable artwork already keeps the logo inside the safe zone.
  await sharp(png("icon-maskable-512.png")).resize(foreground, foreground).png().toFile(join(dir, "ic_launcher_foreground.png"));
}

const valuesDir = join(res, "values");
writeFileSync(
  join(valuesDir, "ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#09090B</color>\n</resources>\n`,
);

// Dark status bar to match the app
const colors = join(valuesDir, "colors.xml");
if (existsSync(colors)) {
  let xml = readFileSync(colors, "utf8");
  xml = xml.replace(/(name="colorPrimary(?:Dark)?">)[^<]*/g, "$1#09090B");
  writeFileSync(colors, xml);
}

// Stay on targetSdk 34 so Android 15 does not force the page to draw under the status bar.
const vars = join(root, "android/variables.gradle");
if (existsSync(vars)) {
  const g = readFileSync(vars, "utf8").replace(/targetSdkVersion\s*=\s*\d+/, "targetSdkVersion = 34");
  writeFileSync(vars, g);
}

console.log("Android project customised (icons, colours, targetSdk).");
