import ClipShoutoutRepository from "@/repositories/clipShoutout/clipShoutout.repository";
import EventSubReconcilerService from "@/services/twitch/eventSubReconciler/eventSubReconciler.service";
import { ClipShoutoutCreateRequest, ClipShoutoutUpdateRequest } from "./request";
import UserRepository from "@/repositories/user/user.repository";
import { randomBytes } from "crypto";
import { twitchAppAPI } from "@/libs/twurple";
import { TwitchChannelChatNotificationEventRequest } from "@/events/twitch/channelChatNotification/request";
import { HelixClip, HelixPaginatedClipFilter, HelixPaginatedResult } from "@twurple/api";
import { mapMessageVariables } from "@/utils/message";
import redis, { publisher, TTL } from "@/libs/redis";
import { ClipShoutout } from "generated/prisma/client";
import AuthService from "../../auth/auth.service";
import TwitchGql from "@/providers/twitchGql";
import TLogger, { Layer } from "@/logging/logger";
import { NotFoundError, ForbiddenError } from "@/errors";
import { ClipShoutoutWidget } from "@/repositories/clipShoutout/response";
import Configurations from "@/config/index";
import WidgetService from "../widget.service";
import OverlayQueueService from "@/services/overlayQueue/overlayQueue.service";
import { OverlayEffect, OverlayJob } from "@/services/overlayQueue/overlayQueue.types";
import appConfig from "@/config";
import { WidgetTypeSlug } from "@/services/constant";

/** What a queued clip shoutout carries until it is dispatched. */
interface ClipShoutoutJobPayload {
    clipId: string
    durationSeconds: number
}

export default class ClipShoutoutService {
    private readonly cfg: Configurations
    private readonly clipShoutoutRepository: ClipShoutoutRepository;
    private readonly userRepository: UserRepository;
    private readonly authService: AuthService;
    private readonly twitchGql: TwitchGql;
    private readonly logger: TLogger;
    private readonly widgetService: WidgetService;
    private readonly overlayQueue: OverlayQueueService;

    constructor(cfg: Configurations, clipShoutoutRepository: ClipShoutoutRepository, userRepository: UserRepository, authService: AuthService, twitchGql: TwitchGql, widgetService: WidgetService, overlayQueue: OverlayQueueService) {
        this.cfg = cfg;
        this.clipShoutoutRepository = clipShoutoutRepository;
        this.userRepository = userRepository;
        this.authService = authService;
        this.twitchGql = twitchGql;
        this.widgetService = widgetService;
        this.overlayQueue = overlayQueue;
        this.logger = new TLogger(Layer.SERVICE);
        this.registerOverlayHandler();
    }

    /**
     * The clip's playable URL is fetched at dispatch: a clip that waited behind
     * a queue would otherwise arrive with a stale link.
     */
    private registerOverlayHandler() {
        this.overlayQueue.register<ClipShoutoutJobPayload>(WidgetTypeSlug.CLIP_SHOUTOUT, {
            channel: "clip-shoutout-clip",
            event: "clip",
            resolve: async (job) => {
                const url = await this.twitchGql.getClipProductionUrl(job.payload.clipId)
                if (!url) return null
                return { url, duration: job.payload.durationSeconds }
            },
            estimateDurationMs: (job) => job.payload.durationSeconds * 1000 + appConfig.overlayQueue.clipTailMs,
        })
    }

    async create(request: ClipShoutoutCreateRequest, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.clipShoutout.create", transactionId);
        const user = await this.userRepository.get(request.owner_id, transactionId);
        if (!user) {
            throw new NotFoundError("User not found");
        }

        await this.widgetService.authorizeWidgetType(user.id, WidgetTypeSlug.CLIP_SHOUTOUT, transactionId);
        await EventSubReconcilerService.ensureEventSubs(user.twitch_id, EventSubReconcilerService.getRequiredEventTypes([WidgetTypeSlug.CLIP_SHOUTOUT]));

        const res = await this.clipShoutoutRepository.create({
            ...request,
            reply_message: "{{user_name}} พาคนมาทั้งหมด {{viewer_count}} คน!",
            twitch_bot_id: user.twitch_id,
            overlay_key: randomBytes(16).toString("hex")
        }, transactionId);
        await this.widgetService.setInitialEnabled(res.widget_id, user.id, transactionId)
        return this.getByUserId(user.id, transactionId)
    }

