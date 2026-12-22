import { CronJob } from "cron";
import { randomUUID } from "crypto";
import UserService from "./services/user/user.service";
import LinkedAccountService from "./services/linkedAccount/linkedAccount.service";
import EventSubReconcilerService from "./services/twitch/eventSubReconciler/eventSubReconciler.service";
import config from "./config";
import { CRON_TIME_ZONE } from "./config/definitions";
import TLogger, { Layer } from "./logging/logger";

export default class TbCron {

    private readonly userService: UserService
    private readonly linkedAccountService: LinkedAccountService
    private readonly eventSubReconciler: EventSubReconcilerService
    private readonly logger = new TLogger(Layer.OTHER)
    private jobs: CronJob[] = []

    constructor(userService: UserService, linkedAccountService: LinkedAccountService, eventSubReconciler: EventSubReconcilerService) {
        this.userService = userService
        this.linkedAccountService = linkedAccountService
        this.eventSubReconciler = eventSubReconciler
    }

    /** Schedules every job with the times now in `config`, replacing the previous schedule. A run in progress is not interrupted. */
    restart() {
        this.stop()
        this.schedule("tierAdjustment", config.jobs.tierAdjustmentCron, (transactionId) => this.userService.bulkAdjustTierAndWidgets(transactionId))
        this.schedule("tokenRefresh", config.jobs.tokenRefreshCron, (transactionId) => this.linkedAccountService.refreshExpiringTokens(transactionId))
        // Re-subscribes dropped Twitch EventSub subscriptions
        if (config.twitch.eventSubHealthCheck.enabled) {
            this.schedule("eventSubHealthCheck", config.twitch.eventSubHealthCheck.cron, (transactionId) => this.eventSubReconciler.run(transactionId))
        }
    }

    stop() {
        for (const job of this.jobs) void job.stop()
        this.jobs = []
    }

    private schedule(name: string, cronTime: string, run: (transactionId: string) => Promise<unknown>) {
        const logger = this.logger.setContext(`cron.${name}`)
        try {
            this.jobs.push(CronJob.from({
                cronTime,
                onTick: async () => {
                    try {
                        await run(randomUUID())
                    } catch (error) {
                        logger.error({ message: "Cron job failed", error: error as Error })
                    }
                },
                start: true,
                timeZone: CRON_TIME_ZONE
            }))
            logger.info({ message: "Cron job scheduled", data: { cronTime } })
        } catch (error) {
            // One bad expression in the environment must not stop the other jobs
            logger.error({ message: "Cron job not scheduled, its expression is invalid", data: { cronTime }, error: error as Error })
        }
    }
}
