/**
 * Website motion and small interactions (no library, a few kilobytes):
 * header that slims down on scroll, mobile booking bar, reveal on scroll, counting numbers,
 * the photo slider in the hero and the doctors carousel.
 * The page works fully without this script; it only adds movement.
 */

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rtl = document.documentElement.dir === "rtl";

// ---------------------------------------------------------------- header + mobile booking bar

const header = document.querySelector<HTMLElement>("[data-header]");
const bookBar = document.querySelector<HTMLElement>("[data-book-bar]");
const hero = document.querySelector<HTMLElement>("[data-hero]");
const footer = document.querySelector("footer");

let ticking = false;
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    header?.classList.toggle("is-scrolled", window.scrollY > 24);
    if (bookBar) {
      const pastHero = hero ? hero.getBoundingClientRect().bottom < 0 : window.scrollY > 400;
      const nearFooter = footer ? footer.getBoundingClientRect().top < window.innerHeight : false;
      const show = pastHero && !nearFooter;
      bookBar.classList.toggle("is-shown", show);
      document.documentElement.classList.toggle("book-bar-shown", show);
    }
    ticking = false;
  });
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// ---------------------------------------------------------------- reveal on scroll + counters

function countUp(el: HTMLElement) {
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target) || reduceMotion) return;
  const format = new Intl.NumberFormat(document.documentElement.lang === "ar" ? "ar-SY-u-nu-latn" : "en-GB");
  const start = performance.now();
  const duration = 1400;
  const step = (now: number) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = format.format(Math.round(target * eased));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const seen = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement;
      el.classList.add("is-visible");
      el.querySelectorAll<HTMLElement>("[data-count]").forEach(countUp);
      seen.unobserve(el);
    }
  },
  { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
);
document.querySelectorAll("[data-reveal], [data-counters]").forEach((el) => seen.observe(el));

// ---------------------------------------------------------------- hero photo slider

document.querySelectorAll<HTMLElement>("[data-slider]").forEach((root) => {
  const slides = Array.from(root.querySelectorAll<HTMLElement>(".slide"));
  const dots = Array.from(root.querySelectorAll<HTMLButtonElement>(".slider-dot"));
  if (slides.length < 2) return;
  const ms = Number(root.dataset.interval ?? 6000);
  root.style.setProperty("--slide-ms", `${ms}ms`);
  let index = 0;
  let timer: number | undefined;

  const show = (i: number) => {
    index = (i + slides.length) % slides.length;
    slides.forEach((s, n) => {
      s.classList.toggle("is-active", n === index);
      s.setAttribute("aria-hidden", n === index ? "false" : "true");
      // Load the next photos only when they are about to be shown.
      if (n === index || n === (index + 1) % slides.length) {
        const img = s.querySelector("img");
        if (img?.dataset.src) {
          img.src = img.dataset.src;
          delete img.dataset.src;
        }
      }
    });
    dots.forEach((d, n) => {
      d.classList.toggle("is-active", n === index);
      d.setAttribute("aria-current", n === index ? "true" : "false");
    });
  };
  const play = () => {
    if (reduceMotion) return;
    window.clearInterval(timer);
    timer = window.setInterval(() => show(index + 1), ms);
  };
  const pause = () => window.clearInterval(timer);

  dots.forEach((d, n) =>
    d.addEventListener("click", () => {
      show(n);
      play();
    }),
  );

  // Swipe on phones (direction follows the reading direction).
  let x0: number | null = null;
  root.addEventListener("pointerdown", (e) => {
    x0 = e.clientX;
    pause();
  });
  root.addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    const dx = (e.clientX - x0) * (rtl ? -1 : 1);
    if (Math.abs(dx) > 40) show(index + (dx < 0 ? 1 : -1));
    x0 = null;
    play();
  });
  root.addEventListener("pointercancel", () => {
    x0 = null;
    play();
  });
  root.addEventListener("mouseenter", pause);
  root.addEventListener("mouseleave", play);
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : play()));

  show(0);
  play();
});

// ---------------------------------------------------------------- carousels (doctors)

document.querySelectorAll<HTMLElement>("[data-carousel]").forEach((root) => {
  const track = root.querySelector<HTMLElement>("[data-track]");
  if (!track) return;
  const step = () => (track.querySelector<HTMLElement>(":scope > *")?.offsetWidth ?? 280) + 20;
  const prev = root.querySelector<HTMLButtonElement>("[data-prev]");
  const next = root.querySelector<HTMLButtonElement>("[data-next]");
  // scrollLeft is negative in right-to-left pages, so "forward" flips with the direction.
  const dir = rtl ? -1 : 1;
  prev?.addEventListener("click", () => track.scrollBy({ left: -step() * dir, behavior: reduceMotion ? "auto" : "smooth" }));
  next?.addEventListener("click", () => track.scrollBy({ left: step() * dir, behavior: reduceMotion ? "auto" : "smooth" }));
  const update = () => {
    const max = track.scrollWidth - track.clientWidth;
    const pos = Math.abs(track.scrollLeft);
    if (prev) prev.disabled = pos < 4;
    if (next) next.disabled = pos > max - 4;
    root.classList.toggle("is-scrollable", max > 4);
  };
  track.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
});
