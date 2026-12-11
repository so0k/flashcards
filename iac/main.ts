// SPDX-License-Identifier: Apache-2.0
import { Construct } from "constructs";
import { App, TerraformStack } from "cdktn";
import { GoogleProvider } from "@cdktn/provider-google/lib/provider";
import { Project } from "@cdktn/provider-google/lib/project";
import { ProjectService } from "@cdktn/provider-google/lib/project-service";
import { Config, loadConfig } from "./config";

/** What Terraform can own for "Sign in with Google": the project and its enabled APIs. The
 *  Google Auth Platform branding, audience, test users and Web OAuth client have no Terraform
 *  resource (google_iap_brand/google_iap_client were removed upstream); see README. */
class FlashcardsAuthStack extends TerraformStack {
  constructor(scope: Construct, id: string, cfg: Config) {
    super(scope, id);

    new GoogleProvider(this, "google", {
      project: cfg.project.projectId,
      // Bill API quota to this project, not the gcloud ADC quota project.
      billingProject: cfg.project.projectId,
      userProjectOverride: true,
    });

    const project = new Project(this, "project", {
      projectId: cfg.project.projectId,
      name: cfg.project.name,
      orgId: cfg.project.orgId ?? undefined,
      folderId: cfg.project.folderId ?? undefined,
      deletionPolicy: "PREVENT",
      lifecycle: {
        preventDestroy: true,
        // Hand-managed or create-only attributes: adopting must never move, relink or rebuild the project.
        ignoreChanges: ["billing_account", "auto_create_network", "org_id", "folder_id", "labels", "tags"],
        postcondition: [
          {
            condition: `\${self.number == "${cfg.project.projectNumber}"}`,
            errorMessage: `project ${cfg.project.projectId} is not project number ${cfg.project.projectNumber}`,
          },
        ],
      },
    });

    for (const api of cfg.enabledApis) {
      new ProjectService(this, `api-${api.replace(/[^a-z0-9]/g, "-")}`, {
        project: project.projectId,
        service: api,
        disableOnDestroy: false,
        disableDependentServices: false,
      });
    }
  }
}

const app = new App();
new FlashcardsAuthStack(app, "flashcards-auth", loadConfig());
app.synth();
