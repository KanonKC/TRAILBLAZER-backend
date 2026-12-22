import { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { TError } from "@/errors";
import TLogger, { Layer } from "@/logging/logger";
import NewYearCountdownService from "@/services/widget/newYearCountdown/newYearCountdown.service";
import { getUserFromRequest } from "../middleware";
import { updateNewYearCountdownSchema } from "./schemas";

type AuthenticatedUser = NonNullable<ReturnType<typeof getUserFromRequest>>;

export default class NewYearCountdownController {
    private readonly logger = new TLogger(Layer.CONTROLLER);

    constructor(private readonly service: NewYearCountdownService) {}

    async get(req: FastifyRequest, res: FastifyReply) {
        return this.handle("get", req, res, 200, (user) => this.service.getByUserId(user.id, req.id));
    }

    async create(req: FastifyRequest, res: FastifyReply) {
        return this.handle("create", req, res, 201, (user) => this.service.create(user, req.id));
    }

    async update(req: FastifyRequest, res: FastifyReply) {
        return this.handle("update", req, res, 200, (user) =>
            this.service.update(user.id, updateNewYearCountdownSchema.parse(req.body), req.id));
    }

    async refreshKey(req: FastifyRequest, res: FastifyReply) {
        return this.handle("refreshKey", req, res, 200, (user) => this.service.refreshOverlayKey(user.id, req.id));
    }

    async delete(req: FastifyRequest, res: FastifyReply) {
        return this.handle("delete", req, res, 204, (user) => this.service.delete(user.id, req.id));
    }

    /** Authentication, logging and error mapping shared by every endpoint of this widget. */
    private async handle(
        action: string,
        req: FastifyRequest,
        res: FastifyReply,
        successStatus: number,
        run: (user: AuthenticatedUser) => Promise<unknown>
    ) {
        const logger = this.logger.setContext(`controller.newYearCountdown.${action}`, req.id);
        logger.info({ message: "Request received", data: { method: req.method, url: req.url } });
        const user = getUserFromRequest(req);
        if (!user) {
            logger.warn({ message: "Unauthorized access attempt", data: { status: 401 } });
            return res.status(401).send({ message: "Unauthorized" });
        }

        try {
            const result = await run(user);
            logger.info({ message: "Request completed", data: { userId: user.id, status: successStatus } });
            return res.status(successStatus).send(result);
        } catch (error) {
            if (error instanceof z.ZodError) {
                logger.warn({ message: "Validation error", data: { userId: user.id, status: 400 }, error: JSON.stringify(error.issues) });
                return res.status(400).send({ message: "Validation Error", errors: error.issues });
            }
            if (error instanceof TError) {
                logger[error.status >= 500 ? "error" : "warn"]({ message: error.message, data: { userId: user.id, status: error.status }, error });
                return res.status(error.status).send(error.toJSON());
            }
            logger.error({ message: "Request failed", data: { userId: user.id, status: 500 }, error: error as Error });
            return res.status(500).send({ message: "Internal Server Error" });
        }
    }
}
