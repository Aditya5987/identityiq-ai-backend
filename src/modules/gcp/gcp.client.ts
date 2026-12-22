
import { getGcpAccessToken } from "./gcp.auth.service.js";
import { identityIqDatabase } from "../../config/cosmos.js";

interface CloudAccount {
    id: string;
    organizationId: string;
    provider: string;
    projectId?: string;
    status: string;
}

async function getOrganizationId(): Promise<string> {
    const organizationsContainer =
        identityIqDatabase.container("Organizations");

    const { resource } = await organizationsContainer
        .item("org-identityiq-dev", "org-identityiq-dev")
        .read();

    if (!resource || resource.status !== "active") {
        throw new Error("Active development organization not found.");
    }

    return resource.id;
}

export async function getRegisteredGcpProjectId(
    cloudAccountId: string
): Promise<string> {
    const organizationId = await getOrganizationId();

    const cloudAccountsContainer =
        identityIqDatabase.container("CloudAccounts");

    const { resource } = await cloudAccountsContainer
        .item(cloudAccountId, organizationId)
        .read<CloudAccount>();

    if (
        !resource ||
        resource.provider !== "gcp" ||
        !resource.projectId
    ) {
        throw new Error("Registered GCP cloud account not found.");
    }

    return resource.projectId;
}

export async function gcpApiGet<T>(
    url: string,
    quotaProjectId: string
): Promise<T> {
    const accessToken = await getGcpAccessToken();

    const response = await fetch(url, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
            "x-goog-user-project": quotaProjectId
        }
    });

    if (!response.ok) {
        const errorBody = await response.text();

        throw new Error(
            `GCP API failed (${response.status}): ${errorBody}`
        );
    }

    return response.json() as Promise<T>;
}
