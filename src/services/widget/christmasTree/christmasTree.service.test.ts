import ChristmasTreeService from "./christmasTree.service";
import redis, { publisher } from "@/libs/redis";
import s3 from "@/libs/awsS3";
import config from "@/config";

jest.mock("@/libs/redis", () => ({
    __esModule: true,
    default: { incr: jest.fn(), expire: jest.fn() },
    publisher: { publish: jest.fn() },
}));
jest.mock("@/libs/awsS3", () => ({
    __esModule: true,
    default: { uploadFile: jest.fn(), deleteFile: jest.fn(), getSignedURL: jest.fn(), getFile: jest.fn() },
}));
jest.mock("@/config", () => ({
    __esModule: true,
    default: { sightengine: { apiUser: "user" }, christmasTree: { maxOrnaments: 3, uploadMaxMb: 1, uploadsPerMinute: 4 } },
}));

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const tree = { id: "tree-1", public_key: "pub", accepting: true, widget_id: "w-1", widget: { owner_id: "owner-1" } };
const ornament = (over = {}) => ({
    id: "o-1", tree_id: "tree-1", device_id: "device-1", preset_key: "star", image_key: null,
    x: 0.5, y: 0.5, scale: 1, created_at: new Date(0), updated_at: new Date(0), ...over,
});
const request = (over = {}) => ({ publicKey: "pub", deviceId: "device-1", x: 0.4, y: 0.6, scale: 1, ...over });

