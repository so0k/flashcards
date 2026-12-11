// After `vp build`: copy index.html to 404.html (GitHub Pages SPA fallback for deep links) and,
// for the Pages build, fail if any local-only value leaked into the bundle.
// Usage: node scripts/postbuild.mjs <outDir> [--allow-local]
import { copyFileSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [outDir = "dist", flag] = process.argv.slice(2);
copyFileSync(join(outDir, "index.html"), join(outDir, "404.html"));

if (flag !== "--allow-local") {
  // Bare "http://localhost" is allowed: react-router uses it as a URL-parsing base. Any
  // localhost with a port (the fake IdP on :9090, wrangler dev on :8787) is not.
  const forbidden = [
    /localhost:\d/,
    /127\.0\.0\.1/,
    /\[::1\]/,
    /fake-gsi|fake_gsi|fake-google/,
    /local-e2e/,
  ];
  const hits = [];
  for (const entry of readdirSync(outDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(html|js|mjs|css|json|txt|map|webmanifest)$/.test(entry.name)) {
      continue;
    }
    const file = join(entry.parentPath, entry.name);
    const text = readFileSync(file, "utf8");
    for (const re of forbidden) {
      if (re.test(text)) {
        hits.push(`${file}: matches ${re}`);
      }
    }
  }
  if (hits.length) {
    console.error(
      `postbuild: the Pages bundle contains local-only values:\n- ${hits.join("\n- ")}`,
    );
    process.exit(1);
  }
}
console.log(
  `postbuild: ${outDir} ok (404.html written${flag === "--allow-local" ? ", local values allowed" : ""})`,
);
