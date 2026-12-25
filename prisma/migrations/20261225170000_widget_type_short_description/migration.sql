-- AlterTable
ALTER TABLE "WidgetType" ADD COLUMN "short_description" TEXT;

-- Starting text for the gallery cards. Editable afterwards in the admin panel.
UPDATE "WidgetType" AS w SET "short_description" = v.text
FROM (VALUES
    ('random-pool', 'สุ่มรางวัลจากกองที่คุณสร้างเอง'),
    ('first-word', 'ทักทายผู้ชมที่แชทครั้งแรก'),
    ('clip-shoutout', 'โชว์คลิปของเพื่อนที่มา Raid'),
    ('random-dbd-perk', 'แลกแต้มสุ่ม Perk ใน DBD'),
    ('random-dbd-killer', 'แลกแต้มสุ่ม Killer ใน DBD'),
    ('drop-image', 'แลกแต้มโชว์รูปบนสตรีม'),
    ('christmas-tree', 'ชวนผู้ชมช่วยกันแต่งต้นคริสต์มาส'),
    ('export-video', 'ส่ง VOD ขึ้น YouTube อัตโนมัติ'),
    ('spotify-song-request', 'แลกแต้มขอเพลง Spotify'),
    ('end-credit', 'เครดิตท้ายสตรีมขอบคุณผู้ชม'),
    ('reactive-reward', 'แลกแต้มเล่นรูป เสียง หรือวิดีโอ'),
    ('new-year-countdown', 'นับถอยหลังสู่ปีใหม่ 2027')
) AS v(slug, text)
WHERE w."slug" = v.slug;
