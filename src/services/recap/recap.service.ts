import TLogger, { Layer } from "@/logging/logger";
import RecapRepository from "@/repositories/recap/recap.repository";
import { RecapPeriod } from "@/repositories/recap/response";
import { WidgetTypeSlug } from "../constant";
import { NotFoundError } from "@/errors";

const TOP_VIEWERS_LIMIT = 5;
const TOP_RAIDERS_LIMIT = 3;
/** Streamers are in Thailand, so a "year" starts and ends at Bangkok midnight. */
const RECAP_TIMEZONE_OFFSET = "+07:00";

export interface RecapPerson {
    name: string;
    count: number;
}

/** Same shape the frontend's RecapData expects (minus the channel name and avatar, which it takes from the signed-in user). */
export interface RecapResponse {
    year: number;
    totalActivations: number;
    topWidget: { name: string; count: number } | null;
    /** Each widget's own theme color (WidgetType.theme_color), keyed by widget slug. */
    widgetColors: Record<string, string>;
    greeting: { count: number; topViewers: RecapPerson[] } | null;
    clipShoutout: { count: number; topRaiders: RecapPerson[] } | null;
    dropImage: { count: number } | null;
    exportVideo: { count: number } | null;
    deadByDaylight: { killerCount: number | null; perkCount: number | null } | null;
    /** About the channel itself rather than a widget; null on the empty recap. */
    profile: RecapProfile | null;
}

export interface RecapProfile {
    /** ISO timestamp the account was created. */
    memberSince: string;
    /** Widgets the channel has set up by the end of the year. */
    widgetCount: number;
    /** Files uploaded during the year. */
    uploadedFileCount: number;
    /** Storage those files take, in MB with one decimal. */
    uploadedSizeMb: number;
    /** Total length of the audio files uploaded during the year. */
    audioDurationMs: number;
}

export function periodOfYear(year: number): RecapPeriod {
    return {
        start: new Date(`${year}-01-01T00:00:00${RECAP_TIMEZONE_OFFSET}`),
        end: new Date(`${year + 1}-01-01T00:00:00${RECAP_TIMEZONE_OFFSET}`),
    };
}

export default class RecapService {
    private readonly logger: TLogger;

    constructor(private readonly recapRepository: RecapRepository) {
        this.logger = new TLogger(Layer.SERVICE);
    }

    async getRecap(userId: string, year: number, transactionId: string): Promise<RecapResponse> {
        const logger = this.logger.setContext("service.recap.getRecap", transactionId);
        const period = periodOfYear(year);

        const countsBySlug = await this.recapRepository.countActivationsBySlug(userId, period, transactionId);
        const countOf = (slug: WidgetTypeSlug): number => countsBySlug.find((entry) => entry.slug === slug)?.count ?? 0;
        const totalActivations = countsBySlug.reduce((sum, entry) => sum + entry.count, 0);

        if (totalActivations === 0) {
            logger.info({ message: "No activations for recap year", data: { userId, year } });
            return { year, totalActivations: 0, topWidget: null, widgetColors: {}, greeting: null, clipShoutout: null, dropImage: null, exportVideo: null, deadByDaylight: null, profile: null };
        }

        const greetingCount = countOf(WidgetTypeSlug.FIRST_WORD);
        const clipCount = countOf(WidgetTypeSlug.CLIP_SHOUTOUT);
        const dropCount = countOf(WidgetTypeSlug.DROP_IMAGE);
        const exportCount = countOf(WidgetTypeSlug.EXPORT_VIDEO);
        const killerCount = countOf(WidgetTypeSlug.RANDOM_DBD_KILLER);
        const perkCount = countOf(WidgetTypeSlug.RANDOM_DBD_PERK);

        const topEntry = countsBySlug
            .filter((entry): entry is { slug: string; count: number } => entry.slug !== null)
            .sort((first, second) => second.count - first.count)[0];
        const slugsWithActivations = countsBySlug.flatMap((entry) => (entry.slug ? [entry.slug] : []));
        const [appearances, topViewers, topRaiders, profileStats] = await Promise.all([
            this.recapRepository.widgetTypeAppearances(slugsWithActivations, transactionId),
            greetingCount > 0 ? this.recapRepository.topActors(userId, WidgetTypeSlug.FIRST_WORD, period, TOP_VIEWERS_LIMIT, transactionId) : [],
            clipCount > 0 ? this.recapRepository.topActors(userId, WidgetTypeSlug.CLIP_SHOUTOUT, period, TOP_RAIDERS_LIMIT, transactionId) : [],
            this.recapRepository.profileStats(userId, period, transactionId),
        ]);
        if (!profileStats) throw new NotFoundError("User not found");

        logger.info({ message: "Built recap", data: { userId, year, totalActivations } });
        return {
            year,
            totalActivations,
            topWidget: topEntry ? { name: appearances.get(topEntry.slug)?.displayName ?? topEntry.slug, count: topEntry.count } : null,
            widgetColors: Object.fromEntries(
                [...appearances].flatMap(([slug, appearance]) => (appearance.themeColor ? [[slug, appearance.themeColor]] : []))
            ),
            greeting: greetingCount > 0 ? { count: greetingCount, topViewers } : null,
            clipShoutout: clipCount > 0 ? { count: clipCount, topRaiders } : null,
            dropImage: dropCount > 0 ? { count: dropCount } : null,
            exportVideo: exportCount > 0 ? { count: exportCount } : null,
            deadByDaylight: killerCount > 0 || perkCount > 0
                ? { killerCount: killerCount > 0 ? killerCount : null, perkCount: perkCount > 0 ? perkCount : null }
                : null,
            profile: {
                memberSince: profileStats.memberSince.toISOString(),
                widgetCount: profileStats.widgetCount,
                uploadedFileCount: profileStats.uploadedFileCount,
                uploadedSizeMb: Math.round((profileStats.uploadedSizeKb / 1024) * 10) / 10,
                audioDurationMs: profileStats.audioDurationMs,
            },
        };
    }
}
