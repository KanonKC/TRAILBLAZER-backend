import config from "@/config";
import crypto from "crypto";
import TLogger, { Layer } from "@/logging/logger";
import ReferralRepository from "@/repositories/referral/referral.repository";
import UserService from "../user/user.service";
import { prisma } from "@/libs/prisma";

export default class ReferralService {
    private readonly referralRepository: ReferralRepository;
    private readonly logger: TLogger;
    private readonly userService: UserService;

    constructor(referralRepository: ReferralRepository, userService: UserService) {
        this.referralRepository = referralRepository;
        this.logger = new TLogger(Layer.SERVICE);
        this.userService = userService;
    }

    /**
     * Generates or retrieves a unique referral code for a user based on their Twitch ID.
     */
    async getOrCreateCode(userId: string, twitchId: string, transactionId?: string): Promise<string> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.referral.getOrCreateCode", transactionId);
        const existing = await this.referralRepository.getReferralCodeByUserId(userId, transactionId);
        if (existing) return existing.code;

        // Generate a code based on Twitch ID
        const code = crypto
            .createHash("md5")
            .update(twitchId)
            .digest("hex")
            .substring(0, 10)
            .toUpperCase();

        const referralCode = await this.referralRepository.getOrCreateReferralCode(userId, code, transactionId);
        return referralCode.code;
    }

    /**
     * Processes a referral when a new user registers using a referral link.
     */
    async handleReferralRegistration(code: string, refereeId: string, transactionId?: string): Promise<void> {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.referral.handleReferralRegistration", transactionId);
        logger.info({ message: "Processing referral registration", data: { code, refereeId } });

        try {
            await prisma.$transaction(async (tx) => {
                // 1. Resolve code to referrer
                const referralCode = await this.referralRepository.getReferralCodeByCode(code, transactionId);
                if (!referralCode) {
                    this.logger.warn({ message: "Invalid referral code", data: { code } });
                    return;
                }

                const referrerId = referralCode.user_id;

                // Prevent self-referral (though unlikely with Twitch OAuth, good to have)
                if (referrerId === refereeId) {
                    this.logger.warn({ message: "User tried to refer themselves", data: { referrerId, refereeId } });
                    return;
                }

                // 2. Create referral record (will fail if referee already referred due to @unique)
                try {
                    await this.referralRepository.createReferral(referrerId, refereeId, tx, transactionId);
                } catch (error) {
                    this.logger.warn({ message: "Referee already referred or error creating record", error: error as Error });
                    return;
                }

                // 3. Apply Referee Reward (+1 widget quota)
                // TODO: If createReferral succeeds but the
                // subsequent userService.update for rewards fails,
                // the user will have a referral record but no reward
                await this.userService.update(refereeId, {
                    extra_widget_quota: {
                        increment: 1
                    } as any // Prisma increment
                }, tx, transactionId);
                this.logger.info({ message: "Applied referee reward", data: { refereeId } });

                // 4. Apply Inviter Rewards (Milestones, see config.referral)
                // TODO: If a reward fails to apply for count 1, it won't be 
                // re-evaluated when count becomes 2.
                const referralCount = await this.referralRepository.countReferralsByReferrerId(referrerId, tx, transactionId);

                const { firstMilestoneCount, secondMilestoneCount, thirdMilestoneCount } = config.referral;
                // Counted instead of chained with else-if: an admin may put two rewards at the same number
                const widgetQuota = [firstMilestoneCount, thirdMilestoneCount].filter((count) => count === referralCount).length;
                const inviterUpdate: any = {};
                if (widgetQuota > 0) inviterUpdate.extra_widget_quota = { increment: widgetQuota };
                if (referralCount === secondMilestoneCount) inviterUpdate.max_storage_mb = { increment: 15 };

                if (Object.keys(inviterUpdate).length > 0) {
                    await this.userService.update(referrerId, inviterUpdate, tx, transactionId);
                    this.logger.info({
                        message: "Applied inviter milestone reward",
                        data: { referrerId, referralCount, reward: inviterUpdate }
                    });
                }
            });
        } catch (error) {
            logger.error({ message: "Failed to process referral registration", error: error as Error });
        }
    }

    async getReferralStatus(userId: string, transactionId?: string) {
        let logger: TLogger = this.logger;
        logger = this.logger.setContext("service.referral.getReferralStatus", transactionId);
        const count = await this.referralRepository.countReferralsByReferrerId(userId, transactionId);
        const referralCode = await this.referralRepository.getReferralCodeByUserId(userId, transactionId);

        return {
            count,
            code: referralCode?.code || null,
            milestones: [
                { count: config.referral.firstMilestoneCount, reward: "+1 Widget Quota" },
                { count: config.referral.secondMilestoneCount, reward: "+15 MB Storage" },
                { count: config.referral.thirdMilestoneCount, reward: "+1 Widget Quota" },
            ].map((milestone) => ({ ...milestone, reached: count >= milestone.count }))
        };
    }
}
