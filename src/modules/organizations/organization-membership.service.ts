

import { identityIqDatabase } from "../../config/cosmos.js";

interface OrganizationMembership {
    id: string;
    organizationId: string;
    keycloakUserId: string;
    email: string;
    role: string;
    status: "active" | "inactive";
    createdAt: string;
}

const membershipsContainer =
    identityIqDatabase.container("OrganizationMembers");

export async function getUserMemberships(
    keycloakUserId: string
): Promise<OrganizationMembership[]> {

    const { resources } =
        await membershipsContainer.items.query<OrganizationMembership>({
            query: `
                SELECT * FROM c
                WHERE c.keycloakUserId = @keycloakUserId
                AND c.status = @status
            `,
            parameters: [
                {
                    name: "@keycloakUserId",
                    value: keycloakUserId
                },
                {
                    name: "@status",
                    value: "active"
                }
            ]
        }).fetchAll();

    return resources;
}
