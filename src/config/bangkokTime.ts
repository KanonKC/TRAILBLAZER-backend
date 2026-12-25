import { z } from "zod";

const BANGKOK_OFFSET = "+07:00";
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

const isoDateTime = z.iso.datetime({ offset: true });

/** The same moment written in Thai time, such as `2027-01-01T00:00:00+07:00`. Null when the text is not a full ISO date and time with an offset. */
export function toBangkokTime(text: string): string | null {
    if (!isoDateTime.safeParse(text).success) return null;
    const thaiClock = new Date(new Date(text).getTime() + BANGKOK_OFFSET_MS);
    return `${thaiClock.toISOString().slice(0, 19)}${BANGKOK_OFFSET}`;
}
