import config from "@/config";
import { applyOverrides } from "@/config/overrides";
import ReferralRepository from "@/repositories/referral/referral.repository";
import UserService from "../user/user.service";
import ReferralService from "./referral.service";

jest.mock("@/libs/redis", () => ({ __esModule: true, default: {}, TTL: {} }));
jest.mock("@/libs/prisma", () => ({ prisma: { $transaction: (run: (transaction: unknown) => unknown) => run({}) } }));

describe("ReferralService milestones", () => {
    const repository = {
        getReferralCodeByCode: jest.fn().mockResolvedValue({ user_id: "referrer" }),
        createReferral: jest.fn(),
        countReferralsByReferrerId: jest.fn(),
        getReferralCodeByUserId: jest.fn().mockResolvedValue({ code: "CODE" }),
    };
    const users = { update: jest.fn() };
    const service = new ReferralService(repository as unknown as ReferralRepository, users as unknown as UserService);

    async function rewardAt(referralCount: number) {
        users.update.mockClear();
        repository.countReferralsByReferrerId.mockResolvedValue(referralCount);
        await service.handleReferralRegistration("CODE", "referee");
        return users.update.mock.calls.find(([userId]) => userId === "referrer")?.[1];
    }

    afterEach(() => applyOverrides(new Map()));

    it("rewards the first, second and third friend by default", async () => {
        expect(await rewardAt(1)).toEqual({ extra_widget_quota: { increment: 1 } });
        expect(await rewardAt(2)).toEqual({ max_storage_mb: { increment: 15 } });
        expect(await rewardAt(3)).toEqual({ extra_widget_quota: { increment: 1 } });
        expect(await rewardAt(4)).toBeUndefined();
    });

    it("follows changed numbers and gives every reward that shares a number", async () => {
        Object.assign(config.referral, { firstMilestoneCount: 5, secondMilestoneCount: 5, thirdMilestoneCount: 5 });
        expect(await rewardAt(1)).toBeUndefined();
        expect(await rewardAt(5)).toEqual({ extra_widget_quota: { increment: 2 }, max_storage_mb: { increment: 15 } });
        expect((await service.getReferralStatus("referrer")).milestones.map(({ count, reached }) => [count, reached])).toEqual([[5, true], [5, true], [5, true]]);
    });
});
