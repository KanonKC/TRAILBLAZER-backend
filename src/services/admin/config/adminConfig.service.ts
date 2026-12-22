import { CONFIG_DEFINITIONS, CONFIG_SECTIONS, ConfigDefinition } from "@/config/definitions";
import { ConfigValue, getActiveValue, getDefaultValue } from "@/config/overrides";
import { InvalidConfigValueError, nextCronRun, parseConfigValue } from "@/config/parseConfigValue";
import { BadRequestError, NotFoundError } from "@/errors";
import { canEncryptSecrets, encryptSecret, ENCRYPTION_KEY_MIN_LENGTH } from "@/libs/secretBox";
import TLogger, { Layer } from "@/logging/logger";
import ConfigOverrideRepository from "@/repositories/configOverride/configOverride.repository";
import { ConfigOverrideChange } from "@/repositories/configOverride/request";
import { ConfigOverrideRecord } from "@/repositories/configOverride/response";
import ConfigOverrideService, { readStoredValue } from "@/services/config/configOverride.service";
import { ConfigFieldError, InvalidConfigError } from "./error";
import { ConfigChange, UpdateConfigsRequest } from "./request";
import { AdminConfigField, AdminConfigResponse, RevealedSecret } from "./response";

export default class AdminConfigService {
    private readonly logger = new TLogger(Layer.SERVICE);

    constructor(
        private readonly repository: ConfigOverrideRepository,
        private readonly configOverrideService: ConfigOverrideService
    ) {}

    async list(transactionId?: string): Promise<AdminConfigResponse> {
        const records = await this.repository.list(transactionId);
        const recordByKey = new Map(records.map((record) => [record.key, record]));
        return {
            can_store_secrets: canEncryptSecrets(),
            sections: CONFIG_SECTIONS.map((section) => ({
                id: section.id,
                title: section.title,
                description: section.description ?? null,
                fields: CONFIG_DEFINITIONS
                    .filter((definition) => definition.section === section.id)
                    .map((definition) => this.describe(definition, recordByKey.get(definition.key))),
            })),
        };
    }

    async update(request: UpdateConfigsRequest, adminId: string, transactionId?: string): Promise<AdminConfigResponse> {
        const logger = this.logger.setContext("service.adminConfig.update", transactionId);
        const changes = this.toStoredChanges(request.changes);
        if (changes.length > 0) await this.repository.applyChanges(changes, adminId, transactionId);
        await this.configOverrideService.publishChange(request.restart_cron, transactionId);
        logger.info({
            message: "Config updated by admin",
            data: {
                adminId,
                changedKeys: changes.filter((change) => change.storedValue !== null).map((change) => change.key),
                resetKeys: changes.filter((change) => change.storedValue === null).map((change) => change.key),
                restartCron: request.restart_cron,
            },
        });
        return this.list(transactionId);
    }

    async revealSecret(key: string, adminId: string, transactionId?: string): Promise<RevealedSecret> {
        const logger = this.logger.setContext("service.adminConfig.revealSecret", transactionId);
        const definition = CONFIG_DEFINITIONS.find((candidate) => candidate.key === key);
        if (!definition) throw new NotFoundError("Unknown config key");
        if (definition.type !== "secret") throw new BadRequestError("This config is not a secret");

        const record = (await this.repository.list(transactionId)).find((candidate) => candidate.key === key);
        // Kept as an audit trail of who looked at which secret
        logger.info({ message: "Secret config revealed by admin", data: { adminId, key } });
        return {
            default_value: String(getDefaultValue(definition)),
            override_value: record ? this.readRecord(definition, record) : null,
        };
    }

    private toStoredChanges(changes: ConfigChange[]): ConfigOverrideChange[] {
        const fieldErrors: ConfigFieldError[] = [];
        const storedChanges: ConfigOverrideChange[] = [];
        for (const { key, value } of changes) {
            const definition = CONFIG_DEFINITIONS.find((candidate) => candidate.key === key);
            if (!definition) {
                fieldErrors.push({ key, message: "Unknown config key" });
                continue;
            }
            try {
                storedChanges.push({ key, storedValue: value === null ? null : this.toStoredValue(definition, value) });
            } catch (error) {
                if (!(error instanceof InvalidConfigValueError)) throw error;
                fieldErrors.push({ key, message: error.message });
            }
        }
        if (fieldErrors.length > 0) throw new InvalidConfigError(fieldErrors);
        return storedChanges;
    }

    private toStoredValue(definition: ConfigDefinition, value: string): string {
        const text = String(parseConfigValue(definition, value));
        if (definition.type !== "secret") return text;
        if (!canEncryptSecrets()) {
            throw new InvalidConfigValueError(`Set CONFIG_ENCRYPTION_KEY (at least ${ENCRYPTION_KEY_MIN_LENGTH} characters) on the server before saving secrets`);
        }
        return encryptSecret(text, definition.key);
    }

    /** Null when the stored value cannot be decrypted or is no longer valid. */
    private readRecord(definition: ConfigDefinition, record: ConfigOverrideRecord): string | null {
        try {
            return String(readStoredValue(definition, record.value));
        } catch {
            return null;
        }
    }

    private describe(definition: ConfigDefinition, record?: ConfigOverrideRecord): AdminConfigField {
        const isSecret = definition.type === "secret";
        const defaultValue = String(getDefaultValue(definition));
        const overrideValue = record ? this.readRecord(definition, record) : null;
        return {
            key: definition.key,
            type: definition.type,
            label: definition.label,
            description: definition.description ?? null,
            unit: definition.unit ?? null,
            min: definition.min ?? null,
            max: definition.max ?? null,
            default_source: process.env[definition.key]?.trim() ? "env" : "code",
            default_value: isSecret ? null : defaultValue,
            has_default: defaultValue !== "",
            override_value: isSecret ? null : overrideValue,
            is_overridden: !!record,
            is_unreadable: !!record && overrideValue === null,
            needs_cron_restart: !!definition.needsCronRestart,
            is_waiting_for_restart: this.configOverrideService.isWaitingForRestart(definition),
            next_run_at: definition.type === "cron" ? this.nextRun(getActiveValue(definition)) : null,
            updated_at: record?.updated_at.toISOString() ?? null,
            updated_by: record?.updated_by?.name ?? null,
        };
    }

    private nextRun(expression: ConfigValue): string | null {
        try {
            return nextCronRun(String(expression)).toISOString();
        } catch {
            return null;
        }
    }
}
