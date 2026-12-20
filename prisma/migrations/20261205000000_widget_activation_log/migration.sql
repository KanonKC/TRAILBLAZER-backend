-- CreateTable
CREATE TABLE "WidgetActivationLog" (
    "id" SERIAL NOT NULL,
    "owner_id" TEXT NOT NULL,
    "widget_type_slug" TEXT,
    "actor_twitch_id" TEXT,
    "actor_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WidgetActivationLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WidgetActivationLog_owner_id_created_at_idx" ON "WidgetActivationLog"("owner_id", "created_at");

-- AddForeignKey
ALTER TABLE "WidgetActivationLog" ADD CONSTRAINT "WidgetActivationLog_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
