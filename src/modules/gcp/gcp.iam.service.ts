
import {
    gcpApiGet,
    getRegisteredGcpProjectId
} from "./gcp.client.js";

import {
    getGcpRoleDefinition,
    GcpRoleDefinition
} from "./gcp.roles.service.js";

// ------------------------------------
// GCP Resource Interfaces
// ------------------------------------

interface GcpAsset {
    name: string;
    assetType: string;
    ancestors?: string[];
}

interface GcpAssetResponse {
    assets?: GcpAsset[];
    nextPageToken?: string;
}

// ------------------------------------
// GCP IAM Policy Interfaces
// ------------------------------------

interface GcpIamBinding {
    role: string;
    members?: string[];
    condition?: {
        title?: string;
        description?: string;
        expression?: string;
    };
}

interface GcpIamPolicy {
    version?: number;
    etag?: string;
    bindings?: GcpIamBinding[];
}

interface GcpIamAsset {
    name: string;
    assetType: string;
    iamPolicy?: GcpIamPolicy;
    ancestors?: string[];
    updateTime?: string;
}

interface GcpIamAssetResponse {
    assets?: GcpIamAsset[];
    nextPageToken?: string;
}

// ------------------------------------
// Normalized IAM Interfaces
// ------------------------------------

type GcpPrincipalType =
    | "user"
    | "serviceAccount"
    | "group"
    | "domain"
    | "projectOwner"
    | "projectEditor"
    | "projectViewer"
    | "allUsers"
    | "allAuthenticatedUsers"
    | "principal"
    | "principalSet"
    | "unknown";

interface NormalizedGcpIamBinding {
    projectId: string;
    resourceName: string;
    assetType: string;
    principal: string;
    principalType: GcpPrincipalType;
    role: string;
    condition: GcpIamBinding["condition"] | null;
    bindingIndex: number;
    memberIndex: number;
}

interface ResolvedGcpRole {
    roleName: string;
    status: "resolved" | "failed";
    title?: string;
    description?: string;
    stage?: string;
    deleted?: boolean;
    permissionCount?: number;
    permissions?: string[];
    error?: string;
}

// ------------------------------------
// GCP IAM Risk Interfaces
// ------------------------------------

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
    principalType: GcpPrincipalType;
    role: string;
    resourceName: string;
    assetType: string;
    rolePermissionCount?: number;
    matchedPermissions?: string[];
    condition: GcpIamBinding["condition"] | null;
    recommendation: string;
}

interface GcpIamRiskSummary {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
}

// ------------------------------------
// GCP Resource Discovery
// ------------------------------------

export async function discoverGcpResources(
    cloudAccountId: string
) {
    const projectId =
        await getRegisteredGcpProjectId(cloudAccountId);

    const projectNumber =
        await getProjectNumber(projectId);

    const assets: GcpAsset[] = [];

    let pageToken: string | undefined;

    do {
        const url = new URL(
            `https://cloudasset.googleapis.com/v1/projects/${projectNumber}/assets`
        );

        url.searchParams.set("contentType", "RESOURCE");
        url.searchParams.set("pageSize", "100");

        if (pageToken) {
            url.searchParams.set("pageToken", pageToken);
        }

        const response =
            await gcpApiGet<GcpAssetResponse>(
                url.toString(),
                projectId
            );

        assets.push(...(response.assets ?? []));

        pageToken = response.nextPageToken;

    } while (pageToken);

    return {
        projectId,
        totalAssets: assets.length,
        assets
    };
}

// ------------------------------------
// GCP IAM Policy Discovery
// ------------------------------------

