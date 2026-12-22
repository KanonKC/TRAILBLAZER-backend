import { CONFIG_DEFINITIONS, CONFIG_SECTIONS } from "./definitions";
import { getDefaultValue } from "./overrides";
import { parseConfigValue } from "./parseConfigValue";

const TYPE_OF_FIELD = { integer: "number", decimal: "number", boolean: "boolean", string: "string", url: "string", secret: "string", cron: "string", datetime: "string" };

/** Must stay in the environment: the app needs them to boot, or a wrong value locks admins out of this very page. */
const NEVER_EDITABLE = [
    "DATABASE_URL", "REDIS_URL", "ENV", "PORT", "ORIGIN", "ROOT_DOMAIN", "JWT_SECRET", "COOKIE_SECRET", "TWITCH_EVENTSUB_SECRET",
    "CONFIG_ENCRYPTION_KEY", "S3_ACCESS_KEY", "S3_SECRET_KEY", "S3_BUCKET_NAME", "CDN_S3_BUCKET_NAME", "ADMIN_JWT_SECRET",
    "ADMIN_FRONTEND_ORIGIN", "ADMIN_COOKIE_DOMAIN", "BOOTSTRAP_ADMIN_EMAIL", "GOOGLE_ADMIN_CLIENT_ID", "GOOGLE_ADMIN_CLIENT_SECRET",
    "NEW_RELIC_LICENSE_KEY", "BETTERSTACK_SOURCE_TOKEN",
];

describe("config definitions", () => {
    it("uses every key and every config path once", () => {
        expect(new Set(CONFIG_DEFINITIONS.map((definition) => definition.key)).size).toBe(CONFIG_DEFINITIONS.length);
        expect(new Set(CONFIG_DEFINITIONS.map((definition) => definition.path)).size).toBe(CONFIG_DEFINITIONS.length);
    });

    it("puts every definition in a known section, and leaves no section empty", () => {
        const usedSections = new Set(CONFIG_DEFINITIONS.map((definition) => definition.section));
        expect([...usedSections].sort()).toEqual(CONFIG_SECTIONS.map((section) => section.id).sort());
    });

    it.each(CONFIG_DEFINITIONS.map((definition) => [definition.key, definition] as const))("%s has a default its own rules accept", (_key, definition) => {
        const defaultValue = getDefaultValue(definition);
        expect(typeof defaultValue).toBe(TYPE_OF_FIELD[definition.type]);
        if (defaultValue !== "") expect(parseConfigValue(definition, String(defaultValue))).toBe(defaultValue);
    });

    it("does not expose settings that must stay in the environment", () => {
        const keys = CONFIG_DEFINITIONS.map((definition) => definition.key);
        expect(keys.filter((key) => NEVER_EDITABLE.includes(key))).toEqual([]);
    });
});
