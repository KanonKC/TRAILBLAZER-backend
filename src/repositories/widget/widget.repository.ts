import TLogger, { Layer } from "@/logging/logger";
import { Widget } from "generated/prisma/client";
import { ActivationActor, ListWidgetFilters, UpdateWidget } from "./request";
import { prisma } from "@/libs/prisma";
import { ExtendedWidget } from "./response";
import { Pagination } from "@/services/response";
import { WidgetQuotaLimitError } from "@/services/widget/error";
import { ForbiddenError, NotFoundError } from "@/errors";
import { WidgetWhereInput } from "generated/prisma/models";
import { pointsForActiveReactions } from "@/services/reactiveReward/reactiveReward.logic";

const REACTIVE_REWARD_SLUG = "reactive-reward";

/** Counts the Reactions that are switched on, which is what a Reactive Reward widget is charged for. */
export const activeReactionCountInclude = {
    reactive_reward: { select: { _count: { select: { reactions: { where: { enabled: true } } } } } },
};

/**
 * Quota points an enabled widget uses. Most widgets cost their type's fixed `cost`;
 * Reactive Reward costs nothing to switch on and is charged by how many Reactions are active.
 */
export function quotaCostOf(widget: {
    widget_type_slug: string | null;
    widget_type: { cost: number } | null;
    reactive_reward?: { _count: { reactions: number } } | null;
}): number {
    if (widget.widget_type_slug === REACTIVE_REWARD_SLUG) {
        return pointsForActiveReactions(widget.reactive_reward?._count.reactions ?? 0);
    }
    return widget.widget_type?.cost ?? 1;
}

const logger = new TLogger(Layer.REPOSITORY);

export default class WidgetRepository {
    constructor() {
    }

    async get(id: string, transactionId?: string): Promise<ExtendedWidget | null> {
        try {
        return prisma.widget.findUnique({
            where: { id },
            include: {
                widget_type: true,
            }
        });
    } catch (error) {
            logger.setContext("repository.widget.get", transactionId).error({ message: "get failed", error: error as Error });
            throw error;
        }
    }

    async getByOverlayKey(overlayKey: string, transactionId?: string): Promise<ExtendedWidget | null> {
        try {
        return prisma.widget.findUnique({
            where: { overlay_key: overlayKey },
            include: {
                widget_type: true,
            }
        });
    } catch (error) {
            logger.setContext("repository.widget.getByOverlayKey", transactionId).error({ message: "getByOverlayKey failed", error: error as Error });
            throw error;
        }
    }

    async update(id: string, request: UpdateWidget, transactionId?: string): Promise<void> {
        try {
        await prisma.widget.update({
            where: { id },
            data: request,
        });
    } catch (error) {
            logger.setContext("repository.widget.update", transactionId).error({ message: "update failed", error: error as Error });
            throw error;
        }
    }

    async delete(id: string, transactionId?: string): Promise<void> {
        try {
        await prisma.widget.delete({
            where: { id },
        });
    } catch (error) {
            logger.setContext("repository.widget.delete", transactionId).error({ message: "delete failed", error: error as Error });
            throw error;
        }
    }

    async listByOwnerId(ownerId: string, pagination: Pagination, filters?: ListWidgetFilters, transactionId?: string): Promise<[ExtendedWidget[], number]> {
        try {
        const where: WidgetWhereInput = {
            owner_id: ownerId,
        };

        if (filters?.excludeIds && filters.excludeIds.length > 0) {
            where.id = {
                notIn: filters.excludeIds,
            };
        }

        if (filters?.enabled !== undefined) {
            where.enabled = filters.enabled;
        }

        const res = await prisma.widget.findMany({
            where: where,
            include: {
                widget_type: true,
            },
            skip: (pagination.page - 1) * pagination.limit,
            take: pagination.limit,
        });
        const total = await prisma.widget.count({
            where: where,
        });
        return [res, total];
    } catch (error) {
            logger.setContext("repository.widget.listByOwnerId", transactionId).error({ message: "listByOwnerId failed", error: error as Error });
            throw error;
        }
    }

    async disableAll(ownerId: string, transactionId?: string): Promise<void> {
        try {
        await prisma.widget.updateMany({
            where: { owner_id: ownerId },
            data: { enabled: false },
        });
    } catch (error) {
            logger.setContext("repository.widget.disableAll", transactionId).error({ message: "disableAll failed", error: error as Error });
            throw error;
        }
    }

