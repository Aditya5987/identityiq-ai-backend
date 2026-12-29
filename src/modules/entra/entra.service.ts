
import { graphGet } from "../../config/graph-client.js";

export interface EntraUser {
    id: string;
    displayName: string;
    userPrincipalName: string;
    mail?: string | null;
    accountEnabled?: boolean;
}

interface GraphUsersResponse {
    value: EntraUser[];
    "@odata.nextLink"?: string;
}

export async function discoverEntraUsers(
    accessToken: string
): Promise<EntraUser[]> {

    const users: EntraUser[] = [];

    let nextUrl: string | undefined =
        "https://graph.microsoft.com/v1.0/users?$select=id,displayName,userPrincipalName,mail,accountEnabled&$top=100";

    while (nextUrl) {
        const data: GraphUsersResponse =
            await graphGet<GraphUsersResponse>(
                nextUrl,
                accessToken
            );

        users.push(...data.value);
        nextUrl = data["@odata.nextLink"];
    }

    return users;
}
