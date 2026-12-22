import { z } from "zod";

/** Fonts the frontend bundles for this widget. Keep in sync with its COUNTDOWN_FONTS. */
export const COUNTDOWN_FONT_FAMILIES = [
    "Kanit",
    "Prompt",
    "Anuphan",
    "Mitr",
    "Chakra Petch",
    "K2D",
    "Mali",
    "Itim",
    "Sriracha",
    "Charm",
    "Orbitron",
    "Bebas Neue",
    "Press Start 2P",
] as const;

const MAX_GRADIENT_SHADES = 3;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Must be a #rrggbb colour");

/** One flat colour, or a linear gradient of two to three shades. */
const paintSchema = z.discriminatedUnion("type", [
    z.object({ type: z.literal("solid"), color: hexColor }),
    z.object({
        type: z.literal("gradient"),
        colors: z.array(hexColor).min(2).max(MAX_GRADIENT_SHADES),
        angle: z.number().int().min(0).max(360),
    }),
]);

export const countdownStyleSchema = z.object({
    font_family: z.enum(COUNTDOWN_FONT_FAMILIES),
    font_size: z.number().int().min(24).max(240),
    fill: paintSchema,
    stroke: z.object({
        enabled: z.boolean(),
        color: hexColor,
        width: z.number().int().min(1).max(20),
    }),
    glow: z.object({
        enabled: z.boolean(),
        color: hexColor,
        size: z.number().int().min(1).max(60),
    }),
    shadow: z.object({
        enabled: z.boolean(),
        color: hexColor,
        blur: z.number().int().min(0).max(60),
        offset_x: z.number().int().min(-50).max(50),
        offset_y: z.number().int().min(-50).max(50),
    }),
    background: z.object({
        enabled: z.boolean(),
        fill: paintSchema,
        opacity: z.number().int().min(0).max(100),
        border_width: z.number().int().min(0).max(20),
        border_color: hexColor,
        border_radius: z.number().int().min(0).max(200),
    }),
});

export type CountdownStyle = z.infer<typeof countdownStyleSchema>;

export const DEFAULT_COUNTDOWN_STYLE: CountdownStyle = {
    font_family: "Kanit",
    font_size: 96,
    fill: { type: "gradient", colors: ["#fff7cc", "#fbbf24", "#f97316"], angle: 180 },
    stroke: { enabled: false, color: "#000000", width: 4 },
    glow: { enabled: false, color: "#fbbf24", size: 16 },
    shadow: { enabled: true, color: "#000000", blur: 8, offset_x: 0, offset_y: 4 },
    background: {
        enabled: false,
        fill: { type: "solid", color: "#0f172a" },
        opacity: 80,
        border_width: 0,
        border_color: "#fbbf24",
        border_radius: 24,
    },
};
