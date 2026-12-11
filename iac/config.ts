// SPDX-License-Identifier: Apache-2.0
import * as fs from "fs";
import * as path from "path";

export interface ProjectConfig {
  /** GCP project id (not the number). */
  projectId: string;
  /** GCP project number; checked against the live project at plan time. */
  projectNumber: string;
  /** Display name of the project. */
  name: string;
  orgId?: string | null;
  folderId?: string | null;
}

export interface OAuthClientConfig {
  name: string;
  type: "Web application";
  /** Public by design, but kept out of the repo. The secret is never stored here. */
  clientId: string;
  javascriptOrigins: string[];
  redirectUris: string[];
}

/** Google Auth Platform settings. Not manageable by Terraform: see README "Manual steps". */
export interface OAuthConfig {
  appName: string;
  audience: "External" | "Internal";
  publishingStatus: "Testing" | "In production";
  supportEmail: string;
  developerContactEmails: string[];
  homePage: string;
  authorizedDomains: string[];
  testUsers: string[];
  client: OAuthClientConfig;
}

export interface Config {
  project: ProjectConfig;
  /** Extra APIs to enable, e.g. "people.googleapis.com". Sign in with Google needs none. */
  enabledApis: string[];
  oauth: OAuthConfig;
}

const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const PROJECT_NUMBER = /^[0-9]{6,20}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CLIENT_ID = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/;
const ORIGIN = /^https?:\/\/[^/\s]+$/;

function fail(msg: string): never {
  throw new Error(`Invalid config: ${msg}`);
}

function check(cond: boolean, msg: string): void {
  if (!cond) fail(msg);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((s) => typeof s === "string");
}

export function validate(raw: unknown): Config {
  const c = raw as Config;
  check(typeof c === "object" && c !== null, "root must be an object");
  check(typeof c.project === "object", "project missing");
  check(PROJECT_ID.test(c.project.projectId ?? ""), "project.projectId is not a valid project id");
  check(PROJECT_NUMBER.test(c.project.projectNumber ?? ""), "project.projectNumber must be digits");
  check(typeof c.project.name === "string" && c.project.name.length > 0, "project.name missing");
  check(isStringArray(c.enabledApis), "enabledApis must be a string array");
  const o = c.oauth;
  check(typeof o === "object", "oauth missing");
  check(typeof o.appName === "string" && o.appName.length > 0, "oauth.appName missing");
  check(EMAIL.test(o.supportEmail ?? ""), "oauth.supportEmail is not an email");
  check(isStringArray(o.developerContactEmails) && o.developerContactEmails.every((e) => EMAIL.test(e)), "oauth.developerContactEmails must be emails");
  check(isStringArray(o.testUsers) && o.testUsers.every((e) => EMAIL.test(e)), "oauth.testUsers must be emails");
  check(isStringArray(o.authorizedDomains), "oauth.authorizedDomains must be a string array");
  check(typeof o.client === "object", "oauth.client missing");
  check(CLIENT_ID.test(o.client.clientId ?? ""), "oauth.client.clientId is not an OAuth client id");
  check(o.client.clientId.startsWith(`${c.project.projectNumber}-`), "oauth.client.clientId does not belong to project.projectNumber");
  check(isStringArray(o.client.javascriptOrigins) && o.client.javascriptOrigins.every((u) => ORIGIN.test(u)), "oauth.client.javascriptOrigins must be scheme://host[:port] with no path");
  check(isStringArray(o.client.redirectUris), "oauth.client.redirectUris must be a string array");
  return c;
}

/** Reads config.local.json, or the file named by FLASHCARDS_IAC_CONFIG (e.g. config.example.json for CI synth). */
export function loadConfig(dir: string = __dirname): Config {
  const file = path.resolve(dir, process.env.FLASHCARDS_IAC_CONFIG ?? "config.local.json");
  if (!fs.existsSync(file)) {
    fail(`${file} not found. Copy config.example.json to config.local.json and fill in real values.`);
  }
  return validate(JSON.parse(fs.readFileSync(file, "utf8")));
}
