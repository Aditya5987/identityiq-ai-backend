
import "dotenv/config";
import { CosmosClient } from "@azure/cosmos";
import { DefaultAzureCredential } from "@azure/identity";

const endpoint = process.env.COSMOS_ENDPOINT;
const databaseName = process.env.COSMOS_DATABASE;

if (!endpoint || !databaseName) {
    throw new Error(
        "Missing COSMOS_ENDPOINT or COSMOS_DATABASE environment variable"
    );
}

const credential = new DefaultAzureCredential();

export const cosmosClient = new CosmosClient({
    endpoint,
    aadCredentials: credential
});

export const identityIqDatabase =
    cosmosClient.database(databaseName);

export async function verifyCosmosConnection(): Promise<void> {
    const { resource } = await identityIqDatabase.read();

    if (!resource) {
        throw new Error("IdentityIQ database not found");
    }

    console.log(`Connected to Cosmos DB: ${resource.id}`);
    console.log("Authentication: Azure Managed Identity / Entra ID");
}
