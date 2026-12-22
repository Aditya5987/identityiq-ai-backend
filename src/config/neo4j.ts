
import neo4j, {
    Driver,
    ServerInfo
} from "neo4j-driver";

import { getKeyVaultSecret } from "./azure/keyvault.service.js";

let neo4jDriverInstance: Driver | null = null;

function isAzureEnvironment(): boolean {
    return Boolean(process.env.WEBSITE_INSTANCE_ID);
}

export async function initializeNeo4j(): Promise<void> {

    let uri: string;
    let username: string;
    let password: string;

    if (isAzureEnvironment()) {

        console.log("Loading Neo4j credentials from Azure Key Vault...");

        [uri, username, password] = await Promise.all([
            getKeyVaultSecret("neo4j-uri"),
            getKeyVaultSecret("neo4j-username"),
            getKeyVaultSecret("neo4j-password")
        ]);

    } else {

        console.log("Loading local Neo4j configuration...");

        uri = process.env.NEO4J_URI || "";
        username = process.env.NEO4J_USERNAME || "";
        password = process.env.NEO4J_PASSWORD || "";

    }

    if (!uri || !username || !password) {
        throw new Error("Neo4j connection configuration is incomplete");
    }

    neo4jDriverInstance = neo4j.driver(
        uri,
        neo4j.auth.basic(username, password)
    );

    await neo4jDriverInstance.verifyConnectivity();

    console.log("Neo4j connectivity verified.");
}

export function getNeo4jDriver(): Driver {

    if (!neo4jDriverInstance) {
        throw new Error(
            "Neo4j driver is not initialized. Call initializeNeo4j() first."
        );
    }

    return neo4jDriverInstance;
}

export async function verifyNeo4jConnection(): Promise<void> {

    const driver = getNeo4jDriver();

    const serverInfo: ServerInfo = await driver.getServerInfo();

    console.log(`Connected to Neo4j: ${serverInfo.agent}`);

}

export async function closeNeo4jConnection(): Promise<void> {

    if (neo4jDriverInstance) {
        await neo4jDriverInstance.close();
        neo4jDriverInstance = null;
    }

}
