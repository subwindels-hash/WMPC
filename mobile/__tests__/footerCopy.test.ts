import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * The mobile footer translates itself from the shared web catalogue. These
 * guards keep that wiring honest: the committed copy file must match a fresh
 * generation, and every string the footer can render must actually be
 * translatable.
 */

const mobileRoot = path.join(__dirname, "..");
const generator = path.join(mobileRoot, "scripts", "generate-footer-copy.cjs");
const generated = path.join(mobileRoot, "src", "lib", "footerCopy.generated.ts");
const catalogue = path.join(mobileRoot, "..", "frontend", "src", "lib", "uiCopy");

describe("footer copy stays in sync with the web storefront catalogue", () => {
  it("has a generated file that matches the catalogue on disk", () => {
    const before = fs.readFileSync(generated, "utf8");
    try {
      execFileSync(process.execPath, [generator], { cwd: mobileRoot });
      const after = fs.readFileSync(generated, "utf8");
      expect(after).toBe(before);
    } finally {
      fs.writeFileSync(generated, before);
    }
  });

  it("never translates a string that is not in the web catalogue", () => {
    const en = fs.readFileSync(path.join(catalogue, "en.ts"), "utf8");
    const english = new Set(
      [...en.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((match) =>
        match[1].replace(/\s+/g, " ").trim().toLowerCase(),
      ),
    );
    // Every non-English translation must be attached to a real English source.
    for (const code of ["fr", "es", "pt", "de", "ar", "zh", "ha", "yo", "ig", "pcm", "sw"]) {
      const block = fs.readFileSync(path.join(catalogue, `${code}.ts`), "utf8");
      const lines = block.slice(block.indexOf("`") + 1, block.lastIndexOf("`")).split("\n");
      for (const line of lines) {
        const tab = line.indexOf("\t");
        if (tab === -1) continue;
        const source = line.slice(0, tab).replace(/\s+/g, " ").trim().toLowerCase();
        if (!source) continue;
        expect(english.has(source)).toBe(true);
      }
    }
  });
});
