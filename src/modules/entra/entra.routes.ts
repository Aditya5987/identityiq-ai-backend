
import { Router } from "express";

import { discoverEntraUsers } from "./entra.service.js";
import { discoverGroupMembers } from "./entra.membership.service.js";
import { discoverEntraGroups } from "./entra.groups.service.js";

import {
    persistEntraDiscovery,
    getEntraUsers,
    getEntraGroups,
    isEntraGroupInOrganization,
    getEntraGroupSourceObjectId
} from "./entra.persistence.service.js";

import {
    startEntraCollectionRun,
    completeEntraCollectionRun,
    failEntraCollectionRun,
    getEntraCollectionHistory,
    CollectionAlreadyRunningError
} from "./entra.audit.service.js";

import {
    getOrganizationEntraAccessToken
} from "../integrations/entra/entra-auth.service.js";

const router = Router();

interface OrganizationContext {
    organizationId: string;
    role: string;
    email: string;
    keycloakUserId: string;
}

// Helper: retrieve authenticated organization context
function getOrganizationContext(
    res: Parameters<Parameters<typeof router.get>[1]>[1]
): OrganizationContext | undefined {
    const organization = res.locals.organization;

    if (
        !organization ||
        typeof organization.organizationId !== "string" ||
        !organization.organizationId.trim()
    ) {
        return undefined;
    }

    return organization as OrganizationContext;
}

// GET Entra Users - Organization-aware stored data
router.get("/users", async (_req, res) => {
    try {
        const organization = getOrganizationContext(res);

        if (!organization) {
            res.status(401).json({
                success: false,
                message: "Authenticated organization not found."
            });
            return;
        }

        const users = await getEntraUsers(
            organization.organizationId
        );

        res.status(200).json({
            success: true,
            source: "Microsoft Entra ID",
            count: users.length,
            data: users
        });

    } catch (error) {
        console.error("Entra user retrieval failed:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve Entra users."
        });
    }
});

// GET Entra Group Members
// Requires integrationId query parameter
router.get("/groups/:groupId/members", async (req, res) => {
    try {
        const { groupId } = req.params;
        const integrationId = req.query.integrationId;

        if (!groupId) {
            res.status(400).json({
                success: false,
                message: "Group ID is required."
            });
            return;
        }

        if (
            typeof integrationId !== "string" ||
            !integrationId.trim()
        ) {
            res.status(400).json({
                success: false,
                message: "Entra integration ID is required."
            });
            return;
        }

        const organization = getOrganizationContext(res);

        if (!organization) {
            res.status(401).json({
                success: false,
                message: "Authenticated organization not found."
            });
            return;
        }

        // Verify that the group belongs to this organization
        const groupExists = await isEntraGroupInOrganization(
            organization.organizationId,
            groupId
        );

        if (!groupExists) {
            res.status(404).json({
                success: false,
                message: "Group not found in this organization."
            });
            return;
        }

        // Obtain credentials for the selected integration
        const accessToken = await getOrganizationEntraAccessToken(
            organization.organizationId,
            integrationId
        );

        // const members = await discoverGroupMembers(
        //     groupId,
        //     accessToken
        // );

        const graphGroupId = await getEntraGroupSourceObjectId(
            organization.organizationId,
            groupId
        );

        if (!graphGroupId) {
            res.status(404).json({
                success: false,
                message: "Microsoft Entra group ID could not be resolved."
            });
            return;
        }

        const members = await discoverGroupMembers(
            graphGroupId,
            accessToken
        );

        res.status(200).json({
            success: true,
            source: "Microsoft Entra ID",
            groupId,
            memberCount: members.length,
            data: members
        });

    } catch (error) {
        console.error("Group membership retrieval failed:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve group members."
        });
    }
});

// GET Entra Groups - Organization-aware stored data
router.get("/groups", async (_req, res) => {
    try {
        const organization = getOrganizationContext(res);

        if (!organization) {
            res.status(401).json({
                success: false,
                message: "Authenticated organization not found."
            });
            return;
        }

        const groups = await getEntraGroups(
            organization.organizationId
        );

        res.status(200).json({
            success: true,
            source: "Microsoft Entra ID",
            count: groups.length,
            data: groups
        });

    } catch (error) {
        console.error("Entra group retrieval failed:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve Entra groups."
        });
    }
});

