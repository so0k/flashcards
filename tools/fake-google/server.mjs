// Local stand-in for Google, never deployed: OIDC discovery, JWKS, a GIS-compatible client
// script (/gsi/client) and an account picker popup (/picker). Signs RS256 ID tokens with a key
// generated at start-up. POST /issue {sub, aud, nonce?} mints a token; API-level tests may call
// it directly. Playwright waits on /healthz.
import http from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const PORT = Number(process.env.FAKE_IDP_PORT ?? 9090);
const ISSUER = process.env.FAKE_IDP_ISSUER ?? `http://localhost:${PORT}`;
export const ACCOUNTS = [
  { sub: "100000000000000000001", email: "alice@example.test", name: "Alice Example" },
  { sub: "100000000000000000002", email: "bob@example.test", name: "Bob Example" },
  { sub: "100000000000000000003", email: "carol@example.test", name: "Carol Example" },
  { sub: "100000000000000000004", email: "dave@example.test", name: "Dave Example" },
  { sub: "100000000000000000005", email: "erin@example.test", name: "Erin Example" },
];

const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
const kid = `fake-${Date.now()}`;
const jwk = { ...(await exportJWK(publicKey)), kid, alg: "RS256", use: "sig" };

async function idToken(account, aud, nonce) {
  const claims = { email: account.email, email_verified: true, name: account.name };
  if (nonce) {
    claims.nonce = nonce;
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid, typ: "JWT" })
    .setIssuer(ISSUER)
    .setAudience(aud)
    .setSubject(account.sub)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(privateKey);
}

// Mirrors the subset of google.accounts.id the SPA uses. The callback gets { credential, select_by },
// exactly like real GIS, and the stub only accepts messages from the fake IdP origin.
const GSI_STUB = `(() => {
  const IDP = ${JSON.stringify(ISSUER)};
  let cfg = null;
  function open() {
    const u = new URL(IDP + "/picker");
    u.searchParams.set("client_id", cfg.client_id);
    u.searchParams.set("origin", location.origin);
    if (cfg.nonce) u.searchParams.set("nonce", cfg.nonce);
    window.open(u, "fake_gsi", "width=420,height=520");
  }
  window.addEventListener("message", (e) => {
    if (e.origin !== IDP || !e.data || e.data.type !== "fake-gsi-credential" || !cfg) return;
    cfg.callback({ credential: e.data.credential, select_by: "btn", clientId: cfg.client_id });
  });
  window.google = { accounts: { id: {
    initialize(c) { cfg = c; },
    renderButton(el) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = "Sign in with Google"; b.dataset.fakeGsi = "1";
      b.onclick = open; el.replaceChildren(b);
    },
    prompt() { open(); },
    disableAutoSelect() {},
    cancel() {},
  } } };
})();`;

function pickerPage() {
  const buttons = ACCOUNTS.map(
    (a) => `<li><button data-sub="${a.sub}">${a.name} &lt;${a.email}&gt;</button></li>`,
  ).join("");
  return `<!doctype html><title>Choose an account (fake)</title><h1>Choose an account</h1><ul>${buttons}</ul>
<script>
const q = new URLSearchParams(location.search);
for (const b of document.querySelectorAll("button")) b.onclick = async () => {
  const r = await fetch("/issue", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ sub: b.dataset.sub, aud: q.get("client_id"), nonce: q.get("nonce") }) });
  const { credential } = await r.json();
  window.opener.postMessage({ type: "fake-gsi-credential", credential }, q.get("origin"));
  window.close();
};
</script>`;
}

const send = (res, status, type, body) => {
  res.writeHead(status, {
    "content-type": type,
    "access-control-allow-origin": "*",
    "cache-control": "no-store",
  });
  res.end(body);
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, ISSUER);
    if (url.pathname === "/healthz") {
      return send(res, 200, "text/plain", "ok");
    }
    if (url.pathname === "/.well-known/openid-configuration") {
      return send(
        res,
        200,
        "application/json",
        JSON.stringify({
          issuer: ISSUER,
          jwks_uri: `${ISSUER}/oauth2/v3/certs`,
          authorization_endpoint: `${ISSUER}/o/oauth2/v2/auth`,
          token_endpoint: `${ISSUER}/token`,
          id_token_signing_alg_values_supported: ["RS256"],
        }),
      );
    }
    if (url.pathname === "/oauth2/v3/certs") {
      return send(res, 200, "application/json", JSON.stringify({ keys: [jwk] }));
    }
    if (url.pathname === "/gsi/client") {
      return send(res, 200, "text/javascript", GSI_STUB);
    }
    if (url.pathname === "/picker") {
      return send(res, 200, "text/html", pickerPage());
    }
    if (url.pathname === "/issue" && req.method === "POST") {
      let body = "";
      for await (const c of req) {
        body += c;
      }
      const { sub, aud, nonce } = JSON.parse(body || "{}");
      // Picker accounts, or any other numeric sub for API-level tests that need a fresh player.
      const account =
        ACCOUNTS.find((a) => a.sub === sub) ??
        (/^\d{1,40}$/.test(String(sub)) ? { sub, email: `${sub}@example.test`, name: sub } : null);
      if (!account || !aud) {
        return send(res, 400, "application/json", '{"error":"bad_request"}');
      }
      return send(
        res,
        200,
        "application/json",
        JSON.stringify({ credential: await idToken(account, aud, nonce) }),
      );
    }
    send(res, 404, "text/plain", "not found");
  })
  .listen(PORT, "127.0.0.1", () => console.log(`fake-google on ${ISSUER}`));