export async function discoverGcpIamPolicies(
    cloudAccountId: string
) {
    const projectId =
        await getRegisteredGcpProjectId(cloudAccountId);

    const projectNumber =
        await getProjectNumber(projectId);

    const assets: GcpIamAsset[] = [];

    let pageToken: string | undefined;

    do {
        const url = new URL(
            `https://cloudasset.googleapis.com/v1/projects/${projectNumber}/assets`
        );

        url.searchParams.set("contentType", "IAM_POLICY");
        url.searchParams.set("pageSize", "100");

        if (pageToken) {
            url.searchParams.set("pageToken", pageToken);
        }

        const response =
            await gcpApiGet<GcpIamAssetResponse>(
                url.toString(),
                projectId
            );

        assets.push(...(response.assets ?? []));

        pageToken = response.nextPageToken;

    } while (pageToken);

    // Normalize IAM policies
    const normalizedBindings =
        normalizeGcpIamPolicies(projectId, assets);

    // Resolve unique IAM roles
    const roles =
        await resolveUniqueGcpRoles(
            projectId,
            normalizedBindings
        );

    // Detect IAM security risks
    const riskFindings =
        detectGcpIamRisks(
            normalizedBindings,
            roles
        );

    // Generate risk summary
    const riskSummary =
        generateGcpIamRiskSummary(riskFindings);

    return {
        projectId,
        totalAssets: assets.length,
        totalBindings: normalizedBindings.length,
        totalUniqueRoles: roles.length,
        totalRiskFindings: riskFindings.length,
        riskSummary,
        resolvedRoles: roles,
        riskFindings,
        assets,
        normalizedBindings
    };
}

// ------------------------------------
// Normalize GCP IAM Policies
// ------------------------------------

function normalizeGcpIamPolicies(
    projectId: string,
    assets: GcpIamAsset[]
): NormalizedGcpIamBinding[] {

    const normalizedBindings: NormalizedGcpIamBinding[] = [];

    for (const asset of assets) {

        const bindings = asset.iamPolicy?.bindings ?? [];

        bindings.forEach((binding, bindingIndex) => {

            const members = binding.members ?? [];

            members.forEach((member, memberIndex) => {

                normalizedBindings.push({
                    projectId,
                    resourceName: asset.name,
                    assetType: asset.assetType,
                    principal: member,
                    principalType: getPrincipalType(member),
                    role: binding.role,
                    condition: binding.condition ?? null,
                    bindingIndex,
                    memberIndex
                });

            });

        });
    }

    return normalizedBindings;
}

// ------------------------------------
// Identify Principal Type
// ------------------------------------

function getPrincipalType(
    member: string
): GcpPrincipalType {

    const separatorIndex = member.indexOf(":");

    if (separatorIndex === -1) {

        if (member === "allUsers") {
            return "allUsers";
        }

        if (member === "allAuthenticatedUsers") {
            return "allAuthenticatedUsers";
        }

        return "unknown";
    }

    const prefix = member.substring(0, separatorIndex);

    switch (prefix) {
        case "user":
            return "user";

        case "serviceAccount":
            return "serviceAccount";

        case "group":
            return "group";

        case "domain":
            return "domain";

        case "projectOwner":
            return "projectOwner";

        case "projectEditor":
            return "projectEditor";

        case "projectViewer":
            return "projectViewer";

        case "principal":
            return "principal";

        case "principalSet":
            return "principalSet";

        default:
            return "unknown";
    }
}

// ------------------------------------
// Resolve Unique GCP Roles
// ------------------------------------

async function resolveUniqueGcpRoles(
    projectId: string,
    bindings: NormalizedGcpIamBinding[]
): Promise<ResolvedGcpRole[]> {

    const uniqueRoles = [
        ...new Set(bindings.map(binding => binding.role))
    ];

    const resolvedRoles: ResolvedGcpRole[] = [];

    for (const roleName of uniqueRoles) {

        try {

            const role: GcpRoleDefinition =
                await getGcpRoleDefinition(
                    roleName,
                    projectId
                );

            resolvedRoles.push({
                roleName,
                status: "resolved",
                title: role.title,
                description: role.description,
                stage: role.stage,
                deleted: role.deleted,
                permissionCount:
                    role.includedPermissions?.length ?? 0,
                permissions: role.includedPermissions ?? []
            });

        } catch (error) {

            resolvedRoles.push({
                roleName,
                status: "failed",
                error: error instanceof Error
                    ? error.message
                    : "Unable to resolve GCP role."
            });

        }
    }

    return resolvedRoles;
}

