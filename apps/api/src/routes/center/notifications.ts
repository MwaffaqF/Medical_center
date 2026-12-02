import { and, desc, eq, gte } from "drizzle-orm";
import { Hono } from "hono";
import { appointments, bookingRequests, doctors, patients, users } from "../../db/schema";
import type { AppEnv } from "../../env";
import { centerOf, requireAuth } from "../../middleware/auth";

const reception = requireAuth("manager", "receptionist");
const DAYS = 30;
const LIMIT = 50;

/**
 * Notifications for reception: online bookings and booking requests from the last 30 days,
 * newest first. "Unread" means newer than the last time this person opened them.
 */
export const notificationRoutes = new Hono<AppEnv>()
  .get("/", reception, async (c) => {
    const db = c.get("db");
    const centerId = centerOf(c);
    const since = new Date(Date.now() - DAYS * 86_400_000);
    const [bookings, requests, me] = await Promise.all([
      db
        .select({
          id: appointments.id,
          at: appointments.createdAt,
          status: appointments.status,
          startAt: appointments.startAt,
          referenceCode: appointments.referenceCode,
          patientName: patients.fullName,
          doctorNameAr: doctors.nameAr,
          doctorNameEn: doctors.nameEn,
        })
        .from(appointments)
        .innerJoin(patients, eq(patients.id, appointments.patientId))
        .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
        .where(and(eq(appointments.centerId, centerId), eq(appointments.source, "website"), gte(appointments.createdAt, since)))
        .orderBy(desc(appointments.createdAt))
        .limit(LIMIT),
      db
        .select({
          id: bookingRequests.id,
          at: bookingRequests.createdAt,
          status: bookingRequests.status,
          preferredDate: bookingRequests.preferredDate,
          referenceCode: bookingRequests.referenceCode,
          patientName: patients.fullName,
          doctorNameAr: doctors.nameAr,
          doctorNameEn: doctors.nameEn,
        })
        .from(bookingRequests)
        .innerJoin(patients, eq(patients.id, bookingRequests.patientId))
        .innerJoin(doctors, eq(doctors.id, bookingRequests.doctorId))
        .where(and(eq(bookingRequests.centerId, centerId), gte(bookingRequests.createdAt, since)))
        .orderBy(desc(bookingRequests.createdAt))
        .limit(LIMIT),
      db.query.users.findFirst({ where: eq(users.id, c.get("user")!.id), columns: { notificationsSeenAt: true } }),
    ]);
    const seenAt = me?.notificationsSeenAt?.getTime() ?? 0;
    const items = [
      ...bookings.map((b) => ({ kind: "booking" as const, ...b, startAt: b.startAt.getTime(), preferredDate: null })),
      ...requests.map((r) => ({ kind: "request" as const, ...r, startAt: null })),
    ]
      .map((n) => ({ ...n, at: n.at.getTime(), unread: n.at.getTime() > seenAt }))
      .sort((a, b) => b.at - a.at)
      .slice(0, LIMIT);
    return c.json({ items, unread: items.filter((n) => n.unread).length });
  })

  .post("/seen", reception, async (c) => {
    await c.get("db").update(users).set({ notificationsSeenAt: new Date() }).where(eq(users.id, c.get("user")!.id));
    return c.json({ ok: true });
  });
