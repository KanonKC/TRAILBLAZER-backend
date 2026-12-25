import { prisma } from "../src/libs/prisma";

const killerImageNames = [
  "the_animatronic",
  "the_artist",
  "the_blight",
  "the_cannibal",
  "the_cenobite",
  "the_clown",
  "the_dark_lord",
  "the_deathslinger",
  "the_demogorgon",
  "the_doctor",
  "the_dredge",
  "the_executioner",
  "the_ghost_face",
  "the_ghoul",
  "the_good_guy",
  "the_hag",
  "the_hillbilly",
  "the_houndmaster",
  "the_huntress",
  "the_knight",
  "the_krasue",
  "the_legion",
  "the_lich",
  "the_mastermind",
  "the_nemesis",
  "the_nightmare",
  "the_nurse",
  "the_oni",
  "the_onryo",
  "the_pig",
  "the_plague",
  "the_shape",
  "the_singularity",
  "the_skull_merchant",
  "the_spirit",
  "the_trapper",
  "the_trickster",
  "the_twins",
  "the_unknown",
  "the_wraith",
  "the_xenomorph",
];

const toKebabCase = (name: string) => name.replace(/_/g, "-");

const toTitleCase = (name: string) =>
  name
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const killers = killerImageNames.map((imageName) => ({
  slug: toKebabCase(imageName),
  title: toTitleCase(imageName),
  image_url: `https://cdn.trailblazer.bz/dbd/killers/${imageName}.png`,
}));

