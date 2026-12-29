
import "dotenv/config";
import { ConfidentialClientApplication } from "@azure/msal-node";
import { getKeyVaultSecret } from "./azure/keyvault.service.js";

const tenantId = process.env.ENTRA_TENANT_ID;
const clientId = process.env.ENTRA_CLIENT_ID;

if (!tenantId || !clientId) {
    throw new Error("Missing Microsoft Entra tenant ID or client ID");
}

// Capture validated values as strings for TypeScript.
const entraTenantId: string = tenantId;
const entraClientId: string = clientId;

// Lazily initialize and reuse the MSAL client.
let msalClientPromise: Promise<ConfidentialClientApplication> | undefined;

async function getMsalClient(): Promise<ConfidentialClientApplication> {
    if (!msalClientPromise) {
        msalClientPromise = (async () => {
            const clientSecret = await getKeyVaultSecret("entra-client-secret");

            return new ConfidentialClientApplication({
                auth: {
                    clientId: entraClientId,
                    authority: `https://login.microsoftonline.com/${entraTenantId}`,
                    clientSecret
                }
            });
        })();
    }

    return msalClientPromise;
}

export async function getGraphAccessToken(): Promise<string> {
    const msalClient = await getMsalClient();

    const result = await msalClient.acquireTokenByClientCredential({
        scopes: ["https://graph.microsoft.com/.default"]
    });

    if (!result?.accessToken) {
        throw new Error("Unable to acquire Microsoft Graph access token");
    }

    return result.accessToken;
}
