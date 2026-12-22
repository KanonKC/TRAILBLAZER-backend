import { z } from "zod";
import { countdownStyleSchema } from "@/services/widget/newYearCountdown/style";

export const updateNewYearCountdownSchema = z.object({
    style: countdownStyleSchema.optional(),
    finished_message: z.string().trim().max(60).transform((message) => message || null).nullable().optional(),
});