const widgetTypes = [
  { slug: "random-pool", display_name: "Random Pool", description: "สุ่มของจาก Pool ผ่าน Channel Points", short_description: "สุ่มรางวัลจากกองที่คุณสร้างเอง", cost: 1, href: "/dashboard/widgets/random-pool", theme_color: "#f97316", is_active: true },
  {
    slug: "first-word",
    display_name: "Greeting Message",
    description: "ตอบกลับผู้ใช้งานที่แชทเข้ามาครั้งแรกในสตรีมของคุณโดยอัตโนมัติ",
    short_description: "ทักทายผู้ชมที่แชทครั้งแรก",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/first-word.png",
    theme_color: "#3b82f6",
    href: "/dashboard/widgets/first-word",
    is_active: true,
  },
  {
    slug: "clip-shoutout",
    display_name: "Clip Shoutout",
    description: "โปรโมทเพื่อนสตรีมเมอร์ที่มา Raid ด้วยการโชว์คลิปล่าสุดของอัตโนมัติ",
    short_description: "โชว์คลิปของเพื่อนที่มา Raid",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/clip-shoutout.png",
    theme_color: "#f97316",
    href: "/dashboard/widgets/clip-shoutout",
    is_active: true,
  },
  {
    slug: "random-dbd-perk",
    display_name: "Random DBD Perk",
    description: "สุ่ม Perk Dead by Daylight สำหรับ Survivor และ Killer ผ่านการแลกแต้มช่อง หรือคำสั่งแชท",
    short_description: "แลกแต้มสุ่ม Perk ใน DBD",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/random-dbd-perk.png",
    theme_color: "#10b981",
    href: "/dashboard/widgets/random-dbd-perk",
    is_active: true,
  },
  {
    slug: "random-dbd-killer",
    display_name: "Random DBD Killer",
    description: "สุ่มตัว Killer จาก Dead by Daylight ที่คุณกำหนดไว้ ผ่านการแลกแต้มช่อง",
    short_description: "แลกแต้มสุ่ม Killer ใน DBD",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/random-dbd-killer.png",
    theme_color: "#f43f5e",
    href: "/dashboard/widgets/random-dbd-killer",
    is_active: true,
  },
  {
    slug: "drop-image",
    display_name: "Drop Image",
    description: "ให้ผู้ชมของคุณโชว์รูปภาพบนหน้าจอผ่านการแลกแต้มช่อง",
    short_description: "แลกแต้มโชว์รูปบนสตรีม",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/drop-image.png",
    theme_color: "#a855f7",
    href: "/dashboard/widgets/drop-image",
    is_active: true,
  },
  {
    slug: "christmas-tree",
    display_name: "Christmas Tree",
    description: "ต้นคริสต์มาสบนสตรีม ให้ผู้ชมเข้าลิงก์สาธารณะมาตกแต่งต้นไม้ด้วยของตกแต่งหรือรูปของตัวเอง",
    short_description: "ชวนผู้ชมช่วยกันแต่งต้นคริสต์มาส",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/christmas-tree.png",
    theme_color: "#16a34a",
    href: "/dashboard/widgets/christmas-tree",
    is_active: true,
  },
  {
    slug: "export-video",
    display_name: "Auto Export to YouTube",
    description: "ส่งออกวิดีโอ (VOD) จาก Twitch ไปยัง YouTube โดยอัตโนมัติเมื่อคุณสตรีมจบ",
    short_description: "ส่ง VOD ขึ้น YouTube อัตโนมัติ",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/export-video.png",
    theme_color: "#ef4444",
    href: "/dashboard/widgets/export-video",
    is_active: true,
  },
  {
    slug: "spotify-song-request",
    display_name: "Spotify Music Request",
    description: "ให้ผู้ชมของคุณขอเพลง Spotify ผ่านการแลกแต้มช่อง บอทจะเพิ่มเพลงเข้าคิวและตอบกลับในแชท",
    short_description: "แลกแต้มขอเพลง Spotify",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/spotify-song-request.png",
    theme_color: "#22c55e",
    href: "/dashboard/widgets/spotify-song-request",
    is_active: false,
  },
  {
    slug: "end-credit",
    display_name: "End Credit",
    description: "แสดงเครดิตท้ายสตรีมสรุปผู้ติดตามใหม่ สมาชิกใหม่ ผู้ที่ Raid เข้ามา และผู้สนับสนุน Bits ตลอดการสตรีม",
    short_description: "เครดิตท้ายสตรีมขอบคุณผู้ชม",
    cost: 1,
    icon_url: "https://cdn.trailblazer.bz/widgets/end-credit.png",
    theme_color: "#eab308",
    href: "/dashboard/widgets/end-credit",
    is_active: false,
  },
  {
    slug: "reactive-reward",
    display_name: "Reactive Reward",
    description: "เล่นเสียง รูปภาพ หรือวิดีโอบนโอเวอร์เลย์ OBS เมื่อผู้ชมแลก Channel Points",
    short_description: "แลกแต้มเล่นรูป เสียง หรือวิดีโอ",
    cost: 0, // free to switch on; charged by active Reactions instead (see pointsForActiveReactions)
    theme_color: "#a855f7",
    href: "/dashboard/widgets/reactive-reward",
    is_active: true,
    availability: "whitelist_only",
  },
  {
    slug: "new-year-countdown",
    display_name: "New Year Countdown",
    description: "นับถอยหลังสู่ปีใหม่ 2027 บนหน้าจอสตรีม ปรับฟอนต์ สี และพื้นหลังได้เอง",
    short_description: "นับถอยหลังสู่ปีใหม่ 2027",
    cost: 1,
    theme_color: "#fbbf24",
    href: "/dashboard/widgets/new-year-countdown",
    is_active: true,
  },
];

async function seedBootstrapAdmin() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const name = process.env.BOOTSTRAP_ADMIN_NAME;
  const role = process.env.BOOTSTRAP_ADMIN_ROLE || "ADMIN";

  if (!email || !name) {
    console.log("Skipping bootstrap admin seed: BOOTSTRAP_ADMIN_EMAIL/BOOTSTRAP_ADMIN_NAME not set");
    return;
  }

  await prisma.adminUser.upsert({
    where: { email },
    update: { name, role: role as "SUPER_ADMIN" | "ADMIN" },
    create: { email, name, role: role as "SUPER_ADMIN" | "ADMIN" },
  });
  console.log(`Bootstrap admin ensured: ${email}`);
}

async function main() {
  await seedBootstrapAdmin();

  for (const killer of killers) {
    await prisma.dBDKillerMaster.upsert({
      where: { slug: killer.slug },
      update: killer,
      create: killer,
    });
  }

  for (const widgetType of widgetTypes) {
    // availability only applies when a type is first created, so re-seeding never undoes an admin promoting it to active
    const { availability, ...fields } = widgetType as typeof widgetType & { availability?: string };
    await prisma.widgetType.upsert({
      where: { slug: widgetType.slug },
      update: fields,
      create: { ...fields, ...(availability ? { availability } : {}) },
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
