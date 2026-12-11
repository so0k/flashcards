import { env } from "cloudflare:test";
import { describe, expect, it } from "vite-plus/test";
import { GOOGLE_JWKS_URL, idpConfig, IdpConfigError } from "../src/auth/idp.ts";

const deployed = new URL("https://flashcards-api.example.workers.dev/auth/google");
const local = new URL("http://localhost:8787/auth/google");
const fake = {
  OIDC_ISSUER: "http://localhost:9090",
  OIDC_JWKS_URL: "http://localhost:9090/oauth2/v3/certs",
};

describe("idpConfig with the production wrangler.jsonc vars", () => {
  it("ships Google as the issuer", () => {
    expect(env.OIDC_ISSUER, "wrangler.jsonc OIDC_ISSUER").toBe("https://accounts.google.com");
    expect(env.OIDC_JWKS_URL, "wrangler.jsonc OIDC_JWKS_URL").toBe(GOOGLE_JWKS_URL);
    expect(idpConfig(env, deployed)).toMatchObject({ jwksUrl: GOOGLE_JWKS_URL, fake: false });
  });

  it("rejects the fake issuer on a deployed host, even with ALLOW_FAKE_IDP=1", () => {
    expect(() => idpConfig({ ...env, ...fake, ALLOW_FAKE_IDP: "1" }, deployed)).toThrow(
      IdpConfigError,
    );
  });

  it("rejects the fake issuer on loopback when ALLOW_FAKE_IDP is not set", () => {
    expect(() => idpConfig({ ...env, ...fake }, local)).toThrow(IdpConfigError);
    expect(() => idpConfig({ ...env, ...fake, ALLOW_FAKE_IDP: "true" }, local)).toThrow(
      IdpConfigError,
    );
  });

  it("rejects a Google issuer paired with a non-Google JWKS URL", () => {
    expect(() => idpConfig({ ...env, OIDC_JWKS_URL: fake.OIDC_JWKS_URL }, deployed)).toThrow(
      IdpConfigError,
    );
  });

  it("rejects a non-loopback fake issuer even locally", () => {
    const evil = {
      OIDC_ISSUER: "https://evil.example",
      OIDC_JWKS_URL: "https://evil.example/certs",
    };
    expect(() => idpConfig({ ...env, ...evil, ALLOW_FAKE_IDP: "1" }, local)).toThrow(
      IdpConfigError,
    );
  });

  it("accepts the fake issuer only on loopback with ALLOW_FAKE_IDP=1", () => {
    expect(idpConfig({ ...env, ...fake, ALLOW_FAKE_IDP: "1" }, local)).toMatchObject({
      issuer: [fake.OIDC_ISSUER],
      fake: true,
    });
  });
});