// ------------------------------------
// GCP IAM Risk Detection
// ------------------------------------

function detectGcpIamRisks(
    bindings: NormalizedGcpIamBinding[],
    roles: ResolvedGcpRole[]
): GcpIamRiskFinding[] {

    const findings: GcpIamRiskFinding[] = [];

    const roleMap = new Map(
        roles.map(role => [role.roleName, role])
    );

    for (const binding of bindings) {

        const role = roleMap.get(binding.role);

        const rolePermissionCount =
            role?.status === "resolved"
                ? role.permissionCount
                : undefined;

        // --------------------------------
        // Rule 1: Public access
        // --------------------------------

        if (
            binding.principalType === "allUsers" ||
            binding.principalType === "allAuthenticatedUsers"
        ) {

            const isAllUsers =
                binding.principalType === "allUsers";

            const isPowerfulRole =
                binding.role === "roles/owner" ||
                binding.role === "roles/editor" ||
                binding.role === "roles/storage.admin" ||
                binding.role === "roles/storage.legacyBucketOwner";

            const severity: GcpRiskSeverity =
                isAllUsers && isPowerfulRole
                    ? "CRITICAL"
                    : isAllUsers
                        ? "HIGH"
                        : isPowerfulRole
                            ? "HIGH"
                            : "MEDIUM";

            findings.push(
                createRiskFinding({
                    binding,
                    ruleId: "GCP_IAM_PUBLIC_ACCESS",
                    title: "Public access granted",
                    description:
                        `${binding.principal} has been granted ` +
                        `${binding.role} on ${binding.resourceName}.`,
                    severity,
                    riskScore:
                        severity === "CRITICAL" ? 95 :
                        severity === "HIGH" ? 85 : 65,
                    category: "PUBLIC_ACCESS",
                    rolePermissionCount,
                    recommendation:
                        "Review whether public access is required. " +
                        "Remove broad public access where it is not necessary."
                })
            );
        }

        // --------------------------------
        // Rule 2: Project-level Owner
        // --------------------------------

        if (
            isProjectResource(binding) &&
            binding.role === "roles/owner"
        ) {

            const isServiceAccount =
                binding.principalType === "serviceAccount";

            findings.push(
                createRiskFinding({
                    binding,
                    ruleId: isServiceAccount
                        ? "GCP_IAM_SERVICE_ACCOUNT_OWNER"
                        : "GCP_IAM_PROJECT_OWNER",
                    title: isServiceAccount
                        ? "Service account has project Owner access"
                        : "Project Owner role assigned",
                    description:
                        `${binding.principal} has the ` +
                        "roles/owner role at project level. " +
                        "This role grants broad administrative access.",
                    severity: "CRITICAL",
                    riskScore: 95,
                    category: "EXCESSIVE_PRIVILEGE",
                    rolePermissionCount,
                    recommendation:
                        "Review the business requirement and consider " +
                        "replacing Owner with narrowly scoped roles."
                })
            );
        }

        // --------------------------------
        // Rule 3: Project-level Editor
        // --------------------------------

        if (
            isProjectResource(binding) &&
            binding.role === "roles/editor"
        ) {

            const isServiceAccount =
                binding.principalType === "serviceAccount";

            findings.push(
                createRiskFinding({
                    binding,
                    ruleId: isServiceAccount
                        ? "GCP_IAM_SERVICE_ACCOUNT_EDITOR"
                        : "GCP_IAM_PROJECT_EDITOR",
                    title: isServiceAccount
                        ? "Service account has project Editor access"
                        : "Project Editor role assigned",
                    description:
                        `${binding.principal} has the ` +
                        "roles/editor role at project level. " +
                        "This role provides broad resource modification access.",
                    severity: "HIGH",
                    riskScore: 85,
                    category: "EXCESSIVE_PRIVILEGE",
                    rolePermissionCount,
                    recommendation:
                        "Review the permissions required by this principal. " +
                        "Prefer least-privilege roles instead of project-wide Editor."
                })
            );
        }

        // --------------------------------
        // Rule 4: Legacy bucket Owner
        // --------------------------------

        if (
            binding.assetType === "storage.googleapis.com/Bucket" &&
            binding.role === "roles/storage.legacyBucketOwner"
        ) {

            findings.push(
                createRiskFinding({
                    binding,
                    ruleId: "GCP_IAM_BUCKET_LEGACY_OWNER",
                    title: "Legacy bucket Owner access",
                    description:
                        `${binding.principal} has legacy bucket Owner ` +
                        `access on ${binding.resourceName}.`,
                    severity: "HIGH",
                    riskScore: 80,
                    category: "STORAGE_ACCESS",
                    rolePermissionCount,
                    recommendation:
                        "Review legacy bucket access and migrate to " +
                        "appropriately scoped modern IAM roles where possible."
                })
            );
        }

        // --------------------------------
        // Rule 5: Sensitive IAM permissions
        // --------------------------------

        // Owner, Editor, and legacy bucket Owner already have dedicated
        // findings above. Skip them here to avoid duplicate alerts.
        const hasDedicatedBroadRoleFinding =
            binding.role === "roles/owner" ||
            binding.role === "roles/editor" ||
            binding.role === "roles/storage.legacyBucketOwner";

        if (
            role?.status === "resolved" &&
            !hasDedicatedBroadRoleFinding &&
            !isExpectedGoogleManagedServiceAgent(binding)
        ) {
            const sensitivePermissionMatches =
                findSensitiveGcpPermissions(role.permissions ?? []);

            if (sensitivePermissionMatches.length > 0) {
                const highestRisk =
                    sensitivePermissionMatches.some(permission =>
                        permission.severity === "CRITICAL"
                    )
                        ? "CRITICAL"
                        : "HIGH";

                const matchedPermissions =
                    sensitivePermissionMatches.map(match => match.permission);

                findings.push(
                    createRiskFinding({
                        binding,
                        ruleId: "GCP_IAM_SENSITIVE_PERMISSION",
                        title: "Sensitive IAM permissions granted",
                        description:
                            `${binding.principal} has ${matchedPermissions.length} ` +
                            `sensitive permission(s) through ${binding.role}: ` +
                            matchedPermissions.join(", ") +
                            (binding.condition
                                ? ". This binding has an IAM condition; review its expression to determine when access applies."
                                : "."),
                        severity: highestRisk,
                        riskScore: highestRisk === "CRITICAL" ? 95 : 85,
                        category: "SENSITIVE_PERMISSION",
                        rolePermissionCount,
                        matchedPermissions,
                        recommendation:
                            "Verify that each permission is required. Prefer a narrower role, " +
                            "limit the resource scope, and review the principal's business purpose."
                    })
                );
            }
        }
    }

    return findings;
}

