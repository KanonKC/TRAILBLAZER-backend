import { randomBytes, randomUUID } from "node:crypto";
import ChristmasTreeRepository from "@/repositories/christmasTree/christmasTree.repository";
import { ChristmasOrnamentRecord, ChristmasTreeWidget } from "@/repositories/christmasTree/response";
import UserRepository from "@/repositories/user/user.repository";
import WidgetService from "../widget.service";
import Sightengine from "@/providers/sightengine";
import redis, { publisher } from "@/libs/redis";
import s3 from "@/libs/awsS3";
import config from "@/config";
import TLogger, { Layer } from "@/logging/logger";
import { WidgetTypeSlug } from "@/services/constant";
import { BadRequestError, ForbiddenError, NotFoundError, TError } from "@/errors";
import { sniffImageType } from "./imageType";
import { CreateChristmasTreeServiceRequest, SaveOrnamentServiceRequest, UpdateChristmasTreeServiceRequest } from "./request";

/** Decorations the public page offers. The frontend ships one image per key. */
export const CHRISTMAS_PRESET_KEYS = [
    "ball-red", "ball-gold", "ball-blue", "star", "candy-cane",
    "gift", "sock", "bell", "snowflake", "gingerbread",
] as const;

export const CHRISTMAS_TREE_EVENT_CHANNEL = "christmas-tree:update";
/** An admin can change the limit while the app runs, so this is a function. */
export const maxOrnamentImageBytes = () => config.christmasTree.uploadMaxMb * 1024 * 1024;
export const MIN_SCALE = 0.3;
export const MAX_SCALE = 3;

export interface OrnamentView {
    id: string;
    preset_key: string | null;
    image_url: string | null;
    x: number;
    y: number;
    scale: number;
    updated_at: Date;
}

export interface PublicTreeView {
    accepting: boolean;
    presets: readonly string[];
    ornaments: OrnamentView[];
    mine: OrnamentView | null;
}

export default class ChristmasTreeService {
    private readonly logger: TLogger;

    constructor(
        private readonly repository: ChristmasTreeRepository,
        private readonly userRepository: UserRepository,
        private readonly widgetService: WidgetService,
        private readonly sightengine: Sightengine
    ) {
        this.logger = new TLogger(Layer.SERVICE);
    }

    // ---------- streamer side (authenticated) ----------

    async getByUserId(userId: string, transactionId?: string): Promise<ChristmasTreeWidget> {
        const logger = this.logger.setContext("service.christmasTree.getByUserId", transactionId);
        logger.info({ message: "Fetching christmas tree", data: { userId } });
        const tree = await this.repository.getByOwnerId(userId, transactionId);
        if (!tree) {
            throw new NotFoundError("Christmas tree not found");
        }
        await this.widgetService.authorizeOwnership(userId, tree.widget_id, transactionId);
        return tree;
    }

    async getDetail(userId: string, transactionId?: string) {
        const tree = await this.getByUserId(userId, transactionId);
        const ornaments = await this.repository.listOrnaments(tree.id, transactionId);
        return { ...tree, ornaments: ornaments.map((o) => this.toView(o)) };
    }

    async create(request: CreateChristmasTreeServiceRequest, transactionId?: string): Promise<ChristmasTreeWidget> {
        const logger = this.logger.setContext("service.christmasTree.create", transactionId);
        logger.info({ message: "Creating christmas tree", data: request });
        const user = await this.userRepository.get(request.userId, transactionId);
        if (!user) {
            throw new NotFoundError("User not found");
        }
        await this.widgetService.authorizeWidgetType(user.id, WidgetTypeSlug.CHRISTMAS_TREE, transactionId);
        const existing = await this.repository.getByOwnerId(user.id, transactionId);
        if (existing) {
            throw new BadRequestError("Christmas tree already exists");
        }
        const created = await this.repository.create({
            twitch_id: user.twitch_id,
            owner_id: user.id,
            overlay_key: randomBytes(16).toString("hex"),
            public_key: randomBytes(12).toString("hex"),
        }, transactionId);
        await this.widgetService.setInitialEnabled(created.widget_id, user.id, transactionId);
        return this.getByUserId(user.id, transactionId);
    }

    async update(userId: string, request: UpdateChristmasTreeServiceRequest, transactionId?: string): Promise<ChristmasTreeWidget> {
        const logger = this.logger.setContext("service.christmasTree.update", transactionId);
        logger.info({ message: "Updating christmas tree", data: { userId, request } });
        const tree = await this.getByUserId(userId, transactionId);
        if (request.enabled !== undefined) {
            await this.widgetService.updateEnable(tree.widget_id, userId, request.enabled, transactionId);
        }
        if (request.accepting !== undefined) {
            await this.repository.update(tree.id, { accepting: request.accepting }, transactionId);
        }
        return this.getByUserId(userId, transactionId);
    }

    /** Invalidates the old public link; existing ornaments stay on the tree. */
    async refreshPublicKey(userId: string, transactionId?: string): Promise<ChristmasTreeWidget> {
        const tree = await this.getByUserId(userId, transactionId);
        return this.repository.update(tree.id, { public_key: randomBytes(12).toString("hex") }, transactionId);
    }