    async shoutoutRaider(event: TwitchChannelChatNotificationEventRequest, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.clipShoutout.shoutoutRaider", transactionId);
        if (event.notice_type !== "raid" || !event.raid) {
            return
        }

        // Test raids (chatter id "0") are not real viewers, so they stay out of the Recap rankings.
        const raider = event.chatter_user_id !== "0"
            ? { twitchId: event.raid.user_id, name: event.raid.user_name }
            : undefined

        // Check if the raid has already been raided (Twitch sometimes sends duplicate events)
        const cooldownCacheKey = `clip_shoutout:shoutout_cooldown:${event.broadcaster_user_id}:${event.raid.user_id}`
        const cachedCooldown = await redis.get(cooldownCacheKey)
        if (cachedCooldown && event.chatter_user_id !== "0") {
            logger.info({ message: "Shoutout cooldown was not expired", data: { event } });
            return
        }
        await redis.set(cooldownCacheKey, "true", TTL.FIVE_MINUTES)

        let csConfig: ClipShoutoutWidget | null = null
        const cacheKey = `clip_shoutout:twitch_id:${event.broadcaster_user_id}`

        const cachedCsConfig = await redis.get(cacheKey)
        if (cachedCsConfig) {
            csConfig = JSON.parse(cachedCsConfig)
        } else {
            csConfig = await this.clipShoutoutRepository.getByTwitchId(event.broadcaster_user_id, transactionId)
        }
        logger.info({ message: "csConfig", data: csConfig });
        if (!csConfig || !csConfig.widget.enabled || !await this.widgetService.isEnabledAndAvailable(csConfig.widget_id, transactionId)) {
            return
        }

        await redis.set(cacheKey, JSON.stringify(csConfig), TTL.TWO_HOURS)

        const senderId = csConfig.twitch_bot_id || this.cfg.twitch.defaultBotId

        const shoutoutEffect: OverlayEffect = {
            type: "shoutout",
            senderId,
            broadcasterId: csConfig.widget.twitch_id,
            targetUserId: event.raid.user_id,
        }

        const effects: OverlayEffect[] = [shoutoutEffect]

        if (csConfig.reply_message) {
            const replaceMap = {
                "{{user_name}}": event.raid.user_name,
                "{{viewer_count}}": event.raid.viewer_count,
                "{{channel_link}}": `https://twitch.tv/${event.raid.user_login}`,
            }
            effects.push({
                type: "chat",
                senderId,
                broadcasterId: event.broadcaster_user_id,
                message: mapMessageVariables(csConfig.reply_message, replaceMap),
            })
        }

        let clip: { id: string; durationSeconds: number } | null = null

        if (csConfig.enabled_clip) {
            const filters: HelixPaginatedClipFilter = {
                isFeatured: csConfig.enabled_highlight_only
            }
            logger.info({ message: "Clip enabled. Fetching clips from Twitch.", data: { raid_id: event.raid.user_id, filters } });
            let clips: HelixPaginatedResult<HelixClip> | null = null

            try {
                clips = await twitchAppAPI.clips.getClipsForBroadcaster(event.raid.user_id, filters)
                if (clips.data.length === 0 && filters.isFeatured) {
                    clips = await twitchAppAPI.clips.getClipsForBroadcaster(event.raid.user_id)
                }
            } catch (err) {
                const e = err as Error & { code?: string; cause?: unknown }
                logger.error({
                    message: "Failed to get clip from Twitch",
                    data: { name: e.name, code: e.code, cause: String(e.cause), nodeVersion: process.version },
                    error: e
                })
            }

            if (clips && clips.data.length > 0) {
                const selectedClip = clips.data[Math.floor(Math.random() * clips.data.length)]
                logger.info({ message: "Selected clip", data: { title: selectedClip.title, id: selectedClip.id } });
                clip = { id: selectedClip.id, durationSeconds: selectedClip.duration }
            }
        }

        // No clip means nothing reaches the overlay, so there is nothing for the
        // shoutout and reply to stay in sync with — they go out on their own.
        if (!clip) {
            const bare: OverlayJob = {
                id: "immediate",
                userId: csConfig.widget.owner_id,
                widgetSlug: WidgetTypeSlug.CLIP_SHOUTOUT,
                enqueuedAt: Date.now(),
                expiresAt: Date.now(),
                payload: {},
                effects,
                transactionId,
            }
            await this.runImmediateEffects(bare, csConfig.delay_ms)
            logger.info({ message: "Clip shoutout triggered, increasing widget triggered count", data: { widgetId: csConfig.widget_id } });
            this.widgetService.increaseTriggeredCount(csConfig.widget_id, transactionId, raider)
            return
        }

        // delay_ms is the streamer's pause between the raid landing and the
        // shoutout starting. It travels with the job (notBefore) so Redis holds
        // it and a restart inside the window does not drop the shoutout.
        if (csConfig.delay_ms > 0) {
            logger.info({ message: "Delaying shoutout", data: { delay_ms: csConfig.delay_ms } });
        }

        await this.overlayQueue.enqueue<ClipShoutoutJobPayload>({
            userId: csConfig.widget.owner_id,
            widgetSlug: WidgetTypeSlug.CLIP_SHOUTOUT,
            widgetId: csConfig.widget_id,
            actor: raider,
            payload: { clipId: clip.id, durationSeconds: clip.durationSeconds },
            // The shoutout, the chat reply and the clip all belong to this raid,
            // so they fire together when the clip actually rolls.
            effects,
            durationMs: clip.durationSeconds * 1000 + appConfig.overlayQueue.clipTailMs,
            awaitsAck: true,
            transactionId,
            notBefore: csConfig.delay_ms > 0 ? Date.now() + csConfig.delay_ms : undefined,
        })
    }

