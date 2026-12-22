import { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import ChristmasTreeService from "@/services/widget/christmasTree/christmasTree.service";
import { getUserFromRequest } from "../middleware";
import { updateChristmasTreeSchema } from "./schemas";
import TLogger, { Layer } from "@/logging/logger";
import { TError } from "@/errors";

/** Streamer-facing (logged in) endpoints for the Christmas tree widget. */
export default class ChristmasTreeController {
    private readonly logger: TLogger;

    constructor(private readonly service: ChristmasTreeService) {
        this.logger = new TLogger(Layer.CONTROLLER);
    }

    private async handle(
        name: string,
        req: FastifyRequest,
        res: FastifyReply,
        run: (userId: string) => Promise<{ status: number; body?: unknown }>
    ) {
        const logger = this.logger.setContext(`controller.christmasTree.${name}`, req.id);
        logger.info({ message: "Request received", data: { method: req.method, path: req.url } });
        const user = getUserFromRequest(req);
        if (!user) {
            logger.warn({ message: "Unauthorized access attempt" });
            return res.status(401).send({ message: "Unauthorized" });
        }
        try {
            const result = await run(user.id);
            logger.info({ message: "Request completed", data: { status: result.status } });
            return res.status(result.status).send(result.body);
        } catch (error) {
            if (error instanceof z.ZodError) {
                logger.warn({ message: "Validation error", error: JSON.stringify(error.issues) });
                return res.status(400).send({ message: "Validation Error", errors: error.issues });
            }
            if (error instanceof TError) {
                logger[error.status >= 500 ? "error" : "warn"]({ message: error.message, data: { userId: user.id }, error });
                return res.status(error.status).send(error.toJSON());
            }
            logger.error({ message: "Unexpected error", data: { userId: user.id }, error: error as Error });
            return res.status(500).send({ message: "Internal Server Error" });
        }
    }

    get(req: FastifyRequest, res: FastifyReply) {
        return this.handle("get", req, res, async (userId) => ({ status: 200, body: await this.service.getDetail(userId, req.id) }));
    }

    create(req: FastifyRequest, res: FastifyReply) {
        return this.handle("create", req, res, async (userId) => {
            await this.service.create({ userId }, req.id);
            return { status: 201, body: await this.service.getDetail(userId, req.id) };
        });
    }

    update(req: FastifyRequest, res: FastifyReply) {
        return this.handle("update", req, res, async (userId) => {
            await this.service.update(userId, updateChristmasTreeSchema.parse(req.body), req.id);
            return { status: 200, body: await this.service.getDetail(userId, req.id) };
        });
    }

    refreshPublicKey(req: FastifyRequest, res: FastifyReply) {
        return this.handle("refreshPublicKey", req, res, async (userId) => {
            await this.service.refreshPublicKey(userId, req.id);
            return { status: 200, body: await this.service.getDetail(userId, req.id) };
        });
    }

    refreshOverlayKey(req: FastifyRequest, res: FastifyReply) {
        return this.handle("refreshOverlayKey", req, res, async (userId) => {
            await this.service.refreshOverlayKey(userId, req.id);
            return { status: 200, body: await this.service.getDetail(userId, req.id) };
        });
    }

    delete(req: FastifyRequest, res: FastifyReply) {
        return this.handle("delete", req, res, async (userId) => {
            await this.service.delete(userId, req.id);
            return { status: 204 };
        });
    }

    removeOrnament(req: FastifyRequest<{ Params: { id: string } }>, res: FastifyReply) {
        return this.handle("removeOrnament", req, res, async (userId) => {
            await this.service.removeOrnament(userId, req.params.id, req.id);
            return { status: 204 };
        });
    }
}
