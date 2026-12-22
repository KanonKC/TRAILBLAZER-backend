import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import config from "@/config";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
export const ENCRYPTION_KEY_MIN_LENGTH = 32;

export function canEncryptSecrets(): boolean {
    return config.configEncryptionKey.length >= ENCRYPTION_KEY_MIN_LENGTH;
}

function encryptionKey(): Buffer {
    if (!canEncryptSecrets()) throw new Error(`CONFIG_ENCRYPTION_KEY must be at least ${ENCRYPTION_KEY_MIN_LENGTH} characters`);
    return createHash("sha256").update(config.configEncryptionKey).digest();
}

/** `name` is bound to the result, so a stored value cannot be moved to another setting. */
export function encryptSecret(plainText: string, name: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv).setAAD(Buffer.from(name));
    const cipherText = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
    return [VERSION, iv, cipher.getAuthTag(), cipherText].map((part) => (typeof part === "string" ? part : part.toString("base64"))).join(":");
}

/** Throws when the value was changed, belongs to another setting, or was encrypted with another key. */
export function decryptSecret(stored: string, name: string): string {
    const [version, iv, authTag, cipherText] = stored.split(":");
    if (version !== VERSION || !iv || !authTag || !cipherText) throw new Error("Unknown encrypted value format");
    const decipher = createDecipheriv(ALGORITHM, encryptionKey(), Buffer.from(iv, "base64"), { authTagLength: 16 })
        .setAAD(Buffer.from(name))
        .setAuthTag(Buffer.from(authTag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(cipherText, "base64")), decipher.final()]).toString("utf8");
}
