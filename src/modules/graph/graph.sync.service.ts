

import { identityIqDatabase } from "../../config/cosmos.js";
import {
    upsertUsers,
    upsertGroups,
    upsertMemberships
} from "./graph.repository.js";
import type {
    GraphUser,
    GraphGroup,
    GraphMembership,
    GraphSyncResult
} from "./graph.types.js";

interface EntraIdentityDocument {
    id: string;
    organizationId: string;
    type: "user" | "group" | "relationship";
    provider: string;

    sourceObjectId?: string;
    displayName?: string;
    userPrincipalName?: string;

    description?: string;

    sourceId?: string;
    targetId?: string;
    relationshipType?: string;

    isActive: boolean;
}

export async function syncEntraGraph(
    organizationId: string
): Promise<GraphSyncResult> {

    const container =
        identityIqDatabase.container("IdentitiesV2");

    const { resources } = await container.items
        .query<EntraIdentityDocument>(
            {
                query: `
                    SELECT * FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                    AND c.isActive = true
                `,
                parameters: [
                    {
                        name: "@organizationId",
                        value: organizationId
                    },
                    {
                        name: "@provider",
                        value: "microsoft_entra"
                    }
                ]
            },
            {
                partitionKey: organizationId
            }
        )
        .fetchAll();

    // Map active Cosmos user documents.
    const users: GraphUser[] = resources
        .filter(document => document.type === "user")
        .map(document => ({
            id: document.id,
            displayName: document.displayName ?? "",
            email: document.userPrincipalName,
            organizationId,
            provider: document.provider
        }));

    // Map active Cosmos group documents.
    const groups: GraphGroup[] = resources
        .filter(document => document.type === "group")
        .map(document => ({
            id: document.id,
            displayName: document.displayName ?? "",
            description: document.description,
            organizationId,
            provider: document.provider
        }));

    // Map user-to-group relationships.
    const memberships: GraphMembership[] = resources
        .filter(document =>
            document.type === "relationship" &&
            document.relationshipType === "MEMBER_OF" &&
            document.sourceId?.startsWith("entra-user-") &&
            document.targetId?.startsWith("entra-group-")
        )
        .map(document => ({
            id: document.id,
            userId: document.sourceId!,
            groupId: document.targetId!,
            organizationId,
            provider: document.provider
        }));

    const usersCreated = await upsertUsers(users);
    const groupsCreated = await upsertGroups(groups);
    const relationshipsCreated =
        await upsertMemberships(memberships);

    return {
        usersCreated,
        groupsCreated,
        relationshipsCreated
    };
}