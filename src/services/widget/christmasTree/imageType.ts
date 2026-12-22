export interface ImageType {
    mime: string;
    ext: string;
}

/** Reads the image type from the file's leading bytes. Returns null for anything that is not an allowed image. */
export function sniffImageType(buffer: Buffer): ImageType | null {
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return { mime: "image/png", ext: "png" };
    }
    if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
        return { mime: "image/jpeg", ext: "jpg" };
    }
    if (["GIF87a", "GIF89a"].includes(buffer.toString("latin1", 0, 6))) {
        return { mime: "image/gif", ext: "gif" };
    }
    if (buffer.toString("latin1", 0, 4) === "RIFF" && buffer.toString("latin1", 8, 12) === "WEBP") {
        return { mime: "image/webp", ext: "webp" };
    }
    return null;
}
