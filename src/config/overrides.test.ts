describe("config overrides", () => {
    const originalEnv = process.env;

    // The defaults are read when the module loads, so each case loads it again with its own environment
    async function loadWithEnv(env: Record<string, string>) {
        jest.resetModules();
        process.env = { ...originalEnv, PLAN_QUOTA_PRO: "", ...env };
        const { default: config } = await import("@/config");
        const { applyOverrides, getDefaultValue } = await import("./overrides");
        const { CONFIG_DEFINITIONS } = await import("./definitions");
        const proQuota = CONFIG_DEFINITIONS.find((definition) => definition.key === "PLAN_QUOTA_PRO")!;
        return { config, applyOverrides, getDefaultValue, proQuota };
    }

    afterEach(() => {
        process.env = originalEnv;
    });

    it("uses the admin value first, then the environment, then the code default", async () => {
        const withEnv = await loadWithEnv({ PLAN_QUOTA_PRO: "20" });
        withEnv.applyOverrides(new Map([["PLAN_QUOTA_PRO", 30]]));
        expect(withEnv.config.planQuota.pro).toBe(30);
        withEnv.applyOverrides(new Map());
        expect(withEnv.config.planQuota.pro).toBe(20);

        const withoutEnv = await loadWithEnv({});
        expect(withoutEnv.config.planQuota.pro).toBe(10);
    });

    it("keeps reporting the default while an override is active", async () => {
        const { applyOverrides, getDefaultValue, proQuota } = await loadWithEnv({ PLAN_QUOTA_PRO: "20" });
        applyOverrides(new Map([["PLAN_QUOTA_PRO", 30]]));
        expect(getDefaultValue(proQuota)).toBe(20);
    });

    it("keeps overrides that are false or zero", async () => {
        const { config, applyOverrides } = await loadWithEnv({ EVENTSUB_HEALTHCHECK_ENABLED: "true" });
        applyOverrides(new Map<string, boolean | number>([["EVENTSUB_HEALTHCHECK_ENABLED", false], ["PLAN_QUOTA_PRO", 0]]));
        expect(config.twitch.eventSubHealthCheck.enabled).toBe(false);
        expect(config.planQuota.pro).toBe(0);
    });

    it("ignores an environment number that is not a number", async () => {
        const { config } = await loadWithEnv({ PLAN_QUOTA_PRO: "ten" });
        expect(config.planQuota.pro).toBe(10);
    });
});
