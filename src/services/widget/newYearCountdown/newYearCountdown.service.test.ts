import config from "@/config";
import { publisher } from "@/libs/redis";
import NewYearCountdownRepository from "@/repositories/newYearCountdown/newYearCountdown.repository";
import { updateNewYearCountdownSchema } from "@/controllers/newYearCountdown/schemas";
import WidgetService, { WidgetEnableHandler } from "../widget.service";
import NewYearCountdownService, { COUNTDOWN_CHANNEL } from "./newYearCountdown.service";
import { DEFAULT_COUNTDOWN_STYLE } from "./style";

jest.mock("@/libs/redis", () => ({ __esModule: true, default: {}, publisher: { publish: jest.fn() }, TTL: {} }));

const user = { id: "user-1", twitchId: "twitch-1" };
const countdown = {
    id: "countdown-1",
    widget_id: "widget-1",
    style: DEFAULT_COUNTDOWN_STYLE,
    finished_message: null,
    widget: { id: "widget-1", owner_id: user.id, enabled: true, overlay_key: "secret" },
};

describe("NewYearCountdownService", () => {
    let repository: { create: jest.Mock; getByOwnerId: jest.Mock; update: jest.Mock };
    let widgetService: Record<string, jest.Mock>;
    let enableHandler: WidgetEnableHandler;
    let service: NewYearCountdownService;

    beforeEach(() => {
        jest.clearAllMocks();
        repository = {
            create: jest.fn().mockResolvedValue(countdown),
            getByOwnerId: jest.fn().mockResolvedValue(countdown),
            update: jest.fn().mockResolvedValue(countdown),
        };
        widgetService = {
            registerEnableHandler: jest.fn((_slug, handler) => { enableHandler = handler; }),
            authorizeWidgetType: jest.fn(),
            authorizeOwnership: jest.fn(),
            setInitialEnabled: jest.fn(),
            updateOverlayKey: jest.fn(),
            delete: jest.fn(),
        };
        service = new NewYearCountdownService(
            repository as unknown as NewYearCountdownRepository,
            widgetService as unknown as WidgetService
        );
    });

    it("targets midnight on 1 January 2027 in Thailand, unless an admin changes it", async () => {
        const defaultTarget = config.newYearCountdown.targetAt;
        expect(new Date(defaultTarget).toISOString()).toBe("2026-12-31T17:00:00.000Z");
        config.newYearCountdown.targetAt = "2028-01-01T00:00:00+07:00";
        try {
            await expect(service.getOverlayConfig(user.id)).resolves.toMatchObject({ target_at: "2028-01-01T00:00:00+07:00" });
            await expect(service.getByUserId(user.id)).resolves.toMatchObject({ target_at: "2028-01-01T00:00:00+07:00" });
        } finally {
            config.newYearCountdown.targetAt = defaultTarget;
        }
    });

    it("creates one countdown per streamer with the default style", async () => {
        repository.getByOwnerId.mockResolvedValueOnce(null);
        const created = await service.create(user, "tx");
        expect(repository.create).toHaveBeenCalledWith(
            expect.objectContaining({ owner_id: user.id, twitch_id: user.twitchId, style: DEFAULT_COUNTDOWN_STYLE }), "tx");
        expect(widgetService.setInitialEnabled).toHaveBeenCalledWith("widget-1", user.id, "tx");
        expect(created.target_at).toBe(config.newYearCountdown.targetAt);

        await expect(service.create(user)).rejects.toMatchObject({ status: 400 });
    });

    it("rejects a streamer who does not own the widget", async () => {
        widgetService.authorizeOwnership.mockRejectedValue(new Error("not the owner"));
        await expect(service.update(user.id, { finished_message: "hi" })).rejects.toThrow("not the owner");
        await expect(service.delete(user.id)).rejects.toThrow("not the owner");
        expect(repository.update).not.toHaveBeenCalled();
        expect(widgetService.delete).not.toHaveBeenCalled();
    });

    it("reports a missing countdown as not found", async () => {
        repository.getByOwnerId.mockResolvedValue(null);
        await expect(service.getByUserId(user.id)).rejects.toMatchObject({ status: 404 });
    });

    it("tells open overlays about saves, switching on or off, and a new key", async () => {
        const changed = JSON.stringify({ userId: user.id, type: "config" });
        const revoked = JSON.stringify({ userId: user.id, type: "revoked" });
        await service.update(user.id, { finished_message: "hi" });
        expect(publisher.publish).toHaveBeenLastCalledWith(COUNTDOWN_CHANNEL, changed);
        await service.refreshOverlayKey(user.id);
        expect(publisher.publish).toHaveBeenLastCalledWith(COUNTDOWN_CHANNEL, revoked);
        await enableHandler.afterChange!("widget-1", user.id, false);
        expect(publisher.publish).toHaveBeenLastCalledWith(COUNTDOWN_CHANNEL, changed);
        await service.delete(user.id);
        expect(publisher.publish).toHaveBeenLastCalledWith(COUNTDOWN_CHANNEL, revoked);
    });

    it("keeps a save that succeeded when Redis is down", async () => {
        (publisher.publish as jest.Mock).mockRejectedValueOnce(new Error("redis down"));
        await expect(service.update(user.id, { finished_message: "hi" })).resolves.toBeDefined();
    });

    it("gives the overlay no key, and nothing at all when the widget is off", async () => {
        const overlayConfig = await service.getOverlayConfig(user.id);
        expect(overlayConfig).toMatchObject({ target_at: config.newYearCountdown.targetAt, style: DEFAULT_COUNTDOWN_STYLE });
        expect(JSON.stringify(overlayConfig)).not.toContain("secret");

        repository.getByOwnerId.mockResolvedValue({ ...countdown, widget: { ...countdown.widget, enabled: false } });
        await expect(service.getOverlayConfig(user.id)).resolves.toBeNull();
    });
});

describe("updateNewYearCountdownSchema", () => {
    const withFill = (fill: unknown) => updateNewYearCountdownSchema.safeParse({ style: { ...DEFAULT_COUNTDOWN_STYLE, fill } }).success;

    it("accepts a solid colour or a gradient of two to three shades", () => {
        expect(withFill({ type: "solid", color: "#ffffff" })).toBe(true);
        expect(withFill({ type: "gradient", colors: ["#ffffff", "#000000"], angle: 90 })).toBe(true);
        expect(withFill({ type: "gradient", colors: ["#ffffff", "#000000", "#ff0000"], angle: 90 })).toBe(true);
        expect(withFill({ type: "gradient", colors: ["#ffffff"], angle: 90 })).toBe(false);
        expect(withFill({ type: "gradient", colors: ["#ffffff", "#000000", "#ff0000", "#00ff00"], angle: 90 })).toBe(false);
    });

    it("rejects anything that is not a plain hex colour", () => {
        expect(withFill({ type: "solid", color: "red; background: url(https://example.test)" })).toBe(false);
    });

    it("stores a blank finished message as null", () => {
        expect(updateNewYearCountdownSchema.parse({ finished_message: "  " })).toEqual({ finished_message: null });
    });
});
