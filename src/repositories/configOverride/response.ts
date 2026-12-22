import { Prisma } from "generated/prisma/client";

export const configOverrideInclude = { updated_by: { select: { name: true } } } satisfies Prisma.ConfigOverrideInclude;

export type ConfigOverrideRecord = Prisma.ConfigOverrideGetPayload<{ include: typeof configOverrideInclude }>;
