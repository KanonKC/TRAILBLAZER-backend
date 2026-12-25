import { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import config from "@/config";
import ChristmasTreeService, { maxOrnamentImageBytes } from "@/services/widget/christmasTree/christmasTree.service";
import { deviceIdSchema, saveOrnamentFieldsSchema } from "./schemas";
import TLogger, { Layer } from "@/logging/logger";
import { BadRequestError, TError } from "@/errors";

/** Public endpoints: no login. A visitor is identified only by the device id their browser sends. */
export default class ChristmasTreePublicController {
    private readonly logger: TLogger;

    constructor(private readonly service: ChristmasTreeService) {
        this.logger = new TLogger(Layer.CONTROLLER);
    }

    private fail(logger: TLogger, error: unknown, res: FastifyReply) {
        if (error instanceof z.ZodError) {
            logger.warn({ message: "Validation error", error: JSON.stringify(error.issues) });
            return res.status(400).send({ message: "Validation Error", errors: error.issues });
        }
        if (error instanceof TError) {
            logger[error.status >= 500 ? "error" : "warn"]({ message: error.message, error });
            return res.status(error.status).send(error.toJSON());
        }
        // @fastify/multipart throws this from toBuffer() once a file passes the size limit
        if ((error as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
            logger.warn({ message: "Uploaded image is too large" });
            return res.status(413).send({ message: `Image must be at most ${config.christmasTree.uploadMaxMb} MB`, status: 413 });
        }
        logger.error({ message: "Unexpected error", error: error as Error });
        return res.status(500).send({ message: "Internal Server Error" });
    }

    private readDeviceId(req: FastifyRequest): string | undefined {
        const header = req.headers["x-device-id"];
        const parsed = deviceIdSchema.safeParse(Array.isArray(header) ? header[0] : header);
        return parsed.success ? parsed.data : undefined;
    }

    async get(req: FastifyRequest<{ Params: { publicKey: string } }>, res: FastifyReply) {
        const logger = this.logger.setContext("controller.christmasTreePublic.get", req.id);
        logger.info({ message: "Request received", data: { method: req.method } });
        try {
            const view = await this.service.getPublicView(req.params.publicKey, this.readDeviceId(req), req.id);
            logger.info({ message: "Request completed", data: { status: 200 } });
            return res.send(view);
        } catch (error) {
            return this.fail(logger, error, res);
        }
    }

    /** Creates this device's ornament or edits the one it already placed. Accepts multipart (with optional image) or JSON. */
    async save(req: FastifyRequest<{ Params: { publicKey: string } }>, res: FastifyReply) {
        const logger = this.logger.setContext("controller.christmasTreePublic.save", req.id);
        logger.info({ message: "Request received", data: { method: req.method } });
        try {
            const deviceId = this.readDeviceId(req);
            if (!deviceId) {
                throw new BadRequestError("Missing or invalid X-Device-Id header");
            }

            let fields: Record<string, unknown> = {};
            let image: Buffer | undefined;
            if (req.isMultipart()) {
                for await (const part of req.parts({ limits: { fileSize: maxOrnamentImageBytes(), files: 1 } })) {
                    if (part.type === "file") {
                        const buffer = await part.toBuffer();
                        if (buffer.length > 0) image = buffer;
                    } else {
                        fields[part.fieldname] = part.value;
                    }
                }
            } else {
                fields = (req.body ?? {}) as Record<string, unknown>;
            }

            const parsed = saveOrnamentFieldsSchema.parse(fields);
            const ornament = await this.service.saveOrnament({
                publicKey: req.params.publicKey,
                deviceId,
                x: parsed.x,
                y: parsed.y,
                scale: parsed.scale,
                presetKey: parsed.preset_key,
                image,
            }, req.id);
            logger.info({ message: "Request completed", data: { status: 200 } });
            return res.send(ornament);
        } catch (error) {
            return this.fail(logger, error, res);
        }
    }

    async image(req: FastifyRequest<{ Params: { id: string } }>, res: FastifyReply) {
        const logger = this.logger.setContext("controller.christmasTreePublic.image", req.id);
        try {
            const { buffer, contentType } = await this.service.getOrnamentImage(req.params.id, req.id);
            res.header("Cache-Control", "public, max-age=86400");
            res.header("X-Content-Type-Options", "nosniff");
            return res.type(contentType ?? "application/octet-stream").send(buffer);
        } catch (error) {
            return this.fail(logger, error, res);
        }
    }
}
