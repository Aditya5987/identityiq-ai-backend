
import { randomUUID } from "node:crypto";
import { identityIqDatabase } from "../../config/cosmos.js";

export type CloudProvider = "gcp" | "azure" | "aws" | "okta";

interface CloudAccountInput {
    provider: CloudProvider;
    accountName: string;
    projectId?: string;
    tenantId?: string;
    accountId?: string;
    orgUrl?: string;
}

export async function registerCloudAccount(
    input: CloudAccountInput,
    organizationId: string
) {
    if (!organizationId?.trim()) {
        throw new Error("Authenticated organization ID is required.");
    }

    const accountsContainer =
        identityIqDatabase.container("CloudAccounts");

    const identifier =
        input.projectId ||
        input.tenantId ||
        input.accountId ||
        input.orgUrl;

    if (!identifier) {
        throw new Error(
            "A provider-specific account identifier is required."
        );
    }

    // Check for duplicate account within this organization
    const { resources } = await accountsContainer.items
        .query({
            query: `
                SELECT * FROM c
                WHERE c.organizationId = @organizationId
                AND c.provider = @provider
                AND c.identifier = @identifier
            `,
            parameters: [
                { name: "@organizationId", value: organizationId },
                { name: "@provider", value: input.provider },
                { name: "@identifier", value: identifier }
            ]
        }, {
            partitionKey: organizationId
        })
        .fetchAll();

    if (resources.length > 0) {
        throw new Error("This cloud account is already registered.");
    }

    const account = {
        id: `cloud-account-${randomUUID()}`,
        organizationId,
        provider: input.provider,
        accountName: input.accountName,
        identifier,
        projectId: input.projectId,
        tenantId: input.tenantId,
        accountId: input.accountId,
        orgUrl: input.orgUrl,
        status: "registered",
        credentialStatus: "not_configured",
        createdAt: new Date().toISOString()
    };

    await accountsContainer.items.create(account);

    return account;
}
