

import type { Request, Response, NextFunction } from "express";
import {
    createRemoteJWKSet,
    jwtVerify,
} from "jose";

const issuer = process.env.KEYCLOAK_ISSUER!;
const jwksUri = process.env.KEYCLOAK_JWKS_URI!;
const audience = process.env.KEYCLOAK_AUDIENCE!;

if (!issuer || !jwksUri || !audience) {
    throw new Error("Keycloak JWT environment variables are missing");
}

const JWKS = createRemoteJWKSet(new URL(jwksUri));

export async function authenticateToken(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader?.startsWith("Bearer ")) {
            res.status(401).json({
                success: false,
                message: "Authentication token is required",
            });
            return;
        }

        const token = authHeader.substring(7);

        const { payload } = await jwtVerify(token, JWKS, {
            issuer,
            audience,
            algorithms: ["RS256"],
        });

        // Verified identity claims for downstream route handlers.
        res.locals.auth = payload;

        next();
    } catch (error) {
        console.error("JWT verification failed:", error);

        res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token",
        });
    }
}
