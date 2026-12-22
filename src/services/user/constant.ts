import config from "@/config";

export enum UserTier {
    FREE_TIER = 0,
    PRO_TIER = 1
}

/** Widget points a tier can use at once, before the streamer's own extra quota. */
export function planQuotaOfTier(tier: number): number {
    return tier >= UserTier.PRO_TIER ? config.planQuota.pro : config.planQuota.free;
}
