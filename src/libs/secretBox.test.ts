import config from "@/config";
import { canEncryptSecrets, decryptSecret, encryptSecret } from "./secretBox";

describe("secretBox", () => {
    beforeEach(() => {
        config.configEncryptionKey = "k".repeat(32);
    });

    it("returns the original text and never the same cipher text twice", () => {
        const first = encryptSecret("ความลับ-123", "TWITCH_CLIENT_SECRET");
        expect(first).not.toContain("123");
        expect(encryptSecret("ความลับ-123", "TWITCH_CLIENT_SECRET")).not.toBe(first);
        expect(decryptSecret(first, "TWITCH_CLIENT_SECRET")).toBe("ความลับ-123");
    });

    it("refuses a value moved to another setting, changed, or encrypted with another key", () => {
        const stored = encryptSecret("secret", "TWITCH_CLIENT_SECRET");
        expect(() => decryptSecret(stored, "DISCORD_CLIENT_SECRET")).toThrow();
        const [version, iv, authTag] = stored.split(":");
        expect(() => decryptSecret([version, iv, authTag, Buffer.from("change").toString("base64")].join(":"), "TWITCH_CLIENT_SECRET")).toThrow();
        config.configEncryptionKey = "x".repeat(32);
        expect(() => decryptSecret(stored, "TWITCH_CLIENT_SECRET")).toThrow();
    });

    it("does not encrypt with a missing or short key", () => {
        config.configEncryptionKey = "short";
        expect(canEncryptSecrets()).toBe(false);
        expect(() => encryptSecret("secret", "TWITCH_CLIENT_SECRET")).toThrow("CONFIG_ENCRYPTION_KEY");
    });
});
