/**
 * Demo content for showing the system to a dental clinic (runs with Node's built-in TypeScript support).
 *
 *   node scripts/demo-dental.ts --local [--center pilot] [--images <folder>]
 *   node scripts/demo-dental.ts --env staging [--center pilot] [--images <folder>]
 *
 * Sets the center's name, slogan, colours and description, and adds dental specialties,
 * SAMPLE doctors (marked as such in their title) with booking types and prices, and
 * availability for the next 14 days (no Fridays). With --images, also uploads
 * logo.png, logo-dark.png, cover.jpg and gallery-1.jpg … gallery-8.jpg (website slider) from that folder.
 *
 * Re-running replaces the sample doctors and specialties it created before (slugs start with "demo-").
 * Everything stays editable from the dashboard.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const local = args.includes("--local");
const env = arg("--env");
const slug = arg("--center") ?? "pilot";
const images = arg("--images");
if (!local && !env) {
  console.error("Use --local, or --env staging");
  process.exit(1);
}
if (env === "production") {
  console.error("Demo content is not for production.");
  process.exit(1);
}
const target = local ? ["--local"] : ["--remote", "--env", env!];
const q = (v: string | null) => (v === null ? "NULL" : `'${v.replaceAll("'", "''")}'`);
const now = Date.now();
const center = `(SELECT id FROM centers WHERE slug = ${q(slug)})`;

function d1(sql: string) {
  const file = join(mkdtempSync(join(tmpdir(), "mc-demo-")), "demo.sql");
  writeFileSync(file, sql);
  execFileSync("npx", ["wrangler", "d1", "execute", "DB", ...target, "--file", file, "-y"], { stdio: ["ignore", "ignore", "inherit"] });
}

function centerId(): string {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "DB", ...target, "--json", "--command", `SELECT id FROM centers WHERE slug = ${q(slug)}`],
    { encoding: "utf8" },
  );
  const id = (JSON.parse(out) as { results: { id: string }[] }[])[0]?.results[0]?.id;
  if (!id) throw new Error(`No center with slug "${slug}". Run the seed script first.`);
  return id;
}

const lines: string[] = [];

// ---------------------------------------------------------------- center
lines.push(`UPDATE centers SET
  name_ar = 'عيادة دنتالاين', name_en = 'DentaLine Clinic',
  tagline_ar = 'انعكاس الكمال', tagline_en = 'Reflection of Perfection',
  brand_primary = '#9ab5c8', brand_secondary = '#565656', show_name_with_logo = 0,
  about_ar = ${q("عيادة أسنان متكاملة تقدّم رعاية للأسنان لكل أفراد العائلة: الفحص والتنظيف، تقويم الأسنان، تجميل الابتسامة، الزرعات وجراحة الفم، وطب أسنان الأطفال.\nنهتم براحتك ونشرح لك كل خطوة قبل البدء.")},
  about_en = ${q("A complete dental clinic caring for the whole family: check-ups and cleaning, orthodontics, cosmetic dentistry, implants and oral surgery, and children's dentistry.\nWe care about your comfort and explain every step before we start.")},
  opening_hours_ar = ${q("السبت – الخميس: ١٠ صباحاً – ٨ مساءً\nالجمعة: مغلق")},
  opening_hours_en = ${q("Saturday – Thursday: 10 am – 8 pm\nFriday: closed")},
  updated_at = ${now}
  WHERE slug = ${q(slug)};`);

// ---------------------------------------------------------------- clean previous demo rows
const demoDoctors = `(SELECT id FROM doctors WHERE center_id = ${center} AND slug LIKE 'demo-%')`;
lines.push(
  `DELETE FROM availability_sessions WHERE doctor_id IN ${demoDoctors} AND id NOT IN (SELECT session_id FROM appointments WHERE session_id IS NOT NULL);`,
  `DELETE FROM doctor_services WHERE doctor_id IN ${demoDoctors} AND doctor_id NOT IN (SELECT doctor_id FROM appointments) AND doctor_id NOT IN (SELECT doctor_id FROM booking_requests);`,
  `DELETE FROM doctor_specialties WHERE doctor_id IN ${demoDoctors} AND doctor_id NOT IN (SELECT doctor_id FROM appointments) AND doctor_id NOT IN (SELECT doctor_id FROM booking_requests);`,
  `DELETE FROM doctors WHERE id IN ${demoDoctors} AND id NOT IN (SELECT doctor_id FROM appointments) AND id NOT IN (SELECT doctor_id FROM booking_requests);`,
  `DELETE FROM specialties WHERE center_id = ${center} AND slug LIKE 'demo-%' AND id NOT IN (SELECT specialty_id FROM doctor_specialties);`,
);

// ---------------------------------------------------------------- specialties
const specialties = [
  ["general", "طب الأسنان العام", "General dentistry", "الفحص الدوري والتنظيف وحشوات الأسنان وعلاج الجذور.", "Check-ups, cleaning, fillings and root canal treatment."],
  ["orthodontics", "تقويم الأسنان", "Orthodontics", "تقويم ثابت وشفاف لتصحيح ترتيب الأسنان والإطباق.", "Fixed and clear aligners to straighten teeth and correct the bite."],
  ["cosmetic", "تجميل الأسنان", "Cosmetic dentistry", "تبييض الأسنان والقشور الخزفية وتصميم الابتسامة.", "Whitening, veneers and smile design."],
  ["implants", "الزرعات وجراحة الفم", "Implants and oral surgery", "زراعة الأسنان وقلع أضراس العقل والجراحة الفموية.", "Dental implants, wisdom tooth removal and oral surgery."],
  ["pediatric", "طب أسنان الأطفال", "Children's dentistry", "رعاية لطيفة لأسنان الأطفال والوقاية من التسوس.", "Gentle care for children's teeth and cavity prevention."],
] as const;
specialties.forEach(([key, ar, en, dAr, dEn], i) => {
  lines.push(`INSERT INTO specialties (id, center_id, slug, name_ar, name_en, description_ar, description_en, icon, sort_order, is_active, created_at, updated_at)
    SELECT ${q(crypto.randomUUID())}, ${center}, 'demo-${key}', ${q(ar)}, ${q(en)}, ${q(dAr)}, ${q(dEn)}, 'tooth', ${i}, 1, ${now}, ${now}
    WHERE NOT EXISTS (SELECT 1 FROM specialties WHERE center_id = ${center} AND slug = 'demo-${key}');`);
});

// ---------------------------------------------------------------- sample doctors
type Doc = { key: string; ar: string; en: string; gender: "male" | "female"; years: number; specs: string[]; hours: [string, string]; price: number };
const doctors: Doc[] = [
  { key: "rami", ar: "د. رامي الحسن", en: "Dr. Rami Al-Hasan", gender: "male", years: 12, specs: ["orthodontics", "general"], hours: ["10:00", "15:00"], price: 300 },
  { key: "lama", ar: "د. لمى الأحمد", en: "Dr. Lama Al-Ahmad", gender: "female", years: 9, specs: ["cosmetic", "general"], hours: ["14:00", "20:00"], price: 300 },
  { key: "samer", ar: "د. سامر خليل", en: "Dr. Samer Khalil", gender: "male", years: 15, specs: ["implants"], hours: ["11:00", "17:00"], price: 400 },
  { key: "nour", ar: "د. نور الشامي", en: "Dr. Nour Al-Shami", gender: "female", years: 7, specs: ["pediatric", "general"], hours: ["10:00", "14:00"], price: 250 },
];
const doctorId = (key: string) => `(SELECT id FROM doctors WHERE center_id = ${center} AND slug = 'demo-${key}')`;
doctors.forEach((d, i) => {
  lines.push(`INSERT INTO doctors (id, center_id, slug, name_ar, name_en, title_ar, title_en, bio_ar, bio_en, languages, gender, years_experience, sort_order, is_active, created_at, updated_at)
    SELECT ${q(crypto.randomUUID())}, ${center}, 'demo-${d.key}', ${q(d.ar)}, ${q(d.en)},
      'طبيب تجريبي للعرض', 'Sample doctor for the demo',
      ${q("ملف تجريبي يُستبدل ببيانات الطبيب الحقيقية.")}, ${q("Sample profile, to be replaced with the real doctor's details.")},
      '["ar","en"]', '${d.gender}', ${d.years}, ${i}, 1, ${now}, ${now}
    WHERE NOT EXISTS (SELECT 1 FROM doctors WHERE center_id = ${center} AND slug = 'demo-${d.key}');`);
  d.specs.forEach((s, j) => {
    lines.push(`INSERT OR IGNORE INTO doctor_specialties (doctor_id, specialty_id, is_primary)
      VALUES (${doctorId(d.key)}, (SELECT id FROM specialties WHERE center_id = ${center} AND slug = 'demo-${s}'), ${j === 0 ? 1 : 0});`);
  });
  for (const [type, minutes, price] of [
    ["visit", 30, d.price],
    ["revisit", 20, d.price],
    ["session", 60, d.price * 3],
  ] as const) {
    lines.push(`INSERT OR IGNORE INTO doctor_services (id, center_id, doctor_id, booking_type, duration_minutes, price, is_active, created_at, updated_at)
      VALUES (${q(crypto.randomUUID())}, ${center}, ${doctorId(d.key)}, '${type}', ${minutes}, ${price}, 1, ${now}, ${now});`);
  }
});

// ---------------------------------------------------------------- availability: next 14 days, not Fridays
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Damascus" }).format(new Date());
for (let i = 0; i < 14; i++) {
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + i);
  if (day.getUTCDay() === 5) continue;
  const date = day.toISOString().slice(0, 10);
  doctors.forEach((d, n) => {
    // Each doctor works most days, with one day off in four.
    if ((i + n) % 4 === 3) return;
    lines.push(`INSERT INTO availability_sessions (id, center_id, doctor_id, date, start_time, end_time, status, created_at, updated_at)
      SELECT ${q(crypto.randomUUID())}, ${center}, ${doctorId(d.key)}, '${date}', '${d.hours[0]}', '${d.hours[1]}', 'open', ${now}, ${now}
      WHERE NOT EXISTS (SELECT 1 FROM availability_sessions WHERE doctor_id = ${doctorId(d.key)} AND date = '${date}');`);
  });
}

d1(lines.join("\n"));
console.log(`Demo content written for center "${slug}".`);

// ---------------------------------------------------------------- images (KV), optional
if (images) {
  const id = centerId();
  const files = [
    ["logo.png", "logo_url", "logo", "image/png"],
    ["logo-dark.png", "logo_dark_url", "logo-dark", "image/png"],
    ["cover.jpg", "cover_url", "cover", "image/jpeg"],
  ] as const;
  const updates: string[] = [];
  for (const [file, column, folder, type] of files) {
    const path = join(images, file);
    if (!existsSync(path)) continue;
    const key = `c/${id}/${folder}/${crypto.randomUUID()}.${type === "image/png" ? "png" : "jpg"}`;
    execFileSync(
      "npx",
      ["wrangler", "kv", "key", "put", key, "--binding", "MEDIA", "--path", path, "--metadata", JSON.stringify({ contentType: type }), ...(local ? ["--local"] : ["--remote", "--env", env!])],
      { stdio: ["ignore", "ignore", "inherit"] },
    );
    updates.push(`${column} = ${q(`/api/media/${key}`)}`);
  }
  // Website slider: gallery-1.jpg … gallery-8.jpg, in order (brand panels until the clinic sends photos).
  const gallery: { url: string; captionAr: null; captionEn: null }[] = [];
  for (let n = 1; n <= 8; n++) {
    const path = join(images, `gallery-${n}.jpg`);
    if (!existsSync(path)) continue;
    const key = `c/${id}/gallery/${crypto.randomUUID()}.jpg`;
    execFileSync(
      "npx",
      ["wrangler", "kv", "key", "put", key, "--binding", "MEDIA", "--path", path, "--metadata", JSON.stringify({ contentType: "image/jpeg" }), ...(local ? ["--local"] : ["--remote", "--env", env!])],
      { stdio: ["ignore", "ignore", "inherit"] },
    );
    gallery.push({ url: `/api/media/${key}`, captionAr: null, captionEn: null });
  }
  if (gallery.length) updates.push(`gallery = ${q(JSON.stringify(gallery))}`);
  if (updates.length) d1(`UPDATE centers SET ${updates.join(", ")}, updated_at = ${now} WHERE id = ${q(id)};`);
  console.log(`Uploaded ${updates.length - (gallery.length ? 1 : 0)} image(s) and ${gallery.length} slider photo(s).`);
}
