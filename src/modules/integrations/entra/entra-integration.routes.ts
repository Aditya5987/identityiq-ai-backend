
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { ConfidentialClientApplication } from "@azure/msal-node";

import {
    createEntraIntegration,
    getEntraIntegrations
} from "./entra-integration.service.js";

import {
    saveEntraClientSecret
} from "./entra-credentials.service.js";

const router = Router();

interface EntraConnectionInput {
    tenantId: string;
    clientId: string;
    clientSecret: string;
}

function validateConnectionInput(
    input: EntraConnectionInput
): string | null {
    const guidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (
        typeof input.tenantId !== "string" ||
        !guidRegex.test(input.tenantId)
    ) {
        return "A valid Entra Tenant ID is required.";
    }

    if (
        typeof input.clientId !== "string" ||
        !guidRegex.test(input.clientId)
    ) {
        return "A valid application Client ID is required.";
    }

    if (
        typeof input.clientSecret !== "string" ||
        !input.clientSecret.trim()
    ) {
        return "Application Client Secret is required.";
    }

    return null;
}

async function testMicrosoftGraphConnection(
    input: EntraConnectionInput
): Promise<void> {
    const client = new ConfidentialClientApplication({
        auth: {
            clientId: input.clientId,
            authority:
                `https://login.microsoftonline.com/${input.tenantId}`,
            clientSecret: input.clientSecret
        }
    });

    const result = await client.acquireTokenByClientCredential({
        scopes: [
            "https://graph.microsoft.com/.default"
        ]
    });

    if (!result?.accessToken) {
        throw new Error(
            "Microsoft Graph authentication failed."
        );
    }
}

// POST /api/integrations/entra/test-connection
router.post("/test-connection", async (req, res) => {
    try {
        const {
            tenantId,
            clientId,
            clientSecret
        } = req.body;

        const input = {
            tenantId,
            clientId,
            clientSecret
        };

        const validationError =
            validateConnectionInput(input);

        if (validationError) {
            res.status(400).json({
                success: false,
                message: validationError
            });
            return;
        }

        await testMicrosoftGraphConnection(input);

        res.status(200).json({
            success: true,
            message: "Microsoft Entra connection successful."
        });

    } catch (error) {
        console.error(
            "Entra connection test failed:",
            error instanceof Error ? error.message : "Unknown error"
        );

        res.status(400).json({
            success: false,
            message:
                "Microsoft Entra connection failed. Verify the Tenant ID, Client ID, Client Secret and application configuration."
        });
    }
});

// POST /api/integrations/entra
router.post("/", async (req, res) => {
    let secretName: string | undefined;

    try {
        const {
            integrationName,
            tenantId,
            clientId,
            clientSecret
        } = req.body;

        if (
            typeof integrationName !== "string" ||
            !integrationName.trim()
        ) {
            res.status(400).json({
                success: false,
                message: "Integration name is required."
            });
            return;
        }

        const input = {
            tenantId,
            clientId,
            clientSecret
        };

        const validationError =
            validateConnectionInput(input);

        if (validationError) {
            res.status(400).json({
                success: false,
                message: validationError
            });
            return;
        }

        const organizationId =
            res.locals.organization?.organizationId;

        if (
            typeof organizationId !== "string" ||
            !organizationId.trim()
        ) {
            res.status(401).json({
                success: false,
                message: "Authenticated organization not found."
            });
            return;
        }

        // Verify credentials before storing them
        await testMicrosoftGraphConnection(input);

        // Generate a unique Key Vault secret name
        secretName = `entra-${randomUUID()}`;

        // Store the actual secret in Key Vault
        await saveEntraClientSecret(
            secretName,
            clientSecret
        );

        // Store only non-secret metadata in Cosmos DB
        const integration = await createEntraIntegration(
            {
                integrationName: integrationName.trim(),
                tenantId,
                clientId,
                keyVaultSecretName: secretName
            },
            organizationId
        );

        res.status(201).json({
            success: true,
            message: "Entra integration connected and saved successfully.",
            data: integration
        });

    } catch (error) {
        const message = error instanceof Error
            ? error.message
            : "Unknown error";

        console.error(
            "Entra integration save failed:",
            message
        );

        if (
            message ===
            "This Entra tenant is already registered for this organization."
        ) {
            res.status(409).json({
                success: false,
                message
            });
            return;
        }

        res.status(500).json({
            success: false,
            message: "Unable to save Entra integration."
        });
    }
});

// GET /api/integrations/entra
router.get("/", async (_req, res) => {
    try {
        const organizationId =
            res.locals.organization?.organizationId;

        if (
            typeof organizationId !== "string" ||
            !organizationId.trim()
        ) {
            res.status(401).json({
                success: false,
                message: "Authenticated organization not found."
            });
            return;
        }

        const integrations =
            await getEntraIntegrations(organizationId);

        res.status(200).json({
            success: true,
            data: integrations
        });

    } catch (error) {
        console.error(
            "Unable to retrieve Entra integrations:",
            error instanceof Error ? error.message : "Unknown error"
        );

        res.status(500).json({
            success: false,
            message: "Unable to retrieve Entra integrations."
        });
    }
});

export default router;
