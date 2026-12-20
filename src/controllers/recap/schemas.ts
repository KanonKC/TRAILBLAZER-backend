import { z } from "zod";

export const recapParamsSchema = z.object({
    year: z.coerce.number().int().min(2025).max(2100),
});
