/**
 * Recognising the same patient across bookings (spec §5).
 *
 * The phone number is the main key, but one phone can belong to several family members.
 * So a booking with a known phone joins an existing patient only when the names are
 * close enough to be the same person (typos, spacing, Arabic letter variants,
 * a shorter or longer form of the name). Otherwise it is a new patient who shares the phone.
 */

/** Lowercase, Arabic letter variants unified, diacritics and punctuation removed, single spaces. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[ً-ٰٟـ]/g, "") // Arabic diacritics and tatweel
    .replace(/[̀-ͯ]/g, "") // Latin accents
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase()
    .replace(/^(د|dr|doctor)\.?\s+/, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

/** How alike two names are, from 0 (different) to 1 (same once normalised). */
export function nameSimilarity(a: string, b: string): number {
  const x = normalizeName(a);
  const y = normalizeName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const ratio = (p: string, q: string) => 1 - levenshtein(p, q) / Math.max(p.length, q.length);
  // Family members often share every name but the first: the first names must match closely too.
  if (ratio(x.split(" ")[0]!, y.split(" ")[0]!) < 0.6) return 0;
  const whole = ratio(x, y);
  // "Ahmad Ali" and "Ahmad Ali Hasan": every word of the shorter name appears in the longer one,
  // and the first names agree.
  const wx = x.split(" ");
  const wy = y.split(" ");
  const [short, long] = wx.length <= wy.length ? [wx, wy] : [wy, wx];
  const contained = short.length >= 2 && short[0] === long[0] && short.every((w) => long.includes(w)) ? 0.9 : 0;
  return Math.max(whole, contained);
}

/** Likely the same person (used only together with the same phone number). */
export const SAME_PERSON_THRESHOLD = 0.8;
export function isSamePerson(a: string, b: string): boolean {
  return nameSimilarity(a, b) >= SAME_PERSON_THRESHOLD;
}

/** The existing patient (same phone) whose name best matches, if close enough. */
export function bestNameMatch<T extends { fullName: string }>(candidates: T[], name: string): T | undefined {
  let best: { p: T; score: number } | undefined;
  for (const p of candidates) {
    const score = nameSimilarity(p.fullName, name);
    if (score >= SAME_PERSON_THRESHOLD && (!best || score > best.score)) best = { p, score };
  }
  return best?.p;
}
