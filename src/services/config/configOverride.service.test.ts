import config from "@/config";
import { CONFIG_DEFINITIONS } from "@/config/definitions";
import { applyOverrides } from "@/config/overrides";
import { publisher, subscriber } from "@/libs/redis";
import ConfigOverrideRepository from "@/repositories/configOverride/configOverride.repository";
import type TbCron from "@/cron";
import ConfigOverrideService from "./configOverride.service";

jest.mock("@/libs/redis", () => ({ publisher: { publish: jest.fn() }, subscriber: { subscribe: jest.fn() } }));
jest.mock("@/libs/prisma", () => ({ prisma: {} }));

const cronDefinition = CONFIG_DEFINITIONS.find((definition) => definition.key === "TIER_ADJUSTMENT_CRON")!;
const row = (key: string, value: string) => ({ key, value, updated_by_id: null, updated_by: null, created_at: new Date(), updated_at: new Date() });

describe("ConfigOverrideService", () => {
    const repository = { list: jest.fn() };
    const cron = { restart: jest.fn(), stop: jest.fn() };
    let service: ConfigOverrideService;
    let receive: (message: string) => void;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.resetAllMocks();
        applyOverrides(new Map());
        repository.list.mockResolvedValue([]);
        (subscriber.subscribe as jest.Mock).mockImplementation(async (_channel, listener) => { receive = listener; });
        service = new ConfigOverrideService(repository as unknown as ConfigOverrideRepository, cron as unknown as TbCron);
    });

    afterEach(() => {
        service.stop();
        jest.useRealTimers();
    });

    it("applies saved values before it starts the cron jobs", async () => {
        repository.list.mockResolvedValue([row("TIER_ADJUSTMENT_CRON", "0 3 * * *")]);
        cron.restart.mockImplementation(() => expect(config.jobs.tierAdjustmentCron).toBe("0 3 * * *"));
        await service.start();
        expect(cron.restart).toHaveBeenCalledTimes(1);
    });

    it("starts with the defaults when the database is not ready, and catches up on the next reload", async () => {
        repository.list.mockRejectedValueOnce(new Error("relation does not exist"));
        await service.start();
        expect(config.planQuota.pro).toBe(10);
        expect(cron.restart).toHaveBeenCalledTimes(1);

        repository.list.mockResolvedValue([row("PLAN_QUOTA_PRO", "25")]);
        await jest.advanceTimersByTimeAsync(60_000);
        expect(config.planQuota.pro).toBe(25);
        expect(cron.restart).toHaveBeenCalledTimes(2);
        await jest.advanceTimersByTimeAsync(60_000);
        expect(cron.restart).toHaveBeenCalledTimes(2);
    });

    it("ignores one unreadable value and keeps the others", async () => {
        repository.list.mockResolvedValue([row("TWITCH_CLIENT_SECRET", "not-encrypted"), row("PLAN_QUOTA_PRO", "25"), row("REMOVED_KEY", "1")]);
        await service.start();
        expect(config.planQuota.pro).toBe(25);
        expect(config.twitch.clientSecret).toBe(process.env.TWITCH_CLIENT_SECRET || "");
    });

    it("keeps the running schedule on a plain save, and reschedules on save and restart", async () => {
        await service.start();
        repository.list.mockResolvedValue([row("TIER_ADJUSTMENT_CRON", "0 3 * * *")]);
        await service.publishChange(false);
        expect(cron.restart).toHaveBeenCalledTimes(1);
        expect(service.isWaitingForRestart(cronDefinition)).toBe(true);

        await service.publishChange(true);
        expect(cron.restart).toHaveBeenCalledTimes(2);
        expect(service.isWaitingForRestart(cronDefinition)).toBe(false);
    });

    it("follows changes announced by another instance, but not its own", async () => {
        await service.start();
        repository.list.mockResolvedValue([row("PLAN_QUOTA_PRO", "25")]);
        receive(JSON.stringify({ instanceId: "other", restartCron: true }));
        await jest.advanceTimersByTimeAsync(0);
        expect(config.planQuota.pro).toBe(25);
        expect(cron.restart).toHaveBeenCalledTimes(2);

        await service.publishChange(false);
        const loads = repository.list.mock.calls.length;
        receive((publisher.publish as jest.Mock).mock.calls[0][1]);
        await jest.advanceTimersByTimeAsync(0);
        expect(repository.list).toHaveBeenCalledTimes(loads);
    });

    it("does not let a slow older read replace a newer one", async () => {
        await service.start();
        let finishOldRead!: (rows: unknown[]) => void;
        repository.list.mockReturnValueOnce(new Promise((resolve) => { finishOldRead = resolve; }));
        repository.list.mockResolvedValue([row("PLAN_QUOTA_PRO", "25")]);
        const oldRead = service.publishChange(false);
        const newRead = service.publishChange(false);
        finishOldRead([row("PLAN_QUOTA_PRO", "15")]);
        await Promise.all([oldRead, newRead]);
        expect(config.planQuota.pro).toBe(25);
    });
});
