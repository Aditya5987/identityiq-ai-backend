
const MAX_RETRIES = 5;
const BASE_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 30000;

function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function getRetryAfterMs(response: Response): number | undefined {
    const retryAfter = response.headers.get("Retry-After");

    if (!retryAfter) {
        return undefined;
    }

    const seconds = Number(retryAfter);

    if (Number.isFinite(seconds) && seconds >= 0) {
        return seconds * 1000;
    }

    const retryDate = Date.parse(retryAfter);

    if (!Number.isNaN(retryDate)) {
        return Math.max(0, retryDate - Date.now());
    }

    return undefined;
}

export async function graphGet<T>(
    url: string,
    accessToken: string
): Promise<T> {

    if (!accessToken?.trim()) {
        throw new Error("Microsoft Graph access token is required.");
    }

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        let response: Response;

        try {
            response = await fetch(url, {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: "application/json"
                }
            });

        } catch (error) {
            if (attempt === MAX_RETRIES) {
                throw error;
            }

            const backoff = Math.min(
                BASE_RETRY_DELAY_MS * 2 ** attempt,
                MAX_RETRY_DELAY_MS
            );

            await delay(backoff);
            continue;
        }

        if (response.ok) {
            return await response.json() as T;
        }

        const shouldRetry =
            response.status === 429 ||
            response.status === 503 ||
            response.status === 504;

        if (!shouldRetry || attempt === MAX_RETRIES) {
            const errorDetails = await response.text();

            throw new Error(
                `Microsoft Graph error (${response.status}): ${errorDetails}`
            );
        }

        const retryAfter = getRetryAfterMs(response);

        const backoff = Math.min(
            BASE_RETRY_DELAY_MS * 2 ** attempt,
            MAX_RETRY_DELAY_MS
        );

        const waitTime = retryAfter ?? backoff;

        console.warn(
            `Microsoft Graph returned HTTP ${response.status}. ` +
            `Retry ${attempt + 1}/${MAX_RETRIES} after ${waitTime} ms.`
        );

        await delay(waitTime);
    }

    throw new Error("Microsoft Graph request failed after retries.");
}
