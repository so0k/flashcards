// `pnpm e2e:summary`: prints each failing Playwright test with its error and the paths an agent
// should open next (error-context.md = ARIA snapshot, screenshot, trace.zip), plus console
// errors, page errors and HTTP >= 400 responses pulled from the trace.
// Usage: node scripts/e2e-summary.mjs [test-results/results.json]
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { stripVTControlCharacters } from "node:util";

const file = process.argv[2] ?? "test-results/results.json";
if (!existsSync(file)) {
  console.error(`e2e-summary: ${file} not found; run \`pnpm e2e\` first`);
  process.exit(2);
}
const report = JSON.parse(readFileSync(file, "utf8"));
const rel = (p) => relative(process.cwd(), p);
const strip = (s = "") => stripVTControlCharacters(s);

function* specs(suite, titles = []) {
  const here = suite.title ? [...titles, suite.title] : titles;
  for (const s of suite.specs ?? []) {
    yield { spec: s, titles: here };
  }
  for (const child of suite.suites ?? []) {
    yield* specs(child, here);
  }
}

// trace.zip holds JSONL: *.trace (actions, console, pageError) and *.network (HAR-like entries).
function traceFindings(zip) {
  const out = [];
  let names;
  try {
    names = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).split("\n").filter(Boolean);
  } catch {
    return out;
  }
  for (const name of names.filter((n) => /\.(trace|network)$/.test(n))) {
    const text = execFileSync("unzip", ["-p", zip, name], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    for (const line of text.split("\n")) {
      if (!line) {
        continue;
      }
      let ev;
      try {
        ev = JSON.parse(line);
      } catch {
        continue;
      }
      if (ev.type === "console" && ev.messageType === "error") {
        out.push(`console.error: ${ev.text}`);
      } else if (ev.type === "event" && ev.method === "pageError") {
        out.push(`pageError: ${ev.params?.error?.error?.message ?? JSON.stringify(ev.params)}`);
      } else if (ev.type === "resource-snapshot" && ev.snapshot?.response?.status >= 400) {
        out.push(
          `HTTP ${ev.snapshot.response.status} ${ev.snapshot.request.method} ${ev.snapshot.request.url}`,
        );
      }
    }
  }
  return [...new Set(out)];
}

let failures = 0;
for (const suite of report.suites ?? []) {
  for (const { spec, titles } of specs(suite)) {
    for (const t of spec.tests ?? []) {
      const last = t.results?.at(-1);
      if (!last || t.status === "expected" || t.status === "skipped" || t.status === "flaky") {
        continue;
      }
      failures++;
      console.log(`\n=== FAIL [${t.projectName}] ${[...titles.slice(1), spec.title].join(" > ")}`);
      console.log(
        `    at ${spec.file}:${spec.line}  status=${last.status}${t.results.length > 1 ? ` (after ${t.results.length} attempts)` : ""}`,
      );
      for (const e of last.errors?.length ? last.errors : last.error ? [last.error] : []) {
        console.log(
          strip(e.message ?? e.value ?? "")
            .split("\n")
            .slice(0, 15)
            .map((l) => `    ${l}`)
            .join("\n"),
        );
        if (e.location) {
          console.log(`    -> ${rel(e.location.file)}:${e.location.line}:${e.location.column}`);
        }
      }
      for (const a of last.attachments ?? []) {
        if (!a.path) {
          continue;
        }
        const label = a.name === "error-context" ? "error-context.md (ARIA snapshot)" : a.name;
        console.log(`    ${label}: ${rel(a.path)}`);
        if (a.name === "trace") {
          for (const f of traceFindings(a.path).slice(0, 20)) {
            console.log(`      ${f}`);
          }
        }
      }
    }
  }
}
const s = report.stats ?? {};
console.log(
  `\ne2e-summary: ${failures} failing; expected=${s.expected ?? "?"} unexpected=${s.unexpected ?? "?"} flaky=${s.flaky ?? "?"} skipped=${s.skipped ?? "?"}`,
);
console.log("Human report: pnpm exec playwright show-report (HTML in playwright-report/)");
process.exit(failures ? 1 : 0);
