import { describe, expect, it } from "vitest";
import { bestNameMatch, isSamePerson, normalizeName } from "../src/names";

describe("same patient by name (with the same phone)", () => {
  it("normalises spacing, case, punctuation and Arabic letter variants", () => {
    expect(normalizeName("  Ahmad   ALI. ")).toBe("ahmad ali");
    expect(normalizeName("أحمد إبراهيم")).toBe(normalizeName("احمد ابراهيم"));
    expect(normalizeName("فاطمة")).toBe(normalizeName("فاطمه"));
    expect(normalizeName("مُحَمَّد")).toBe("محمد");
  });

  it("treats small typos and name variants as the same person", () => {
    expect(isSamePerson("Ahmad Ali", "Ahmed Ali")).toBe(true);
    expect(isSamePerson("Ahmad Ali", "ahmad  ali")).toBe(true);
    expect(isSamePerson("أحمد العلي", "احمد العلى")).toBe(true);
    expect(isSamePerson("Maya Saleh", "Maya Salih")).toBe(true);
    expect(isSamePerson("Ahmad Ali", "Ahmad Ali Hasan")).toBe(true);
    expect(isSamePerson("خالد يوسف", "خالد يوسف الحسن")).toBe(true);
  });

  it("keeps family members sharing a phone apart", () => {
    expect(isSamePerson("Ahmad Ali", "Sara Ali")).toBe(false);
    expect(isSamePerson("أحمد العلي", "ريم العلي")).toBe(false);
    expect(isSamePerson("Omar Haddad", "Omar")).toBe(false); // one word is not enough to be sure
    expect(isSamePerson("Lina Mourad", "Rami Mourad")).toBe(false);
    expect(isSamePerson("Ahmad Al-Khatib", "Lama Al-Khatib")).toBe(false); // long shared family name
    expect(isSamePerson("محمد عبد الرحمن الخطيب", "سامر عبد الرحمن الخطيب")).toBe(false);
    expect(isSamePerson("Mohammad Al-Khatib", "Mohamed Al-Khatib")).toBe(true);
  });

  it("picks the closest existing patient", () => {
    const family = [{ fullName: "Sara Ali" }, { fullName: "Ahmad Ali" }];
    expect(bestNameMatch(family, "Ahmed Ali")?.fullName).toBe("Ahmad Ali");
    expect(bestNameMatch(family, "Yusuf Ali")).toBeUndefined();
  });
});
