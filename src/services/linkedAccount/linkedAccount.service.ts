import Configurations from "@/config/index";
import { BadRequestError, ForbiddenError, NotFoundError } from "@/errors";
import redis, { TTL } from "@/libs/redis";
import TLogger, { Layer } from "@/logging/logger";
import LinkedAccountRepository from "@/repositories/linkedAccount/linkedAccount.repository";
import { Google, Discord, Spotify, OAuth2RequestError, ArcticFetchError } from "arctic";
import axios from "axios";
import { Platform, SUPPORTED_PLATFORMS } from "./constant";

interface PlatformUserProfile {
    platform_user_id: string;
    platform_username: string;
    platform_avatar_url: string | null;
}

export default class LinkedAccountService {
    private readonly cfg: Configurations;
    private readonly linkedAccountRepository: LinkedAccountRepository;
    private readonly logger: TLogger;

    constructor(
        cfg: Configurations,
        linkedAccountRepository: LinkedAccountRepository
    ) {
        this.cfg = cfg;
        this.linkedAccountRepository = linkedAccountRepository;
        this.logger = new TLogger(Layer.SERVICE);
    }

    // Built on every use, because an admin can change the credentials while the app runs
    private get googleOAuth(): Google {
        const { clientId, clientSecret, redirectUrl } = this.cfg.youtube;
        return new Google(clientId, clientSecret, redirectUrl);
    }

    private get discordOAuth(): Discord {
        const { clientId, clientSecret, redirectUrl } = this.cfg.discord;
        return new Discord(clientId, clientSecret, redirectUrl);
    }

    private get spotifyOAuth(): Spotify {
        const { clientId, clientSecret, redirectUrl } = this.cfg.spotify;
        return new Spotify(clientId, clientSecret, redirectUrl);
    }

    async listByUserId(userId: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.linkedAccount.listByUserId", transactionId);
        logger.info({ message: "Listing linked accounts", data: { userId } });

        const accounts = await this.linkedAccountRepository.listByUserId(userId, transactionId);

        return accounts.map((account) => ({
            id: account.id,
            platform: account.platform,
            platform_user_id: account.platform_user_id,
            platform_username: account.platform_username,
            platform_avatar_url: account.platform_avatar_url,
            created_at: account.created_at,
        }));
    }

    async bindAccount(userId: string, platform: string, code: string, codeVerifier?: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.linkedAccount.bindAccount", transactionId);
        logger.info({ message: "Binding account", data: { userId, platform } });

        this.validatePlatform(platform);

        const existing = await this.linkedAccountRepository.getByUserIdAndPlatform(userId, platform, transactionId);
        if (existing) {
            logger.warn({ message: "Account already bound", data: { userId, platform } });
            throw new BadRequestError(`Account already bound to ${platform}`);
        }

        const { accessToken, refreshToken, expiresAt } = await this.exchangeCode(platform as Platform, code, codeVerifier, transactionId);
        logger.info({ message: "OAuth code exchanged successfully" });

        const redisKey = `linked_account:access_token:${platform}:${userId}`;
        await redis.set(redisKey, accessToken, TTL.ONE_HOUR);

        const profile = await this.fetchPlatformProfile(platform as Platform, accessToken, transactionId);
        logger.info({ message: "Fetched platform profile", data: { platformUserId: profile.platform_user_id, platformUsername: profile.platform_username } });

        const linkedAccount = await this.linkedAccountRepository.create({
            user_id: userId,
            platform,
            platform_user_id: profile.platform_user_id,
            platform_username: profile.platform_username,
            platform_avatar_url: profile.platform_avatar_url,
            refresh_token: refreshToken,
            token_expires_at: expiresAt,
        }, transactionId);

        logger.info({ message: "Account bound successfully", data: { userId, platform, platformUserId: profile.platform_user_id } });

        return {
            id: linkedAccount.id,
            platform: linkedAccount.platform,
            platform_user_id: linkedAccount.platform_user_id,
            platform_username: linkedAccount.platform_username,
            platform_avatar_url: linkedAccount.platform_avatar_url,
            created_at: linkedAccount.created_at,
        };
    }

    async unbindAccount(userId: string, platform: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.linkedAccount.unbindAccount", transactionId);
        logger.info({ message: "Unbinding account", data: { userId, platform } });

        this.validatePlatform(platform);

        if (platform === "twitch") {
            throw new ForbiddenError("Cannot unbind Twitch account");
        }

        const existing = await this.linkedAccountRepository.getByUserIdAndPlatform(userId, platform, transactionId);
        if (!existing) {
            throw new NotFoundError(`No linked account found for ${platform}`);
        }

        await this.linkedAccountRepository.delete(userId, platform, transactionId);

        const redisKey = `linked_account:access_token:${platform}:${userId}`;
        await redis.del(redisKey);

        logger.info({ message: "Account unbound successfully", data: { userId, platform } });
    }

