

export interface GraphUser {
    id: string;
    displayName: string;
    email?: string;
    accountEnabled?: boolean;
    organizationId: string;
    provider: string;
}

export interface GraphGroup {
    id: string;
    displayName: string;
    description?: string;
    organizationId: string;
    provider: string;
}

export interface GraphMembership {
    id: string;
    userId: string;
    groupId: string;
    organizationId: string;
    provider: string;
}

export interface GraphSyncResult {
    usersCreated: number;
    groupsCreated: number;
    relationshipsCreated: number;
}
