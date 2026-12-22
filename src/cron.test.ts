import config from "@/config";
import { applyOverrides } from "@/config/overrides";
import TbCron from "./cron";

jest.mock("@/libs/redis", () => ({ __esModule: true, default: {}, TTL: {} }));
jest.mock("@/libs/prisma", () => ({ prisma: {}, pool: {} }));

describe("TbCron", () => {
    const users = { bulkAdjustTierAndWidgets: jest.fn() };
    const linkedAccounts = { refreshExpiringTokens: jest.fn() };
    const reconciler = { run: jest.fn() };
    let cron: TbCron;

    beforeEach(() => {
        jest.useFakeTimers({ now: new Date("2026-12-22T00:00:30Z") });
        jest.resetAllMocks();
        applyOverrides(new Map());
        config.twitch.eventSubHealthCheck.enabled = false;
        cron = new TbCron(users as never, linkedAccounts as never, reconciler as never);
    });

    afterEach(() => {
        cron.stop();
        jest.useRealTimers();
    });

    it("replaces the old schedule instead of adding to it", async () => {
        config.jobs.tierAdjustmentCron = "* * * * *";
        cron.restart();
        cron.restart();
        await jest.advanceTimersByTimeAsync(60_000);
        expect(users.bulkAdjustTierAndWidgets).toHaveBeenCalledTimes(1);

        config.jobs.tierAdjustmentCron = "0 6 * * *";
        cron.restart();
        await jest.advanceTimersByTimeAsync(5 * 60_000);
        expect(users.bulkAdjustTierAndWidgets).toHaveBeenCalledTimes(1);
    });

    it("runs the health check only while it is enabled", async () => {
        config.twitch.eventSubHealthCheck.cron = "* * * * *";
        cron.restart();
        await jest.advanceTimersByTimeAsync(60_000);
        expect(reconciler.run).not.toHaveBeenCalled();
        config.twitch.eventSubHealthCheck.enabled = true;
        cron.restart();
        await jest.advanceTimersByTimeAsync(60_000);
        expect(reconciler.run).toHaveBeenCalledTimes(1);
    });

    it("still schedules the other jobs when one expression is invalid or one run fails", async () => {
        config.jobs.tierAdjustmentCron = "nonsense";
        config.jobs.tokenRefreshCron = "* * * * *";
        linkedAccounts.refreshExpiringTokens.mockRejectedValue(new Error("down"));
        cron.restart();
        await jest.advanceTimersByTimeAsync(2 * 60_000);
        expect(linkedAccounts.refreshExpiringTokens).toHaveBeenCalledTimes(2);
    });
});
