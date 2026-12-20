import RecapService, { periodOfYear } from "./recap.service";
import RecapRepository from "@/repositories/recap/recap.repository";

function buildService(overrides: Partial<Record<keyof RecapRepository, jest.Mock>>) {
    const repository = {
        countActivationsBySlug: jest.fn().mockResolvedValue([]),
        topActors: jest.fn().mockResolvedValue([]),
        widgetTypeAppearances: jest.fn().mockResolvedValue(new Map()),
        profileStats: jest.fn().mockResolvedValue({ memberSince: new Date('2025-03-01T00:00:00Z'), widgetCount: 0, uploadedFileCount: 0, uploadedSizeKb: 0, audioDurationMs: 0 }),
        ...overrides,
    } as unknown as RecapRepository;
    return { service: new RecapService(repository), repository };
}

describe("RecapService", () => {
    it("uses Bangkok midnight as the year boundary", () => {
        const period = periodOfYear(2026);
        expect(period.start.toISOString()).toBe("2025-12-31T17:00:00.000Z");
        expect(period.end.toISOString()).toBe("2026-12-31T17:00:00.000Z");
    });

    it("returns an empty recap when nothing ran that year", async () => {
        const { service } = buildService({});
        const recap = await service.getRecap("user-1", 2026, "tx");
        expect(recap.totalActivations).toBe(0);
        expect(recap.topWidget).toBeNull();
        expect(recap.greeting).toBeNull();
        expect(recap.deadByDaylight).toBeNull();
        expect(recap.profile).toBeNull();
    });

    it("builds sections only for widgets that ran", async () => {
        const { service, repository } = buildService({
            countActivationsBySlug: jest.fn().mockResolvedValue([
                { slug: "first-word", count: 30 },
                { slug: "random-dbd-perk", count: 5 },
                { slug: null, count: 2 },
            ]),
            topActors: jest.fn().mockResolvedValue([{ name: "mint", count: 9 }]),
            widgetTypeAppearances: jest.fn().mockResolvedValue(new Map([["first-word", { displayName: "Greeting Message", themeColor: "#3b82f6" }]])),
        });
        const recap = await service.getRecap("user-1", 2026, "tx");
        expect(recap.totalActivations).toBe(37);
        expect(recap.topWidget).toEqual({ name: "Greeting Message", count: 30 });
        expect(recap.greeting).toEqual({ count: 30, topViewers: [{ name: "mint", count: 9 }] });
        expect(recap.widgetColors).toEqual({ "first-word": "#3b82f6" });
        expect(recap.clipShoutout).toBeNull();
        expect(recap.dropImage).toBeNull();
        expect(recap.deadByDaylight).toEqual({ killerCount: null, perkCount: 5 });
        expect(repository.topActors).toHaveBeenCalledTimes(1);
    });

    it("summarises the channel itself", async () => {
        const { service } = buildService({
            countActivationsBySlug: jest.fn().mockResolvedValue([{ slug: "first-word", count: 3 }]),
            profileStats: jest.fn().mockResolvedValue({ memberSince: new Date("2025-03-01T00:00:00Z"), widgetCount: 6, uploadedFileCount: 12, uploadedSizeKb: 5300, audioDurationMs: 93000 }),
        });
        const recap = await service.getRecap("user-1", 2026, "tx");
        expect(recap.profile).toEqual({ memberSince: "2025-03-01T00:00:00.000Z", widgetCount: 6, uploadedFileCount: 12, uploadedSizeMb: 5.2, audioDurationMs: 93000 });
    });

    it("fails when the user no longer exists", async () => {
        const { service } = buildService({
            countActivationsBySlug: jest.fn().mockResolvedValue([{ slug: "first-word", count: 3 }]),
            profileStats: jest.fn().mockResolvedValue(null),
        });
        await expect(service.getRecap("user-1", 2026, "tx")).rejects.toThrow("User not found");
    });
});
