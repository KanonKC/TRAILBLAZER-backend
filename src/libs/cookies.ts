import { FastifyReply } from "fastify";
import config from "@/config";
import { TTL } from "./redis";

// Cookie lifetimes come from the same source as the token they carry (config.session for
// streamers, the TTL constants for admins), so the cookie can never outlive (or expire well
// before) that token.
const ADMIN_ACCESS_TOKEN_COOKIE_MAX_AGE_SECONDS = TTL.QUARTER_HOUR.expiration.value;
const ADMIN_REFRESH_TOKEN_COOKIE_MAX_AGE_SECONDS = TTL.ONE_WEEK.expiration.value;

const baseCookieOptions = {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    domain: config.rootDomain
};

export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}

export function setAuthCookies(res: FastifyReply, tokens: AuthTokens): void {
    res.setCookie("accessToken", tokens.accessToken, {
        ...baseCookieOptions,
        maxAge: config.session.accessTokenTtlMinutes * 60
    });

    res.setCookie("refreshToken", tokens.refreshToken, {
        ...baseCookieOptions,
        maxAge: config.session.refreshTokenTtlDays * 24 * 60 * 60
    });
}

export function clearAuthCookies(res: FastifyReply): void {
    res.clearCookie("accessToken", { path: "/" });
    res.clearCookie("refreshToken", { path: "/" });
}

const baseAdminCookieOptions = {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    domain: config.admin.cookieDomain
};

export function setAdminAuthCookies(res: FastifyReply, tokens: AuthTokens): void {
    res.setCookie("adminAccessToken", tokens.accessToken, {
        ...baseAdminCookieOptions,
        maxAge: ADMIN_ACCESS_TOKEN_COOKIE_MAX_AGE_SECONDS
    });

    res.setCookie("adminRefreshToken", tokens.refreshToken, {
        ...baseAdminCookieOptions,
        maxAge: ADMIN_REFRESH_TOKEN_COOKIE_MAX_AGE_SECONDS
    });
}

export function clearAdminAuthCookies(res: FastifyReply): void {
    res.clearCookie("adminAccessToken", { path: "/" });
    res.clearCookie("adminRefreshToken", { path: "/" });
}
