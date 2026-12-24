
import "dotenv/config";
import express from "express";
import cors from "cors";
import { verifyCosmosConnection } from "./config/cosmos.js";
import entraRoutes from "./modules/entra/entra.routes.js";
import cloudAccountRoutes from "./modules/cloud-accounts/cloud-accounts.routes.js";

import gcpRoutes from "./modules/gcp/gcp.routes.js";
import { authenticateToken } from "./middleware/auth.middleware.js";
import { resolveOrganization } from "./middleware/organization.middleware.js";
import entraIntegrationRoutes from "./modules/integrations/entra/entra-integration.routes.js";
import {
    initializeNeo4j,
    verifyNeo4jConnection,
    closeNeo4jConnection
} from "./config/neo4j.js";

import graphRoutes from "./modules/graph/graph.routes.js";



const app = express();

const PORT = Number(process.env.PORT) || 5000;

// app.use(cors());

app.use(
    cors({
        origin: [
            "https://calm-coast-0e78d0400.4.azurestaticapps.net",
            "http://localhost:5173",
        ],
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);
app.use(express.json());



app.use("/api/discovery/entra", authenticateToken, resolveOrganization, entraRoutes);
app.use("/api/cloud-accounts", authenticateToken, resolveOrganization, cloudAccountRoutes);
app.use("/api/gcp", authenticateToken, resolveOrganization, gcpRoutes);

app.use("/api/integrations/entra", authenticateToken, resolveOrganization, entraIntegrationRoutes);

app.use("/api/graph", authenticateToken, resolveOrganization, graphRoutes);

app.get("/health", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "IdentityIQ API is running",
        timestamp: new Date().toISOString()
    });
});

app.get("/api/auth/me", authenticateToken, (req, res) => {
    const auth = res.locals.auth;

    res.status(200).json({
        success: true,
        user: {
            id: auth.sub,
            email: auth.email,
            username: auth.preferred_username,
            issuer: auth.iss
        }
    });
});

async function startServer(): Promise<void> {
    try {
        await verifyCosmosConnection();
        await initializeNeo4j();
        await verifyNeo4jConnection();

        const server = app.listen(PORT, () => {
            console.log(`IdentityIQ API running on port ${PORT}`);
        });

        const shutdown = async (signal: string) => {
            console.log(`${signal} received. Shutting down...`);

            server.close(async () => {
                try {
                    await closeNeo4jConnection();
                    console.log("Neo4j connection closed");

                    process.exit(0);
                } catch (error) {
                    console.error("Shutdown error:", error);
                    process.exit(1);
                }
            });
        };

        process.on("SIGINT", () => void shutdown("SIGINT"));
        process.on("SIGTERM", () => void shutdown("SIGTERM"));

    } catch (error) {
        console.error("Application startup failed:", error);
        process.exit(1);
    }
}

void startServer();
