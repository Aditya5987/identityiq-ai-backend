
import { graphGet } from "../../config/graph-client.js";

interface EntraGroup {
    id: string;
    displayName: string;
    description?: string;
    groupTypes: string[];
    securityEnabled: boolean;
    mailEnabled: boolean;
}

interface GraphGroupsResponse {
    value: EntraGroup[];
    "@odata.nextLink"?: string;
}

export async function discoverEntraGroups(
    accessToken: string
): Promise<EntraGroup[]> {

    const groups: EntraGroup[] = [];

    let nextUrl: string | undefined =
        "https://graph.microsoft.com/v1.0/groups?$select=id,displayName,description,groupTypes,securityEnabled,mailEnabled&$top=50";

    while (nextUrl) {
        const data: GraphGroupsResponse =
            await graphGet<GraphGroupsResponse>(
                nextUrl,
                accessToken
            );

        groups.push(...data.value);
        nextUrl = data["@odata.nextLink"];
    }

    return groups;
}
