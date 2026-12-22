

import { GoogleAuth } from "google-auth-library";

const googleAuth = new GoogleAuth({
    scopes: [
        "https://www.googleapis.com/auth/cloud-platform.read-only"
    ]
});

export async function getGcpAccessToken(): Promise<string> {
    const client = await googleAuth.getClient();

    const accessTokenResponse = await client.getAccessToken();

    const accessToken = accessTokenResponse.token;

    if (!accessToken) {
        throw new Error("Unable to obtain GCP access token.");
    }

    return accessToken;
}
