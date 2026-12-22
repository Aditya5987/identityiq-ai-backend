
import { ConfidentialClientApplication } from "@azure/msal-node";

import {
    getEntraIntegration
} from "./entra-integration.service.js";

import {
    getEntraClientSecret
} from "./entra-credentials.service.js";

/**
 * Obtain a Microsoft Graph access token for a specific
 * organization's selected Entra integration.
 */
export async function getOrganizationEntraAccessToken(
    organizationId: string,
    integrationId: string
): Promise<string> {

    if (!organizationId?.trim() || !integrationId?.trim()) {
        throw new Error(
            "Organization ID and Entra integration ID are required."
        );
    }

    // 1. Retrieve integration scoped to authenticated organization
    const integration = await getEntraIntegration(
        integrationId,
        organizationId
    );

    // 2. Retrieve the corresponding secret from Key Vault
    const clientSecret = await getEntraClientSecret(
        integration.keyVaultSecretName
    );

    // 3. Create MSAL client using this integration's credentials
    const msalClient = new ConfidentialClientApplication({
        auth: {
            clientId: integration.clientId,
            authority:
                `https://login.microsoftonline.com/${integration.tenantId}`,
            clientSecret
        }
    });

    // 4. Request Microsoft Graph application token
    const result = await msalClient.acquireTokenByClientCredential({
        scopes: [
            "https://graph.microsoft.com/.default"
        ]
    });

    if (!result?.accessToken) {
        throw new Error(
            "Unable to acquire Microsoft Graph access token."
        );
    }

    return result.accessToken;
}
