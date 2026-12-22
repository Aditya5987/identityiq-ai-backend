
import {
    getKeyVaultSecret,
    setKeyVaultSecret
} from "../../../config/azure/keyvault.service.js";

/**
 * Store an Entra application client secret in Azure Key Vault.
 * Returns the Key Vault reference, never the secret value.
 */
export async function saveEntraClientSecret(
    secretName: string,
    clientSecret: string
): Promise<{
    secretName: string;
    version?: string;
}> {
    if (!secretName.trim() || !clientSecret.trim()) {
        throw new Error(
            "Entra secret name and client secret are required."
        );
    }

    const result = await setKeyVaultSecret(
        secretName,
        clientSecret
    );

    return {
        secretName: result.name,
        version: result.version
    };
}

/**
 * Retrieve an Entra application client secret from Azure Key Vault.
 */
export async function getEntraClientSecret(
    secretName: string
): Promise<string> {
    if (!secretName.trim()) {
        throw new Error("Entra secret name is required.");
    }

    return getKeyVaultSecret(secretName);
}
