# fake-google

Local stand-in for Google Identity Services used by `pnpm e2e` (started by `playwright.config.ts`).
It is an OIDC issuer at `http://localhost:9090` with a JWKS, a stub of the GIS client script
(`/gsi/client`) and a fake account picker (alice, bob, carol, dave, erin; `POST /issue` takes any numeric sub). The Worker accepts it only when
`ALLOW_FAKE_IDP=1` and both the request and the issuer are on loopback (`apps/api/src/auth/idp.ts`).
Never deployed.
