import "dotenv/config";
import server, { overlayQueueService, configOverrideService } from "@/routes";
import { connectRedis } from "@/libs/redis";
import TLogger, { Layer } from "@/logging/logger";
import config from "@/config";
import { maskConfig } from "@/utils/maskConfig";
import { assertEventSubSecretConfigured } from "@/config/validateEventSubSecret";

const logger = new TLogger(Layer.OTHER, "index.main");

async function main() {
  assertEventSubSecretConfigured(config.twitch.eventSubSecret);
  await connectRedis();
  // Also starts the cron jobs, so that they use the schedule saved by an admin
  await configOverrideService.start();

  server.listen({ port: 8080, host: "0.0.0.0" }, (err, address) => {
    if (err) {
      logger.error({ message: "Server failed to start", error: err });
      process.exit(1);
    }
    console.log(`Server listening at ${address}`)
    logger.info({ message: `Server listening at ${address}` });
    console.log("Config:", JSON.stringify(maskConfig(config), null, 4));
  });
}

// Queue state lives in Redis, so a restart keeps the queue; this only stops
// this instance's local timers so it does not act on a queue it is leaving.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    logger.info({ message: `Received ${signal}, shutting down` });
    overlayQueueService.stop();
    configOverrideService.stop();
    server.close().finally(() => process.exit(0));
  });
}

main().catch((err) => {
  // Console transport is silent and logger ships remotely, so a fatal boot failure
  // would otherwise be invisible in `docker compose logs`.
  console.error("Fatal error during startup:", err);
  logger.error({ message: "Fatal error during startup", error: err });
  process.exit(1);
});