    async getAccessToken(userId: string, platform: string, transactionId?: string): Promise<string> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.linkedAccount.getAccessToken", transactionId);

        const redisKey = `linked_account:access_token:${platform}:${userId}`;
        const cachedToken = await redis.get(redisKey);
        if (cachedToken) {
            return cachedToken;
        }

        const account = await this.linkedAccountRepository.getByUserIdAndPlatform(userId, platform, transactionId);
        if (!account || !account.refresh_token) {
            throw new NotFoundError(`No linked account found for ${platform}`);
        }

        const { accessToken, refreshToken, expiresAt } = await this.refreshAccessToken(platform as Platform, account.refresh_token, transactionId);

        await redis.set(redisKey, accessToken, TTL.ONE_HOUR);

        // Update tokens in DB if changed
        if (expiresAt || refreshToken) {
            logger.info({ message: "Refreshed access token", data: { userId, platform } });
            await this.linkedAccountRepository.update(account.id, {
                token_expires_at: expiresAt,
                refresh_token: refreshToken || account.refresh_token
            }, transactionId);
        }

        return accessToken;
    }

    async refreshExpiringTokens(transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.linkedAccount.refreshExpiringTokens", transactionId);
        logger.info({ message: "Starting bulk refresh of expiring tokens" });

        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const accounts = await this.linkedAccountRepository.listExpiring(tomorrow, transactionId);

        logger.info({ message: `Found ${accounts.length} accounts with expiring tokens` });

        for (const account of accounts) {
            try {
                logger.info({ message: "Refreshing token for account", data: { id: account.id, platform: account.platform } });

                const { accessToken, refreshToken, expiresAt } = await this.refreshAccessToken(account.platform as Platform, account.refresh_token!, transactionId);

                await this.linkedAccountRepository.update(account.id, {
                    token_expires_at: expiresAt,
                    refresh_token: refreshToken || account.refresh_token
                }, transactionId);

                // Update Redis cache
                const redisKey = `linked_account:access_token:${account.platform}:${account.user_id}`;
                await redis.set(redisKey, accessToken, TTL.ONE_HOUR);

                logger.info({ message: "Successfully refreshed token", data: { accountId: account.id, platform: account.platform } });
            } catch (error) {
                logger.error({
                    message: "Failed to refresh token",
                    data: { accountId: account.id, platform: account.platform },
                    error: error as Error
                });
            }
        }

        logger.info({ message: "Bulk refresh completed" });
    }

    private validatePlatform(platform: string): void {
        if (!SUPPORTED_PLATFORMS.includes(platform as Platform)) {
            throw new BadRequestError(`Unsupported platform: ${platform}. Supported: ${SUPPORTED_PLATFORMS.join(", ")}`);
        }
    }

    private async exchangeCode(platform: Platform, code: string, codeVerifier?: string, transactionId?: string): Promise<{ accessToken: string; refreshToken: string | null; expiresAt: Date | null }> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.linkedAccount.exchangeCode", transactionId);

        try {
            if (platform === "youtube") {
                const tokens = await this.googleOAuth.validateAuthorizationCode(code, codeVerifier || "");
                return {
                    accessToken: tokens.accessToken(),
                    refreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
                    expiresAt: tokens.accessTokenExpiresAt(),
                };
            }

            if (platform === "discord") {
                const tokens = await this.discordOAuth.validateAuthorizationCode(code, null);
                return {
                    accessToken: tokens.accessToken(),
                    refreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
                    expiresAt: tokens.accessTokenExpiresAt(),
                };
            }

            if (platform === "spotify") {
                const tokens = await this.spotifyOAuth.validateAuthorizationCode(code, null);
                return {
                    accessToken: tokens.accessToken(),
                    refreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
                    expiresAt: tokens.accessTokenExpiresAt(),
                };
            }

            throw new BadRequestError(`Unsupported platform: ${platform}`);
        } catch (error) {
            if (error instanceof OAuth2RequestError) {
                logger.warn({ message: "OAuth2 request error", data: { code: error.code }, error: error as Error });
                throw new BadRequestError("Invalid OAuth code, credentials, or redirect URI");
            }
            if (error instanceof ArcticFetchError) {
                logger.warn({ message: "Arctic fetch error", error: error as Error });
                throw new BadRequestError("Failed to communicate with OAuth provider");
            }
            if (error instanceof BadRequestError) throw error;
            logger.warn({ message: "Failed to exchange OAuth code", error: error as Error });
            throw new BadRequestError("Failed to exchange OAuth code. The code may be expired or invalid.");
        }
    }

    private async refreshAccessToken(platform: Platform, refreshToken: string, transactionId?: string): Promise<{ accessToken: string; refreshToken: string | null; expiresAt: Date | null }> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.linkedAccount.refreshAccessToken", transactionId);

        try {
            if (platform === "youtube") {
                const tokens = await this.googleOAuth.refreshAccessToken(refreshToken);
                return {
                    accessToken: tokens.accessToken(),
                    refreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
                    expiresAt: tokens.accessTokenExpiresAt(),
                };
            }

            if (platform === "discord") {
                const tokens = await this.discordOAuth.refreshAccessToken(refreshToken);
                return {
                    accessToken: tokens.accessToken(),
                    refreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
                    expiresAt: tokens.accessTokenExpiresAt(),
                };
            }

            if (platform === "spotify") {
                const tokens = await this.spotifyOAuth.refreshAccessToken(refreshToken);
                return {
                    accessToken: tokens.accessToken(),
                    refreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
                    expiresAt: tokens.accessTokenExpiresAt(),
                };
            }

            throw new BadRequestError(`Unsupported platform: ${platform}`);
        } catch (error) {
            if (error instanceof BadRequestError) throw error;
            logger.warn({ message: "Failed to refresh access token", error: error as Error });
            throw new BadRequestError("Failed to refresh access token");
        }
    }

    private async fetchPlatformProfile(platform: Platform, accessToken: string, transactionId?: string): Promise<PlatformUserProfile> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.linkedAccount.fetchPlatformProfile", transactionId);

        if (platform === "youtube") {
            return await this.fetchYouTubeProfile(accessToken);
        }

        if (platform === "discord") {
            return await this.fetchDiscordProfile(accessToken);
        }

        if (platform === "spotify") {
            return await this.fetchSpotifyProfile(accessToken);
        }

        throw new BadRequestError(`Unsupported platform: ${platform}`);
    }

    private async fetchYouTubeProfile(accessToken: string): Promise<PlatformUserProfile> {
        try {
            const response = await axios.get("https://www.googleapis.com/youtube/v3/channels", {
                params: { part: "snippet", mine: true },
                headers: { Authorization: `Bearer ${accessToken}` },
            });

            const channel = response.data.items?.[0];
            if (!channel) {
                throw new BadRequestError("No YouTube channel found for this account");
            }

            return {
                platform_user_id: channel.id,
                platform_username: channel.snippet.title,
                platform_avatar_url: channel.snippet.thumbnails?.default?.url || null,
            };
        } catch (error: any) {
            this.logger.warn({
                message: "Failed to fetch YouTube profile",
                data: error.response?.data,
                error: error as Error
            });
            throw new BadRequestError("Failed to fetch user profile from YouTube");
        }
    }

    private async fetchDiscordProfile(accessToken: string): Promise<PlatformUserProfile> {
        try {
            const response = await axios.get("https://discord.com/api/v10/users/@me", {
                headers: { Authorization: `Bearer ${accessToken}` },
            });

            const user = response.data;
            const avatarUrl = user.avatar
                ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png`
                : null;

            return {
                platform_user_id: user.id,
                platform_username: user.global_name || user.username,
                platform_avatar_url: avatarUrl,
            };
        } catch (error: any) {
            this.logger.warn({
                message: "Failed to fetch Discord profile",
                data: error.response?.data,
                error: error as Error
            });
            throw new BadRequestError("Failed to fetch user profile from Discord");
        }
    }

    private async fetchSpotifyProfile(accessToken: string): Promise<PlatformUserProfile> {
        try {
            const response = await axios.get("https://api.spotify.com/v1/me", {
                headers: { Authorization: `Bearer ${accessToken}` },
            });

            const user = response.data;
            const avatarUrl = user.images?.[0]?.url || null;

            return {
                platform_user_id: user.id,
                platform_username: user.display_name || user.id,
                platform_avatar_url: avatarUrl,
            };
        } catch (error: any) {
            this.logger.warn({
                message: "Failed to fetch Spotify profile",
                data: error.response?.data,
                error: error as Error
            });
            throw new BadRequestError("Failed to fetch user profile from Spotify");
        }
    }
}
