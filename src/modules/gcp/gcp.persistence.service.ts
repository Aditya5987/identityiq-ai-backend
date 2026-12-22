

import { createHash, randomUUID } from "node:crypto";
import { identityIqDatabase } from "../../config/cosmos.js";

type GcpRiskSeverity =
    | "CRITICAL"
    | "HIGH"
    | "MEDIUM"
    | "LOW";

interface GcpIamRiskFinding {
    findingId: string;
    ruleId: string;
    title: string;
    description: string;
    severity: GcpRiskSeverity;
    riskScore: number;
    category: string;
    projectId: string;
    principal: string;
    principalType: string;
    role: string;
    resourceName: string;
    assetType: string;
    rolePermissionCount?: number;
    matchedPermissions?: string[];
    condition?: {
        title?: string;
        description?: string;
        expression?: string;
    } | null;
    recommendation: string;
}

interface SecurityFindingDocument {
    id: string;
    organizationId: string;
    type: "security_finding";
    provider: "gcp";

    cloudAccountId: string;
    projectId: string;

    findingId: string;
    ruleId: string;
    title: string;
    description: string;
    severity: GcpRiskSeverity;
    riskScore: number;
    category: string;

    principal: string;
    principalType: string;
    role: string;

    resourceName: string;
    assetType: string;

    rolePermissionCount?: number;
    matchedPermissions?: string[];

    condition: GcpIamRiskFinding["condition"];
    recommendation: string;

    status: string;
    isActive: boolean;

    firstDetectedAt: string;
    lastSeenAt: string;
    lastSeenCollectionId: string;
    collectedAt: string;
}

const securityFindingsContainer =
    identityIqDatabase.container("SecurityFindings");

async function getOrganizationId(): Promise<string> {
    const organizationsContainer =
        identityIqDatabase.container("Organizations");

    const { resource } = await organizationsContainer
        .item("org-identityiq-dev", "org-identityiq-dev")
        .read();

    if (!resource || resource.status !== "active") {
        throw new Error("Active development organization not found.");
    }

    return resource.id;
}

function generateFindingDocumentId(
    findingId: string
): string {
    const hash = createHash("sha256")
        .update(findingId)
        .digest("hex");

    return `gcp-finding-${hash}`;
}

export async function persistGcpFindings(
    cloudAccountId: string,
    projectId: string,
    findings: GcpIamRiskFinding[]
) {
    const organizationId = await getOrganizationId();

    const collectionId = randomUUID();
    const collectedAt = new Date().toISOString();

    let savedFindings = 0;
    let updatedFindings = 0;

    for (const finding of findings) {
        const documentId =
            generateFindingDocumentId(finding.findingId);

        let existing: SecurityFindingDocument | undefined;

        try {
            const { resource } =
                await securityFindingsContainer
                    .item(documentId, organizationId)
                    .read<SecurityFindingDocument>();

            existing = resource ?? undefined;
        } catch (error) {
            const cosmosError = error as {
                code?: number;
                statusCode?: number;
            };

            if (
                cosmosError.code !== 404 &&
                cosmosError.statusCode !== 404
            ) {
                throw error;
            }
        }

        const document: SecurityFindingDocument = {
            id: documentId,
            organizationId,
            type: "security_finding",
            provider: "gcp",

            cloudAccountId,
            projectId,

            findingId: finding.findingId,
            ruleId: finding.ruleId,
            title: finding.title,
            description: finding.description,
            severity: finding.severity,
            riskScore: finding.riskScore,
            category: finding.category,

            principal: finding.principal,
            principalType: finding.principalType,
            role: finding.role,

            resourceName: finding.resourceName,
            assetType: finding.assetType,

            rolePermissionCount: finding.rolePermissionCount,
            matchedPermissions: finding.matchedPermissions,

            // condition: finding.condition,
            condition: finding.condition ?? null,
            recommendation: finding.recommendation,

            status: existing?.status ?? "OPEN",
            isActive: true,

            firstDetectedAt:
                existing?.firstDetectedAt ?? collectedAt,

            lastSeenAt: collectedAt,
            lastSeenCollectionId: collectionId,
            collectedAt
        };

        await securityFindingsContainer.items.upsert(document);

        if (existing) {
            updatedFindings++;
        } else {
            savedFindings++;
        }
    }

    return {
        organizationId,
        cloudAccountId,
        projectId,
        collectionId,
        totalFindings: findings.length,
        savedFindings,
        updatedFindings,
        collectedAt
    };
}

export async function getGcpFindings(
    cloudAccountId: string
) {
    const organizationId = await getOrganizationId();

    const { resources } =
        await securityFindingsContainer.items
            .query<SecurityFindingDocument>(
                {
                    query: `
                        SELECT * FROM c
                        WHERE c.organizationId = @organizationId
                        AND c.cloudAccountId = @cloudAccountId
                        AND c.provider = @provider
                        AND c.type = @type
                        ORDER BY c.lastSeenAt DESC
                    `,
                    parameters: [
                        {
                            name: "@organizationId",
                            value: organizationId
                        },
                        {
                            name: "@cloudAccountId",
                            value: cloudAccountId
                        },
                        {
                            name: "@provider",
                            value: "gcp"
                        },
                        {
                            name: "@type",
                            value: "security_finding"
                        }
                    ]
                },
                {
                    partitionKey: organizationId
                }
            )
            .fetchAll();

    return {
        organizationId,
        cloudAccountId,
        totalFindings: resources.length,
        findings: resources
    };
}