    /**
     * Runs a job's effects without the queue, for the case where the raid
     * produces no clip and therefore occupies the overlay for no time at all.
     */
    private async runImmediateEffects(job: OverlayJob, delayMs: number) {
        const run = () => this.overlayQueue.runJobEffects(job)
        if (delayMs > 0) {
            setTimeout(() => void run(), delayMs)
            return
        }
        await run()
    }

    async getByUserId(userId: string, transactionId?: string): Promise<ClipShoutoutWidget | null> {
        const res = await this.clipShoutoutRepository.getByOwnerId(userId, transactionId)
        if (!res) {
            throw new NotFoundError("Clip shoutout config not found");
        }
        await this.widgetService.authorizeOwnership(userId, res.widget.id, transactionId);
        return res
    }

    async update(id: string, userId: string, data: ClipShoutoutUpdateRequest, transactionId?: string): Promise<ClipShoutout> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.clipShoutout.update", transactionId);
        const existing = await this.clipShoutoutRepository.findById(id, transactionId);

        if (!existing) {
            throw new NotFoundError("Clip shoutout config not found");
        }

        await this.widgetService.authorizeOwnership(userId, existing.widget.id, transactionId);

        const res = await this.clipShoutoutRepository.update(id, {
            ...data,
            twitch_bot_id: data.twitch_bot_id || this.cfg.twitch.defaultBotId
        }, transactionId);
        await redis.del(`clip_shoutout:twitch_id:${existing.widget.twitch_id}`)
        await redis.del(`clip_shoutout:owner_id:${userId}`)
        return res
    }

    async delete(userId: string, transactionId?: string): Promise<void> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.clipShoutout.delete", transactionId);
        const existing = await this.clipShoutoutRepository.getByOwnerId(userId, transactionId);
        if (!existing) {
            return;
        }

        await this.widgetService.authorizeTierUsage(userId, existing.widget.id, undefined, transactionId);
        await this.widgetService.authorizeOwnership(userId, existing.widget.id, transactionId);
        await this.clipShoutoutRepository.delete(existing.id, transactionId);

        await redis.del(`clip_shoutout:twitch_id:${existing.widget.twitch_id}`);
        await redis.del(`clip_shoutout:owner_id:${userId}`);
    }

    // private authorize(userId: string, resource: ClipShoutoutWidget) {
    //     if (resource.widget.owner_id !== userId) {
    //         throw new ForbiddenError("You are not the owner of this widget");
    //     }
    // }

    async getOverlay(id: string, transactionId?: string) {
        const existing = await this.clipShoutoutRepository.findById(id, transactionId);

        if (!existing) {
            throw new NotFoundError("Clip shoutout config not found");
        }

        return existing;
    }

    async refreshOverlayKey(userId: string, transactionId?: string): Promise<ClipShoutout> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.clipShoutout.refreshOverlayKey", transactionId);
        const existing = await this.clipShoutoutRepository.getByOwnerId(userId, transactionId);
        if (!existing) {
            throw new NotFoundError("Clip shoutout config not found");
        }

        const newKey = randomBytes(16).toString("hex");
        const updated = await this.clipShoutoutRepository.update(existing.id, { overlay_key: newKey }, transactionId);

        await redis.del(`clip_shoutout:twitch_id:${existing.widget.twitch_id}`);
        await redis.del(`clip_shoutout:owner_id:${userId}`);
        return updated;
    }

    async validateOverlayAccess(userId: string, key: string, transactionId?: string): Promise<boolean> {
        let logger: TLogger = this.logger;
        const cacheKey = `clip_shoutout:owner_id:${userId}`
        let config: ClipShoutoutWidget | null = null

        const cached = await redis.get(cacheKey)
        if (cached) {
            config = JSON.parse(cached)
        } else {
            config = await this.clipShoutoutRepository.getByOwnerId(userId, transactionId);
            if (config) {
                redis.set(cacheKey, JSON.stringify(config), TTL.TWO_HOURS)
            }
        }
        logger = this.logger.setContext("service.clipShoutout.validateOverlayAccess", transactionId);
        logger.debug({ message: "Validating overlay access", data: { configFound: !!config } });

        if (!config) return false;
        return config.widget.overlay_key === key && await this.widgetService.validateOverlayAccess(userId, key, transactionId);
    }
}
