import { ConfigDefinition, ConfigFieldType } from "./definitions";
import { InvalidConfigValueError, nextCronRun, parseConfigValue } from "./parseConfigValue";

const definitionOf = (type: ConfigFieldType, rest: Partial<ConfigDefinition> = {}): ConfigDefinition => ({
    key: "KEY", section: "plans", path: "planQuota.free", label: "Label", type, ...rest,
});

describe("parseConfigValue", () => {
    it.each(["0 6 * * *", "*/15 * * * *", "0 9-17/2 * * MON-FRI", "0 0 1,15 * *", "30 0 6 * * *", "@daily"])("accepts the cron expression %s", (expression) => {
        expect(parseConfigValue(definitionOf("cron"), expression)).toBe(expression);
    });

    it.each(["every day", "61 * * * *", "0 6 * *", "0 0 31 2 *"])("refuses the cron expression %s", (expression) => {
        expect(() => parseConfigValue(definitionOf("cron"), expression)).toThrow(InvalidConfigValueError);
    });

    it("reads cron times as Bangkok time", () => {
        expect(nextCronRun("0 6 * * *").getUTCHours()).toBe(23);
    });

    it("checks whole numbers and limits", () => {
        const definition = definitionOf("integer", { min: 1, max: 10 });
        expect(parseConfigValue(definition, " 10 ")).toBe(10);
        for (const text of ["0", "11", "1.5", "abc", "Infinity", ""]) {
            expect(() => parseConfigValue(definition, text)).toThrow(InvalidConfigValueError);
        }
        expect(parseConfigValue(definitionOf("decimal", { min: 0.3, max: 1 }), "0.45")).toBe(0.45);
    });

    it("accepts only true and false as a boolean", () => {
        expect(parseConfigValue(definitionOf("boolean"), "true")).toBe(true);
        expect(parseConfigValue(definitionOf("boolean"), "false")).toBe(false);
        expect(() => parseConfigValue(definitionOf("boolean"), "yes")).toThrow(InvalidConfigValueError);
    });

    it("accepts only http(s) URLs, without a trailing slash where a path is appended", () => {
        expect(parseConfigValue(definitionOf("url"), "https://api.test/callback/")).toBe("https://api.test/callback/");
        expect(() => parseConfigValue(definitionOf("url", { isBaseUrl: true }), "https://cdn.test/")).toThrow("slash");
        for (const text of ["api.test/callback", "javascript:alert(1)"]) {
            expect(() => parseConfigValue(definitionOf("url"), text)).toThrow(InvalidConfigValueError);
        }
    });

    it("removes the line break that comes along when a secret is pasted", () => {
        expect(parseConfigValue(definitionOf("secret"), "s3cret\n")).toBe("s3cret");
    });
});
