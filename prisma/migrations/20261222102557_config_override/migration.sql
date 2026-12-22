-- CreateTable
CREATE TABLE "ConfigOverride" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updated_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConfigOverride_pkey" PRIMARY KEY ("key")
);

-- AddForeignKey
ALTER TABLE "ConfigOverride" ADD CONSTRAINT "ConfigOverride_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;
