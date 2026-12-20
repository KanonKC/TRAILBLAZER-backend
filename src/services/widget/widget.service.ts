import crypto from "crypto";
import { ForbiddenError, NotFoundError } from "@/errors";
import redis, { TTL } from "@/libs/redis";
import TLogger, { Layer } from "@/logging/logger";
import { ActivationActor, ListWidgetFilters, UpdateWidget } from "@/repositories/widget/request";
import WidgetRepository from "@/repositories/widget/widget.repository";
import UserService from "../user/user.service";
import { ListResponse, Pagination } from "../response";
import { ExtendedWidget } from "@/repositories/widget/response";
import UserRepository from "@/repositories/user/user.repository";
import { UserTier, PLAN_QUOTA } from "../user/constant";
import { WidgetQuotaLimitError } from "./error";
import { prisma } from "@/libs/prisma";


/** Per widget type hooks around the shared enable flow, so every type is enabled through the same endpoint. */
export interface WidgetEnableHandler {
    /** Runs before a widget is switched on. Throw to block it. */
    beforeEnable?: (widgetId: string, userId: string, transactionId?: string) => Promise<void>;
    /** Runs after the enabled flag changed, for example to tell an overlay. */
    afterChange?: (widgetId: string, userId: string, enabled: boolean, transactionId?: string) => Promise<void>;
}

export default class WidgetService {
    private readonly enableHandlers = new Map<string, WidgetEnableHandler>();
    private readonly widgetRepository: WidgetRepository;
    private readonly userService: UserService
    private readonly userRepository: UserRepository
    private logger: TLogger;

    constructor(
        widgetRepository: WidgetRepository,
        userService: UserService,
        userRepository: UserRepository
    ) {
        this.widgetRepository = widgetRepository;
        this.userService = userService;
        this.userRepository = userRepository;
        this.logger = new TLogger(Layer.SERVICE);
    }

    registerEnableHandler(slug: string, handler: WidgetEnableHandler) {
        this.enableHandlers.set(slug, handler);
    }

    async authorizeOwnership(userId: string, widgetId: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.authorizeOwnership", transactionId);
        const widget = await this.get(widgetId, transactionId);
        if (widget.owner_id !== userId) {
            logger.warn({ message: "You are not the owner of this widget", data: { userId, widgetId: widget.id } });
            throw new ForbiddenError("You are not the owner of this widget");
        }
    }

    async isAvailable(userId: string, widgetId: string, transactionId?: string): Promise<boolean> {
        const [user, widget] = await Promise.all([
            this.userRepository.get(userId, transactionId),
            this.widgetRepository.get(widgetId, transactionId),
        ]);
        const availability = widget?.widget_type?.availability;
        return widget?.owner_id === userId && (availability === "active" || (availability === "whitelist_only" && user?.is_whitelisted === true));
    }

    async isEnabledAndAvailable(widgetId: string, transactionId?: string): Promise<boolean> {
        const widget = await prisma.widget.findUnique({
            where: { id: widgetId },
            include: { owner: true, widget_type: true },
        });
        const availability = widget?.widget_type?.availability;
        return widget?.enabled === true && (availability === "active" || (availability === "whitelist_only" && widget.owner.is_whitelisted));
    }

    async authorizeAvailability(userId: string, widgetId: string, transactionId?: string): Promise<void> {
        if (!await this.isAvailable(userId, widgetId, transactionId)) {
            throw new ForbiddenError("Widget type is unavailable for this streamer");
        }
    }

    async authorizeWidgetType(userId: string, slug: string, transactionId?: string): Promise<void> {
        const [user, widgetType] = await Promise.all([
            this.userRepository.get(userId, transactionId),
            prisma.widgetType.findUnique({ where: { slug } }),
        ]);
        if (!widgetType || !user || (widgetType.availability !== "active" && !(widgetType.availability === "whitelist_only" && user.is_whitelisted))) {
            throw new ForbiddenError("Widget type is unavailable for this streamer");
        }
    }

