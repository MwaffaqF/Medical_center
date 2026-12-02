import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "./api";
import { useI18n } from "./i18n";
import { RECEPTION, useWhen } from "./reception";
import type { NotificationItem } from "./types";

/**
 * Notifications for reception and managers: online bookings and booking requests.
 * - The bell in the header shows the unread count and the latest ones; opening it marks them read.
 * - A new one plays a soft chime (if sound is on) and shows a notice; the tab title shows the unread count.
 * - Everything from the last 30 days is on the Notifications page.
 * Checked every 30 seconds, also while the tab is in the background.
 */

export const NOTIFICATIONS = [RECEPTION, "notifications"];

export function useNotifications() {
  return useQuery({ queryKey: NOTIFICATIONS, queryFn: api.reception.notifications, refetchInterval: 30_000, refetchIntervalInBackground: true });
}

// ---------------------------------------------------------------- sound

const SOUND_KEY = "mc.sound";
const listeners = new Set<() => void>();
function soundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}
function setSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}
function useSoundOn() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    soundOn,
    () => true,
  );
}

// Browsers allow sound only after the person has clicked or typed on the page once.
let audio: AudioContext | null = null;
function unlockAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    /* no Web Audio */
  }
}
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", unlockAudio, { once: true });
  window.addEventListener("keydown", unlockAudio, { once: true });
}

/** Two soft notes, generated (no sound file to download). */
function chime() {
  if (!audio || audio.state !== "running") return;
  const now = audio.currentTime;
  [880, 1318.5].forEach((freq, i) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = now + i * 0.18;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(gain).connect(audio!.destination);
    osc.start(t);
    osc.stop(t + 0.65);
  });
}

// ---------------------------------------------------------------- shared helpers

export function notificationLink(n: NotificationItem) {
  return n.kind === "booking" ? `/appointments/${n.id}` : `/requests?tab=${n.status === "new" || n.status === "contacted" ? n.status : "new"}`;
}

export function useNotificationText() {
  const { t, pick, locale } = useI18n();
  const when = useWhen();
  const rel = new Intl.RelativeTimeFormat(locale === "ar" ? "ar-SY-u-nu-latn" : "en-GB", { numeric: "auto" });
  return {
    title: (n: NotificationItem) => t(n.kind === "booking" ? "alert.newBooking" : "alert.newRequest"),
    detail: (n: NotificationItem) =>
      [
        n.patientName,
        pick(n.doctorNameAr, n.doctorNameEn),
        n.startAt ? when.dayTime(n.startAt) : n.preferredDate ? when.shortDate(n.preferredDate) : null,
      ]
        .filter(Boolean)
        .join(" · "),
    ago: (at: number) => {
      const s = Math.round((at - Date.now()) / 1000);
      if (s > -60) return rel.format(0, "minute");
      if (s > -3600) return rel.format(Math.round(s / 60), "minute");
      if (s > -86400) return rel.format(Math.round(s / 3600), "hour");
      return rel.format(Math.round(s / 86400), "day");
    },
  };
}

// ---------------------------------------------------------------- header bell

export function NotificationBell() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const text = useNotificationText();
  const notifications = useNotifications();
  const sound = useSoundOn();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = notifications.data?.unread ?? 0;
  const seen = useMutation({ mutationFn: api.reception.markNotificationsSeen, onSuccess: () => qc.invalidateQueries({ queryKey: NOTIFICATIONS }) });

  // New items since the last check: chime and a notice.
  const known = useRef<Set<string> | null>(null);
  const [notices, setNotices] = useState<NotificationItem[]>([]);
  useEffect(() => {
    const items = notifications.data?.items;
    if (!items) return;
    const ids = new Set(items.map((n) => `${n.kind}:${n.id}`));
    const prev = known.current;
    known.current = ids;
    if (!prev) return; // first load: nothing is "new"
    const fresh = items.filter((n) => !prev.has(`${n.kind}:${n.id}`));
    if (!fresh.length) return;
    if (soundOn()) chime();
    void qc.invalidateQueries({ queryKey: [RECEPTION, "today"] });
    setNotices((list) => [...fresh, ...list].slice(0, 3));
  }, [notifications.data, qc]);
  useEffect(() => {
    if (!notices.length) return;
    const timer = window.setTimeout(() => setNotices((list) => list.slice(0, -1)), 20_000);
    return () => window.clearTimeout(timer);
  }, [notices]);

  // Unread count in the tab title, so it shows while staff work in another tab.
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s/, "");
    document.title = unread > 0 ? `(${unread}) ${base}` : base;
  }, [unread]);

  // Close the panel on an outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    unlockAudio();
    const next = !open;
    setOpen(next);
    if (next && unread > 0) seen.mutate();
  }
  const go = (n: NotificationItem) => {
    setOpen(false);
    setNotices((list) => list.filter((x) => x !== n));
    navigate(notificationLink(n));
  };
  const items = notifications.data?.items ?? [];

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={unread ? t("notif.titleCount", { n: unread }) : t("notif.title")}
        title={t("notif.title")}
        className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-full z-30 mt-2 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl bg-surface shadow-xl ring-1 ring-slate-200">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <p className="font-semibold">{t("notif.title")}</p>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={sound}
                onChange={(e) => {
                  setSound(e.target.checked);
                  if (e.target.checked) setTimeout(chime, 50);
                }}
                className="accent-brand-700"
              />
              {t("notif.sound")}
            </label>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">{t("notif.empty")}</p>
          ) : (
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {items.slice(0, 8).map((n) => (
                <li key={`${n.kind}:${n.id}`}>
                  <button type="button" onClick={() => go(n)} className="flex w-full items-start gap-3 px-4 py-3 text-start hover:bg-slate-50">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.unread ? "bg-red-500" : "bg-transparent"}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{text.title(n)}</span>
                      <span className="block truncate text-sm text-slate-600">{text.detail(n)}</span>
                      <span className="block text-xs text-slate-400">{text.ago(n.at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-slate-100 px-4 py-3 text-center text-sm font-semibold text-brand-700 hover:bg-slate-50"
          >
            {t("notif.seeAll")}
          </Link>
        </div>
      )}

      {/* Notices for new items, in the corner of the screen. */}
      {notices.length > 0 && (
        <div className="fixed bottom-4 end-4 z-40 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
          {notices.map((n) => (
            <div key={`${n.kind}:${n.id}`} className="rounded-2xl bg-surface p-4 text-start shadow-lg ring-1 ring-slate-200">
              <div className="flex items-start gap-3">
                <span className="mt-1 size-2.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{text.title(n)}</p>
                  <p className="mt-0.5 truncate text-sm text-slate-600">{text.detail(n)}</p>
                  <button type="button" onClick={() => go(n)} className="mt-2 text-sm font-semibold text-brand-700 hover:underline">
                    {t("alert.open")}
                  </button>
                </div>
                <button
                  type="button"
                  aria-label={t("common.close")}
                  onClick={() => setNotices((list) => list.filter((x) => x !== n))}
                  className="rounded-md px-1.5 text-slate-400 hover:text-slate-700"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
