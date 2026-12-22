
import { Router, Request, Response } from "express";
import { syncEntraGraph } from "./graph.sync.service.js";
import {
    getEntraGraph
} from "./graph.repository.js";

const router = Router();

router.post(
    "/sync/entra",
    async (_req: Request, res: Response): Promise<void> => {
        try {
            const organizationId =
                res.locals.organization?.organizationId;

            if (
                typeof organizationId !== "string" ||
                !organizationId.trim()
            ) {
                res.status(400).json({
                    success: false,
                    message: "Organization context not found"
                });
                return;
            }

            const result = await syncEntraGraph(organizationId);

            res.status(200).json({
                success: true,
                message: "Entra graph synchronization completed",
                data: result
            });

        } catch (error) {
            console.error(
                "Entra graph synchronization failed:",
                error
            );

            res.status(500).json({
                success: false,
                message: "Graph synchronization failed"
            });
        }
    }
);


router.get(
    "/entra",
    async (_req: Request, res: Response): Promise<void> => {
        try {
            const organizationId =
                res.locals.organization?.organizationId;

            if (
                typeof organizationId !== "string" ||
                !organizationId.trim()
            ) {
                res.status(400).json({
                    success: false,
                    message: "Organization context not found"
                });
                return;
            }

            const graph = await getEntraGraph(organizationId);

            res.status(200).json({
                success: true,
                message: "Entra graph retrieved successfully",
                data: graph
            });

        } catch (error) {
            console.error(
                "Entra graph retrieval failed:",
                error
            );

            res.status(500).json({
                success: false,
                message: "Unable to retrieve Entra graph"
            });
        }
    }
);


export default router;
