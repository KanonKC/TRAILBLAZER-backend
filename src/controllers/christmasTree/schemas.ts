import { z } from "zod";
import { MAX_SCALE, MIN_SCALE } from "@/services/widget/christmasTree/christmasTree.service";

export const updateChristmasTreeSchema = z.object({
    enabled: z.boolean().optional(),
    accepting: z.boolean().optional(),
});

export const deviceIdSchema = z.string().uuid();

export const saveOrnamentFieldsSchema = z.object({
    x: z.coerce.number().min(0).max(1),
    y: z.coerce.number().min(0).max(1),
    scale: z.coerce.number().min(MIN_SCALE).max(MAX_SCALE).default(1),
    preset_key: z.string().min(1).max(50).optional(),
});
