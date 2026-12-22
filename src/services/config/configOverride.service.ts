import { randomUUID } from "crypto";
import { CONFIG_DEFINITIONS, ConfigDefinition } from "@/config/definitions";
import { applyOverrides, ConfigValue, getActiveValue } from "@/config/overrides";
import { parseConfigValue } from "@/config/parseConfigValue";
import { publisher, subscriber } from "@/libs/redis";
import { decryptSecret } from "@/libs/secretBox";
import TLogger, { Layer } from "@/logging/logger";
import ConfigOverrideRepository from "@/repositories/configOverride/configOverride.repository";
import type TbCron from "@/cron";

const CHANGED_CHANNEL = "config:changed";
/** Safety net for a missed Redis message or a database that was not ready when the app started. */
const RELOAD_INTERVAL_MS = 60_000;

interface ConfigChangedMessage {
    instanceId: string;
    restartCron: boolean;
}

/** The type-checked value of a stored override. Throws when it cannot be decrypted or is no longer valid. */
export function readStoredValue(definition: ConfigDefinition, storedValue: string): ConfigValue {
    return parseConfigValue(definition, definition.type === "secret" ? decryptSecret(storedValue, definition.key) : storedValue);
}

/** Keeps the in-memory config of every running instance equal to the overrides saved in the database. */
export default class ConfigOverrideService {
    private readonly logger = new TLogger(Layer.SERVICE);
    private readonly instanceId = randomUUID();
    private reloadTimer: NodeJS.Timeout | null = null;
    private pendingReload: Promise<unknown> = Promise.resolve();
    private hasLoaded = false;
    private scheduledValues = new Map<string, ConfigValue>();

    constructor(
        private readonly repository: ConfigOverrideRepository,
        private readonly cron: TbCron
    ) {}

    /** Loads the overrides before anything is scheduled. A database problem leaves the defaults in place. */
    async start(): Promise<void> {
        const logger = this.logger.setContext("service.configOverride.start");
        await this.reload().catch(() => logger.warn({ message: "Starting with default config, overrides could not be loaded" }));
        this.restartCron();
        await subscriber.subscribe(CHANGED_CHANNEL, (message) => void this.handleChanged(message));
        this.reloadTimer = setInterval(() => void this.reloadInBackground(), RELOAD_INTERVAL_MS);
        logger.info({ message: "Config overrides started", data: { instanceId: this.instanceId } });
    }

    stop(): void {
        if (this.reloadTimer) clearInterval(this.reloadTimer);
        this.reloadTimer = null;
        this.cron.stop();
    }

    /** Call after saving: uses the saved values here and tells the other instances to do the same. */
    async publishChange(restartCron: boolean, transactionId?: string): Promise<void> {
        const logger = this.logger.setContext("service.configOverride.publishChange", transactionId);
        await this.reload(transactionId);
        if (restartCron) this.restartCron();
        const message: ConfigChangedMessage = { instanceId: this.instanceId, restartCron };
        try {
            await publisher.publish(CHANGED_CHANNEL, JSON.stringify(message));
        } catch (error) {
            logger.error({ message: "Failed to announce config change, other instances follow on their next reload", error: error as Error });
        }
    }

    /** Whether the running schedule was started with an older value than the one now in use. */
    isWaitingForRestart(definition: ConfigDefinition): boolean {
        return !!definition.needsCronRestart && this.scheduledValues.get(definition.key) !== getActiveValue(definition);
    }

    /** Reloads run one after another, so a slow older read can never overwrite a newer one. */
    private reload(transactionId?: string): Promise<void> {
        const reload = this.pendingReload.then(() => this.loadAndApply(transactionId));
        this.pendingReload = reload.catch(() => undefined);
        return reload;
    }

    private async loadAndApply(transactionId?: string): Promise<void> {
        const logger = this.logger.setContext("service.configOverride.loadAndApply", transactionId);
        const records = await this.repository.list(transactionId);
        const overrides = new Map<string, ConfigValue>();
        for (const definition of CONFIG_DEFINITIONS) {
            const record = records.find((candidate) => candidate.key === definition.key);
            if (!record) continue;
            try {
                overrides.set(definition.key, readStoredValue(definition, record.value));
            } catch {
                logger.error({ message: "Ignoring unreadable config override, using the default", data: { key: definition.key } });
            }
        }
        applyOverrides(overrides);
        this.hasLoaded = true;
    }

    private restartCron(): void {
        this.cron.restart();
        this.scheduledValues = new Map(
            CONFIG_DEFINITIONS.filter((definition) => definition.needsCronRestart).map((definition) => [definition.key, getActiveValue(definition)])
        );
    }

    private async reloadInBackground(): Promise<void> {
        const isFirstLoad = !this.hasLoaded;
        try {
            await this.reload();
            // The schedule was started with defaults because the database was not reachable at boot
            if (isFirstLoad) this.restartCron();
        } catch {
            // The repository logged it; the next reload tries again
        }
    }

    private async handleChanged(message: string): Promise<void> {
        const logger = this.logger.setContext("service.configOverride.handleChanged");
        try {
            const change = JSON.parse(message) as ConfigChangedMessage;
            if (change.instanceId === this.instanceId) return;
            await this.reload();
            if (change.restartCron) this.restartCron();
            logger.info({ message: "Applied config change from another instance", data: { restartCron: change.restartCron } });
        } catch (error) {
            logger.error({ message: "Failed to apply config change from another instance", error: error as Error });
        }
    }
}
