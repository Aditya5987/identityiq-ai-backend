

import { gcpApiGet } from "./gcp.client.js";

// ------------------------------------
// GCP Role Definition
// ------------------------------------

export interface GcpRoleDefinition {
    name: string;
    title: string;
    description?: string;
    includedPermissions: string[];
    stage?: string;
    deleted?: boolean;
}

// ------------------------------------
// Get GCP Role Definition
// ------------------------------------

export async function getGcpRoleDefinition(
    roleName: string,
    projectId: string
): Promise<GcpRoleDefinition> {

    if (!roleName.trim()) {
        throw new Error("GCP role name is required.");
    }

    if (!projectId.trim()) {
        throw new Error("GCP project ID is required.");
    }

    let url: string;

    // Project-level custom role
    if (roleName.startsWith("projects/")) {

        const expectedPrefix = `projects/${projectId}/roles/`;

        if (!roleName.startsWith(expectedPrefix)) {
            throw new Error(
                "Custom role does not belong to the registered GCP project."
            );
        }

        url = `https://iam.googleapis.com/v1/${roleName}`;

    }
    // Organization-level custom role
    else if (roleName.startsWith("organizations/")) {

        url = `https://iam.googleapis.com/v1/${roleName}`;

    }
    // Predefined GCP role
    else if (roleName.startsWith("roles/")) {

        url = `https://iam.googleapis.com/v1/${roleName}`;

    }
    else {
        throw new Error(`Unsupported GCP role name: ${roleName}`);
    }

    return gcpApiGet<GcpRoleDefinition>(
        url,
        projectId
    );
}
