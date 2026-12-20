import { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import TLogger, { Layer } from "@/logging/logger";
import { getUserFromRequest } from "../middleware";
import RecapService from "@/services/recap/recap.service";
import { recapParamsSchema } from "./schemas";
import { TError } from "@/errors";

export default class RecapController {
    private readonly logger: TLogger;

    constructor(private readonly recapService: RecapService) {
        this.logger = new TLogger(Layer.CONTROLLER);
    }

    async get(req: FastifyRequest, res: FastifyReply) {
        const logger = this.logger.setContext("controller.recap.get", req.id);
        logger.info({ message: "Getting recap" });
        const user = getUserFromRequest(req);
        if (!user) {
            logger.warn({ message: "Unauthorized access attempt" });
            return res.status(401).send({ message: "Unauthorized" });
        }

        try {
            const { year } = recapParamsSchema.parse(req.params);
            const recap = await this.recapService.getRecap(user.id, year, req.id);
            logger.info({ message: "Successfully got recap", data: { userId: user.id, year } });
            res.send(recap);
        } catch (error) {
            if (error instanceof z.ZodError) {
                logger.warn({ message: "Validation error", error: error.message });
                return res.status(400).send({ message: "Validation Error", errors: error.issues });
            }
            if (error instanceof TError) {
                logger[error.status >= 500 ? "error" : "warn"]({ message: error.message, data: { userId: user.id }, error });
                return res.status(error.status).send(error.toJSON());
            }
            logger.error({ message: "Failed to get recap", data: { userId: user.id }, error: error as Error });
            res.status(500).send({ message: "Internal Server Error" });
        }
    }
}
