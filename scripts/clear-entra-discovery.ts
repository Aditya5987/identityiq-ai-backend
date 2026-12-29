

import { identityIqDatabase } from "../src/config/cosmos";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ORGANIZATION_ID = "org-identityiq-dev";
const PROVIDER = "microsoft_entra";
const EXPECTED_COUNT = 41;

async function cleanupEntraDiscovery() {
    const container = identityIqDatabase.container("IdentitiesV2");

    // Fetch only this organization's Entra discovery records.
    const { resources: records } = await container.items
        .query(
            {
                query: `
                    SELECT * FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                `,
                parameters: [
                    { name: "@organizationId", value: ORGANIZATION_ID },
                    { name: "@provider", value: PROVIDER }
                ]
            },
            { partitionKey: ORGANIZATION_ID }
        )
        .fetchAll();

    console.log(`Matching records found: ${records.length}`);

    if (records.length !== EXPECTED_COUNT) {
        throw new Error(
            `Safety check failed. Expected ${EXPECTED_COUNT}, found ${records.length}. Nothing deleted.`
        );
    }

    // Back up records before deletion.
    const backupDirectory = join(process.cwd(), "backups");
    mkdirSync(backupDirectory, { recursive: true });

    const backupPath = join(
        backupDirectory,
        `entra-identitiesv2-backup-${Date.now()}.json`
    );

    writeFileSync(backupPath, JSON.stringify(records, null, 2), "utf8");
    console.log(`Backup saved: ${backupPath}`);

    // Delete only the matching records in this partition.
    let deleted = 0;

    for (const record of records) {
        await container.item(record.id, ORGANIZATION_ID).delete();
        deleted++;
        console.log(`Deleted ${deleted}/${EXPECTED_COUNT}: ${record.id}`);
    }

    // Verify cleanup.
    const { resources: remaining } = await container.items
        .query(
            {
                query: `
                    SELECT VALUE COUNT(1) FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                `,
                parameters: [
                    { name: "@organizationId", value: ORGANIZATION_ID },
                    { name: "@provider", value: PROVIDER }
                ]
            },
            { partitionKey: ORGANIZATION_ID }
        )
        .fetchAll();

    console.log("Remaining matching records:", remaining[0]);

    if (Number(remaining[0]) !== 0) {
        throw new Error("Cleanup incomplete. Some matching records remain.");
    }

    console.log("Entra discovery cleanup completed successfully.");
}

cleanupEntraDiscovery().catch((error) => {
    console.error("Cleanup failed:", error);
    process.exitCode = 1;
});
