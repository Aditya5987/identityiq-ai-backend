import "dotenv/config";
import { getKeyVaultSecret } from "../src/config/azure/keyvault.service.js";

async function testKeyVault() {
  try {
    const secret = await getKeyVaultSecret("entra-client-secret");

    console.log("Key Vault connection successful!");
    console.log("Secret retrieved:", Boolean(secret));
  } catch (error) {
    console.error("Key Vault test failed:", error);
  }
}

testKeyVault();