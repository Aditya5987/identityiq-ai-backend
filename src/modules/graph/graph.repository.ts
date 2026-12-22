
import neo4j, {
    type Record as Neo4jRecord,
    type ManagedTransaction
} from "neo4j-driver";

import { getNeo4jDriver } from "../../config/neo4j.js";

import type {
    GraphUser,
    GraphGroup,
    GraphMembership
} from "./graph.types.js";

// ------------------------------------------
// WRITE: USERS
// ------------------------------------------

export async function upsertUsers(
    users: GraphUser[]
): Promise<number> {
    if (users.length === 0) return 0;

    const session = getNeo4jDriver().session()

    try {
        await session.executeWrite(async (tx: ManagedTransaction) => {
            await tx.run(
                `
                UNWIND $users AS user
                MERGE (u:User {
                    id: user.id,
                    organizationId: user.organizationId
                })
                SET
                    u.displayName = user.displayName,
                    u.email = user.email,
                    u.accountEnabled = user.accountEnabled,
                    u.provider = user.provider,
                    u.updatedAt = datetime()
                `,
                { users }
            );
        });

        return users.length;
    } finally {
        await session.close();
    }
}

// ------------------------------------------
// WRITE: GROUPS
// ------------------------------------------

export async function upsertGroups(
    groups: GraphGroup[]
): Promise<number> {
    if (groups.length === 0) return 0;

    const session = getNeo4jDriver().session()

    try {
        await session.executeWrite(async (tx: ManagedTransaction) => {
            await tx.run(
                `
                UNWIND $groups AS group
                MERGE (g:Group {
                    id: group.id,
                    organizationId: group.organizationId
                })
                SET
                    g.displayName = group.displayName,
                    g.description = group.description,
                    g.provider = group.provider,
                    g.updatedAt = datetime()
                `,
                { groups }
            );
        });

        return groups.length;
    } finally {
        await session.close();
    }
}

// ------------------------------------------
// WRITE: MEMBERSHIPS
// ------------------------------------------

export async function upsertMemberships(
    memberships: GraphMembership[]
): Promise<number> {
    if (memberships.length === 0) return 0;

    const session = getNeo4jDriver().session()

    try {
        const result = await session.executeWrite(async (tx: ManagedTransaction) => {
            return tx.run(
                `
                UNWIND $memberships AS membership

                MATCH (u:User {
                    id: membership.userId,
                    organizationId: membership.organizationId
                })

                MATCH (g:Group {
                    id: membership.groupId,
                    organizationId: membership.organizationId
                })

                MERGE (u)-[r:MEMBER_OF]->(g)

                SET
                    r.provider = membership.provider,
                    r.organizationId = membership.organizationId,
                    r.updatedAt = datetime()

                RETURN count(r) AS relationshipsProcessed
                `,
                { memberships }
            );
        });

        return result.records[0]
            .get("relationshipsProcessed")
            .toNumber();

    } finally {
        await session.close();
    }
}

// ------------------------------------------
// READ: GRAPH TYPES
// ------------------------------------------

export interface GraphReadNode {
    id: string;
    type: "User" | "Group";
    label: string;
    properties: {
        displayName: string;
        email?: string;
        description?: string;
        organizationId: string;
        provider: string;
    };
}

export interface GraphReadEdge {
    id: string;
    source: string;
    target: string;
    type: "MEMBER_OF";
}

export interface GraphReadResult {
    nodes: GraphReadNode[];
    edges: GraphReadEdge[];
}

// ------------------------------------------
// READ: ENTRA GRAPH
// ------------------------------------------

export async function getEntraGraph(
    organizationId: string
): Promise<GraphReadResult> {

    const session = getNeo4jDriver().session()

    try {
        return await session.executeRead(async (tx) => {

            const userResult = await tx.run(
                `
                MATCH (u:User {
                    organizationId: $organizationId,
                    provider: "microsoft_entra"
                })
                RETURN
                    u.id AS id,
                    u.displayName AS displayName,
                    u.email AS email,
                    u.organizationId AS organizationId,
                    u.provider AS provider
                ORDER BY u.displayName
                `,
                { organizationId }
            );

            const groupResult = await tx.run(
                `
                MATCH (g:Group {
                    organizationId: $organizationId,
                    provider: "microsoft_entra"
                })
                RETURN
                    g.id AS id,
                    g.displayName AS displayName,
                    g.description AS description,
                    g.organizationId AS organizationId,
                    g.provider AS provider
                ORDER BY g.displayName
                `,
                { organizationId }
            );

            const relationshipResult = await tx.run(
                `
                MATCH (u:User)-[r:MEMBER_OF]->(g:Group)
                WHERE u.organizationId = $organizationId
                AND g.organizationId = $organizationId
                AND r.organizationId = $organizationId
                AND u.provider = "microsoft_entra"
                AND g.provider = "microsoft_entra"

                RETURN
                    u.id AS source,
                    g.id AS target
                ORDER BY source, target
                `,
                { organizationId }
            );

            const nodes: GraphReadNode[] = [
                ...userResult.records.map((record: Neo4jRecord) => ({
                    id: record.get("id") as string,
                    type: "User" as const,
                    label: record.get("displayName") as string,
                    properties: {
                        displayName: record.get("displayName") as string,
                        email: record.get("email") as string | undefined,
                        organizationId: record.get("organizationId") as string,
                        provider: record.get("provider") as string
                    }
                })),

                ...groupResult.records.map((record: Neo4jRecord) => ({
                    id: record.get("id") as string,
                    type: "Group" as const,
                    label: record.get("displayName") as string,
                    properties: {
                        displayName: record.get("displayName") as string,
                        description: record.get("description") as string | undefined,
                        organizationId: record.get("organizationId") as string,
                        provider: record.get("provider") as string
                    }
                }))
            ];

            const edges: GraphReadEdge[] =
                relationshipResult.records.map((record: Neo4jRecord) => {
                    const source = record.get("source") as string;
                    const target = record.get("target") as string;

                    return {
                        id: `membership:${source}:${target}`,
                        source,
                        target,
                        type: "MEMBER_OF"
                    };
                });

            return { nodes, edges };
        });

    } finally {
        await session.close();
    }
}
