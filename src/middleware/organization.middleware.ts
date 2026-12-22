

import type { Request, Response, NextFunction } from "express";
import { getUserMemberships } from "../modules/organizations/organization-membership.service.js";

export async function resolveOrganization(
    _req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const auth = res.locals.auth;

        if (!auth?.sub) {
            res.status(401).json({
                success: false,
                message: "Authenticated user ID not found"
            });
            return;
        }

        const memberships = await getUserMemberships(auth.sub);

        if (memberships.length === 0) {
            res.status(403).json({
                success: false,
                message: "User is not associated with any active organization"
            });
            return;
        }

        if (memberships.length > 1) {
            res.status(409).json({
                success: false,
                message: "Multiple organization memberships found. Organization selection is required."
            });
            return;
        }

        const membership = memberships[0];

        res.locals.organization = {
            organizationId: membership.organizationId,
            role: membership.role,
            email: membership.email,
            keycloakUserId: membership.keycloakUserId
        };

        next();

    } catch (error) {
        console.error("Organization resolution failed:", error);

        res.status(500).json({
            success: false,
            message: "Unable to resolve organization context"
        });
    }
}