    async getEnabledQuotaUsed(ownerId: string, excludeIds?: string[], transactionId?: string): Promise<number> {
        try {
        const enabledWidgets = await prisma.widget.findMany({
            where: {
                owner_id: ownerId,
                enabled: true,
                ...(excludeIds && excludeIds.length > 0 ? { id: { notIn: excludeIds } } : {}),
            },
            include: { widget_type: true, ...activeReactionCountInclude },
        });
        return enabledWidgets.reduce((sum, w) => sum + quotaCostOf(w), 0);
    } catch (error) {
            logger.setContext("repository.widget.getEnabledQuotaUsed", transactionId).error({ message: "getEnabledQuotaUsed failed", error: error as Error });
            throw error;
        }
    }

    async getFirstEnabled(ownerId: string, transactionId?: string): Promise<ExtendedWidget | null> {
        try {
        return prisma.widget.findFirst({
            where: {
                owner_id: ownerId,
                enabled: true,
                OR: [{ widget_type: { availability: "active" } }, { widget_type: { availability: "whitelist_only" }, owner: { is_whitelisted: true } }]
            },
            include: {
                widget_type: true
            }
        })
    } catch (error) {
            logger.setContext("repository.widget.getFirstEnabled", transactionId).error({ message: "getFirstEnabled failed", error: error as Error });
            throw error;
        }
    }

    async updateOverlayKey(id: string, overlayKey: string, transactionId?: string): Promise<void> {
        try {
        await prisma.widget.update({
            where: { id },
            data: { overlay_key: overlayKey },
        });
    } catch (error) {
            logger.setContext("repository.widget.updateOverlayKey", transactionId).error({ message: "updateOverlayKey failed", error: error as Error });
            throw error;
        }
    }

    async updateEnabledWithinQuota(id: string, ownerId: string, enabled: boolean, quota: number, transactionId?: string): Promise<void> {
        const contextLogger = logger.setContext("repository.widget.updateEnabledWithinQuota", transactionId);
        try {
            await prisma.$transaction(async transaction => {
                // The same lock serializes enables of every widget type for this owner.
                await transaction.$queryRaw`SELECT id FROM "User" WHERE id = ${ownerId} FOR UPDATE`;
                const widget = await transaction.widget.findFirst({ where: { id, owner_id: ownerId }, include: { widget_type: true, owner: true, ...activeReactionCountInclude } });
                if (!widget) throw new NotFoundError("Widget not found");
                if (enabled) {
                    if (widget.widget_type_slug) {
                        await transaction.$queryRaw`SELECT id FROM "WidgetType" WHERE slug = ${widget.widget_type_slug} FOR SHARE`;
                    }
                    const currentWidgetType = widget.widget_type_slug ? await transaction.widgetType.findUnique({ where: { slug: widget.widget_type_slug } }) : null;
                    const availability = currentWidgetType?.availability;
                    if (availability !== "active" && !(availability === "whitelist_only" && widget.owner.is_whitelisted)) {
                        throw new ForbiddenError("Widget type is unavailable for this streamer");
                    }
                    const others = await transaction.widget.findMany({ where: { owner_id: ownerId, enabled: true, id: { not: id } }, include: { widget_type: true, ...activeReactionCountInclude } });
                    const used = others.reduce((sum, other) => sum + quotaCostOf(other), 0);
                    const currentWidgetCost = quotaCostOf({ ...widget, widget_type: currentWidgetType });
                    if (used + currentWidgetCost > quota) throw new WidgetQuotaLimitError();
                }
                await transaction.widget.update({ where: { id }, data: { enabled } });
            });
        } catch (error) { contextLogger.error({ message: "Widget enable transaction failed", error: error as Error }); throw error; }
    }

    async increaseTriggeredCount(id: string, transactionId?: string, actor?: ActivationActor): Promise<void> {
        try {
            await prisma.$transaction(async (transaction) => {
                const widget = await transaction.widget.update({
                    where: { id },
                    data: { triggered_count: { increment: 1 } },
                    select: { owner_id: true, widget_type_slug: true },
                });
                await transaction.widgetActivationLog.create({
                    data: {
                        owner_id: widget.owner_id,
                        widget_type_slug: widget.widget_type_slug,
                        actor_twitch_id: actor?.twitchId ?? null,
                        actor_name: actor?.name ?? null,
                    },
                });
            });
        } catch (error) {
            logger.setContext("repository.widget.increaseTriggeredCount", transactionId).error({ message: "increaseTriggeredCount failed", error: error as Error });
            throw error;
        }
    }

}
