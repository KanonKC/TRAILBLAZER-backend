import crypto from "crypto";
import jwt from "jsonwebtoken";
import config from "@/config";

export interface AccessToken {
    id: string;
    twitchId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    tier: number;
    extraWidgetQuota: number;
}

const ADMIN_ACCESS_TOKEN_EXPIRY = "15m";

export function signAccessToken(payload: AccessToken): string {
    return jwt.sign(payload, config.jwtSecret, { expiresIn: config.session.accessTokenTtlMinutes * 60 });
}

export function generateRefreshToken(): string {
    return crypto.randomBytes(40).toString("hex");
}

export function verifyToken(token: string): AccessToken {
    return jwt.verify(token, config.jwtSecret) as AccessToken;
}

export interface AdminAccessToken {
    id: string;
    email: string;
    name: string;
    avatarUrl: string | null;
    role: string;
}

export function signAdminAccessToken(payload: AdminAccessToken): string {
    return jwt.sign(payload, config.admin.jwtSecret, { expiresIn: ADMIN_ACCESS_TOKEN_EXPIRY });
}

export function verifyAdminToken(token: string): AdminAccessToken {
    return jwt.verify(token, config.admin.jwtSecret) as AdminAccessToken;
}
