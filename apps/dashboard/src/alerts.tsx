import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { api } from "./api";
import { useI18n } from "./i18n";
import { RECEPTION, useWhen } from "./reception";

/**
 * New-booking alerts for reception (online bookings and booking requests):
 * a soft chime, a notice with a link, and the waiting count in the browser tab title.
 * Checks every 30 seconds, also while the tab is in the background.
 */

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
export function useSoundOn() {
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

type Notice = { id: string; kind: "booking" | "request"; text: string; to: string };

export function NewBookingAlerts() {
  const { t, pick } = useI18n();
  const when = useWhen();
  const sound = useSoundOn();
  const today = useQuery({
    queryKey: [RECEPTION, "today"],
    queryFn: api.reception.today,
    refetchInterval: 30_000,
    refetchIntervalInBackground: true,
  });
  const known = useRef<{ ids: Set<string>; requests: number } | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);

  useEffect(() => {
    const data = today.data;
    if (!data) return;
    const ids = new Set(data.pending.map((a) => a.id));
    const prev = known.current;
    known.current = { ids, requests: data.newRequests };
    if (!prev) return; // first load: nothing is "new"
    const fresh: Notice[] = data.pending
      .filter((a) => !prev.ids.has(a.id))
      .map((a) => ({
        id: a.id,
        kind: "booking",
        text: `${a.patient.fullName} · ${pick(a.doctor.nameAr, a.doctor.nameEn)} · ${when.dayTime(a.startAt)}`,
        to: `/appointments/${a.id}`,
      }));
    if (data.newRequests > prev.requests) {
      fresh.push({ id: `req-${Date.now()}`, kind: "request", text: t("alert.requestsWaiting", { n: data.newRequests }), to: "/requests" });
    }
    if (!fresh.length) return;
    if (sound) chime();
    setNotices((list) => [...fresh, ...list].slice(0, 4));
  }, [today.data, sound, pick, when, t]);

  // Waiting count in the tab title, so it shows while staff work in another tab.
  const waiting = (today.data?.pending.length ?? 0) + (today.data?.newRequests ?? 0);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s/, "");
    document.title = waiting > 0 ? `(${waiting}) ${base}` : base;
  }, [waiting]);

  // Notices close by themselves after a while.
  useEffect(() => {
    if (!notices.length) return;
    const timer = window.setTimeout(() => setNotices((list) => list.slice(0, -1)), 20_000);
    return () => window.clearTimeout(timer);
  }, [notices]);

  if (!notices.length) return null;
  return (
    <div className="fixed bottom-4 end-4 z-40 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
      {notices.map((n) => (
        <div key={n.id} className="rounded-2xl bg-surface p-4 shadow-lg ring-1 ring-slate-200">
          <div className="flex items-start gap-3">
            <span className="mt-1 size-2.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t(n.kind === "booking" ? "alert.newBooking" : "alert.newRequest")}</p>
              <p className="mt-0.5 truncate text-sm text-slate-600">{n.text}</p>
              <Link
                to={n.to}
                onClick={() => setNotices((list) => list.filter((x) => x.id !== n.id))}
                className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline"
              >
                {t("alert.open")}
              </Link>
            </div>
            <button
              type="button"
              aria-label={t("common.close")}
              onClick={() => setNotices((list) => list.filter((x) => x.id !== n.id))}
              className="rounded-md px-1.5 text-slate-400 hover:text-slate-700"
            >
              ×
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Header button: sound alerts on / off (per device). */
export function SoundSwitch() {
  const { t } = useI18n();
  const on = useSoundOn();
  const label = t(on ? "alert.soundOn" : "alert.soundOff");
  return (
    <button
      type="button"
      onClick={() => {
        unlockAudio();
        setSound(!on);
        if (!on) setTimeout(chime, 50);
      }}
      title={label}
      aria-label={label}
      aria-pressed={on}
      className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        {!on && <path d="M3 3l18 18" />}
      </svg>
    </button>
  );
}
