
import { randomUUID } from "node:crypto";
import { identityIqDatabase } from "../../config/cosmos.js";

interface CollectionRun {
    id: string;
    organizationId: string;
    provider: "microsoft_entra";
    eventType: "IDENTITY_COLLECTION";
    status: "RUNNING" | "COMPLETED" | "FAILED";
    startedAt: string;
    completedAt?: string;
    collectionId?: string;
    usersDiscovered: number;
    groupsDiscovered: number;
    membershipsDiscovered: number;
    markedInactive: number;
    error?: string;
}

interface CollectionMetrics {
    collectionId: string;
    usersDiscovered: number;
    groupsDiscovered: number;
    membershipsDiscovered: number;
    markedInactive: number;
}

export class CollectionAlreadyRunningError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "CollectionAlreadyRunningError";
    }
}

const auditContainer = identityIqDatabase.container("AuditLogs");

export async function startEntraCollectionRun(
    organizationId: string
): Promise<CollectionRun> {

    const { resources: activeRuns } = await auditContainer.items
        .query<CollectionRun>(
            {
                query: `
                    SELECT TOP 1 *
                    FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                    AND c.eventType = @eventType
                    AND c.status = @status
                `,
                parameters: [
                    { name: "@organizationId", value: organizationId },
                    { name: "@provider", value: "microsoft_entra" },
                    { name: "@eventType", value: "IDENTITY_COLLECTION" },
                    { name: "@status", value: "RUNNING" }
                ]
            },
            { partitionKey: organizationId }
        )
        .fetchAll();

    if (activeRuns.length > 0) {
        const activeRun = activeRuns[0];

        throw new CollectionAlreadyRunningError(
            `An Entra collection is already running. ` +
            `Run ID: ${activeRun.id}, Started At: ${activeRun.startedAt}`
        );
    }

    const run: CollectionRun = {
        id: `entra-collection-${randomUUID()}`,
        organizationId,
        provider: "microsoft_entra",
        eventType: "IDENTITY_COLLECTION",
        status: "RUNNING",
        startedAt: new Date().toISOString(),
        usersDiscovered: 0,
        groupsDiscovered: 0,
        membershipsDiscovered: 0,
        markedInactive: 0
    };

    await auditContainer.items.upsert(run);

    return run;
}

export async function completeEntraCollectionRun(
    run: CollectionRun,
    metrics: CollectionMetrics
): Promise<void> {

    const completedRun: CollectionRun = {
        ...run,
        status: "COMPLETED",
        completedAt: new Date().toISOString(),
        collectionId: metrics.collectionId,
        usersDiscovered: metrics.usersDiscovered,
        groupsDiscovered: metrics.groupsDiscovered,
        membershipsDiscovered: metrics.membershipsDiscovered,
        markedInactive: metrics.markedInactive
    };

    await auditContainer.items.upsert(completedRun);
}

export async function failEntraCollectionRun(
    run: CollectionRun,
    error: unknown
): Promise<void> {

    const failedRun: CollectionRun = {
        ...run,
        status: "FAILED",
        completedAt: new Date().toISOString(),
        error: error instanceof Error
            ? error.message
            : "Unknown collection error"
    };

    await auditContainer.items.upsert(failedRun);
}

export async function getEntraCollectionHistory(
    organizationId: string,
    limit = 20
): Promise<CollectionRun[]> {

    const safeLimit = Math.min(Math.max(limit, 1), 100);

    const { resources } = await auditContainer.items
        .query<CollectionRun>(
            {
                query: `
                    SELECT * FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                    AND c.eventType = @eventType
                    ORDER BY c.startedAt DESC
                    OFFSET 0 LIMIT @limit
                `,
                parameters: [
                    {
                        name: "@organizationId",
                        value: organizationId
                    },
                    {
                        name: "@provider",
                        value: "microsoft_entra"
                    },
                    {
                        name: "@eventType",
                        value: "IDENTITY_COLLECTION"
                    },
                    {
                        name: "@limit",
                        value: safeLimit
                    }
                ]
            },
            { partitionKey: organizationId }
        )
        .fetchAll();

    return resources;
}
