import { CronTime } from "cron";
import { toBangkokTime } from "./bangkokTime";
import { ConfigDefinition, CRON_TIME_ZONE } from "./definitions";
import { ConfigValue } from "./overrides";

const MAX_TEXT_LENGTH = 2000;

export class InvalidConfigValueError extends Error {}

/** Throws when the expression is malformed or never matches a date (such as 31 February). */
export function nextCronRun(expression: string): Date {
    return new CronTime(expression, CRON_TIME_ZONE).sendAt().toJSDate();
}

function parseNumber(definition: ConfigDefinition, text: string): number {
    const value = Number(text);
    if (!Number.isFinite(value)) throw new InvalidConfigValueError("Must be a number");
    if (definition.type === "integer" && !Number.isInteger(value)) throw new InvalidConfigValueError("Must be a whole number");
    if (definition.min !== undefined && value < definition.min) throw new InvalidConfigValueError(`Must be at least ${definition.min}`);
    if (definition.max !== undefined && value > definition.max) throw new InvalidConfigValueError(`Must be at most ${definition.max}`);
    return value;
}

function parseUrl(definition: ConfigDefinition, text: string): string {
    const isHttpUrl = URL.canParse(text) && ["http:", "https:"].includes(new URL(text).protocol);
    if (!isHttpUrl) throw new InvalidConfigValueError("Must be a full URL starting with http:// or https://");
    if (definition.isBaseUrl && text.endsWith("/")) throw new InvalidConfigValueError("Must not end with a slash");
    return text;
}

function parseCron(text: string): string {
    try {
        nextCronRun(text);
    } catch {
        throw new InvalidConfigValueError("Not a valid cron expression, or it never runs");
    }
    return text;
}

function parseDateTime(text: string): string {
    const dateTime = toBangkokTime(text);
    if (!dateTime) throw new InvalidConfigValueError("Must be a full date and time, such as 2027-01-01T00:00:00+07:00");
    return dateTime;
}

/** Turns the text an admin typed (or that is stored in the database) into the type the config object uses. */
export function parseConfigValue(definition: ConfigDefinition, rawText: string): ConfigValue {
    const text = rawText.trim();
    if (text === "") throw new InvalidConfigValueError("Must not be empty. Reset it to use the default");
    if (text.length > MAX_TEXT_LENGTH) throw new InvalidConfigValueError(`Must be at most ${MAX_TEXT_LENGTH} characters`);
    switch (definition.type) {
        case "integer":
        case "decimal":
            return parseNumber(definition, text);
        case "boolean":
            if (text !== "true" && text !== "false") throw new InvalidConfigValueError("Must be true or false");
            return text === "true";
        case "url":
            return parseUrl(definition, text);
        case "cron":
            return parseCron(text);
        case "datetime":
            return parseDateTime(text);
        default:
            return text;
    }
}
