import { and, eq } from "drizzle-orm";
import { bestNameMatch, type Locale, type Source } from "@mc/shared";
import type { Database } from "../db/client";
import { appointments, patients } from "../db/schema";

/**
 * Finds the patient for a booking, or creates one (spec §5).
 * The phone number is the main key; among the patients with that phone, the one whose
 * name is close enough (typos, spacing, Arabic letter variants, shorter/longer form) is
 * the same person. A clearly different name is a new patient sharing the phone
 * (e.g. a parent booking for a child); reception sees them as sharing the phone.
 */
export async function findOrCreatePatient(
  db: Database,
  centerId: string,
  input: { fullName: string; phone: string; preferredLocale: Locale; source: Source },
) {
  const name = input.fullName.trim().replace(/\s+/g, " ");
  const samePhone = await db.query.patients.findMany({ where: and(eq(patients.centerId, centerId), eq(patients.phone, input.phone)) });
  const existing = bestNameMatch(samePhone, name);
  if (existing) return existing;
  const [created] = await db
    .insert(patients)
    .values({ centerId, fullName: name, phone: input.phone, preferredLocale: input.preferredLocale, source: input.source })
    .returning();
  return created!;
}

/** A re-visit needs an earlier completed appointment with the same doctor (spec D6). */
export async function hasCompletedVisit(db: Database, patientId: string, doctorId: string): Promise<boolean> {
  const row = await db.query.appointments.findFirst({
    where: and(eq(appointments.patientId, patientId), eq(appointments.doctorId, doctorId), eq(appointments.status, "completed")),
    columns: { id: true },
  });
  return !!row;
}