    async authorizeTierUsage(userId: string, widgetId?: string, isEnabling?: boolean, transactionId?: string) {
        let logger: TLogger = this.logger;
        try {
            logger = this.logger.setContext("service.widget.authorizeTierUsage", transactionId);

            if (isEnabling === false) return; // Disabling is always allowed

            const user = await this.userService.get(userId, transactionId);
            const baseQuota = PLAN_QUOTA[user.tier >= UserTier.PRO_TIER ? UserTier.PRO_TIER : UserTier.FREE_TIER];
            const quota = baseQuota + user.extra_widget_quota;

            let currentWidgetCost = 1;
            let willBeEnabled: boolean = isEnabling ?? true;

            if (widgetId) {
                const currentWidget = await this.get(widgetId, transactionId);
                currentWidgetCost = currentWidget.widget_type?.cost ?? 1;
                willBeEnabled = isEnabling ?? currentWidget.enabled;
            }

            if (!willBeEnabled) return; // Disabling — skip quota check

            const usedQuota = await this.widgetRepository.getEnabledQuotaUsed(userId, widgetId ? [widgetId] : [], transactionId);
            const resultingQuota = usedQuota + currentWidgetCost;

            if (resultingQuota > quota) {
                logger.warn({
                    message: `Quota exceeded`,
                    data: { userId, widgetId, usedQuota, currentWidgetCost, quota, extraQuota: user.extra_widget_quota }
                });
                throw new WidgetQuotaLimitError();
            }
        } catch (error) {
            logger.error({ message: `Error authorizing tier usage`, error: error as Error });
            throw error;
        }
    }

