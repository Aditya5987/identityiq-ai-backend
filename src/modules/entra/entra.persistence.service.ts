
import { randomUUID } from "node:crypto";
import { identityIqDatabase } from "../../config/cosmos.js";
import type { DirectoryMember } from "./entra.membership.service.js";



interface EntraUser {
    id: string;
    displayName: string;
    userPrincipalName: string;
    mail?: string | null;
    accountEnabled?: boolean;
}

interface EntraGroup {
    id: string;
    displayName: string;
    description?: string;
    groupTypes: string[];
    securityEnabled: boolean;
    mailEnabled: boolean;
}

interface IdentityDocument {
    id: string;
    organizationId: string;
    type: "user" | "group" | "relationship";
    provider: "microsoft_entra";

    sourceObjectId?: string;
    displayName?: string;
    userPrincipalName?: string;
    mail?: string | null;
    accountEnabled?: boolean;

    description?: string;
    groupTypes?: string[];
    securityEnabled?: boolean;
    mailEnabled?: boolean;

    sourceId?: string;
    targetId?: string;
    relationshipType?: string;
    memberType?: string;

    collectedAt: string;
    lastSeenCollectionId: string;
    lastSeenAt: string;
    isActive: boolean;
    inactiveAt?: string;
}

function getMemberDocumentId(member: DirectoryMember): string {
    switch (member["@odata.type"]) {
        case "#microsoft.graph.user":
            return `entra-user-${member.id}`;

        case "#microsoft.graph.group":
            return `entra-group-${member.id}`;

        case "#microsoft.graph.servicePrincipal":
            return `entra-service-principal-${member.id}`;

        case "#microsoft.graph.device":
            return `entra-device-${member.id}`;

        default:
            return `entra-directory-object-${member.id}`;
    }
}

const identitiesContainer =
    identityIqDatabase.container("IdentitiesV2");


async function saveDocument(
    document: IdentityDocument
): Promise<void> {
    await identitiesContainer.items.upsert(document);
}

async function markStaleDocumentsInactive(
    organizationId: string,
    collectionId: string,
    inactiveAt: string
): Promise<number> {
    const { resources } = await identitiesContainer.items
        .query<IdentityDocument>(
            {
                query: `
                    SELECT * FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                    AND c.type IN ("user", "group", "relationship")
                    AND (
                        NOT IS_DEFINED(c.lastSeenCollectionId)
                        OR c.lastSeenCollectionId != @collectionId
                    )
                    AND c.isActive = true
                `,
                parameters: [
                    { name: "@organizationId", value: organizationId },
                    { name: "@provider", value: "microsoft_entra" },
                    { name: "@collectionId", value: collectionId }
                ]
            },
            { partitionKey: organizationId }
        )
        .fetchAll();

    let markedInactive = 0;

    for (const document of resources) {
        await identitiesContainer.items.upsert({
            ...document,
            isActive: false,
            inactiveAt
        });

        markedInactive++;
    }

    return markedInactive;
}

