import TLogger, { Layer } from "@/logging/logger";
import { prisma } from "@/libs/prisma";
import { WidgetTypeSlug } from "@/services/constant";
import { CreateChristmasTree, UpdateChristmasTree, UpsertChristmasOrnament } from "./request";
import { ChristmasOrnamentRecord, ChristmasTreeWidget } from "./response";

const logger = new TLogger(Layer.REPOSITORY);
const include = { widget: { include: { widget_type: true } } };

export default class ChristmasTreeRepository {
    async create(request: CreateChristmasTree, transactionId?: string): Promise<ChristmasTreeWidget> {
        try {
            return await prisma.christmasTree.create({
                data: {
                    public_key: request.public_key,
                    widget: {
                        create: {
                            twitch_id: request.twitch_id,
                            owner_id: request.owner_id,
                            overlay_key: request.overlay_key,
                            widget_type_slug: WidgetTypeSlug.CHRISTMAS_TREE,
                        },
                    },
                },
                include,
            });
        } catch (error) {
            logger.setContext("repository.christmasTree.create", transactionId).error({ message: "create failed", error: error as Error });
            throw error;
        }
    }

    async getByOwnerId(ownerId: string, transactionId?: string): Promise<ChristmasTreeWidget | null> {
        try {
            const widget = await prisma.widget.findUnique({
                where: {
                    owner_id_widget_type_slug_instance_key: {
                        owner_id: ownerId,
                        widget_type_slug: WidgetTypeSlug.CHRISTMAS_TREE,
                        instance_key: "",
                    },
                },
            });
            if (!widget) return null;
            return await prisma.christmasTree.findUnique({ where: { widget_id: widget.id }, include });
        } catch (error) {
            logger.setContext("repository.christmasTree.getByOwnerId", transactionId).error({ message: "getByOwnerId failed", error: error as Error });
            throw error;
        }
    }

    /**
     * Viewer links end in the streamer's Twitch username. Links handed out earlier end in the Twitch id or in
     * `public_key`, and must keep working. A username can be all digits and so equal someone else's Twitch id, which
     * is why the forms are tried in order, starting with the one shown today.
     */
    async getByPublicKey(publicKey: string, transactionId?: string): Promise<ChristmasTreeWidget | null> {
        try {
            const key = publicKey.toLowerCase();
            const byUsername = await prisma.christmasTree.findFirst({
                where: { widget: { owner: { username: { equals: key } } } },
                // A freed username can be taken by a new streamer while the old owner's row still has it until their
                // next login, so the account seen most recently wins
                orderBy: { widget: { owner: { updated_at: "desc" } } },
                include,
            });
            return byUsername ?? await prisma.christmasTree.findFirst({
                where: { OR: [{ widget: { twitch_id: key } }, { public_key: key }] },
                include,
            });
        } catch (error) {
            logger.setContext("repository.christmasTree.getByPublicKey", transactionId).error({ message: "getByPublicKey failed", error: error as Error });
            throw error;
        }
    }

    async update(id: string, request: UpdateChristmasTree, transactionId?: string): Promise<ChristmasTreeWidget> {
        try {
            const { overlay_key, ...tree } = request;
            return await prisma.christmasTree.update({
                where: { id },
                data: { ...tree, ...(overlay_key !== undefined && { widget: { update: { overlay_key } } }) },
                include,
            });
        } catch (error) {
            logger.setContext("repository.christmasTree.update", transactionId).error({ message: "update failed", error: error as Error });
            throw error;
        }
    }

    async listOrnaments(treeId: string, transactionId?: string): Promise<ChristmasOrnamentRecord[]> {
        try {
            return await prisma.christmasOrnament.findMany({ where: { tree_id: treeId }, orderBy: { created_at: "asc" } });
        } catch (error) {
            logger.setContext("repository.christmasTree.listOrnaments", transactionId).error({ message: "listOrnaments failed", error: error as Error });
            throw error;
        }
    }

    async countOrnaments(treeId: string, transactionId?: string): Promise<number> {
        try {
            return await prisma.christmasOrnament.count({ where: { tree_id: treeId } });
        } catch (error) {
            logger.setContext("repository.christmasTree.countOrnaments", transactionId).error({ message: "countOrnaments failed", error: error as Error });
            throw error;
        }
    }

    async getOrnament(id: string, transactionId?: string): Promise<ChristmasOrnamentRecord | null> {
        try {
            return await prisma.christmasOrnament.findUnique({ where: { id } });
        } catch (error) {
            logger.setContext("repository.christmasTree.getOrnament", transactionId).error({ message: "getOrnament failed", error: error as Error });
            throw error;
        }
    }

    async getOrnamentByDevice(treeId: string, deviceId: string, transactionId?: string): Promise<ChristmasOrnamentRecord | null> {
        try {
            return await prisma.christmasOrnament.findUnique({ where: { tree_id_device_id: { tree_id: treeId, device_id: deviceId } } });
        } catch (error) {
            logger.setContext("repository.christmasTree.getOrnamentByDevice", transactionId).error({ message: "getOrnamentByDevice failed", error: error as Error });
            throw error;
        }
    }

    /** One ornament per (tree, device): a second call from the same device edits the first. */
    async upsertOrnament(request: UpsertChristmasOrnament, transactionId?: string): Promise<ChristmasOrnamentRecord> {
        try {
            const { tree_id, device_id, ...data } = request;
            return await prisma.christmasOrnament.upsert({
                where: { tree_id_device_id: { tree_id, device_id } },
                create: { tree_id, device_id, ...data },
                update: data,
            });
        } catch (error) {
            logger.setContext("repository.christmasTree.upsertOrnament", transactionId).error({ message: "upsertOrnament failed", error: error as Error });
            throw error;
        }
    }

    async deleteOrnament(id: string, transactionId?: string): Promise<void> {
        try {
            await prisma.christmasOrnament.delete({ where: { id } });
        } catch (error) {
            logger.setContext("repository.christmasTree.deleteOrnament", transactionId).error({ message: "deleteOrnament failed", error: error as Error });
            throw error;
        }
    }
}
