
import { Router } from "express";

import {
    registerCloudAccount,
    type CloudProvider
} from "./cloud-accounts.service.js";

const router = Router();

const supportedProviders: CloudProvider[] = [
    "gcp",
    "azure",
    "aws",
    "okta"
];

router.post("/", async (req, res) => {
    try {
        const {
            provider,
            accountName,
            projectId,
            tenantId,
            accountId,
            orgUrl
        } = req.body;

        // 1. Validate provider
        if (
            typeof provider !== "string" ||
            !supportedProviders.includes(provider as CloudProvider)
        ) {
            res.status(400).json({
                success: false,
                message: "Unsupported cloud provider."
            });
            return;
        }

        const validProvider = provider as CloudProvider;

        // 2. Validate account name
        if (
            typeof accountName !== "string" ||
            !accountName.trim()
        ) {
            res.status(400).json({
                success: false,
                message: "Account name is required."
            });
            return;
        }

        // 3. Validate provider-specific identifier
        const requiredIdentifier: Record<CloudProvider, unknown> = {
            gcp: projectId,
            azure: tenantId,
            aws: accountId,
            okta: orgUrl
        };

        const identifier = requiredIdentifier[validProvider];

        if (
            typeof identifier !== "string" ||
            !identifier.trim()
        ) {
            res.status(400).json({
                success: false,
                message: `A valid account identifier is required for ${validProvider}.`
            });
            return;
        }

        // 4. Get organization from authenticated middleware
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

        // 5. Register account under authenticated organization
        const account = await registerCloudAccount(
            {
                provider: validProvider,
                accountName: accountName.trim(),
                projectId,
                tenantId,
                accountId,
                orgUrl
            },
            organizationId
        );

        res.status(201).json({
            success: true,
            message: "Cloud account registered successfully.",
            data: account
        });

    } catch (error) {
        const message = error instanceof Error
            ? error.message
            : "Unknown error";

        console.error(
            "Cloud account registration failed:",
            message
        );

        if (message === "This cloud account is already registered.") {
            res.status(409).json({
                success: false,
                message
            });
            return;
        }

        res.status(500).json({
            success: false,
            message: "Unable to register cloud account."
        });
    }
});

export default router;
