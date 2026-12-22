import config from "@/config";
import Configurations from "@/config/index";
import redis, { TTL } from "@/libs/redis";
import { twitchAppAPI } from "@/libs/twurple";
import AuthRepository from "@/repositories/auth/auth.repository";
import { CreateUserRequest } from "@/repositories/user/request";
import UserRepository from "@/repositories/user/user.repository";
import { exchangeCode, getTokenInfo } from "@twurple/auth";
import { User } from "generated/prisma/client";
import TLogger, { Layer } from "@/logging/logger";
import { GetTierOptions, LoginRequest } from "./request";
import { generateRefreshToken, signAccessToken } from "@/libs/jwt";
import { BadGatewayError, ForbiddenError, NotFoundError, TError, UnauthorizedError } from "@/errors";
import AuthService from "../auth/auth.service";
import WidgetService from "../widget/widget.service";
import ReferralService from "../referral/referral.service";
import { UserTier } from "./constant";
import { generateTierExpireDate } from "@/utils/time";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/client";
import { convertPrismaError } from "@/utils/error";
import { ListUserShowcaseResponse } from "./response";
import { CacheKey } from "../cacheKey";
import { prisma } from "@/libs/prisma";

// Bump this (and the matching CONSENT_VERSION in TRAILBLAZER-frontend's
// lib/twitch-login.ts) whenever the consent terms change — it invalidates
// every existing acceptance cookie/record so users are asked to accept again.
const CONSENT_VERSION = "2026-09-14";

export default class UserService {
    private readonly cfg: Configurations
    private readonly userRepository: UserRepository
    private readonly authRepository: AuthRepository
    private readonly logger: TLogger
    private readonly authService: AuthService
    private widgetService?: WidgetService;
    private referralService?: ReferralService;

    constructor(cfg: Configurations, userRepository: UserRepository, authRepository: AuthRepository, authService: AuthService) {
        this.cfg = cfg
        this.userRepository = userRepository
        this.authRepository = authRepository
        this.logger = new TLogger(Layer.SERVICE)
        this.authService = authService
    }

    public setWidgetService(widgetService: WidgetService) {
        this.widgetService = widgetService;
    }

    public setReferralService(referralService: ReferralService) {
        this.referralService = referralService;
    }

    /**
     * Wrap a Twitch HTTP call with timing + structured logging, and translate
     * low-level network failures (e.g. node-fetch "Premature close") into a 502
     * so callers don't treat them as a client error and retry with the same
     * single-use authorize code (which then yields "400 Invalid Authorize Code").
     */
    private async callTwitch<T>(step: string, fn: () => Promise<T>): Promise<T> {
        const start = Date.now()
        try {
            const result = await fn()
            this.logger.debug({ message: "Twitch call ok", data: { step, ms: Date.now() - start } })
            return result
        } catch (err) {
            const e = err as Error & { code?: string; cause?: unknown }
            this.logger.error({
                message: "Twitch call failed",
                data: { step, ms: Date.now() - start, name: e.name, code: e.code, cause: String(e.cause), nodeVersion: process.version },
                error: e
            })
            if (this.isNetworkError(e)) {
                throw new BadGatewayError(`Twitch upstream failed at ${step}`)
            }
            throw err
        }
    }

    private isNetworkError(err: Error & { code?: string; cause?: unknown }): boolean {
        const haystack = `${err.name} ${err.message} ${err.code ?? ""} ${String(err.cause ?? "")}`.toLowerCase()
        return haystack.includes("premature close")
            || haystack.includes("err_stream_premature_close")
            || haystack.includes("fetcherror")
            || haystack.includes("fetch failed")
            || haystack.includes("econnreset")
            || haystack.includes("socket hang up")
            || haystack.includes("etimedout")
    }

    async login(request: LoginRequest, transactionId?: string): Promise<{ accessToken: string, refreshToken: string, user: User }> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.login", transactionId)
        const token = await this.callTwitch("exchangeCode", () => exchangeCode(
            this.cfg.twitch.clientId,
            this.cfg.twitch.clientSecret,
            request.code,
            this.cfg.twitch.redirectUrl
        ))
        logger.debug({ message: "Received twitch token" });