    async refreshOverlayKey(userId: string, transactionId?: string): Promise<ChristmasTreeWidget> {
        const tree = await this.getByUserId(userId, transactionId);
        return this.repository.update(tree.id, { overlay_key: randomUUID() }, transactionId);
    }

    async delete(userId: string, transactionId?: string): Promise<void> {
        const logger = this.logger.setContext("service.christmasTree.delete", transactionId);
        const tree = await this.repository.getByOwnerId(userId, transactionId);
        if (!tree) {
            logger.info({ message: "Christmas tree not found, skip delete", data: { userId } });
            return;
        }
        const ornaments = await this.repository.listOrnaments(tree.id, transactionId);
        // Deleting the widget row cascades to the tree and its ornaments, and also checks ownership
        await this.widgetService.delete(tree.widget_id, userId, transactionId);
        await Promise.all(ornaments.map((o) => this.removeImage(o.image_key, transactionId)));
    }

    /** The streamer's moderation tool: removes one ornament from the tree. */
    async removeOrnament(userId: string, ornamentId: string, transactionId?: string): Promise<void> {
        const logger = this.logger.setContext("service.christmasTree.removeOrnament", transactionId);
        const tree = await this.getByUserId(userId, transactionId);
        const ornament = await this.repository.getOrnament(ornamentId, transactionId);
        if (!ornament || ornament.tree_id !== tree.id) {
            throw new NotFoundError("Ornament not found");
        }
        await this.repository.deleteOrnament(ornament.id, transactionId);
        await this.removeImage(ornament.image_key, transactionId);
        await this.publish(tree.widget.owner_id, { type: "remove", id: ornament.id }, transactionId);
        logger.info({ message: "Ornament removed by streamer", data: { userId, ornamentId } });
    }

    // ---------- overlay (overlay key) ----------

    async getOverlayState(userId: string, key: string, transactionId?: string): Promise<OrnamentView[]> {
        const ok = await this.widgetService.validateOverlayAccess(userId, key, transactionId, WidgetTypeSlug.CHRISTMAS_TREE);
        if (!ok) {
            throw new ForbiddenError("Invalid overlay key");
        }
        const tree = await this.repository.getByOwnerId(userId, transactionId);
        if (!tree) {
            throw new NotFoundError("Christmas tree not found");
        }
        const ornaments = await this.repository.listOrnaments(tree.id, transactionId);
        return ornaments.map((o) => this.toView(o));
    }

    // ---------- public (no login) ----------

    async getPublicView(publicKey: string, deviceId: string | undefined, transactionId?: string): Promise<PublicTreeView> {
        const tree = await this.getPublicTree(publicKey, transactionId);
        const ornaments = await this.repository.listOrnaments(tree.id, transactionId);
        const mine = deviceId ? ornaments.find((o) => o.device_id === deviceId) : undefined;
        return {
            accepting: tree.accepting,
            presets: CHRISTMAS_PRESET_KEYS,
            ornaments: ornaments.map((o) => this.toView(o)),
            mine: mine ? this.toView(mine) : null,
        };
    }

    /** Creates this device's ornament, or edits it if the device already placed one. */
    async saveOrnament(request: SaveOrnamentServiceRequest, transactionId?: string): Promise<OrnamentView> {
        const logger = this.logger.setContext("service.christmasTree.saveOrnament", transactionId);
        const tree = await this.getPublicTree(request.publicKey, transactionId);
        if (!tree.accepting) {
            throw new ForbiddenError("This tree is not accepting new decorations right now");
        }
        if (request.x < 0 || request.x > 1 || request.y < 0 || request.y > 1) {
            throw new BadRequestError("Position must be inside the tree area");
        }
        if (request.scale < MIN_SCALE || request.scale > MAX_SCALE) {
            throw new BadRequestError("Invalid size");
        }
        if (request.presetKey && request.image) {
            throw new BadRequestError("Choose a preset or upload an image, not both");
        }
        if (request.presetKey && !(CHRISTMAS_PRESET_KEYS as readonly string[]).includes(request.presetKey)) {
            throw new BadRequestError("Unknown decoration");
        }

        const existing = await this.repository.getOrnamentByDevice(tree.id, request.deviceId, transactionId);
        if (!existing && (await this.repository.countOrnaments(tree.id, transactionId)) >= config.christmasTree.maxOrnaments) {
            throw new ForbiddenError("This tree is full");
        }
        if (!existing && !request.presetKey && !request.image) {
            throw new BadRequestError("Choose a decoration or upload an image");
        }

        let presetKey = existing?.preset_key ?? null;
        let imageKey = existing?.image_key ?? null;
        let oldImageKeyToRemove: string | null = null;

        if (request.presetKey) {
            presetKey = request.presetKey;
            oldImageKeyToRemove = imageKey;
            imageKey = null;
        } else if (request.image) {
            // The declared type is whatever the visitor's client says, so the bytes decide
            const type = sniffImageType(request.image);
            if (!type) {
                throw new BadRequestError("Only PNG, JPEG, WebP or GIF images are allowed");
            }
            if (request.image.length > maxOrnamentImageBytes()) {
                throw new BadRequestError(`Image must be at most ${config.christmasTree.uploadMaxMb} MB`);
            }
            await this.assertUploadRate(tree.id);
            const newKey = `christmas-tree/${tree.id}/${randomUUID()}.${type.ext}`;
            await s3.uploadFile(request.image, newKey, type.mime);
            try {
                await this.moderate(newKey, transactionId);
            } catch (error) {
                await this.removeImage(newKey, transactionId);
                throw error;
            }
            oldImageKeyToRemove = imageKey;
            imageKey = newKey;
            presetKey = null;
        }

        const saved = await this.repository.upsertOrnament({
            tree_id: tree.id,
            device_id: request.deviceId,
            preset_key: presetKey,
            image_key: imageKey,
            x: request.x,
            y: request.y,
            scale: request.scale,
        }, transactionId);
        await this.removeImage(oldImageKeyToRemove, transactionId);

        const view = this.toView(saved);
        await this.publish(tree.widget.owner_id, { type: "upsert", ornament: view }, transactionId);
        logger.info({ message: "Ornament saved", data: { ornamentId: saved.id, treeId: tree.id, edited: !!existing } });
        return view;
    }

