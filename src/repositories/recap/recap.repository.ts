import { prisma } from "@/libs/prisma";
import TLogger, { Layer } from "@/logging/logger";
import { ActivationCountBySlug, RecapPeriod, RankedActor, WidgetTypeAppearance } from "./response";

const logger = new TLogger(Layer.REPOSITORY);

export default class RecapRepository {
    async countActivationsBySlug(ownerId: string, period: RecapPeriod, transactionId?: string): Promise<ActivationCountBySlug[]> {
        try {
            const groups = await prisma.widgetActivationLog.groupBy({
                by: ["widget_type_slug"],
                where: { owner_id: ownerId, created_at: { gte: period.start, lt: period.end } },
                _count: { _all: true },
            });
            return groups.map((group) => ({ slug: group.widget_type_slug, count: group._count._all }));
        } catch (error) {
            logger.setContext("repository.recap.countActivationsBySlug", transactionId).error({ message: "countActivationsBySlug failed", error: error as Error });
            throw error;
        }
    }

    async topActors(ownerId: string, widgetTypeSlug: string, period: RecapPeriod, limit: number, transactionId?: string): Promise<RankedActor[]> {
        try {
            const groups = await prisma.widgetActivationLog.groupBy({
                by: ["actor_twitch_id"],
                where: {
                    owner_id: ownerId,
                    widget_type_slug: widgetTypeSlug,
                    actor_twitch_id: { not: null },
                    created_at: { gte: period.start, lt: period.end },
                },
                _count: { _all: true },
                _max: { actor_name: true },
                orderBy: { _count: { actor_twitch_id: "desc" } },
                take: limit,
            });
            return groups.map((group) => ({ name: group._max.actor_name ?? "", count: group._count._all }));
        } catch (error) {
            logger.setContext("repository.recap.topActors", transactionId).error({ message: "topActors failed", error: error as Error });
            throw error;
        }
    }

    async widgetTypeAppearances(slugs: string[], transactionId?: string): Promise<Map<string, WidgetTypeAppearance>> {
        try {
            const widgetTypes = await prisma.widgetType.findMany({ where: { slug: { in: slugs } }, select: { slug: true, display_name: true, theme_color: true } });
            return new Map(widgetTypes.map((widgetType) => [widgetType.slug, { displayName: widgetType.display_name, themeColor: widgetType.theme_color }]));
        } catch (error) {
            logger.setContext("repository.recap.widgetTypeAppearances", transactionId).error({ message: "widgetTypeAppearances failed", error: error as Error });
            throw error;
        }
    }
}
