// Refuses a deploy whose config could enable the local fake IdP. Run by `pnpm --filter api deploy`.
import { readFileSync } from "node:fs";

// Comments are stripped first (a `//` after start-of-line or whitespace; URLs keep theirs).
const cfg = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replaceAll(
  /(^|\s)\/\/.*$/gm,
  "$1",
);
const problems = [];
if (cfg.includes("ALLOW_FAKE_IDP")) {
  problems.push("wrangler.jsonc mentions ALLOW_FAKE_IDP");
}
if (/localhost|127\.0\.0\.1|\[::1\]/.test(cfg)) {
  problems.push("wrangler.jsonc contains a loopback URL");
}
if (!cfg.includes('"OIDC_ISSUER": "https://accounts.google.com"')) {
  problems.push("OIDC_ISSUER is not Google");
}
if (!cfg.includes('"OIDC_JWKS_URL": "https://www.googleapis.com/oauth2/v3/certs"')) {
  problems.push("OIDC_JWKS_URL is not Google");
}
if (cfg.includes("0123456789abcdef0123456789abcdef")) {
  problems.push("account_id is still the placeholder");
}
if (problems.length) {
  console.error(`predeploy-check: refusing to deploy:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("predeploy-check: ok");