        const tokenInfo = await this.callTwitch("getTokenInfo", () => getTokenInfo(token.accessToken, this.cfg.twitch.clientId))

        if (!tokenInfo.userId) {
            throw new UnauthorizedError("Invalid token info")
        }

        const twitchUser = await this.callTwitch("users.getUserById", () => twitchAppAPI.users.getUserById(tokenInfo.userId!))
        if (!twitchUser) {
            throw new UnauthorizedError("Invalid Twitch user")
        }

        const cr: CreateUserRequest = {
            twitch_id: twitchUser.id,
            username: twitchUser.name,
            display_name: twitchUser.displayName,
            avatar_url: twitchUser.profilePictureUrl
        }
        logger.debug({ message: "Creating user request", data: cr });
        
        const existingUser = await this.userRepository.getByTwitchId(twitchUser.id, transactionId);
        const isNewUser = !existingUser;
        
        const user = await this.userRepository.upsert(cr, transactionId)
        logger.info({ message: "User logged in/created", data: { userId: user.id, username: user.username, isNewUser } });

        if (user.consent_version !== CONSENT_VERSION) {
            await this.userRepository.update(user.id, { consent_accepted_at: new Date(), consent_version: CONSENT_VERSION }, undefined, transactionId);
            user.consent_accepted_at = new Date();
            user.consent_version = CONSENT_VERSION;
        }

        if (isNewUser && request.ref && this.referralService) {
            await this.referralService.handleReferralRegistration(request.ref, user.id, transactionId);
            // Refresh user object to get updated quotas from referral
            const updatedUser = await this.userRepository.get(user.id, transactionId);
            if (updatedUser) {
                Object.assign(user, updatedUser);
            }
        }
        await this.authRepository.updateTwitchToken(user.id, {
            twitch_refresh_token: token.refreshToken,
            twitch_token_expires_at: token.expiresIn ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null,
        }, transactionId)

        // Create access token
        const accessToken = signAccessToken({
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            avatarUrl: user.avatar_url,
            twitchId: user.twitch_id,
            tier: user.tier,
            extraWidgetQuota: user.extra_widget_quota
        });
        const refreshToken = generateRefreshToken();

        const cacheKey = CacheKey.generateTwitchAccessTokenKey(user.twitch_id)

        await this.storeRefreshToken(refreshToken, user.id);
        await redis.set(cacheKey, token.accessToken, TTL.ONE_WEEK)

