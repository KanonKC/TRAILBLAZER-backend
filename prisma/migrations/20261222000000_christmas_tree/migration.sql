-- CreateTable
CREATE TABLE "ChristmasTree" (
    "id" TEXT NOT NULL,
    "public_key" TEXT NOT NULL,
    "accepting" BOOLEAN NOT NULL DEFAULT true,
    "widget_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ChristmasTree_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChristmasOrnament" (
    "id" TEXT NOT NULL,
    "tree_id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "preset_key" TEXT,
    "image_key" TEXT,
    "x" DOUBLE PRECISION NOT NULL,
    "y" DOUBLE PRECISION NOT NULL,
    "scale" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ChristmasOrnament_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChristmasTree_public_key_key" ON "ChristmasTree"("public_key");
CREATE UNIQUE INDEX "ChristmasTree_widget_id_key" ON "ChristmasTree"("widget_id");
CREATE INDEX "ChristmasOrnament_tree_id_idx" ON "ChristmasOrnament"("tree_id");
CREATE UNIQUE INDEX "ChristmasOrnament_tree_id_device_id_key" ON "ChristmasOrnament"("tree_id", "device_id");

-- AddForeignKey
ALTER TABLE "ChristmasTree" ADD CONSTRAINT "ChristmasTree_widget_id_fkey" FOREIGN KEY ("widget_id") REFERENCES "Widget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChristmasOrnament" ADD CONSTRAINT "ChristmasOrnament_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "ChristmasTree"("id") ON DELETE CASCADE ON UPDATE CASCADE;