// POST Entra Collection - Organization-specific discovery
router.post("/collect", async (req, res) => {

    let auditRun:
        Awaited<ReturnType<typeof startEntraCollectionRun>>
        | undefined;

    try {
        console.log("Starting Entra discovery and persistence...");

        // 1. Resolve authenticated organization
        const organization = getOrganizationContext(res);

        if (!organization) {
            res.status(401).json({
                success: false,
                message: "Authenticated organization not found."
            });
            return;
        }

        // 2. Validate selected Entra integration
        const integrationId = req.body?.integrationId;

        if (
            typeof integrationId !== "string" ||
            !integrationId.trim()
        ) {
            res.status(400).json({
                success: false,
                message: "Entra integration ID is required."
            });
            return;
        }

        // 3. Get organization-specific Microsoft Graph token
        const accessToken = await getOrganizationEntraAccessToken(
            organization.organizationId,
            integrationId
        );

        // 4. Start audit run
        auditRun = await startEntraCollectionRun(
            organization.organizationId
        );

        // 5. Discover users and groups in parallel
        const [users, groups] = await Promise.all([
            discoverEntraUsers(accessToken),
            discoverEntraGroups(accessToken)
        ]);

        console.log(`Users discovered: ${users.length}`);
        console.log(`Groups discovered: ${groups.length}`);

        // 6. Discover group memberships
        const memberships = await Promise.all(
            groups.map(async (group) => {
                const members = await discoverGroupMembers(
                    group.id,
                    accessToken
                );

                return {
                    groupId: group.id,
                    members
                };
            })
        );

        const membershipCount = memberships.reduce(
            (total, group) => total + group.members.length,
            0
        );

        // 7. Persist data under authenticated organization
        const result = await persistEntraDiscovery(
            organization.organizationId,
            users,
            groups,
            memberships
        );

        // 8. Complete audit run
        await completeEntraCollectionRun(auditRun, {
            collectionId: result.collectionId,
            usersDiscovered: users.length,
            groupsDiscovered: groups.length,
            membershipsDiscovered: membershipCount,
            markedInactive: result.markedInactive
        });

        // 9. Return collection summary
        res.status(200).json({
            success: true,
            message: "Entra discovery and persistence completed",

            integrationId,

            discovery: {
                users: users.length,
                groups: groups.length,
                memberships: membershipCount
            },

            groupResults: memberships.map((group) => ({
                groupId: group.groupId,
                groupName: groups.find(
                    (item) => item.id === group.groupId
                )?.displayName,
                memberCount: group.members.length,
                members: group.members
            })),

            persistence: result,

            audit: {
                id: auditRun.id,
                status: "COMPLETED"
            }
        });

    } catch (error) {
        console.error("Entra collection failed:", error);

        // 10. Mark audit as failed if a run was created
        if (auditRun) {
            try {
                await failEntraCollectionRun(auditRun, error);
            } catch (auditError) {
                console.error(
                    "Failed to update collection audit:",
                    auditError
                );
            }
        }

        if (error instanceof CollectionAlreadyRunningError) {
            res.status(409).json({
                success: false,
                code: "COLLECTION_ALREADY_RUNNING",
                message: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            message: "Entra discovery and persistence failed.",
            audit: auditRun
                ? {
                    id: auditRun.id,
                    status: "FAILED"
                }
                : undefined
        });
    }
});

// GET Entra Collection History
router.get("/collection-history", async (req, res) => {
    try {
        const limitParam = req.query.limit;

        const limit = limitParam === undefined
            ? 20
            : Number(limitParam);

        if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            res.status(400).json({
                success: false,
                message: "Limit must be an integer between 1 and 100."
            });
            return;
        }

        const organization = getOrganizationContext(res);

        if (!organization) {
            res.status(401).json({
                success: false,
                message: "Authenticated organization not found."
            });
            return;
        }

        const history = await getEntraCollectionHistory(
            organization.organizationId,
            limit
        );

        res.status(200).json({
            success: true,
            count: history.length,
            data: history
        });

    } catch (error) {
        console.error(
            "Failed to retrieve Entra collection history:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Unable to retrieve Entra collection history."
        });
    }
});

export default router;
