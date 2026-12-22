
import { Router, Request, Response } from "express";

import {
    discoverGcpResources,
    discoverGcpIamPolicies
} from "./gcp.iam.service.js";

import {
    persistGcpFindings,
    getGcpFindings
} from "./gcp.persistence.service.js";

const router = Router();

// ------------------------------------
// GCP Resource Discovery
// ------------------------------------

router.get(
    "/resources/:cloudAccountId",
    async (req: Request, res: Response) => {
        try {
            const cloudAccountId = req.params.cloudAccountId;

            if (
                typeof cloudAccountId !== "string" ||
                !cloudAccountId.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Valid cloud account ID is required."
                });
            }

            const result =
                await discoverGcpResources(cloudAccountId);

            return res.status(200).json({
                success: true,
                data: result
            });

        } catch (error) {
            console.error(
                "GCP resource discovery failed:",
                error
            );

            return res.status(500).json({
                success: false,
                message: error instanceof Error
                    ? error.message
                    : "GCP resource discovery failed."
            });
        }
    }
);

// ------------------------------------
// GCP IAM Policy Discovery
// ------------------------------------

router.get(
    "/iam-policies/:cloudAccountId",
    async (req: Request, res: Response) => {
        try {
            const cloudAccountId = req.params.cloudAccountId;

            if (
                typeof cloudAccountId !== "string" ||
                !cloudAccountId.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Valid cloud account ID is required."
                });
            }

            const result =
                await discoverGcpIamPolicies(cloudAccountId);

            return res.status(200).json({
                success: true,
                data: result
            });

        } catch (error) {
            console.error(
                "GCP IAM policy discovery failed:",
                error
            );

            return res.status(500).json({
                success: false,
                message: error instanceof Error
                    ? error.message
                    : "GCP IAM policy discovery failed."
            });
        }
    }
);

// ------------------------------------
// GCP IAM Findings Persistence
// ------------------------------------

router.post(
    "/iam-policies/:cloudAccountId/persist",
    async (req: Request, res: Response) => {
        try {
            const cloudAccountId = req.params.cloudAccountId;

            if (
                typeof cloudAccountId !== "string" ||
                !cloudAccountId.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Valid cloud account ID is required."
                });
            }

            // Discover IAM policies and detect risks
            const discovery =
                await discoverGcpIamPolicies(cloudAccountId);

            // Save findings to Cosmos DB
            const persistence =
                await persistGcpFindings(
                    cloudAccountId,
                    discovery.projectId,
                    discovery.riskFindings
                );

            return res.status(200).json({
                success: true,
                message: "GCP IAM findings persisted successfully.",
                data: {
                    projectId: discovery.projectId,
                    riskSummary: discovery.riskSummary,
                    totalRiskFindings:
                        discovery.totalRiskFindings,
                    persistence
                }
            });

        } catch (error) {
            console.error(
                "GCP IAM findings persistence failed:",
                error
            );

            return res.status(500).json({
                success: false,
                message: error instanceof Error
                    ? error.message
                    : "GCP IAM findings persistence failed."
            });
        }
    }
);



// ------------------------------------
// Get GCP Security Findings
// ------------------------------------

router.get(
    "/findings/:cloudAccountId",
    async (req: Request, res: Response) => {
        try {
            const cloudAccountId = req.params.cloudAccountId;

            if (
                typeof cloudAccountId !== "string" ||
                !cloudAccountId.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Valid cloud account ID is required."
                });
            }

            const result =
                await getGcpFindings(cloudAccountId);

            return res.status(200).json({
                success: true,
                data: result
            });

        } catch (error) {
            console.error(
                "GCP findings retrieval failed:",
                error
            );

            return res.status(500).json({
                success: false,
                message: error instanceof Error
                    ? error.message
                    : "GCP findings retrieval failed."
            });
        }
    }
);

export default router;
