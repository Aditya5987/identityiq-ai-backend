
import { randomUUID } from "node:crypto";
import { identityIqDatabase } from "../../../config/cosmos.js";

export interface EntraIntegrationInput {
    integrationName: string;
    tenantId: string;
    clientId: string;
    keyVaultSecretName: string;
}

export interface EntraIntegration {
    id: string;
    organizationId: string;
    provider: "azure";
    accountName: string;
    identifier: string;
    tenantId: string;
    clientId: string;
    keyVaultSecretName: string;
    status: "registered" | "connected" | "disconnected";
    credentialStatus: "configured" | "not_configured";
    createdAt: string;
    updatedAt: string;
}

/**
 * Save Entra integration metadata.
 * The actual client secret is never stored in Cosmos DB.
 */
export async function createEntraIntegration(
    input: EntraIntegrationInput,
    organizationId: string
): Promise<EntraIntegration> {
    if (!organizationId?.trim()) {
        throw new Error("Organization ID is required.");
    }

    const container =
        identityIqDatabase.container("CloudAccounts");

    // Prevent duplicate Entra tenant registration within the organization
    const { resources } = await container.items
        .query<EntraIntegration>({
            query: `
                SELECT * FROM c
                WHERE c.organizationId = @organizationId
                AND c.provider = @provider
                AND c.tenantId = @tenantId
            `,
            parameters: [
                { name: "@organizationId", value: organizationId },
                { name: "@provider", value: "azure" },
                { name: "@tenantId", value: input.tenantId }
            ]
        }, {
            partitionKey: organizationId
        })
        .fetchAll();

    if (resources.length > 0) {
        throw new Error(
            "This Entra tenant is already registered for this organization."
        );
    }

    const now = new Date().toISOString();

    const integration: EntraIntegration = {
        id: `cloud-account-${randomUUID()}`,
        organizationId,
        provider: "azure",
        accountName: input.integrationName,
        identifier: input.tenantId,
        tenantId: input.tenantId,
        clientId: input.clientId,
        keyVaultSecretName: input.keyVaultSecretName,
        status: "registered",
        credentialStatus: "configured",
        createdAt: now,
        updatedAt: now
    };

    await container.items.create(integration);

    return integration;
}

/**
 * Get an Entra integration belonging to the authenticated organization.
 */
export async function getEntraIntegration(
    integrationId: string,
    organizationId: string
): Promise<EntraIntegration> {
    const container =
        identityIqDatabase.container("CloudAccounts");

    const { resource } = await container
        .item(integrationId, organizationId)
        .read<EntraIntegration>();

    if (
        !resource ||
        resource.provider !== "azure"
    ) {
        throw new Error("Entra integration not found.");
    }

    return resource;
}

/**
 * List Entra integrations belonging to an organization.
 */
export async function getEntraIntegrations(
    organizationId: string
): Promise<EntraIntegration[]> {
    const container =
        identityIqDatabase.container("CloudAccounts");

    const { resources } = await container.items
        .query<EntraIntegration>({
            query: `
                SELECT * FROM c
                WHERE c.organizationId = @organizationId
                AND c.provider = @provider
            `,
            parameters: [
                { name: "@organizationId", value: organizationId },
                { name: "@provider", value: "azure" }
            ]
        }, {
            partitionKey: organizationId
        })
        .fetchAll();

    return resources;
}
