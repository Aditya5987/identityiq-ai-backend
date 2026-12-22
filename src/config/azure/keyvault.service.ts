
import { DefaultAzureCredential } from "@azure/identity";
import { SecretClient } from "@azure/keyvault-secrets";

const vaultUrl = process.env.AZURE_KEY_VAULT_URL;

if (!vaultUrl) {
  throw new Error("AZURE_KEY_VAULT_URL is not configured");
}

const credential = new DefaultAzureCredential();

const secretClient = new SecretClient(
  vaultUrl,
  credential
);

// Retrieve a secret from Azure Key Vault
export async function getKeyVaultSecret(
  secretName: string
): Promise<string> {
  const secret = await secretClient.getSecret(secretName);

  if (!secret.value) {
    throw new Error(
      `Secret '${secretName}' was not found or has no value`
    );
  }

  return secret.value;
}

// Store a secret in Azure Key Vault
export async function setKeyVaultSecret(
  secretName: string,
  secretValue: string
): Promise<{ name: string; version?: string }> {
  if (!secretName.trim() || !secretValue) {
    throw new Error("Secret name and value are required");
  }

  const secret = await secretClient.setSecret(
    secretName,
    secretValue,
    {
      contentType: "text/plain"
    }
  );

  // Never return the secret value
  return {
    name: secret.name,
    version: secret.properties.version
  };
}
