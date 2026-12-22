import { prisma } from "@/libs/prisma";
import TLogger, { Layer } from "@/logging/logger";
import { ConfigOverrideChange } from "./request";
import { configOverrideInclude, ConfigOverrideRecord } from "./response";

export default class ConfigOverrideRepository {
    private readonly logger = new TLogger(Layer.REPOSITORY);

    async list(transactionId?: string): Promise<ConfigOverrideRecord[]> {
        try {
            return await prisma.configOverride.findMany({ include: configOverrideInclude });
        } catch (error) {
            this.logger.setContext("repository.configOverride.list", transactionId).error({ message: "list failed", error: error as Error });
            throw error;
        }
    }

    /** All changes are saved, or none of them. */
    async applyChanges(changes: ConfigOverrideChange[], adminId: string, transactionId?: string): Promise<void> {
        try {
            await prisma.$transaction(changes.map(({ key, storedValue }) => {
                if (storedValue === null) return prisma.configOverride.deleteMany({ where: { key } });
                const data = { value: storedValue, updated_by_id: adminId };
                return prisma.configOverride.upsert({ where: { key }, create: { key, ...data }, update: data });
            }));
        } catch (error) {
            // Prisma puts the rejected values in its error text, and a value here can be a secret
            this.logger.setContext("repository.configOverride.applyChanges", transactionId).error({
                message: "applyChanges failed",
                data: { keys: changes.map((change) => change.key), errorName: (error as Error).name },
            });
            throw new Error("Failed to save config overrides");
        }
    }
}
