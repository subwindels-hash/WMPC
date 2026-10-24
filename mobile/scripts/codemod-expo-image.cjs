/**
 * One-shot codemod: migrate remote-content images from react-native
 * `Image`/`ImageBackground` to `expo-image`, which adds cross-platform disk
 * caching (memory-disk policy), lower peak memory on low-end Android and
 * recycled bitmap handling. API differences handled here:
 *   - `resizeMode` prop -> expo-image `contentFit`
 *   - named imports move from "react-native" to "expo-image"
 * The dynamic `ResizeMode` enum case is left for a manual edit.
 *
 * Run once from the mobile/ directory: node scripts/codemod-expo-image.cjs
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "src");
const TARGETS = ["Image", "ImageBackground"];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

let changedFiles = 0;

for (const file of walk(root)) {
  let text = fs.readFileSync(file, "utf8");
  const used = TARGETS.filter((name) =>
    new RegExp(`<${name}[\\s/>]`).test(text),
  );
  if (!used.length) continue;

  const before = text;

  // 1) Drop Image/ImageBackground specifiers from every react-native import.
  text = text.replace(
    /import\s*\{([^}]*)\}\s*from\s*["']react-native["'];?/g,
    (match, specifiers) => {
      const kept = specifiers
        .split(",")
        .map((s) => s.trim())
        .filter(
          (s) => s && !TARGETS.includes(s.split(/\s+as\s+/)[0].trim()),
        );
      if (!kept.length) {
        // Keep an empty-ish side-effect-free marker removed entirely.
        return "";
      }
      const multiline = match.includes("\n");
      const body = multiline
        ? `\n  ${kept.join(",\n  ")},\n`
        : ` ${kept.join(", ")} `;
      return `import {${body}} from "react-native";`;
    },
  );

  // 2) Collapse any double blank lines left behind by a removed import.
  text = text.replace(/\n{3,}/g, "\n\n");

  // 3) Add the expo-image import right before the first remaining import.
  const expoImport = `import { ${used.join(", ")} } from "expo-image";\n`;
  const firstImport = text.search(/^import /m);
  if (firstImport >= 0) {
    text =
      text.slice(0, firstImport) + expoImport + text.slice(firstImport);
  }

  // 4) resizeMode="cover" -> contentFit="cover" (string-literal forms only).
  text = text.replace(/resizeMode=(["'])([^"']+)\1/g, 'contentFit=$1$2$1');

  if (text !== before) {
    fs.writeFileSync(file, text);
    changedFiles += 1;
    console.log(`converted ${path.relative(process.cwd(), file)} (${used.join(", ")})`);
  }
}

console.log(`\n${changedFiles} files converted`);
