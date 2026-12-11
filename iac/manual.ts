// SPDX-License-Identifier: Apache-2.0
// Prints the expected Google Auth Platform console state from config, for checking by hand.
// Reads only local config; makes no API calls and never touches the client secret.
import { loadConfig } from "./config";

const { project, oauth } = loadConfig();
const list = (xs: string[]) => (xs.length ? xs.map((x) => `    - ${x}`).join("\n") : "    (none)");
const base = "https://console.cloud.google.com/auth";
const q = `?project=${project.projectId}`;

console.log(`Google Auth Platform: expected state for ${project.projectId} (#${project.projectNumber})

Branding   ${base}/branding${q}
  App name:              ${oauth.appName}
  User support email:    ${oauth.supportEmail}
  App logo:              (none)
  Home page:             ${oauth.homePage}
  Privacy policy / ToS:  (none yet)
  Authorized domains:
${list(oauth.authorizedDomains)}
  Developer contacts:
${list(oauth.developerContactEmails)}

Audience   ${base}/audience${q}
  User type:             ${oauth.audience}
  Publishing status:     ${oauth.publishingStatus}
  Test users:
${list(oauth.testUsers)}

Clients    ${base}/clients${q}
  Name:                  ${oauth.client.name}
  Type:                  ${oauth.client.type}
  Client ID:             ${oauth.client.clientId}
  Authorized JavaScript origins:
${list(oauth.client.javascriptOrigins)}
  Authorized redirect URIs:
${list(oauth.client.redirectUris)}
`);
