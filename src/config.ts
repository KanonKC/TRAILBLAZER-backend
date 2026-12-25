import type Configurations from "@/config/index";
import { configDotenv } from "dotenv";
import { toBangkokTime } from "./config/bangkokTime";
import { Environment, makeEnvironment } from "./constants/environment";

configDotenv()

const environment = makeEnvironment(process.env.ENV || "")

function numberFromEnv(name: string, fallback: number): number {
    const raw = process.env[name]?.trim();
    const value = Number(raw);
    return raw && Number.isFinite(value) ? value : fallback;
}

function dateTimeFromEnv(name: string, fallback: string): string {
    return toBangkokTime(process.env[name]?.trim() ?? "") ?? fallback;
}

/**
 * Environment values, with code defaults behind them. Settings listed in `config/definitions.ts` can also be overridden
 * from the admin console: `config/overrides.ts` writes those values into this same object, so always read a setting
 * through `config` when it is needed instead of copying it into a constant.
 */
const config: Configurations = {
    env: environment,
    origin: process.env.ORIGIN || "",
    rootDomain: process.env.ROOT_DOMAIN || "",
    cdnOrigin: process.env.CDN_ORIGIN || "",
    cdnBucketName: process.env.CDN_S3_BUCKET_NAME || "",
    jwtSecret: process.env.JWT_SECRET || "",
    cookieSecret: process.env.COOKIE_SECRET || "",
    frontendOrigin: process.env.FRONTEND_ORIGIN || "",
    configEncryptionKey: process.env.CONFIG_ENCRYPTION_KEY || "",
    session: {
        accessTokenTtlMinutes: numberFromEnv("ACCESS_TOKEN_TTL_MINUTES", 15),
        refreshTokenTtlDays: numberFromEnv("REFRESH_TOKEN_TTL_DAYS", 7)
    },
    twitch: {
        clientId: process.env.TWITCH_CLIENT_ID || "",
        clientSecret: process.env.TWITCH_CLIENT_SECRET || "",
        redirectUrl: process.env.TWITCH_REDIRECT_URL || "",
        defaultBotId: process.env.TWITCH_DEFAULT_BOT_ID || "",
        paymentChannelId: process.env.TWITCH_PAYMENT_CHANNEL_ID || "",
        eventSubSecret: process.env.TWITCH_EVENTSUB_SECRET || "",
        eventSubHealthCheck: {
            // Explicit env var wins; otherwise on only for dev/prod so a local run never touches the shared Twitch app's subscriptions
            enabled: process.env.EVENTSUB_HEALTHCHECK_ENABLED
                ? process.env.EVENTSUB_HEALTHCHECK_ENABLED === "true"
                : environment !== Environment.Local,
            cron: process.env.EVENTSUB_HEALTHCHECK_CRON || "0 * * * *",
            // A stream counts as "started while the subscription was down" if it began within this window (interval + buffer)
            // Deleting subscriptions is opt-in: a wrong 'desired' set would otherwise unsubscribe live users
            deleteEnabled: process.env.EVENTSUB_HEALTHCHECK_DELETE_ENABLED === "true",
            liveLookbackMs: numberFromEnv("EVENTSUB_HEALTHCHECK_LIVE_LOOKBACK_MS", 65 * 60 * 1000),
            maxDeleteRatio: numberFromEnv("EVENTSUB_HEALTHCHECK_MAX_DELETE_RATIO", 0.3)
        },
        redemptionClaimTtlHours: numberFromEnv("REDEMPTION_CLAIM_TTL_HOURS", 24)
    },
    twitchGql: {
        clientId: process.env.TWITCH_GQL_CLIENT_ID || "",
        sha256Hash: process.env.TWITCH_GQL_SHA256_HASH || "",
        exportVideo: {
            sha256Hash: process.env.TWITCH_GQL_EXPORT_VIDEO_SHA256_HASH || "",
            oAuth: process.env.TWITCH_GQL_EXPORT_VIDEO_OAUTH || ""
        }
    },
    sightengine: {
        apiUser: process.env.SIGHTENGINE_API_USER || "",
        apiSecret: process.env.SIGHTENGINE_API_SECRET || ""
    },
    admin: {
        jwtSecret: process.env.ADMIN_JWT_SECRET || "",
        frontendOrigin: process.env.ADMIN_FRONTEND_ORIGIN || "",
        cookieDomain: process.env.ADMIN_COOKIE_DOMAIN || "",
        bootstrapEmail: process.env.BOOTSTRAP_ADMIN_EMAIL || "",
        bootstrapName: process.env.BOOTSTRAP_ADMIN_NAME || "",
        bootstrapRole: process.env.BOOTSTRAP_ADMIN_ROLE || "ADMIN"
    },
    googleAdmin: {
        clientId: process.env.GOOGLE_ADMIN_CLIENT_ID || "",
        clientSecret: process.env.GOOGLE_ADMIN_CLIENT_SECRET || "",
        redirectUrl: process.env.GOOGLE_ADMIN_REDIRECT_URL || ""
    },
    youtube: {
        clientId: process.env.YOUTUBE_CLIENT_ID || "",
        clientSecret: process.env.YOUTUBE_CLIENT_SECRET || "",
        redirectUrl: process.env.YOUTUBE_REDIRECT_URL || ""
    },
    discord: {
        clientId: process.env.DISCORD_CLIENT_ID || "",
        clientSecret: process.env.DISCORD_CLIENT_SECRET || "",
        redirectUrl: process.env.DISCORD_REDIRECT_URL || ""
    },
    spotify: {
        clientId: process.env.SPOTIFY_CLIENT_ID || "",
        clientSecret: process.env.SPOTIFY_CLIENT_SECRET || "",
        redirectUrl: process.env.SPOTIFY_REDIRECT_URL || ""
    },
    randomDbdPerk: {
        totalKillerPerkCount: numberFromEnv("RANDOM_DBD_PERK_TOTAL_KILLER_PERK_COUNT", 145),
        totalSurvivorPerkCount: numberFromEnv("RANDOM_DBD_PERK_TOTAL_SURVIVOR_PERK_COUNT", 180)
    },
    planQuota: {
        free: numberFromEnv("PLAN_QUOTA_FREE", 1),
        pro: numberFromEnv("PLAN_QUOTA_PRO", 10)
    },
    referral: {
        firstMilestoneCount: numberFromEnv("REFERRAL_FIRST_MILESTONE_COUNT", 1),
        secondMilestoneCount: numberFromEnv("REFERRAL_SECOND_MILESTONE_COUNT", 2),
        thirdMilestoneCount: numberFromEnv("REFERRAL_THIRD_MILESTONE_COUNT", 3)
    },
    uploads: {
        tokenTtlMinutes: numberFromEnv("UPLOAD_TOKEN_TTL_MINUTES", 10),
        // A large video can take a while to upload on a slow connection
        videoTokenTtlMinutes: numberFromEnv("UPLOAD_VIDEO_TOKEN_TTL_MINUTES", 15),
        signedUrlTtlMinutes: numberFromEnv("UPLOAD_SIGNED_URL_TTL_MINUTES", 60)
    },
    randomPool: {
        uploadMaxMb: numberFromEnv("RANDOM_POOL_UPLOAD_MAX_MB", 2)
    },
    reactiveReward: {
        maxReactions: numberFromEnv("REACTIVE_REWARD_MAX_REACTIONS", 50),
        firstPointReactions: numberFromEnv("REACTIVE_REWARD_FIRST_POINT_REACTIONS", 10),
        extraPointReactions: numberFromEnv("REACTIVE_REWARD_EXTRA_POINT_REACTIONS", 5),
        imageMaxMb: numberFromEnv("REACTIVE_REWARD_IMAGE_MAX_MB", 2),
        audioMaxMb: numberFromEnv("REACTIVE_REWARD_AUDIO_MAX_MB", 2),
        videoMaxMb: numberFromEnv("REACTIVE_REWARD_VIDEO_MAX_MB", 20),
        maxMediaSeconds: numberFromEnv("REACTIVE_REWARD_MAX_MEDIA_SECONDS", 30),
        redemptionDedupeHours: numberFromEnv("REACTIVE_REWARD_REDEMPTION_DEDUPE_HOURS", 24)
    },
    christmasTree: {
        maxOrnaments: numberFromEnv("CHRISTMAS_TREE_MAX_ORNAMENTS", 500),
        uploadMaxMb: numberFromEnv("CHRISTMAS_TREE_UPLOAD_MAX_MB", 2),
        uploadsPerMinute: numberFromEnv("CHRISTMAS_TREE_UPLOADS_PER_MINUTE", 60)
    },
    newYearCountdown: {
        targetAt: dateTimeFromEnv("NEW_YEAR_COUNTDOWN_TARGET_AT", "2027-01-01T00:00:00+07:00")
    },
    overlayQueue: {
        gapMs: numberFromEnv("OVERLAY_QUEUE_GAP_MS", 2_000),
        maxItems: numberFromEnv("OVERLAY_QUEUE_MAX_ITEMS", 100),
        firstWordFallbackMs: numberFromEnv("FIRST_WORD_FALLBACK_DURATION_MS", 8_000),
        clipTailMs: numberFromEnv("CLIP_SHOUTOUT_TAIL_MS", 3_000)
    },
    recap: {
        topViewers: numberFromEnv("RECAP_TOP_VIEWERS", 5),
        topRaiders: numberFromEnv("RECAP_TOP_RAIDERS", 3)
    },
    jobs: {
        tierAdjustmentCron: process.env.TIER_ADJUSTMENT_CRON || "0 6 * * *",
        tokenRefreshCron: process.env.TOKEN_REFRESH_CRON || "0 6 * * *"
    }
}

export default config;
