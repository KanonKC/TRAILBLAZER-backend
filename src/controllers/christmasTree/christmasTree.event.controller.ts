import { FastifyReply, FastifyRequest } from "fastify";
import { subscriber } from "@/libs/redis";
import TLogger, { Layer } from "@/logging/logger";
import ChristmasTreeService, { CHRISTMAS_TREE_EVENT_CHANNEL } from "@/services/widget/christmasTree/christmasTree.service";
import WidgetService from "@/services/widget/widget.service";
import { WidgetTypeSlug } from "@/services/constant";
import { TError } from "@/errors";

const HEARTBEAT_MS = 15_000;

/** Overlay side: initial state over GET, then live upserts and removals over SSE. */
export default class ChristmasTreeEventController {
    private readonly logger: TLogger;

    constructor(
        private readonly service: ChristmasTreeService,
        private readonly widgetService: WidgetService
    ) {
        this.logger = new TLogger(Layer.EVENT_CONTROLLER);
    }

    async state(req: FastifyRequest<{ Params: { userId: string }, Querystring: { key: string } }>, res: FastifyReply) {
        const logger = this.logger.setContext("controller.christmasTreeEvent.state", req.id);
        logger.info({ message: "Request received", data: { userId: req.params.userId } });
        try {
            const ornaments = await this.service.getOverlayState(req.params.userId, req.query.key, req.id);
            logger.info({ message: "Request completed", data: { status: 200 } });
            return res.send({ ornaments });
        } catch (error) {
            if (error instanceof TError) {
                logger.warn({ message: error.message, error });
                return res.status(error.status).send(error.toJSON());
            }
            logger.error({ message: "Failed to get overlay state", error: error as Error });
            return res.status(500).send({ message: "Internal Server Error" });
        }
    }

    async sse(req: FastifyRequest<{ Params: { userId: string }, Querystring: { key: string } }>, res: FastifyReply) {
        const { userId } = req.params;
        const logger = this.logger.setContext("controller.christmasTreeEvent.sse", req.id);
        logger.info({ message: "SSE connection attempt", data: { userId } });

        // The overlay can leave while the subscription is still opening, so both the disconnect handler and the
        // steps after each await go through this, and it quits an open subscription exactly once.
        let closed = false;
        let subscription: ReturnType<typeof subscriber.duplicate> | undefined;
        let heartbeat: NodeJS.Timeout | undefined;
        const cleanup = () => {
            closed = true;
            clearInterval(heartbeat);
            if (subscription?.isOpen) {
                const open = subscription;
                subscription = undefined;
                void open.quit().catch(() => undefined);
            }
        };
        req.raw.on("close", cleanup);

        try {
            const isValid = await this.widgetService.validateOverlayAccess(userId, req.query.key ?? "", req.id, WidgetTypeSlug.CHRISTMAS_TREE);
            if (closed) return;
            if (!isValid) {
                logger.warn({ message: "Invalid key for SSE connection", data: { userId } });
                return res.status(401).send({ message: "Invalid overlay key" });
            }

            subscription = subscriber.duplicate();
            await subscription.connect();
            await subscription.subscribe(CHRISTMAS_TREE_EVENT_CHANNEL, (message) => {
                const { userId: targetUserId, ...payload } = JSON.parse(message);
                if (targetUserId === userId) res.sse({ event: "tree-change", data: JSON.stringify(payload) });
            });
            if (closed) return cleanup();

            // Sent only once changes can be received: the overlay loads the full tree on this event, so nothing
            // that happens between the load and the subscription is missed.
            res.sse({ event: "connected", data: "connected" });
            heartbeat = setInterval(() => res.sse({ event: "heartbeat", data: "{}" }), HEARTBEAT_MS);
            logger.info({ message: "SSE connected", data: { userId } });
        } catch (error) {
            cleanup();
            logger.error({ message: "SSE connection failed", error: error as Error });
            return res.status(500).send({ message: "Internal Server Error" });
        }
    }
}
