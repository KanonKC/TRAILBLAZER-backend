import { z } from "zod";

const MAX_CHANGES = 200;

export const updateConfigsSchema = z.object({
    changes: z.array(z.object({ key: z.string().min(1), value: z.string().nullable() })).max(MAX_CHANGES)
        .refine((changes) => new Set(changes.map((change) => change.key)).size === changes.length, "Each key may appear only once"),
    restart_cron: z.boolean().default(false),
});
