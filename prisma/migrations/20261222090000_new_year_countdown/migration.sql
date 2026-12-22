-- CreateTable
CREATE TABLE "NewYearCountdown" (
    "id" TEXT NOT NULL,
    "widget_id" TEXT NOT NULL,
    "style" JSONB NOT NULL,
    "finished_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewYearCountdown_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NewYearCountdown_widget_id_key" ON "NewYearCountdown"("widget_id");

-- AddForeignKey
ALTER TABLE "NewYearCountdown" ADD CONSTRAINT "NewYearCountdown_widget_id_fkey" FOREIGN KEY ("widget_id") REFERENCES "Widget"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Register the widget type so it shows up in the gallery
INSERT INTO "WidgetType" (slug, display_name, description, cost, href, theme_color, is_active, is_display, availability, created_at, updated_at)
VALUES ('new-year-countdown', 'New Year Countdown', 'นับถอยหลังสู่ปีใหม่ 2027 บนหน้าจอสตรีม ปรับฟอนต์ สี และพื้นหลังได้เอง', 1, '/dashboard/widgets/new-year-countdown', '#fbbf24', true, true, 'active', NOW(), NOW())
ON CONFLICT (slug) DO NOTHING;