    async update(id: string, userId: string, request: UpdateWidget, transactionId?: string, skipBeforeEnable = false) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.update", transactionId);
        const existing = await this.widgetRepository.get(id, transactionId);
        if (!existing) {
            throw new NotFoundError("Widget not found");
        }
        await this.authorizeOwnership(userId, existing.id, transactionId);
        if (request.enabled !== undefined) await this.updateEnable(id, userId, request.enabled, transactionId, skipBeforeEnable);
        const res = request.overlay_key !== undefined
            ? await this.widgetRepository.update(id, { overlay_key: request.overlay_key }, transactionId)
            : undefined;
        await redis.del(`widget:${id}`)
        await redis.del(`widget:total:owner:${userId}`)
        return res
    }

    /** `skipBeforeEnable` is for the first switch-on at creation, when the type's own setup is not done yet. */
    async updateEnable(id: string, userId: string, value: boolean, transactionId?: string, skipBeforeEnable = false) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.updateEnable", transactionId);
        logger.info({ message: "Updating widget enabled status", data: { id, userId, value } });

        await this.authorizeOwnership(userId, id, transactionId);
        if (value) await this.authorizeAvailability(userId, id, transactionId);
        const widget = await this.get(id, transactionId);
        const handler = widget.widget_type_slug ? this.enableHandlers.get(widget.widget_type_slug) : undefined;
        if (value && !skipBeforeEnable) await handler?.beforeEnable?.(id, userId, transactionId);
        const user = await this.userService.get(userId, transactionId);
        const quota = PLAN_QUOTA[user.tier >= UserTier.PRO_TIER ? UserTier.PRO_TIER : UserTier.FREE_TIER] + user.extra_widget_quota;
        await this.widgetRepository.updateEnabledWithinQuota(id, userId, value, quota, transactionId);
        await redis.del(`widget:${id}`);
        await redis.del(`widget:total:owner:${userId}`);
        await handler?.afterChange?.(id, userId, value, transactionId);
    }

    async setInitialEnabled(id: string, userId: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.setInitialEnabled", transactionId);
        const widget = await this.get(id, transactionId);
        const cost = widget.widget_type?.cost ?? 1;
        const user = await this.userService.get(userId, transactionId);
        const baseQuota = PLAN_QUOTA[user.tier >= UserTier.PRO_TIER ? UserTier.PRO_TIER : UserTier.FREE_TIER];
        const quota = baseQuota + user.extra_widget_quota;
        const usedQuota = await this.widgetRepository.getEnabledQuotaUsed(userId, [id], transactionId);
        const isEnabled = usedQuota + cost <= quota && await this.isAvailable(userId, id, transactionId);
        logger.info({ message: "Setting initial enabled state", data: { id, cost, usedQuota, quota, isEnabled, extraQuota: user.extra_widget_quota } });
        await this.update(id, userId, { enabled: isEnabled }, transactionId, true);
    }

    async delete(id: string, userId: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.delete", transactionId);
        const existing = await this.widgetRepository.get(id, transactionId);
        if (!existing) {
            throw new NotFoundError("Widget not found");
        }
        await this.authorizeOwnership(userId, existing.id, transactionId);

        return this.widgetRepository.delete(id, transactionId);
    }

    /**
     * `expectedSlug` pins the key to one widget type. An overlay key opens whatever widget it belongs to, so without
     * it a streamer's key for one widget would also open the SSE stream of another widget type of theirs.
     */
    async validateOverlayAccess(userId: string, key: string, transactionId?: string, expectedSlug?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.validateOverlayAccess", transactionId);
        logger.info({ message: "Validating overlay access", data: { userId } });
        try {
            const widget = await this.widgetRepository.getByOverlayKey(key, transactionId);
            if (!widget) {
                logger.warn({ message: "Widget not found", data: { userId } });
                return false;
            }
            if (widget.owner_id !== userId) {
                logger.warn({ message: "Unauthorized access attempt", data: { userId, widgetId: widget.id } });
                return false;
            }
            if (expectedSlug && widget.widget_type_slug !== expectedSlug) {
                logger.warn({ message: "Overlay key belongs to a different widget type", data: { userId, widgetId: widget.id, expectedSlug } });
                return false;
            }

            logger.info({ message: "Validating overlay access", data: { widget, key } });
            return widget.enabled && widget.overlay_key === key && await this.isAvailable(userId, widget.id, transactionId);
        } catch (error) {
            logger.error({ message: "Failed to validate overlay access", error: error as Error, data: { userId } });
            return false;
        }
    }

    async get(widgetId: string, transactionId?: string): Promise<ExtendedWidget> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.get", transactionId);
        const cacheKey = `widget:${widgetId}`;
        const cachedWidget = await redis.get(cacheKey);
        if (cachedWidget) {
            return JSON.parse(cachedWidget);
        }

        const widget = await this.widgetRepository.get(widgetId, transactionId);
        if (!widget) {
            throw new NotFoundError("Widget not found");
        }

        await redis.set(cacheKey, JSON.stringify(widget), TTL.ONE_DAY);
        return widget;
    }

    async list(ownerId: string, pagination: Pagination, filters?: ListWidgetFilters, transactionId?: string): Promise<ListResponse<ExtendedWidget>> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.list", transactionId);
        logger.info({ message: "Listing widgets by owner ID", data: { ownerId } });
        const [widgets, total] = await this.widgetRepository.listByOwnerId(ownerId, pagination, filters, transactionId);
        logger.info({ message: "Widgets listed successfully", data: { widgets, total } });
        return {
            data: widgets,
            pagination: {
                ...pagination,
                total: total
            }
        };
    }

    async getTotalByOwnerId(ownerId: string, filters?: ListWidgetFilters, transactionId?: string): Promise<number> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.getTotalByOwnerId", transactionId);
        const total = await this.list(ownerId, { page: 1, limit: 1 }, filters, transactionId);

        const res = total.pagination.total || 0;
        return res
    }

    async disableAll(ownerId: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.disableAll", transactionId);
        logger.info({ message: "Disabling all widgets", data: { ownerId } });
        await this.widgetRepository.disableAll(ownerId, transactionId);
    }

    async refreshOverlayKey(widgetId: string, transactionId?: string): Promise<void> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.refreshOverlayKey", transactionId);
        const newKey = crypto.randomUUID();
        await this.widgetRepository.updateOverlayKey(widgetId, newKey, transactionId);
    }

    async updateOverlayKey(widgetId: string, overlayKey: string, transactionId?: string): Promise<void> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.updateOverlayKey", transactionId);
        await this.widgetRepository.updateOverlayKey(widgetId, overlayKey, transactionId);
    }

    async getFirstEnabled(ownerId: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.getFirstEnabled", transactionId);
        const first = await this.widgetRepository.getFirstEnabled(ownerId, transactionId)
        if (!first) {
            throw new NotFoundError("Widget not found")
        }
        return first
    }

    async getQuota(userId: string, transactionId?: string): Promise<{ total_quota: number; used_quota: number; remaining_quota: number }> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.getQuota", transactionId);
        logger.info({ message: "Fetching quota info", data: { userId } });
        const user = await this.userService.get(userId, transactionId);
        const baseQuota = PLAN_QUOTA[user.tier >= UserTier.PRO_TIER ? UserTier.PRO_TIER : UserTier.FREE_TIER];
        const total_quota = baseQuota + user.extra_widget_quota;
        const used_quota = await this.widgetRepository.getEnabledQuotaUsed(userId, undefined, transactionId);
        const remaining_quota = Math.max(0, total_quota - used_quota);
        return { total_quota, used_quota, remaining_quota };
    }

    async increaseTriggeredCount(id: string, transactionId?: string, actor?: ActivationActor): Promise<void> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.widget.increaseTriggeredCount", transactionId);
        try {
            await this.widgetRepository.increaseTriggeredCount(id, transactionId, actor)
            await redis.del(`widget:${id}`)
            logger.info({ message: "Increase Widget triggered count", data: { widgetId: id } });
        } catch (err) {
            logger.error({ message: "Failed to increase Widget triggered count", data: { widgetId: id }, error: err as Error });
        }
    }
}