// ------------------------------------
// Expected Google-managed service agents
// ------------------------------------

function isExpectedGoogleManagedServiceAgent(
    binding: NormalizedGcpIamBinding
): boolean {
    const principal = binding.principal.toLowerCase();

    return (
        (
            binding.role === "roles/appengine.serviceAgent" &&
            principal.endsWith("@gcp-gae-service.iam.gserviceaccount.com")
        ) ||
        (
            binding.role === "roles/firebase.managementServiceAgent" &&
            (
                principal ===
                    "serviceaccount:firebase-service-account@firebase-sa-management.iam.gserviceaccount.com" ||
                principal.endsWith("@gcp-sa-firebase.iam.gserviceaccount.com")
            )
        )
    );
}

// ------------------------------------
// Sensitive GCP Permission Catalogue
// ------------------------------------

interface SensitiveGcpPermissionRule {
    permission: string;
    severity: GcpRiskSeverity;
}

const SENSITIVE_GCP_PERMISSION_RULES: SensitiveGcpPermissionRule[] = [
    {
        permission: "iam.serviceAccounts.actAs",
        severity: "HIGH"
    },
    {
        permission: "iam.serviceAccountKeys.create",
        severity: "CRITICAL"
    },
    {
        permission: "iam.serviceAccounts.getAccessToken",
        severity: "HIGH"
    },
    {
        permission: "resourcemanager.projects.setIamPolicy",
        severity: "CRITICAL"
    },
    {
        permission: "storage.buckets.setIamPolicy",
        severity: "HIGH"
    }
];