export async function persistEntraDiscovery(
    organizationId: string,
    users: EntraUser[],
    groups: EntraGroup[],
    memberships: {
        groupId: string;
        members: DirectoryMember[];
    }[]
) {
    // const organizationId = await getOrganizationId();

    const collectionId = randomUUID();
    const collectedAt = new Date().toISOString();

    let savedUsers = 0;
    let savedGroups = 0;
    let savedRelationships = 0;

    // Save discovered users
    for (const user of users) {
        await saveDocument({
            id: `entra-user-${user.id}`,
            organizationId,
            type: "user",
            provider: "microsoft_entra",
            sourceObjectId: user.id,
            displayName: user.displayName,
            userPrincipalName: user.userPrincipalName,
            mail: user.mail ?? null,
            accountEnabled: user.accountEnabled,
            collectedAt,
            lastSeenCollectionId: collectionId,
            lastSeenAt: collectedAt,
            isActive: true
        });

        savedUsers++;
    }

    // Save discovered groups
    for (const group of groups) {
        await saveDocument({
            id: `entra-group-${group.id}`,
            organizationId,
            type: "group",
            provider: "microsoft_entra",
            sourceObjectId: group.id,
            displayName: group.displayName,
            description: group.description,
            groupTypes: group.groupTypes,
            securityEnabled: group.securityEnabled,
            mailEnabled: group.mailEnabled,
            collectedAt,
            lastSeenCollectionId: collectionId,
            lastSeenAt: collectedAt,
            isActive: true
        });

        savedGroups++;
    }

    // Save group membership relationships
    for (const groupMembership of memberships) {
        for (const member of groupMembership.members) {
            await saveDocument({
                id: `entra-membership-${groupMembership.groupId}-${member.id}`,
                organizationId,
                type: "relationship",
                provider: "microsoft_entra",
                sourceId: getMemberDocumentId(member),
                targetId: `entra-group-${groupMembership.groupId}`,
                relationshipType: "MEMBER_OF",
                memberType: member["@odata.type"],
                collectedAt,
                lastSeenCollectionId: collectionId,
                lastSeenAt: collectedAt,
                isActive: true
            });

            savedRelationships++;
        }
    }

    // Reconcile only after the complete discovery has been persisted.
    const markedInactive = await markStaleDocumentsInactive(
        organizationId,
        collectionId,
        collectedAt
    );

    return {
        organizationId,
        collectionId,
        savedUsers,
        savedGroups,
        savedRelationships,
        markedInactive,
        collectedAt
    };
}

export async function getEntraUsers(
    organizationId: string
): Promise<IdentityDocument[]> {
    const { resources } = await identitiesContainer.items
        .query<IdentityDocument>(
            {
                query: `
                    SELECT * FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                    AND c.type = @type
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
                    },
                    {
                        name: "@type",
                        value: "user"
                    }
                ]
            },
            { partitionKey: organizationId }
        )
        .fetchAll();

    return resources;
}


export async function getEntraGroups(
    organizationId: string
): Promise<IdentityDocument[]> {
    const { resources } = await identitiesContainer.items
        .query<IdentityDocument>(
            {
                query: `
                    SELECT * FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                    AND c.type = @type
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
                    },
                    {
                        name: "@type",
                        value: "group"
                    }
                ]
            },
            { partitionKey: organizationId }
        )
        .fetchAll();

    return resources;
}

export async function isEntraGroupInOrganization(
    organizationId: string,
    groupId: string
): Promise<boolean> {
    const { resources } = await identitiesContainer.items
        .query<IdentityDocument>(
            {
                query: `
                    SELECT VALUE c.id FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                    AND c.type = @type
                    AND (
                        c.id = @groupId
                        OR c.sourceObjectId = @groupId
                    )
                    AND c.isActive = true
                `,
                parameters: [
                    { name: "@organizationId", value: organizationId },
                    { name: "@provider", value: "microsoft_entra" },
                    { name: "@type", value: "group" },
                    { name: "@groupId", value: groupId }
                ]
            },
            { partitionKey: organizationId }
        )
        .fetchAll();

    return resources.length > 0;
}


export async function getEntraGroupSourceObjectId(
    organizationId: string,
    groupId: string
): Promise<string | undefined> {
    const { resources } = await identitiesContainer.items
        .query<string>(
            {
                query: `
                    SELECT VALUE c.sourceObjectId FROM c
                    WHERE c.organizationId = @organizationId
                    AND c.provider = @provider
                    AND c.type = @type
                    AND c.id = @groupId
                    AND c.isActive = true
                `,
                parameters: [
                    { name: "@organizationId", value: organizationId },
                    { name: "@provider", value: "microsoft_entra" },
                    { name: "@type", value: "group" },
                    { name: "@groupId", value: groupId }
                ]
            },
            { partitionKey: organizationId }
        )
        .fetchAll();

    return resources[0];
}