    /** Streams an ornament image. Ornament ids are unguessable UUIDs, and the overlay needs them without a login. */
    async getOrnamentImage(ornamentId: string, transactionId?: string): Promise<{ buffer: Buffer; contentType?: string }> {
        const ornament = await this.repository.getOrnament(ornamentId, transactionId);
        if (!ornament?.image_key) {
            throw new NotFoundError("Image not found");
        }
        return s3.getFile(ornament.image_key);
    }

    // ---------- helpers ----------

    private async getPublicTree(publicKey: string, transactionId?: string): Promise<ChristmasTreeWidget> {
        const tree = await this.repository.getByPublicKey(publicKey, transactionId);
        if (!tree || !(await this.widgetService.isEnabledAndAvailable(tree.widget_id, transactionId))) {
            throw new NotFoundError("Christmas tree not found");
        }
        return tree;
    }

    /** Uploads are anonymous and each one is a paid moderation call, so a single tree can only take so many per minute. */
    private async assertUploadRate(treeId: string): Promise<void> {
        const key = `christmas-tree:uploads:${treeId}`;
        const count = await redis.incr(key);
        if (count === 1) await redis.expire(key, 60);
        if (count > config.christmasTree.uploadsPerMinute) {
            throw new TError({ message: "Too many uploads right now, please try again in a minute", status: 429 });
        }
    }

    /** Sightengine fetches the image by URL, so it is checked after it is stored. Skipped when no moderation keys are configured. */
    private async moderate(imageKey: string, transactionId?: string): Promise<void> {
        const logger = this.logger.setContext("service.christmasTree.moderate", transactionId);
        if (!config.sightengine.apiUser) {
            logger.warn({ message: "Sightengine is not configured, skipping moderation" });
            return;
        }
        const url = await s3.getSignedURL(imageKey, { expiresIn: 300 });
        const start = Date.now();
        try {
            const result = await this.sightengine.detectMatureContent(url, transactionId);
            logger.info({ message: "Moderation finished", data: { duration_ms: Date.now() - start } });
            if (result.nudity.none < 0.8 || result.gore.prob > 0.5) {
                logger.warn({ message: "Ornament image rejected", data: { imageKey } });
                throw new BadRequestError("This image is not allowed");
            }
        } catch (error) {
            if (error instanceof BadRequestError) throw error;
            logger.error({ message: "Moderation failed", error: error as Error, data: { duration_ms: Date.now() - start } });
            throw new BadRequestError("Could not verify this image, please try again");
        }
    }

    private async removeImage(key: string | null, transactionId?: string): Promise<void> {
        if (!key) return;
        const logger = this.logger.setContext("service.christmasTree.removeImage", transactionId);
        try {
            await s3.deleteFile(key);
        } catch (error) {
            logger.warn({ message: "Failed to delete ornament image", data: { key }, error: (error as Error).message });
        }
    }

    private async publish(userId: string, payload: object, transactionId?: string): Promise<void> {
        const logger = this.logger.setContext("service.christmasTree.publish", transactionId);
        try {
            await publisher.publish(CHRISTMAS_TREE_EVENT_CHANNEL, JSON.stringify({ userId, ...payload }));
        } catch (error) {
            logger.error({ message: "Failed to publish christmas tree event", error: error as Error });
        }
    }

    private toView(o: ChristmasOrnamentRecord): OrnamentView {
        return {
            id: o.id,
            preset_key: o.preset_key,
            // `v` follows the file, not the row, so moving an ornament does not make the overlay download it again
            image_url: o.image_key ? `/api/v1/public/christmas-tree/ornaments/${o.id}/image?v=${o.image_key.split("/").pop()?.slice(0, 8)}` : null,
            x: o.x,
            y: o.y,
            scale: o.scale,
            updated_at: o.updated_at,
        };
    }
}
