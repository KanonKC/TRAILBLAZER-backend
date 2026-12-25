import { Environment } from "@/constants/environment";

export default interface Configurations {
    env: Environment;
    origin: string;
    rootDomain: string;
    cdnOrigin: string;
    cdnBucketName: string;
    jwtSecret: string;
    cookieSecret: string;
    frontendOrigin: string;
    /** Encrypts the secrets that admins save in the database. Empty = secrets cannot be saved there. */
    configEncryptionKey: string;
    session: {
        accessTokenTtlMinutes: number;
        refreshTokenTtlDays: number;
    }
    twitch: {
        clientId: string;
        clientSecret: string;
        redirectUrl: string;
        defaultBotId: string;
        paymentChannelId: string;
        /** Shared HMAC secret for every EventSub webhook subscription we create; signed routes verify with it. */
        eventSubSecret: string;
        eventSubHealthCheck: {
            enabled: boolean;
            cron: string;
            liveLookbackMs: number;
            deleteEnabled: boolean;
            maxDeleteRatio: number;
        };
        redemptionClaimTtlHours: number;
    }
    twitchGql: {
        clientId: string;
        sha256Hash: string;
        exportVideo: {
            sha256Hash: string;
            oAuth: string;
        }
    }
    sightengine: {
        apiUser: string;
        apiSecret: string;
    }
    admin: {
        jwtSecret: string;
        frontendOrigin: string;
        cookieDomain: string;
        bootstrapEmail: string;
        bootstrapName: string;
        bootstrapRole: string;
    }
    googleAdmin: {
        clientId: string;
        clientSecret: string;
        redirectUrl: string;
    }
    youtube: {
        clientId: string;
        clientSecret: string;
        redirectUrl: string;
    }
    discord: {
        clientId: string;
        clientSecret: string;
        redirectUrl: string;
    }
    spotify: {
        clientId: string;
        clientSecret: string;
        redirectUrl: string;
    }
    randomDbdPerk: {
        totalKillerPerkCount: number;
        totalSurvivorPerkCount: number;
    }
    planQuota: {
        free: number;
        pro: number;
    }
    referral: {
        firstMilestoneCount: number;
        secondMilestoneCount: number;
        thirdMilestoneCount: number;
    }
    uploads: {
        tokenTtlMinutes: number;
        videoTokenTtlMinutes: number;
        signedUrlTtlMinutes: number;
    }
    randomPool: {
        uploadMaxMb: number;
    }
    reactiveReward: {
        maxReactions: number;
        firstPointReactions: number;
        extraPointReactions: number;
        imageMaxMb: number;
        audioMaxMb: number;
        videoMaxMb: number;
        maxMediaSeconds: number;
        redemptionDedupeHours: number;
    }
    christmasTree: {
        maxOrnaments: number;
        uploadMaxMb: number;
        uploadsPerMinute: number;
    }
    newYearCountdown: {
        /** ISO date and time in Thai time, e.g. 2027-01-01T00:00:00+07:00. */
        targetAt: string;
    }
    overlayQueue: {
        gapMs: number;
        maxItems: number;
        firstWordFallbackMs: number;
        clipTailMs: number;
    }
    recap: {
        topViewers: number;
        topRaiders: number;
    }
    jobs: {
        tierAdjustmentCron: string;
        tokenRefreshCron: string;
    }
}
