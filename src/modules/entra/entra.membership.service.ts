
import { graphGet } from "../../config/graph-client.js";

export interface DirectoryMember {
    id: string;
    displayName?: string;
    userPrincipalName?: string;
    "@odata.type": string;
}

interface GraphMembersResponse {
    value: DirectoryMember[];
    "@odata.nextLink"?: string;
}

export async function discoverGroupMembers(
    groupId: string,
    accessToken: string
): Promise<DirectoryMember[]> {

    const members: DirectoryMember[] = [];

    let nextUrl: string | undefined =
        `https://graph.microsoft.com/v1.0/groups/${encodeURIComponent(groupId)}/members?$select=id,displayName`;

    while (nextUrl) {
        const data: GraphMembersResponse =
            await graphGet<GraphMembersResponse>(
                nextUrl,
                accessToken
            );

        members.push(...data.value);
        nextUrl = data["@odata.nextLink"];
    }

    return members;
}
