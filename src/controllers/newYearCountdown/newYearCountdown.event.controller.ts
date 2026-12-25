import { FastifyReply, FastifyRequest } from "fastify";
import config from "@/config";
import { TError } from "@/errors";
import { subscriber } from "@/libs/redis";
import TLogger, { Layer } from "@/logging/logger";
import { WidgetTypeSlug } from "@/services/constant";
import NewYearCountdownService, {
    COUNTDOWN_CHANNEL,
    CountdownChangedMessage,
} from "@/services/widget/newYearCountdown/newYearCountdown.service";
import WidgetService from "@/services/widget/widget.service";

const HEARTBEAT_MS = 15_000;

type SseRequest = FastifyRequest<{ Params: { userId: string }; Querystring: { key?: string } }>;

/** Sends the overlay its config on connect, then again whenever the streamer changes it or an admin moves the target time. */
export default class NewYearCountdownEventController {
    private readonly logger = new TLogger(Layer.EVENT_CONTROLLER);

    constructor(
        private readonly service: NewYearCountdownService,
        private readonly widgetService: WidgetService
    ) {}

    async sse(req: SseRequest, res: FastifyReply) {
        const logger = this.logger.setContext("controller.newYearCountdownEvent.sse", req.id);
        const { userId } = req.params;

        // The overlay can leave at any point during setup, so every step after an await checks `closed`
        let closed = false;
        let subscription: ReturnType<typeof subscriber.duplicate> | undefined;
        let heartbeat: NodeJS.Timeout | undefined;
        const cleanup = () => {
            closed = true;
            clearInterval(heartbeat);
            if (subscription?.isOpen) void subscription.quit().catch(() => undefined);
            subscription = undefined;
        };
        req.raw.on("close", cleanup);

        let sentTargetAt: string | undefined;
        const sendConfig = async () => {
            const { targetAt } = config.newYearCountdown;
            const overlayConfig = await this.service.getOverlayConfig(userId, req.id);
            if (!closed) res.sse({ event: "config", data: JSON.stringify(overlayConfig) });
            sentTargetAt = targetAt;
        };
        const sendChangedConfig = () => {
            sendConfig().catch((error) => logger.error({ message: "Failed to send changed config", data: { userId }, error }));
        };

        logger.info({ message: "SSE connection attempt", data: { userId } });
        try {
            const isValid = await this.widgetService.validateOverlayAccess(
                userId, req.query.key ?? "", req.id, WidgetTypeSlug.NEW_YEAR_COUNTDOWN);
            if (closed) return;
            if (!isValid) {
                logger.warn({ message: "Invalid key for SSE connection", data: { userId, status: 401 } });
                return res.status(401).send({ message: "Invalid overlay key" });
            }

            const connection = subscriber.duplicate();
            connection.on("error", (error) => logger.error({ message: "Overlay subscription error", data: { userId }, error }));
            subscription = connection;
            await connection.connect();
            if (closed) {
                await connection.quit();
                return;
            }
            await connection.subscribe(COUNTDOWN_CHANNEL, (raw) => {
                const message: CountdownChangedMessage = JSON.parse(raw);
                if (message.userId !== userId) return;
                if (message.type === "revoked") {
                    // Blank it first: an overlay keeps its last config through a dropped connection
                    res.sse({ event: "config", data: "null" });
                    // Ends the queue, not the socket, so the event above is sent before the stream closes
                    res.sseContext.source.end();
                    return;
                }
                sendChangedConfig();
            });
            if (closed) return;

            res.sse({ event: "connected", data: "connected" });
            // After subscribing, so a change saved in between is not missed
            await sendConfig();
            if (closed) return;
            heartbeat = setInterval(() => {
                res.sse({ event: "heartbeat", data: "{}" });
                if (config.newYearCountdown.targetAt !== sentTargetAt) sendChangedConfig();
            }, HEARTBEAT_MS);
            logger.info({ message: "SSE connected", data: { userId } });
        } catch (error) {
            cleanup();
            if (error instanceof TError) {
                logger[error.status >= 500 ? "error" : "warn"]({ message: error.message, error });
            } else {
                logger.error({ message: "SSE connection failed", data: { userId }, error: error as Error });
            }
            // Once the stream has started there is no status left to send; closing it makes the overlay reconnect
            if (res.raw.headersSent) {
                res.raw.end();
                return;
            }
            return res.status(error instanceof TError ? error.status : 500).send({ message: "Internal Server Error" });
        }
    }
}
