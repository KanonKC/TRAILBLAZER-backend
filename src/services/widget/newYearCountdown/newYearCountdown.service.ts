import { randomBytes } from "node:crypto";
import { BadRequestError, NotFoundError } from "@/errors";
import { publisher } from "@/libs/redis";
import TLogger, { Layer } from "@/logging/logger";
import NewYearCountdownRepository from "@/repositories/newYearCountdown/newYearCountdown.repository";
import { NewYearCountdownWidget } from "@/repositories/newYearCountdown/response";
import { WidgetTypeSlug } from "@/services/constant";
import WidgetService from "../widget.service";
import { UpdateNewYearCountdownServiceRequest } from "./request";
import { DEFAULT_COUNTDOWN_STYLE } from "./style";

/** Midnight on 1 January 2027, Thailand time. */
export const COUNTDOWN_TARGET_AT = "2027-01-01T00:00:00+07:00";

export const COUNTDOWN_CHANNEL = "new-year-countdown:changed";

/**
 * What changed for a streamer's open overlays. "config" means read the config again,
 * "revoked" means the key they connected with is no longer valid.
 */
export interface CountdownChangedMessage {
    userId: string;
    type: "config" | "revoked";
}

/** Everything the overlay needs to draw, and nothing private such as the overlay key. */
export interface CountdownOverlayConfig {
    style: unknown;
    finished_message: string | null;
    target_at: string;
    /** Lets the overlay correct for a streaming PC whose clock is off. */
    server_time: string;
}

export type NewYearCountdownConfig = NewYearCountdownWidget & { target_at: string };

export default class NewYearCountdownService {
    private readonly logger = new TLogger(Layer.SERVICE);

    constructor(
        private readonly repository: NewYearCountdownRepository,
        private readonly widgetService: WidgetService
    ) {
        this.widgetService.registerEnableHandler(WidgetTypeSlug.NEW_YEAR_COUNTDOWN, {
            afterChange: (_widgetId, userId, _enabled, transactionId) =>
                this.notifyOverlays({ userId, type: "config" }, transactionId),
        });
    }

    async getByUserId(userId: string, transactionId?: string): Promise<NewYearCountdownConfig> {
        const logger = this.logger.setContext("service.newYearCountdown.getByUserId", transactionId);
        const countdown = await this.getOwned(userId, transactionId);
        logger.info({ message: "Fetched countdown config", data: { userId } });
        return this.withTarget(countdown);
    }

    async create(user: { id: string; twitchId: string }, transactionId?: string): Promise<NewYearCountdownConfig> {
        const logger = this.logger.setContext("service.newYearCountdown.create", transactionId);
        await this.widgetService.authorizeWidgetType(user.id, WidgetTypeSlug.NEW_YEAR_COUNTDOWN, transactionId);
        if (await this.repository.getByOwnerId(user.id, transactionId)) {
            logger.warn({ message: "Countdown already exists", data: { userId: user.id } });
            throw new BadRequestError("New Year Countdown already exists");
        }

        const created = await this.repository.create({
            twitch_id: user.twitchId,
            owner_id: user.id,
            overlay_key: randomBytes(16).toString("hex"),
            style: DEFAULT_COUNTDOWN_STYLE,
        }, transactionId);
        await this.widgetService.setInitialEnabled(created.widget_id, user.id, transactionId);
        logger.info({ message: "Created countdown", data: { userId: user.id, widgetId: created.widget_id } });
        return this.getByUserId(user.id, transactionId);
    }

    async update(userId: string, request: UpdateNewYearCountdownServiceRequest, transactionId?: string): Promise<NewYearCountdownConfig> {
        const logger = this.logger.setContext("service.newYearCountdown.update", transactionId);
        const countdown = await this.getOwned(userId, transactionId);
        const updated = await this.repository.update(countdown.id, request, transactionId);
        await this.notifyOverlays({ userId, type: "config" }, transactionId);
        logger.info({ message: "Updated countdown", data: { userId } });
        return this.withTarget(updated);
    }

    async refreshOverlayKey(userId: string, transactionId?: string): Promise<NewYearCountdownConfig> {
        const logger = this.logger.setContext("service.newYearCountdown.refreshOverlayKey", transactionId);
        const countdown = await this.getOwned(userId, transactionId);
        await this.widgetService.updateOverlayKey(countdown.widget_id, randomBytes(16).toString("hex"), transactionId);
        await this.notifyOverlays({ userId, type: "revoked" }, transactionId);
        logger.info({ message: "Refreshed overlay key", data: { userId } });
        return this.getByUserId(userId, transactionId);
    }

    async delete(userId: string, transactionId?: string): Promise<void> {
        const logger = this.logger.setContext("service.newYearCountdown.delete", transactionId);
        const countdown = await this.getOwned(userId, transactionId);
        await this.widgetService.delete(countdown.widget_id, userId, transactionId);
        await this.notifyOverlays({ userId, type: "revoked" }, transactionId);
        logger.info({ message: "Deleted countdown", data: { userId } });
    }

    /** What an overlay should draw right now, or null when the widget is off and it should be blank. */
    async getOverlayConfig(userId: string, transactionId?: string): Promise<CountdownOverlayConfig | null> {
        const logger = this.logger.setContext("service.newYearCountdown.getOverlayConfig", transactionId);
        const countdown = await this.repository.getByOwnerId(userId, transactionId);
        if (!countdown?.widget.enabled) {
            logger.info({ message: "Countdown is off", data: { userId } });
            return null;
        }
        logger.info({ message: "Fetched overlay config", data: { userId } });
        return {
            style: countdown.style,
            finished_message: countdown.finished_message,
            target_at: COUNTDOWN_TARGET_AT,
            server_time: new Date().toISOString(),
        };
    }

    private async getOwned(userId: string, transactionId?: string): Promise<NewYearCountdownWidget> {
        const countdown = await this.repository.getByOwnerId(userId, transactionId);
        if (!countdown) throw new NotFoundError("New Year Countdown not found");
        await this.widgetService.authorizeOwnership(userId, countdown.widget_id, transactionId);
        return countdown;
    }

    private withTarget(countdown: NewYearCountdownWidget): NewYearCountdownConfig {
        return { ...countdown, target_at: COUNTDOWN_TARGET_AT };
    }

    /** The change is already saved, so a Redis failure must not fail the request: overlays catch up when they reconnect. */
    private async notifyOverlays(message: CountdownChangedMessage, transactionId?: string): Promise<void> {
        const logger = this.logger.setContext("service.newYearCountdown.notifyOverlays", transactionId);
        try {
            await publisher.publish(COUNTDOWN_CHANNEL, JSON.stringify(message));
        } catch (error) {
            logger.error({ message: "Failed to notify overlays", data: message, error: error as Error });
        }
    }
}
