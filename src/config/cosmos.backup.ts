
import "dotenv/config";
import { CosmosClient } from "@azure/cosmos";

const endpoint = process.env.COSMOS_ENDPOINT;
const key = process.env.COSMOS_KEY;
const databaseName = process.env.COSMOS_DATABASE;

if (!endpoint || !key || !databaseName) {
    throw new Error("Missing Cosmos DB environment variables");
}

export const cosmosClient = new CosmosClient({
    endpoint,
    key
});

export const identityIqDatabase =
    cosmosClient.database(databaseName);

export async function verifyCosmosConnection(): Promise<void> {
    const { resource } = await identityIqDatabase.read();

    if (!resource) {
        throw new Error("IdentityIQ database not found");
    }

    console.log(`Connected to Cosmos DB: ${resource.id}`);
}
