import config from "@/config";
import { decryptSecret, encryptSecret } from "@/libs/secretBox";
import ConfigOverrideRepository from "@/repositories/configOverride/configOverride.repository";
import ConfigOverrideService from "@/services/config/configOverride.service";
import AdminConfigService from "./adminConfig.service";
import { InvalidConfigError } from "./error";
import { AdminConfigResponse } from "./response";

jest.mock("@/libs/redis", () => ({ publisher: {}, subscriber: {} }));
jest.mock("@/libs/prisma", () => ({ prisma: {} }));

const SECRET = "admin-typed-secret";
const row = (key: string, value: string) => ({ key, value, updated_by_id: "admin-1", updated_by: { name: "Kanon" }, created_at: new Date(), updated_at: new Date("2026-12-22T00:00:00Z") });
const fieldOf = (response: AdminConfigResponse, key: string) => response.sections.flatMap((section) => section.fields).find((field) => field.key === key)!;

describe("AdminConfigService", () => {
    const repository = { list: jest.fn(), applyChanges: jest.fn() };
    const overrides = { publishChange: jest.fn(), isWaitingForRestart: jest.fn().mockReturnValue(false) };
    let service: AdminConfigService;

    beforeEach(() => {
        jest.clearAllMocks();
        config.configEncryptionKey = "k".repeat(32);
        repository.list.mockResolvedValue([]);
        service = new AdminConfigService(repository as unknown as ConfigOverrideRepository, overrides as unknown as ConfigOverrideService);
    });

    it("shows the default next to the saved value", async () => {
        repository.list.mockResolvedValue([row("PLAN_QUOTA_PRO", "25")]);
        const response = await service.list();
        expect(fieldOf(response, "PLAN_QUOTA_PRO")).toMatchObject({ default_value: "10", override_value: "25", is_overridden: true, updated_by: "Kanon" });
        expect(fieldOf(response, "PLAN_QUOTA_FREE")).toMatchObject({ default_value: "1", override_value: null, is_overridden: false, default_source: "code" });
    });

    it("never lists a secret, only whether it is set", async () => {
        repository.list.mockResolvedValue([row("SIGHTENGINE_API_SECRET", encryptSecret(SECRET, "SIGHTENGINE_API_SECRET"))]);
        const response = await service.list();
        expect(fieldOf(response, "SIGHTENGINE_API_SECRET")).toMatchObject({ default_value: null, override_value: null, is_overridden: true, is_unreadable: false });
        expect(JSON.stringify(response)).not.toContain(SECRET);
    });

    it("encrypts a secret before it is stored", async () => {
        await service.update({ changes: [{ key: "SIGHTENGINE_API_SECRET", value: SECRET }], restart_cron: false }, "admin-1");
        const [[change]] = repository.applyChanges.mock.calls[0];
        expect(change.storedValue).not.toContain(SECRET);
        expect(decryptSecret(change.storedValue, "SIGHTENGINE_API_SECRET")).toBe(SECRET);
    });

    it("refuses to store a secret without an encryption key, but still allows a reset", async () => {
        config.configEncryptionKey = "";
        await expect(service.update({ changes: [{ key: "SIGHTENGINE_API_SECRET", value: SECRET }], restart_cron: false }, "admin-1")).rejects.toThrow(InvalidConfigError);
        await service.update({ changes: [{ key: "SIGHTENGINE_API_SECRET", value: null }], restart_cron: false }, "admin-1");
        expect(repository.applyChanges).toHaveBeenCalledWith([{ key: "SIGHTENGINE_API_SECRET", storedValue: null }], "admin-1", undefined);
    });

    it("saves nothing when one value is wrong, and names every wrong field", async () => {
        const changes = [{ key: "PLAN_QUOTA_PRO", value: "25" }, { key: "TIER_ADJUSTMENT_CRON", value: "tomorrow" }, { key: "JWT_SECRET", value: "x" }];
        const error: InvalidConfigError = await service.update({ changes, restart_cron: true }, "admin-1").catch((thrown) => thrown);
        expect(error).toBeInstanceOf(InvalidConfigError);
        expect(error.fieldErrors.map((fieldError) => fieldError.key)).toEqual(["TIER_ADJUSTMENT_CRON", "JWT_SECRET"]);
        expect(repository.applyChanges).not.toHaveBeenCalled();
        expect(overrides.publishChange).not.toHaveBeenCalled();
    });

    it("passes on whether the cron jobs restart, also when nothing else changed", async () => {
        await service.update({ changes: [], restart_cron: true }, "admin-1");
        expect(repository.applyChanges).not.toHaveBeenCalled();
        expect(overrides.publishChange).toHaveBeenCalledWith(true, undefined);
    });

    it("reveals one secret, and only secrets", async () => {
        repository.list.mockResolvedValue([row("SIGHTENGINE_API_SECRET", encryptSecret(SECRET, "SIGHTENGINE_API_SECRET"))]);
        await expect(service.revealSecret("SIGHTENGINE_API_SECRET", "admin-1")).resolves.toMatchObject({ override_value: SECRET });
        await expect(service.revealSecret("PLAN_QUOTA_PRO", "admin-1")).rejects.toMatchObject({ status: 400 });
        await expect(service.revealSecret("JWT_SECRET", "admin-1")).rejects.toMatchObject({ status: 404 });
    });

    it("marks a secret that can no longer be decrypted", async () => {
        repository.list.mockResolvedValue([row("SIGHTENGINE_API_SECRET", encryptSecret(SECRET, "SIGHTENGINE_API_SECRET"))]);
        config.configEncryptionKey = "another-key-that-is-32-characters-long";
        expect(fieldOf(await service.list(), "SIGHTENGINE_API_SECRET")).toMatchObject({ is_overridden: true, is_unreadable: true });
    });
});
