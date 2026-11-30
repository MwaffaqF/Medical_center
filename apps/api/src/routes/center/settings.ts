import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { centerSettingsSchema, GALLERY_MAX, galleryUpdateSchema, templatesUpdateSchema } from "@mc/shared";
import { centers, messageTemplates } from "../../db/schema";
import type { AppEnv } from "../../env";
import { audit } from "../../lib/audit";
import { ApiError } from "../../lib/errors";
import { deleteMedia, storeImage } from "../../lib/media";
import { validate } from "../../lib/validate";
import { centerOf, requireAuth } from "../../middleware/auth";

/** Center settings and WhatsApp templates. Spec §11.10. Reading: all staff. Changing: manager. */
export const settingsRoutes = new Hono<AppEnv>()
  .get("/settings", requireAuth(), async (c) => {
    const center = await c.get("db").query.centers.findFirst({ where: eq(centers.id, centerOf(c)) });
    if (!center) throw new ApiError(404, "not_found");
    return c.json({ center });
  })

  .patch("/settings", requireAuth("manager"), validate("json", centerSettingsSchema), async (c) => {
    const input = c.req.valid("json");
    const [center] = await c.get("db").update(centers).set(input).where(eq(centers.id, centerOf(c))).returning();
    await audit(c, { entity: "center", entityId: center!.id, action: "update_settings", changes: input });
    return c.json({ center });
  })

  .put("/logo", requireAuth("manager"), async (c) => {
    const db = c.get("db");
    const id = centerOf(c);
    const existing = await db.query.centers.findFirst({ where: eq(centers.id, id) });
    const logoUrl = await storeImage(c, `c/${id}/logo`);
    await db.update(centers).set({ logoUrl }).where(eq(centers.id, id));
    await deleteMedia(c, existing?.logoUrl ?? null);
    await audit(c, { entity: "center", entityId: id, action: "update_logo" });
    return c.json({ logoUrl });
  })

  /** Branding images: the dark-background logo and the website cover (spec §11.10). */
  .put("/images/:kind", requireAuth("manager"), async (c) => {
    const field = imageField(c.req.param("kind"));
    const db = c.get("db");
    const id = centerOf(c);
    const existing = await db.query.centers.findFirst({ where: eq(centers.id, id) });
    const url = await storeImage(c, `c/${id}/${c.req.param("kind")}`);
    await db.update(centers).set({ [field]: url }).where(eq(centers.id, id));
    await deleteMedia(c, existing?.[field] ?? null);
    await audit(c, { entity: "center", entityId: id, action: `update_${field}` });
    return c.json({ url });
  })

  .delete("/images/:kind", requireAuth("manager"), async (c) => {
    const field = imageField(c.req.param("kind"));
    const db = c.get("db");
    const id = centerOf(c);
    const existing = await db.query.centers.findFirst({ where: eq(centers.id, id) });
    await db.update(centers).set({ [field]: null }).where(eq(centers.id, id));
    await deleteMedia(c, existing?.[field] ?? null);
    await audit(c, { entity: "center", entityId: id, action: `remove_${field}` });
    return c.json({ ok: true });
  })

  /** Website photo slider: add one photo (raw image body). */
  .post("/gallery", requireAuth("manager"), async (c) => {
    const db = c.get("db");
    const id = centerOf(c);
    const center = await db.query.centers.findFirst({ where: eq(centers.id, id) });
    if (!center) throw new ApiError(404, "not_found");
    if (center.gallery.length >= GALLERY_MAX) throw new ApiError(409, "gallery_full");
    const url = await storeImage(c, `c/${id}/gallery`);
    const gallery = [...center.gallery, { url, captionAr: null, captionEn: null }];
    await db.update(centers).set({ gallery }).where(eq(centers.id, id));
    await audit(c, { entity: "center", entityId: id, action: "add_gallery_photo" });
    return c.json({ gallery }, 201);
  })

  /** Reorder, caption or remove photos. Only photos already in the gallery can be listed. */
  .put("/gallery", requireAuth("manager"), validate("json", galleryUpdateSchema), async (c) => {
    const db = c.get("db");
    const id = centerOf(c);
    const center = await db.query.centers.findFirst({ where: eq(centers.id, id) });
    if (!center) throw new ApiError(404, "not_found");
    const { items } = c.req.valid("json");
    const known = new Set(center.gallery.map((g) => g.url));
    if (items.some((i) => !known.has(i.url)) || new Set(items.map((i) => i.url)).size !== items.length) {
      throw new ApiError(400, "unknown_photo");
    }
    const gallery = items.map((i) => ({ url: i.url, captionAr: i.captionAr ?? null, captionEn: i.captionEn ?? null }));
    await db.update(centers).set({ gallery }).where(eq(centers.id, id));
    const kept = new Set(gallery.map((g) => g.url));
    for (const old of center.gallery) if (!kept.has(old.url)) await deleteMedia(c, old.url);
    await audit(c, { entity: "center", entityId: id, action: "update_gallery", changes: { count: gallery.length } });
    return c.json({ gallery });
  })

  .get("/templates", requireAuth(), async (c) => {
    const templates = await c.get("db").query.messageTemplates.findMany({ where: eq(messageTemplates.centerId, centerOf(c)) });
    return c.json({ templates });
  })

  .put("/templates", requireAuth("manager"), validate("json", templatesUpdateSchema), async (c) => {
    const db = c.get("db");
    const centerId = centerOf(c);
    const { templates } = c.req.valid("json");
    await db.batch(
      templates.map((t) =>
        db
          .insert(messageTemplates)
          .values({ centerId, key: t.key, bodyAr: t.bodyAr, bodyEn: t.bodyEn })
          .onConflictDoUpdate({
            target: [messageTemplates.centerId, messageTemplates.key],
            set: { bodyAr: t.bodyAr, bodyEn: t.bodyEn, updatedAt: new Date() },
          }),
      ) as [never, ...never[]],
    );
    await audit(c, { entity: "message_templates", action: "update", changes: { keys: templates.map((t) => t.key) } });
    const rows = await db.query.messageTemplates.findMany({ where: and(eq(messageTemplates.centerId, centerId)) });
    return c.json({ templates: rows });
  });

const IMAGE_FIELDS = { logo: "logoUrl", "logo-dark": "logoDarkUrl", cover: "coverUrl" } as const;
function imageField(kind: string): (typeof IMAGE_FIELDS)[keyof typeof IMAGE_FIELDS] {
  if (!(kind in IMAGE_FIELDS)) throw new ApiError(404, "not_found");
  return IMAGE_FIELDS[kind as keyof typeof IMAGE_FIELDS];
}
