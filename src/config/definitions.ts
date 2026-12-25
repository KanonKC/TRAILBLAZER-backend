import type Configurations from "./index";

/** Dot path of every leaf in the config object, e.g. `twitch.clientId`. */
type LeafPath<T> = {
    [K in keyof T & string]: T[K] extends string | number | boolean ? K : `${K}.${LeafPath<T[K]>}`;
}[keyof T & string];

export type ConfigPath = LeafPath<Configurations>;

export type ConfigFieldType = "string" | "url" | "secret" | "integer" | "decimal" | "boolean" | "cron" | "datetime";

export interface ConfigSection {
    id: string;
    title: string;
    description?: string;
}

export interface ConfigDefinition {
    /** The environment variable that holds the default; also the primary key of the stored override. */
    key: string;
    section: string;
    path: ConfigPath;
    type: ConfigFieldType;
    label: string;
    description?: string;
    unit?: string;
    min?: number;
    max?: number;
    /** The URL gets a path appended by the code, so it must not end with a slash. */
    isBaseUrl?: boolean;
    /** Read only when the scheduled jobs are (re)started, so a plain save does not take effect by itself. */
    needsCronRestart?: boolean;
}

export const CONFIG_SECTIONS: readonly ConfigSection[] = [
    { id: "plans", title: "Plans & Quota", description: "How many widget points each plan can use at once." },
    { id: "referral", title: "Referral", description: "How many invited friends unlock each reward. A reward is given at the moment a streamer reaches its number, so changes do not apply to streamers who are already past it." },
    { id: "twitch", title: "Twitch", description: "Client ID, client secret and redirect URL belong together. Change them in one save, or login stops working." },
    { id: "eventsub", title: "Twitch EventSub Health Check", description: "Finds EventSub subscriptions that dropped and subscribes them again." },
    { id: "twitch-gql", title: "Twitch GQL", description: "Used to fetch clip videos and to export videos. Twitch changes the hashes from time to time." },
    { id: "youtube", title: "YouTube", description: "The client ID must match the one the dashboard was built with." },
    { id: "discord", title: "Discord", description: "The client ID must match the one the dashboard was built with." },
    { id: "spotify", title: "Spotify", description: "The client ID must match the one the dashboard was built with." },
    { id: "image-moderation", title: "Image Moderation", description: "Sightengine account that checks the images viewers send." },
    { id: "random-dbd-perk", title: "Random DBD Perk", description: "Update these when Dead by Daylight adds perks." },
    { id: "reactive-reward", title: "Reactive Reward" },
    { id: "random-pool", title: "Random Pool" },
    { id: "christmas-tree", title: "Christmas Tree", description: "Limits of the public page where viewers decorate a streamer's tree." },
    { id: "new-year-countdown", title: "New Year Countdown" },
    { id: "overlay-queue", title: "Overlay Queue", description: "Pacing of the items shown on stream overlays." },
    { id: "recap", title: "Recap" },
    { id: "uploads", title: "Upload Links" },
    { id: "session", title: "Streamer Sessions & URLs" },
    { id: "jobs", title: "Jobs / Cron", description: "Times are in Asia/Bangkok." },
];