describe("ChristmasTreeService", () => {
    let repository: any, users: any, widgets: any, sightengine: any, service: ChristmasTreeService;

    beforeEach(() => {
        jest.clearAllMocks();
        config.sightengine.apiUser = "user";
        repository = {
            create: jest.fn(),
            update: jest.fn(),
            getByOwnerId: jest.fn().mockResolvedValue(tree),
            getByPublicKey: jest.fn().mockResolvedValue(tree),
            listOrnaments: jest.fn().mockResolvedValue([]),
            countOrnaments: jest.fn().mockResolvedValue(0),
            getOrnament: jest.fn().mockResolvedValue(null),
            getOrnamentByDevice: jest.fn().mockResolvedValue(null),
            upsertOrnament: jest.fn(async (data) => ornament(data)),
            deleteOrnament: jest.fn(),
        };
        users = { get: jest.fn().mockResolvedValue({ id: "owner-1", twitch_id: "t-1" }) };
        widgets = {
            authorizeOwnership: jest.fn(), authorizeWidgetType: jest.fn(), setInitialEnabled: jest.fn(), delete: jest.fn(),
            updateEnable: jest.fn(),
            isEnabledAndAvailable: jest.fn().mockResolvedValue(true), validateOverlayAccess: jest.fn().mockResolvedValue(true),
        };
        sightengine = { detectMatureContent: jest.fn().mockResolvedValue({ nudity: { none: 0.99 }, gore: { prob: 0 } }) };
        (redis.incr as jest.Mock).mockResolvedValue(1);
        (s3.getSignedURL as jest.Mock).mockResolvedValue("https://signed");
        service = new ChristmasTreeService(repository, users, widgets, sightengine);
    });

    describe("saveOrnament", () => {
        it("places a preset and tells the overlay", async () => {
            const saved = await service.saveOrnament(request({ presetKey: "bell" }));
            expect(repository.upsertOrnament).toHaveBeenCalledWith(
                expect.objectContaining({ tree_id: "tree-1", device_id: "device-1", preset_key: "bell", image_key: null }), undefined);
            expect(saved).not.toHaveProperty("device_id");
            const event = JSON.parse((publisher.publish as jest.Mock).mock.calls[0][1]);
            expect(event).toMatchObject({ userId: "owner-1", type: "upsert", ornament: { preset_key: "bell" } });
        });

        it("keeps the current picture when only the position changes", async () => {
            repository.getOrnamentByDevice.mockResolvedValue(ornament({ preset_key: null, image_key: "k/a.png" }));
            await service.saveOrnament(request());
            expect(repository.upsertOrnament).toHaveBeenCalledWith(expect.objectContaining({ image_key: "k/a.png", x: 0.4 }), undefined);
            expect(s3.deleteFile).not.toHaveBeenCalled();
        });

        it("deletes the old upload when it is swapped for a preset", async () => {
            repository.getOrnamentByDevice.mockResolvedValue(ornament({ preset_key: null, image_key: "k/a.png" }));
            await service.saveOrnament(request({ presetKey: "star" }));
            expect(s3.deleteFile).toHaveBeenCalledWith("k/a.png");
        });

        it("stores an upload under the type its bytes show", async () => {
            await service.saveOrnament(request({ image: PNG }));
            expect(s3.uploadFile).toHaveBeenCalledWith(PNG, expect.stringMatching(/^christmas-tree\/tree-1\/.+\.png$/), "image/png");
        });

        it("rejects a file that is not an image", async () => {
            await expect(service.saveOrnament(request({ image: Buffer.from("<svg onload=alert(1)>") }))).rejects.toMatchObject({ status: 400 });
            expect(s3.uploadFile).not.toHaveBeenCalled();
        });

        it.each([
            ["mature", () => sightengine.detectMatureContent.mockResolvedValue({ nudity: { none: 0.1 }, gore: { prob: 0 } })],
            ["unverifiable", () => sightengine.detectMatureContent.mockRejectedValue(new Error("down"))],
        ])("removes a %s upload and never shows it", async (_name, arrange) => {
            arrange();
            await expect(service.saveOrnament(request({ image: PNG }))).rejects.toMatchObject({ status: 400 });
            expect(s3.deleteFile).toHaveBeenCalledTimes(1);
            expect(repository.upsertOrnament).not.toHaveBeenCalled();
            expect(publisher.publish).not.toHaveBeenCalled();
        });

        it("refuses a picture over the configured size", async () => {
            const tooLarge = Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]);
            await expect(service.saveOrnament(request({ image: tooLarge }))).rejects.toThrow("at most 1 MB");
            expect(s3.uploadFile).not.toHaveBeenCalled();
        });

        it("limits uploads per tree", async () => {
            (redis.incr as jest.Mock).mockResolvedValue(config.christmasTree.uploadsPerMinute + 1);
            await expect(service.saveOrnament(request({ image: PNG }))).rejects.toMatchObject({ status: 429 });
            expect(s3.uploadFile).not.toHaveBeenCalled();
        });

        it("a full tree refuses new devices but still lets existing ones edit", async () => {
            repository.countOrnaments.mockResolvedValue(config.christmasTree.maxOrnaments);
            await expect(service.saveOrnament(request({ presetKey: "star" }))).rejects.toMatchObject({ status: 403 });
            repository.getOrnamentByDevice.mockResolvedValue(ornament());
            await expect(service.saveOrnament(request())).resolves.toMatchObject({ x: 0.4 });
        });

        it.each([
            ["nothing chosen", {}],
            ["an unknown preset", { presetKey: "nope" }],
            ["both a preset and an image", { presetKey: "star", image: PNG }],
            ["a position off the canvas", { presetKey: "star", x: 1.2 }],
        ])("rejects %s", async (_name, over) => {
            await expect(service.saveOrnament(request(over))).rejects.toMatchObject({ status: 400 });
        });

        it("refuses while the streamer has closed decorating", async () => {
            repository.getByPublicKey.mockResolvedValue({ ...tree, accepting: false });
            await expect(service.saveOrnament(request({ presetKey: "star" }))).rejects.toMatchObject({ status: 403 });
        });

        it("hides the tree while the widget is disabled", async () => {
            widgets.isEnabledAndAvailable.mockResolvedValue(false);
            await expect(service.saveOrnament(request({ presetKey: "star" }))).rejects.toMatchObject({ status: 404 });
        });
    });

    it("returns only the caller's own ornament as mine", async () => {
        repository.listOrnaments.mockResolvedValue([ornament(), ornament({ id: "o-2", device_id: "device-2" })]);
        expect((await service.getPublicView("pub", "device-2")).mine?.id).toBe("o-2");
        expect((await service.getPublicView("pub", undefined)).mine).toBeNull();
    });

    it("lets a streamer remove an ornament only from their own tree", async () => {
        repository.getOrnament.mockResolvedValue(ornament({ tree_id: "someone-else" }));
        await expect(service.removeOrnament("owner-1", "o-1")).rejects.toMatchObject({ status: 404 });
        repository.getOrnament.mockResolvedValue(ornament({ image_key: "k/a.png" }));
        await service.removeOrnament("owner-1", "o-1");
        expect(repository.deleteOrnament).toHaveBeenCalledWith("o-1", undefined);
        expect(s3.deleteFile).toHaveBeenCalledWith("k/a.png");
        expect(JSON.parse((publisher.publish as jest.Mock).mock.calls[0][1])).toEqual({ userId: "owner-1", type: "remove", id: "o-1" });
    });

    it("deletes the whole widget and every uploaded picture", async () => {
        repository.listOrnaments.mockResolvedValue([ornament({ image_key: "k/a.png" }), ornament()]);
        await service.delete("owner-1");
        expect(widgets.delete).toHaveBeenCalledWith("w-1", "owner-1", undefined);
        expect(s3.deleteFile).toHaveBeenCalledTimes(1);
    });
});