        return { accessToken, refreshToken, user };
    }

    async getByTwitchId(twitchId: string, transactionId?: string): Promise<User> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.getByTwitchId", transactionId);
        const cacheKey = `user:twitch_id:${twitchId}`;
        const cachedUser = await redis.get(cacheKey);
        if (cachedUser) {
            return JSON.parse(cachedUser);
        }
        const user = await this.userRepository.getByTwitchId(twitchId, transactionId);
        if (!user) {
            throw new NotFoundError("User not found");
        }
        await redis.set(cacheKey, JSON.stringify(user), TTL.ONE_DAY);
        return user;
    }

    private async storeRefreshToken(refreshToken: string, userId: string): Promise<void> {
        await redis.set(`refresh_token:${refreshToken}`, userId, {
            expiration: { type: "EX", value: config.session.refreshTokenTtlDays * 24 * 60 * 60 },
        });
    }

    async refreshToken(refreshToken: string, transactionId?: string): Promise<{ accessToken: string, refreshToken: string }> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.refreshToken", transactionId);
        const userId = await redis.get(`refresh_token:${refreshToken}`);

        if (!userId) {
            throw new UnauthorizedError("Invalid refresh token");
        }

        const user = await this.userRepository.get(userId, transactionId);
        if (!user) {
            throw new NotFoundError("User not found");
        }

        const newAccessToken = signAccessToken({
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            avatarUrl: user.avatar_url,
            twitchId: user.twitch_id,
            tier: user.tier,
            extraWidgetQuota: user.extra_widget_quota
        });
        const newRefreshToken = generateRefreshToken();

        await redis.del(`refresh_token:${refreshToken}`);
        await this.storeRefreshToken(newRefreshToken, user.id);

        return { accessToken: newAccessToken, refreshToken: newRefreshToken };
    }

    async get(userId: string, transactionId?: string): Promise<User> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.get", transactionId);
        const cacheKey = `user:id:${userId}`;
        const cachedUser = await redis.get(cacheKey);
        if (cachedUser) {
            return JSON.parse(cachedUser);
        }
        const user = await this.userRepository.get(userId, transactionId);
        if (!user) {
            throw new NotFoundError("User not found");
        }
        await redis.set(cacheKey, JSON.stringify(user), TTL.ONE_DAY);
        return user;
    }

    async update(id: string, request: Partial<User>, tx?: any, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.update", transactionId);
        try {
            const updateWithWhitelistRevocation = async (databaseClient: Pick<typeof prisma, "widget" | "user">) => {
                const updatedUser = await this.userRepository.update(id, request, databaseClient, transactionId);
                const affectedWidgets = await databaseClient.widget.findMany({ where: { owner_id: id, enabled: true, widget_type: { availability: "whitelist_only" } }, select: { id: true } });
                await databaseClient.widget.updateMany({ where: { id: { in: affectedWidgets.map(widget => widget.id) } }, data: { enabled: false } });
                return { updatedUser, affectedWidgets };
            };
            const result = request.is_whitelisted === false
                ? tx ? await updateWithWhitelistRevocation(tx) : await prisma.$transaction(updateWithWhitelistRevocation)
                : { updatedUser: await this.userRepository.update(id, request, tx, transactionId), affectedWidgets: [] };
            const user = result.updatedUser;
            if (request.is_whitelisted === false) {
                await Promise.all(result.affectedWidgets.map(widget => redis.del(`widget:${widget.id}`)));
                await redis.del(`widget:total:owner:${id}`);
            }
            await redis.del(`user:id:${id}`)
            await redis.del(`user:tier:${id}`)
            await redis.del(`user:twitch_id:${user.twitch_id}`)
            if (request.is_showcase !== undefined && request.is_showcase !== null) {
                await redis.del(`user:showcase`)
            }
            return user
        } catch (error) {
            if (error instanceof PrismaClientKnownRequestError) {
                throw convertPrismaError(error)
            }
            throw error
        }
    }

    async getTier(userId: string, options?: GetTierOptions, transactionId?: string): Promise<number> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.getTier", transactionId);
        const cacheKey = `user:tier:${userId}`;
        const cachedTier = await redis.get(cacheKey);
        const forceTwitch = options?.forceTwitch ?? false

        // Get tier from cache
        if (cachedTier && !forceTwitch) {
            return parseInt(cachedTier);
        }

        // Get tier from repository
        const user = await this.get(userId, transactionId);
        let tier = 0
        if (user.tier_expire_at && !forceTwitch) {
            tier = user.tier
        } else {
            tier = await this.getTierFromTwitch(user.twitch_id, transactionId)
            const tierExpireDate = generateTierExpireDate()
            if (tier === 0) {
                await this.update(user.id, {
                    tier: tier,
                    tier_expire_at: null,
                }, undefined, transactionId)
            } else if (!user.tier_expire_at || user.tier_expire_at < tierExpireDate) {
                await this.update(user.id, {
                    tier: tier,
                    tier_expire_at: tierExpireDate,
                }, undefined, transactionId)
            } else {
                await this.update(user.id, {
                    tier: tier,
                }, undefined, transactionId)
            }
        }

        await redis.set(cacheKey, tier, TTL.ONE_DAY);
        return tier;
    }

    async getTierFromTwitch(twitchId: string, transactionId?: string): Promise<number> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.getTierFromTwitch", transactionId);
        try {
            const twitchUserAPI = await this.authService.createTwitchUserAPI(twitchId, transactionId)
            const subscription = await twitchUserAPI.subscriptions.checkUserSubscription(twitchId, this.cfg.twitch.paymentChannelId)
            if (!subscription) return 0
            const tier = parseInt(subscription.tier) / 1000
            return tier
        } catch (err) {
            if (String(err).includes("user:read:subscriptions")) {
                throw new ForbiddenError("This token does not have any of the requested scopes (user:read:subscriptions)")
            }
            throw err
        }
    }

    async hasTwitchGqlToken(userId: string, transactionId?: string): Promise<boolean> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.hasTwitchGqlToken", transactionId);
        const auth = await this.authRepository.getByUserId(userId, transactionId);
        return !!auth?.twitch_gql_token;
    }

    createAccessToken(user: User, transactionId?: string): string {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.createAccessToken", transactionId);
        const accessToken = signAccessToken({
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            avatarUrl: user.avatar_url,
            twitchId: user.twitch_id,
            tier: user.tier,
            extraWidgetQuota: user.extra_widget_quota
        });
        return accessToken;
    }

    async adjustTierAndWidgets(userId: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.adjustTierAndWidgets", transactionId);
        if (!this.widgetService) {
            logger.error({ message: "WidgetService is not initialized" });
            throw new Error("WidgetService is not initialized");
        }
        try {
            const user = await this.get(userId, transactionId)
            const tier = await this.getTierFromTwitch(user.twitch_id, transactionId)
            
            // Update tier first so getQuota uses the new tier
            const tierExpireDate = generateTierExpireDate()
            await this.update(userId, {
                tier: tier,
                tier_expire_at: tier === 0 ? null : tierExpireDate
            }, undefined, transactionId)

            const quotaInfo = await this.widgetService.getQuota(userId, transactionId)
            logger.info({ message: "Adjusting tier and widgets", data: { userId, tier, quotaInfo } });
            
            if (quotaInfo.used_quota > quotaInfo.total_quota) {
                logger.info({ message: "Quota exceeded after tier adjustment, disabling all widgets", data: { userId, quotaInfo } });
                await this.widgetService.disableAll(userId, transactionId)
            }
        } catch (err) {
            if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
                logger.error({ message: "Error on adjustTierAndWidgets, disableing all widgets and set tier to 0", data: { userId }, error: err as Error });
                await this.widgetService.disableAll(userId, transactionId)
                await this.update(userId, {
                    tier: 0,
                    tier_expire_at: null
                }, undefined, transactionId)
            } else {
                throw err
            }
        }
    }

    async bulkAdjustTierAndWidgets(transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.bulkAdjustTierAndWidgets", transactionId);
        // TODO: For very large user bases, consider implementing a queue-based system 
        // or more optimized batching to prevent long-running process issues.
        if (!this.widgetService) {
            logger.error({ message: "WidgetService is not initialized" });
            throw new Error("WidgetService is not initialized");
        }

        const limit = 10;

        try {
            logger.info({ message: "Starting bulk user tier adjustment" });

            const processedIds: string[] = [];
            while (true) {
                // Since adjusting the tier removes the user from the "expired" list,
                // we continually query page 1 until no more expired users remain.
                // We exclude processedIds to avoid infinite loops if some persistent failures occur.
                const users = await this.userRepository.listExpired({ page: 1, limit }, processedIds, transactionId);

                if (users.length === 0) {
                    break;
                }
                await Promise.all(users.map(async (u) => {
                    try {

                        await this.adjustTierAndWidgets(u.id, transactionId);
                    } catch (err) {
                        this.logger.error({
                            message: "Failed to adjust tier for user during bulk adjustment",
                            data: { userId: u.id },
                            error: err as Error
                        });
                        processedIds.push(u.id);
                    }
                }))
            }
            logger.info({ message: "Completed bulk adjustment" });
        } catch (error) {
            logger.error({ message: "Failed during bulk adjustment", error: error as Error });
            throw error;
        }
    }

    async getMaxStorageMB(userId: string, transactionId?: string) {
        const user = await this.get(userId, transactionId)
        let maxStorageMb = user.max_storage_mb
        if (user.tier >= UserTier.PRO_TIER) {
            maxStorageMb += 45
        }
        return maxStorageMb
    }

    async listShowcase(transactionId?: string): Promise<ListUserShowcaseResponse> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.user.listShowcase", transactionId);
        const cacheKey = `user:showcase`
        const cachedShowcase = await redis.get(cacheKey)
        if (cachedShowcase) {
            return JSON.parse(cachedShowcase)
        }
        const showcase = await this.userRepository.listShowcase(transactionId)
        await redis.set(cacheKey, JSON.stringify(showcase), TTL.ONE_DAY)
        return { data: showcase as ListUserShowcaseResponse['data'] }
    }
}