export const CONFIG_DEFINITIONS: readonly ConfigDefinition[] = [
    { key: "PLAN_QUOTA_FREE", section: "plans", path: "planQuota.free", type: "integer", min: 0, max: 1000, label: "Free plan quota", unit: "points" },
    { key: "PLAN_QUOTA_PRO", section: "plans", path: "planQuota.pro", type: "integer", min: 0, max: 1000, label: "Pro plan quota", unit: "points" },

    { key: "REFERRAL_FIRST_MILESTONE_COUNT", section: "referral", path: "referral.firstMilestoneCount", type: "integer", min: 1, max: 1000, label: "First reward (+1 widget quota)", unit: "friends" },
    { key: "REFERRAL_SECOND_MILESTONE_COUNT", section: "referral", path: "referral.secondMilestoneCount", type: "integer", min: 1, max: 1000, label: "Second reward (+15 MB storage)", unit: "friends" },
    { key: "REFERRAL_THIRD_MILESTONE_COUNT", section: "referral", path: "referral.thirdMilestoneCount", type: "integer", min: 1, max: 1000, label: "Third reward (+1 widget quota)", unit: "friends" },

    { key: "TWITCH_CLIENT_ID", section: "twitch", path: "twitch.clientId", type: "string", label: "Client ID", description: "Another Twitch app cannot use the tokens streamers already gave this one, so they all have to sign in again." },
    { key: "TWITCH_CLIENT_SECRET", section: "twitch", path: "twitch.clientSecret", type: "secret", label: "Client secret" },
    { key: "TWITCH_REDIRECT_URL", section: "twitch", path: "twitch.redirectUrl", type: "url", label: "OAuth redirect URL", description: "Must be registered in the Twitch developer console." },
    { key: "TWITCH_DEFAULT_BOT_ID", section: "twitch", path: "twitch.defaultBotId", type: "string", label: "Default bot user ID", description: "Twitch user ID that sends chat messages when a streamer has not chosen a sender." },
    { key: "TWITCH_PAYMENT_CHANNEL_ID", section: "twitch", path: "twitch.paymentChannelId", type: "string", label: "Payment channel user ID", description: "Subscribers of this Twitch channel get the Pro plan." },
    { key: "REDEMPTION_CLAIM_TTL_HOURS", section: "twitch", path: "twitch.redemptionClaimTtlHours", type: "integer", min: 1, max: 168, label: "Remember handled redemptions for", unit: "hours", description: "Stops one redemption that Twitch delivers twice from firing twice." },

    { key: "EVENTSUB_HEALTHCHECK_ENABLED", section: "eventsub", path: "twitch.eventSubHealthCheck.enabled", type: "boolean", label: "Run the health check", needsCronRestart: true },
    { key: "EVENTSUB_HEALTHCHECK_CRON", section: "eventsub", path: "twitch.eventSubHealthCheck.cron", type: "cron", label: "Schedule", needsCronRestart: true },
    { key: "EVENTSUB_HEALTHCHECK_LIVE_LOOKBACK_MS", section: "eventsub", path: "twitch.eventSubHealthCheck.liveLookbackMs", type: "integer", min: 60_000, max: 86_400_000, label: "Missed stream lookback", unit: "ms", description: "Streams that started within this window are handled late. Keep it a little longer than the time between two checks." },
    { key: "EVENTSUB_HEALTHCHECK_DELETE_ENABLED", section: "eventsub", path: "twitch.eventSubHealthCheck.deleteEnabled", type: "boolean", label: "Delete unneeded subscriptions", description: "Careful: a wrong deletion stops a live streamer's widgets until the next check." },
    { key: "EVENTSUB_HEALTHCHECK_MAX_DELETE_RATIO", section: "eventsub", path: "twitch.eventSubHealthCheck.maxDeleteRatio", type: "decimal", min: 0.3, max: 1, label: "Largest share deleted per check", description: "If a check wants to delete more than this share, it deletes nothing. 0.3 means 30%." },

    { key: "TWITCH_GQL_CLIENT_ID", section: "twitch-gql", path: "twitchGql.clientId", type: "string", label: "GQL client ID" },
    { key: "TWITCH_GQL_SHA256_HASH", section: "twitch-gql", path: "twitchGql.sha256Hash", type: "string", label: "Clip query hash" },
    { key: "TWITCH_GQL_EXPORT_VIDEO_SHA256_HASH", section: "twitch-gql", path: "twitchGql.exportVideo.sha256Hash", type: "string", label: "Export video query hash" },

    { key: "YOUTUBE_CLIENT_ID", section: "youtube", path: "youtube.clientId", type: "string", label: "Client ID" },
    { key: "YOUTUBE_CLIENT_SECRET", section: "youtube", path: "youtube.clientSecret", type: "secret", label: "Client secret" },
    { key: "YOUTUBE_REDIRECT_URL", section: "youtube", path: "youtube.redirectUrl", type: "url", label: "OAuth redirect URL" },
    { key: "DISCORD_CLIENT_ID", section: "discord", path: "discord.clientId", type: "string", label: "Client ID" },
    { key: "DISCORD_CLIENT_SECRET", section: "discord", path: "discord.clientSecret", type: "secret", label: "Client secret" },
    { key: "DISCORD_REDIRECT_URL", section: "discord", path: "discord.redirectUrl", type: "url", label: "OAuth redirect URL" },
    { key: "SPOTIFY_CLIENT_ID", section: "spotify", path: "spotify.clientId", type: "string", label: "Client ID" },
    { key: "SPOTIFY_CLIENT_SECRET", section: "spotify", path: "spotify.clientSecret", type: "secret", label: "Client secret" },
    { key: "SPOTIFY_REDIRECT_URL", section: "spotify", path: "spotify.redirectUrl", type: "url", label: "OAuth redirect URL" },

    { key: "SIGHTENGINE_API_USER", section: "image-moderation", path: "sightengine.apiUser", type: "string", label: "Sightengine API user" },
    { key: "SIGHTENGINE_API_SECRET", section: "image-moderation", path: "sightengine.apiSecret", type: "secret", label: "Sightengine API secret" },

    { key: "RANDOM_DBD_PERK_TOTAL_KILLER_PERK_COUNT", section: "random-dbd-perk", path: "randomDbdPerk.totalKillerPerkCount", type: "integer", min: 1, max: 10_000, label: "Killer perks in the game", unit: "perks" },
    { key: "RANDOM_DBD_PERK_TOTAL_SURVIVOR_PERK_COUNT", section: "random-dbd-perk", path: "randomDbdPerk.totalSurvivorPerkCount", type: "integer", min: 1, max: 10_000, label: "Survivor perks in the game", unit: "perks" },

    { key: "REACTIVE_REWARD_MAX_REACTIONS", section: "reactive-reward", path: "reactiveReward.maxReactions", type: "integer", min: 1, max: 1000, label: "Reactions per widget", unit: "reactions" },
    { key: "REACTIVE_REWARD_FIRST_POINT_REACTIONS", section: "reactive-reward", path: "reactiveReward.firstPointReactions", type: "integer", min: 1, max: 1000, label: "Active reactions for the first point", unit: "reactions" },
    { key: "REACTIVE_REWARD_EXTRA_POINT_REACTIONS", section: "reactive-reward", path: "reactiveReward.extraPointReactions", type: "integer", min: 1, max: 1000, label: "Active reactions for each extra point", unit: "reactions" },
    { key: "REACTIVE_REWARD_IMAGE_MAX_MB", section: "reactive-reward", path: "reactiveReward.imageMaxMb", type: "integer", min: 1, max: 100, label: "Largest image", unit: "MB", description: "The dashboard has its own upload check and text, which this does not change." },
    { key: "REACTIVE_REWARD_AUDIO_MAX_MB", section: "reactive-reward", path: "reactiveReward.audioMaxMb", type: "integer", min: 1, max: 100, label: "Largest audio file", unit: "MB" },
    { key: "REACTIVE_REWARD_VIDEO_MAX_MB", section: "reactive-reward", path: "reactiveReward.videoMaxMb", type: "integer", min: 1, max: 100, label: "Largest video", unit: "MB" },
    { key: "REACTIVE_REWARD_MAX_MEDIA_SECONDS", section: "reactive-reward", path: "reactiveReward.maxMediaSeconds", type: "integer", min: 1, max: 600, label: "Longest audio or video", unit: "seconds" },
    { key: "REACTIVE_REWARD_REDEMPTION_DEDUPE_HOURS", section: "reactive-reward", path: "reactiveReward.redemptionDedupeHours", type: "integer", min: 1, max: 168, label: "Ignore a repeated redemption for", unit: "hours" },

    { key: "RANDOM_POOL_UPLOAD_MAX_MB", section: "random-pool", path: "randomPool.uploadMaxMb", type: "integer", min: 1, max: 100, label: "Largest upload", unit: "MB", description: "The dashboard also stops files over 2 MB on its own, so a higher number needs a dashboard change too." },

    { key: "CHRISTMAS_TREE_MAX_ORNAMENTS", section: "christmas-tree", path: "christmasTree.maxOrnaments", type: "integer", min: 1, max: 5000, label: "Decorations per tree", unit: "decorations", description: "A full tree takes no new viewers. Those already on it can still edit theirs." },
    { key: "CHRISTMAS_TREE_UPLOAD_MAX_MB", section: "christmas-tree", path: "christmasTree.uploadMaxMb", type: "integer", min: 1, max: 20, label: "Largest upload", unit: "MB", description: "The page also stops pictures over 2 MB on its own, so a higher number needs a frontend change too." },
    { key: "CHRISTMAS_TREE_UPLOADS_PER_MINUTE", section: "christmas-tree", path: "christmasTree.uploadsPerMinute", type: "integer", min: 1, max: 1000, label: "Uploads per tree each minute", unit: "uploads", description: "Every upload is a paid Sightengine check." },

    { key: "NEW_YEAR_COUNTDOWN_TARGET_AT", section: "new-year-countdown", path: "newYearCountdown.targetAt", type: "datetime", label: "Counts down to", description: "Thai time, the same for every streamer. Overlays that are open follow within a minute or so. The dashboard text that says 1 January 2027 does not change." },

    { key: "OVERLAY_QUEUE_GAP_MS", section: "overlay-queue", path: "overlayQueue.gapMs", type: "integer", min: 0, max: 60_000, label: "Pause between two items", unit: "ms" },
    { key: "OVERLAY_QUEUE_MAX_ITEMS", section: "overlay-queue", path: "overlayQueue.maxItems", type: "integer", min: 1, max: 10_000, label: "Items waiting per widget", unit: "items", description: "Events past this number are dropped." },
    { key: "FIRST_WORD_FALLBACK_DURATION_MS", section: "overlay-queue", path: "overlayQueue.firstWordFallbackMs", type: "integer", min: 1000, max: 60_000, label: "First Word length when unknown", unit: "ms", description: "Used for audio files without a recorded length." },
    { key: "CLIP_SHOUTOUT_TAIL_MS", section: "overlay-queue", path: "overlayQueue.clipTailMs", type: "integer", min: 0, max: 60_000, label: "Extra time after a clip", unit: "ms" },

    { key: "RECAP_TOP_VIEWERS", section: "recap", path: "recap.topViewers", type: "integer", min: 1, max: 50, label: "Top viewers listed", unit: "people" },
    { key: "RECAP_TOP_RAIDERS", section: "recap", path: "recap.topRaiders", type: "integer", min: 1, max: 50, label: "Top raiders listed", unit: "people" },

    { key: "UPLOAD_TOKEN_TTL_MINUTES", section: "uploads", path: "uploads.tokenTtlMinutes", type: "integer", min: 5, max: 1440, label: "Time to finish an image or audio upload", unit: "minutes" },
    { key: "UPLOAD_VIDEO_TOKEN_TTL_MINUTES", section: "uploads", path: "uploads.videoTokenTtlMinutes", type: "integer", min: 5, max: 1440, label: "Time to finish a video upload", unit: "minutes" },
    // S3 refuses to sign a URL for longer than 7 days
    { key: "UPLOAD_SIGNED_URL_TTL_MINUTES", section: "uploads", path: "uploads.signedUrlTtlMinutes", type: "integer", min: 5, max: 10_080, label: "Media link lifetime", unit: "minutes" },

    { key: "ACCESS_TOKEN_TTL_MINUTES", section: "session", path: "session.accessTokenTtlMinutes", type: "integer", min: 1, max: 1440, label: "Access token lifetime", unit: "minutes", description: "Applies to streamers from their next sign-in or refresh. Admin sessions are not affected." },
    { key: "REFRESH_TOKEN_TTL_DAYS", section: "session", path: "session.refreshTokenTtlDays", type: "integer", min: 1, max: 365, label: "Stay signed in for", unit: "days" },
    { key: "FRONTEND_ORIGIN", section: "session", path: "frontendOrigin", type: "url", isBaseUrl: true, label: "Dashboard URL", description: "Streamers land here after signing in." },
    { key: "CDN_ORIGIN", section: "session", path: "cdnOrigin", type: "url", isBaseUrl: true, label: "CDN URL", description: "Used for widget icons uploaded from now on." },

    { key: "TIER_ADJUSTMENT_CRON", section: "jobs", path: "jobs.tierAdjustmentCron", type: "cron", label: "Tier adjustment", description: "Updates expired tiers and the widgets they allow.", needsCronRestart: true },
    { key: "TOKEN_REFRESH_CRON", section: "jobs", path: "jobs.tokenRefreshCron", type: "cron", label: "Linked account token refresh", description: "Refreshes tokens that expire within 24 hours.", needsCronRestart: true },
];

export const CRON_TIME_ZONE = "Asia/Bangkok";
