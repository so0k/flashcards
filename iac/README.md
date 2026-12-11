# flashcards: Sign in with Google (IaC)

CDK Terrain (`cdktn`) code in TypeScript for the Google Cloud side of "Sign in with Google" on
the flashcards site. It uses the prebuilt provider `@cdktn/provider-google` 22.1.0, which wraps
`hashicorp/google` 8.12.0.

Licence: Apache-2.0.

## What Terraform manages and what stays manual

| Item | Managed here | Why |
|---|---|---|
| GCP project (`google_project`) | Yes, adopt by import | Delete-protected (`deletion_policy = "PREVENT"` and `prevent_destroy`). Billing, org/folder, labels and `auto_create_network` are ignored, so adopting it never moves, relinks or rebuilds the project. A postcondition checks the project number. |
| Enabled APIs (`google_project_service`) | Yes, optional | Sign in with Google (Google Identity Services, ID-token flow) needs no API. List extra APIs in `enabledApis` if the app later calls Google APIs. Never disabled on destroy. |
| Google Auth Platform: branding, audience, test users | **No, manual** | No Terraform resource exists. `google_iap_brand` was the only one; it was deprecated with the IAP OAuth Admin API and removed from the provider. It could only create Internal brands anyway. |
| OAuth 2.0 client "flashcards-web" (Web application) | **No, manual** | No resource exists. `google_iap_client` (removed) only made IAP clients, without JavaScript origins. `google_iam_oauth_client` is something else: an OAuth client for Workforce Identity Federation (gcloud CLI and console sign-in), with no JavaScript origins. |

Google has no public API for Google Auth Platform branding, audience, or OAuth clients for
standard apps. Check this again when you upgrade the provider: `ls node_modules/@cdktn/provider-google/lib | grep -i -e oauth -e brand`.

The client ID is public by design (it ships in the site's JavaScript), but it stays in
`config.local.json`. A Web client used only for the Sign in with Google button never needs its
client secret. Do not download it, do not store it, and do not put it in config or outputs.
This stack has no outputs.

## Public-repo hygiene

- Real values (project id, emails, test users, client id) belong only in `config.local.json`,
  which is gitignored. `config.example.json` holds placeholders only.
- State (`*.tfstate`), `cdktf.out/`, `.gen/`, `.terraform/` and any `client_secret*.json` or
  credentials JSON are gitignored. State holds the project id and number, so never commit it.
- Before each commit, run `git diff --cached` and check it for emails and project ids.

## Prerequisites

- Node.js 22 or later, and Terraform 1.5 or later (or OpenTofu) on `PATH`.
- `gcloud auth application-default login` with an account that holds these roles on the project:
  - For plan and import (read only): `roles/viewer` (or `roles/browser` plus
    `roles/serviceusage.serviceUsageViewer`).
  - To apply: `roles/serviceusage.serviceUsageAdmin` to enable APIs, and Owner (or Editor) if
    the project display name changes.
  - The project Owner (the account that created it) covers all of these.
- The provider bills API quota to the project itself (`user_project_override`), so the
  Service Usage and Cloud Resource Manager APIs must be enabled on it. New projects have them on.

## Install, synth, plan

```sh
cd iac
npm ci
cp config.example.json config.local.json   # then fill in real values
npm run build                              # tsc type-check
npm run synth                              # writes cdktf.out/, makes no Google API calls
npm run plan                               # cdktn diff: calls Google read APIs with your ADC
```

To synth against the placeholders (in CI or on a fresh clone), run
`FLASHCARDS_IAC_CONFIG=config.example.json npm run synth`.

State is local: `iac/terraform.flashcards-auth.tfstate` (gitignored).

## Manual steps (Google Auth Platform console)

`npm run manual` prints the expected state from `config.local.json`, so you can check the
console against it. It makes no API calls. To recreate the setup from scratch:

1. Console, **Google Auth Platform**, then **Get started** (or **Branding**):
   `https://console.cloud.google.com/auth/branding?project=<projectId>`
   - App name: `Flashcards`. User support email: `oauth.supportEmail`.
   - Audience: **External**.
   - Contact information: `oauth.developerContactEmails`. Accept the user data policy, then
     **Create**.
2. **Branding**: application home page `oauth.homePage`. Authorized domains:
   `oauth.authorizedDomains`. No logo. Leave privacy policy and terms of service empty for now.
   Save.
3. **Audience**: publishing status **Testing**. Under **Test users**, add each address in
   `oauth.testUsers`. While the status is Testing, only these users can sign in (the limit is
   100).
4. **Clients**, then **Create client**: application type **Web application**, name
   `flashcards-web`.
   - Authorized JavaScript origins: each entry in `oauth.client.javascriptOrigins`.
     Plain `http://localhost` and `http://localhost:<port>` must be listed separately.
   - Authorized redirect URIs: none.
   - **Create**. Copy only the client ID into `oauth.client.clientId`. Close the dialog
     without downloading the JSON. If a `client_secret*.json` file does get downloaded,
     delete it. It is gitignored, but it must not sit in the repo folder.
5. Optional: no scopes need adding under **Data access**. Sign in with Google uses `openid`,
   `email` and `profile`, which are non-sensitive and need no verification.

Before you switch to **In production**, add a privacy policy URL and verify `so0k.github.io`
ownership if Google asks for it. A logo or sensitive scopes would trigger brand verification.

## Adopting the existing setup (follow-up, not done yet)

The project was created by hand on 2026-12-11. Adopt it into state with `terraform import`
(or `import` blocks), then run a plan. The plan should show no changes, or only a `name`
update if the display name differs from config. Run the import from the synthesized stack
directory:

```sh
npm run synth
cd cdktf.out/stacks/flashcards-auth
terraform init
terraform import google_project.project <projectId>
# one per entry in enabledApis (only APIs that are already enabled):
terraform import 'google_project_service.api-<api-with-dashes>' <projectId>/<service>
terraform plan
```

| Resource | Terraform address | Import ID format |
|---|---|---|
| Project | `google_project.project` | `<projectId>` |
| Enabled API | `google_project_service.api-<service with . replaced by ->` | `<projectId>/<service>`, e.g. `my-proj/people.googleapis.com` |
| Auth Platform branding/audience | n/a | not importable, manual |
| OAuth client `flashcards-web` | n/a | not importable, manual |

Check the plan before you apply anything. Applying a plan straight after import is not part
of adoption.
