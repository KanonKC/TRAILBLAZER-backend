import TLogger, { Layer } from "@/logging/logger";
import { prisma } from "@/libs/prisma";
import { WidgetTypeSlug } from "@/services/constant";
import { CreateNewYearCountdown, UpdateNewYearCountdown } from "./request";
import { NewYearCountdownWidget } from "./response";

const include = { widget: { include: { widget_type: true } } } as const;

export default class NewYearCountdownRepository {
    private readonly logger = new TLogger(Layer.REPOSITORY);

    async create(request: CreateNewYearCountdown, transactionId?: string): Promise<NewYearCountdownWidget> {
        const logger = this.logger.setContext("repository.newYearCountdown.create", transactionId);
        try {
            return await prisma.newYearCountdown.create({
                data: {
                    style: request.style,
                    widget: {
                        create: {
                            twitch_id: request.twitch_id,
                            owner_id: request.owner_id,
                            overlay_key: request.overlay_key,
                            widget_type_slug: WidgetTypeSlug.NEW_YEAR_COUNTDOWN,
                        },
                    },
                },
                include,
            });
        } catch (error) {
            logger.error({ message: "create failed", error: error as Error });
            throw error;
        }
    }

    async getByOwnerId(ownerId: string, transactionId?: string): Promise<NewYearCountdownWidget | null> {
        const logger = this.logger.setContext("repository.newYearCountdown.getByOwnerId", transactionId);
        try {
            return await prisma.newYearCountdown.findFirst({
                where: { widget: { owner_id: ownerId, widget_type_slug: WidgetTypeSlug.NEW_YEAR_COUNTDOWN } },
                include,
            });
        } catch (error) {
            logger.error({ message: "getByOwnerId failed", error: error as Error });
            throw error;
        }
    }

    async update(id: string, request: UpdateNewYearCountdown, transactionId?: string): Promise<NewYearCountdownWidget> {
        const logger = this.logger.setContext("repository.newYearCountdown.update", transactionId);
        try {
            return await prisma.newYearCountdown.update({ where: { id }, data: request, include });
        } catch (error) {
            logger.error({ message: "update failed", error: error as Error });
            throw error;
        }
    }
}