function findSensitiveGcpPermissions(
    rolePermissions: string[]
): SensitiveGcpPermissionRule[] {

    const permissionSet = new Set(rolePermissions);

    return SENSITIVE_GCP_PERMISSION_RULES.filter(rule =>
        permissionSet.has(rule.permission)
    );
}

// ------------------------------------
// Check Project Resource
// ------------------------------------

function isProjectResource(
    binding: NormalizedGcpIamBinding
): boolean {

    return (
        binding.assetType ===
            "cloudresourcemanager.googleapis.com/Project" ||
        binding.resourceName.includes(
            "//cloudresourcemanager.googleapis.com/projects/"
        )
    );
}

// ------------------------------------
// Create Risk Finding
// ------------------------------------

function createRiskFinding(input: {
    binding: NormalizedGcpIamBinding;
    ruleId: string;
    title: string;
    description: string;
    severity: GcpRiskSeverity;
    riskScore: number;
    category: string;
    rolePermissionCount?: number;
    matchedPermissions?: string[];
    recommendation: string;
}): GcpIamRiskFinding {

    const { binding } = input;

    const findingId = [
        input.ruleId,
        encodeURIComponent(binding.resourceName),
        encodeURIComponent(binding.principal),
        encodeURIComponent(binding.role)
    ].join("|");

    return {
        findingId,
        ruleId: input.ruleId,
        title: input.title,
        description: input.description,
        severity: input.severity,
        riskScore: input.riskScore,
        category: input.category,
        projectId: binding.projectId,
        principal: binding.principal,
        principalType: binding.principalType,
        role: binding.role,
        resourceName: binding.resourceName,
        assetType: binding.assetType,
        rolePermissionCount: input.rolePermissionCount,
        matchedPermissions: input.matchedPermissions,
        condition: binding.condition,
        recommendation: input.recommendation
    };
}

// ------------------------------------
// Generate Risk Summary
// ------------------------------------

function generateGcpIamRiskSummary(
    findings: GcpIamRiskFinding[]
): GcpIamRiskSummary {

    return {
        total: findings.length,

        critical: findings.filter(
            finding => finding.severity === "CRITICAL"
        ).length,

        high: findings.filter(
            finding => finding.severity === "HIGH"
        ).length,

        medium: findings.filter(
            finding => finding.severity === "MEDIUM"
        ).length,

        low: findings.filter(
            finding => finding.severity === "LOW"
        ).length
    };
}

// ------------------------------------
// GCP Project Number Lookup
// ------------------------------------

async function getProjectNumber(
    projectId: string
): Promise<string> {

    const url =
        `https://cloudresourcemanager.googleapis.com/v1/projects/${projectId}`;

    const project =
        await gcpApiGet<{ projectNumber: string }>(
            url,
            projectId
        );

    if (!project.projectNumber) {
        throw new Error(
            "Unable to retrieve GCP project number."
        );
    }

    return project.projectNumber;
}
