import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { GALLERY_MAX, HEX_COLOR, isLightColor } from "@mc/shared";
import { api } from "../../api";
import { useI18n } from "../../i18n";
import { resizeImage } from "../../image";
import { brandVars, useIsDark } from "../../theme";
import type { Center } from "../../types";
import { Alert, Button, Card, Grid2, Loading, PageHeader, TextField, Toggle, useErrorText, useFlash } from "../../ui";

const KEY = ["center", "settings"];

/** Branding (manager): colours, logo, dark-background logo, website cover and slogan. */
export function BrandingPage() {
  const { t } = useI18n();
  const settings = useQuery({ queryKey: KEY, queryFn: api.center.settings });
  if (settings.isPending) return <Loading />;
  if (!settings.data) return <Alert>{t("error.generic")}</Alert>;
  const center = settings.data.center;
  return (
    <>
      <PageHeader title={t("branding.title")} />
      <p className="-mt-3 mb-6 max-w-2xl text-sm text-slate-600">{t("branding.intro")}</p>
      <div className="space-y-6">
        <BrandForm key={center.id} center={center} />
        <Card title={t("branding.images")}>
          <div className="grid gap-6 lg:grid-cols-3">
            <ImageSlot kind="logo" label={t("branding.logo")} hint={t("branding.logoHint")} url={center.logoUrl} maxSize={512} />
            <ImageSlot kind="logo-dark" label={t("branding.logoDark")} hint={t("branding.logoDarkHint")} url={center.logoDarkUrl} maxSize={512} dark />
            <ImageSlot kind="cover" label={t("branding.cover")} hint={t("branding.coverHint")} url={center.coverUrl} maxSize={1600} wide />
          </div>
        </Card>
        <GalleryCard key={`g-${center.gallery.map((g) => g.url).join()}`} center={center} />
        <NumbersCard key={`n-${center.id}`} center={center} />
      </div>
    </>
  );
}

function BrandForm({ center }: { center: Center }) {
  const { t, pick } = useI18n();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const [flash, setFlash] = useFlash();
  const [primary, setPrimary] = useState(center.brandPrimary);
  const [secondary, setSecondary] = useState(center.brandSecondary);
  const [showName, setShowName] = useState(center.showNameWithLogo);
  const [taglineAr, setTaglineAr] = useState(center.taglineAr ?? "");
  const [taglineEn, setTaglineEn] = useState(center.taglineEn ?? "");

  const save = useMutation({
    mutationFn: (input: Parameters<typeof api.center.updateSettings>[0]) => api.center.updateSettings(input),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      setFlash(t("common.saved"));
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate({ brandPrimary: primary, brandSecondary: secondary, showNameWithLogo: showName, taglineAr, taglineEn });
  }
  const err = save.error ? errorText(save.error) : null;
  const name = pick(center.nameAr, center.nameEn);
  const tagline = pick(taglineAr, taglineEn);
  const dark = useIsDark();

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-2">
      <Card title={t("branding.colors")}>
        <div className="space-y-5">
          <ColorField label={t("branding.primary")} hint={t("branding.primaryHint")} value={primary} onChange={setPrimary} />
          {primary && isLightColor(primary) && <Alert tone="info">{t("branding.lightColor")}</Alert>}
          <ColorField label={t("branding.secondary")} hint={t("branding.secondaryHint")} value={secondary} onChange={setSecondary} />
          <Toggle checked={showName} onChange={setShowName} label={t("branding.showName")} />
          <Grid2>
            <TextField label={t("branding.taglineAr")} optional maxLength={120} value={taglineAr} onChange={(e) => setTaglineAr(e.target.value)} />
            <TextField
              label={t("branding.taglineEn")}
              optional
              maxLength={120}
              dir="ltr"
              value={taglineEn}
              onChange={(e) => setTaglineEn(e.target.value)}
            />
          </Grid2>
          <p className="-mt-3 text-xs text-slate-500">{t("branding.taglineHint")}</p>
          {err?.message && <Alert>{err.message}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" busy={save.isPending}>
              {t("common.save")}
            </Button>
            {flash && <span className="text-sm text-emerald-700">{flash}</span>}
          </div>
        </div>
      </Card>

      {/* Live preview: the same classes as the real screens, with the chosen colours. */}
      <Card title={t("branding.preview")}>
        <div style={brandVars(primary, secondary, dark)} className="overflow-hidden rounded-xl ring-1 ring-slate-200">
          <div className="flex items-center gap-2 border-b border-slate-200 bg-surface px-4 py-3">
            {center.logoUrl ? (
              <img src={center.logoUrl} alt="" className="h-8 w-auto max-w-40 object-contain" />
            ) : (
              <span className="size-8 rounded-lg bg-brand-600" />
            )}
            {(!center.logoUrl || showName) && <span className="truncate font-semibold">{name}</span>}
          </div>
          <div className="space-y-4 bg-gradient-to-b from-brand-50 to-surface p-4">
            <p className="text-xl font-extrabold text-accent-800">{tagline || t("branding.previewTitle")}</p>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white">{t("branding.previewButton")}</span>
              <span className="rounded-xl bg-surface px-4 py-2 text-sm font-semibold text-brand-700 ring-1 ring-brand-200">
                {t("branding.previewSecondary")}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-brand-50 px-2 py-0.5 font-medium text-brand-800 ring-1 ring-brand-200">{t("nav.home")}</span>
              <span className="font-semibold text-brand-700 underline">{t("branding.previewLink")}</span>
            </div>
          </div>
          <div className="bg-accent-900 px-4 py-3 text-sm text-accent-100">{t("branding.previewFooter", { name })}</div>
        </div>
      </Card>
    </form>
  );
}

function ColorField({ label, hint, value, onChange }: { label: string; hint: string; value: string | null; onChange: (v: string | null) => void }) {
  const { t } = useI18n();
  const [text, setText] = useState(value ?? "");
  const id = `color-${label.replace(/\W/g, "")}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={value ?? "#0d9488"}
          onChange={(e) => {
            onChange(e.target.value);
            setText(e.target.value);
          }}
          className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-surface p-1"
        />
        <input
          id={id}
          dir="ltr"
          value={text}
          placeholder={t("branding.default")}
          maxLength={7}
          onChange={(e) => {
            const v = e.target.value.trim();
            setText(v);
            if (HEX_COLOR.test(v)) onChange(v.toLowerCase());
            if (!v) onChange(null);
          }}
          aria-invalid={!!text && !HEX_COLOR.test(text)}
          className="w-28 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm aria-[invalid=true]:border-red-400"
        />
        {value && (
          <Button
            variant="ghost"
            onClick={() => {
              onChange(null);
              setText("");
            }}
          >
            {t("branding.useDefault")}
          </Button>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function ImageSlot({
  kind,
  label,
  hint,
  url,
  maxSize,
  dark,
  wide,
}: {
  kind: "logo" | "logo-dark" | "cover";
  label: string;
  hint: string;
  url: string | null;
  maxSize: number;
  dark?: boolean;
  wide?: boolean;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const input = useRef<HTMLInputElement>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const upload = useMutation({
    mutationFn: async (file: File) => api.center.uploadImage(kind, await resizeImage(file, maxSize)),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: () => api.center.removeImage(kind), onSuccess: refresh });
  const err = upload.error ?? remove.error;

  return (
    <div>
      <p className="mb-1 text-sm font-medium">{label}</p>
      <div
        className={`flex items-center justify-center overflow-hidden rounded-xl ring-1 ring-slate-200 ${wide ? "aspect-[16/7]" : "h-32"} ${
          dark ? "bg-slate-800" : "bg-[repeating-conic-gradient(var(--color-slate-100)_0_25%,var(--color-surface)_0_50%)] bg-[length:16px_16px]"
        }`}
      >
        {url ? (
          <img src={url} alt="" className={wide ? "size-full object-cover" : "max-h-24 max-w-[85%] object-contain"} />
        ) : (
          <span className={`text-sm ${dark ? "text-slate-400" : "text-slate-500"}`}>{t("branding.none")}</span>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload.mutate(file);
            e.target.value = "";
          }}
        />
        <Button variant="secondary" busy={upload.isPending} onClick={() => input.current?.click()}>
          {url ? t("branding.replace") : t("branding.upload")}
        </Button>
        {url && (
          <Button variant="danger" busy={remove.isPending} onClick={() => remove.mutate()}>
            {t("branding.remove")}
          </Button>
        )}
      </div>
      {err && <p className="mt-2 text-sm text-red-600">{errorText(err).message}</p>}
    </div>
  );
}

/** Website photo slider: add, caption, reorder and remove (saved together). */
function GalleryCard({ center }: { center: Center }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const [flash, setFlash] = useFlash();
  const [items, setItems] = useState(center.gallery);
  const input = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(items) !== JSON.stringify(center.gallery);

  const add = useMutation({
    mutationFn: async (files: File[]) => {
      let last: Center["gallery"] = items;
      for (const f of files) last = (await api.center.addGalleryPhoto(await resizeImage(f, 1600))).gallery;
      return last;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
  const save = useMutation({
    mutationFn: () => api.center.updateGallery(items),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: KEY });
      setFlash(t("common.saved"));
    },
  });
  const move = (i: number, d: number) =>
    setItems((list) => {
      const next = [...list];
      const [x] = next.splice(i, 1);
      next.splice(i + d, 0, x!);
      return next;
    });
  const edit = (i: number, patch: Partial<Center["gallery"][number]>) => setItems((list) => list.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const err = add.error ?? save.error;

  return (
    <Card title={t("branding.gallery")}>
      <p className="-mt-2 mb-4 max-w-2xl text-sm text-slate-600">{t("branding.galleryHint", { n: GALLERY_MAX })}</p>
      {items.length === 0 ? (
        <p className="mb-4 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">{t("branding.galleryEmpty")}</p>
      ) : (
        <ol className="mb-4 space-y-3">
          {items.map((g, i) => (
            <li key={g.url} className="flex flex-wrap items-start gap-3 rounded-xl p-2 ring-1 ring-slate-200">
              <img src={g.url} alt="" className="aspect-[4/3] w-32 shrink-0 rounded-lg object-cover" />
              <div className="grid min-w-48 flex-1 gap-2 sm:grid-cols-2">
                <TextField label={t("branding.captionAr")} optional maxLength={120} value={g.captionAr ?? ""} onChange={(e) => edit(i, { captionAr: e.target.value || null })} />
                <TextField
                  label={t("branding.captionEn")}
                  optional
                  dir="ltr"
                  maxLength={120}
                  value={g.captionEn ?? ""}
                  onChange={(e) => edit(i, { captionEn: e.target.value || null })}
                />
              </div>
              <div className="flex gap-1 self-center">
                <Button variant="secondary" aria-label={t("branding.moveUp")} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </Button>
                <Button variant="secondary" aria-label={t("branding.moveDown")} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </Button>
                <Button variant="danger" onClick={() => setItems((list) => list.filter((_, j) => j !== i))}>
                  {t("branding.remove")}
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <input
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).slice(0, GALLERY_MAX - center.gallery.length);
          if (files.length) add.mutate(files);
          e.target.value = "";
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" busy={add.isPending} disabled={dirty || center.gallery.length >= GALLERY_MAX} onClick={() => input.current?.click()}>
          + {t("branding.addPhotos")}
        </Button>
        <Button disabled={!dirty} busy={save.isPending} onClick={() => save.mutate()}>
          {t("common.save")}
        </Button>
        {dirty && <span className="text-sm text-amber-700">{t("branding.unsaved")}</span>}
        {flash && <span className="text-sm text-emerald-700">{flash}</span>}
      </div>
      {err && <p className="mt-2 text-sm text-red-600">{errorText(err).message}</p>}
    </Card>
  );
}

/** Optional figures shown on the website. Only real numbers. */
function NumbersCard({ center }: { center: Center }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const [flash, setFlash] = useFlash();
  const [years, setYears] = useState(center.statsYears?.toString() ?? "");
  const [patients, setPatients] = useState(center.statsPatients?.toString() ?? "");
  const save = useMutation({
    mutationFn: () => api.center.updateSettings({ statsYears: years ? Number(years) : null, statsPatients: patients ? Number(patients) : null }),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      setFlash(t("common.saved"));
    },
  });
  const err = save.error ? errorText(save.error) : null;
  return (
    <Card title={t("branding.numbers")}>
      <p className="-mt-2 mb-4 max-w-2xl text-sm text-slate-600">{t("branding.numbersHint")}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
        className="space-y-4"
      >
        <Grid2>
          <TextField label={t("branding.statsYears")} optional type="number" min={1} max={200} value={years} onChange={(e) => setYears(e.target.value)} error={err?.fields.statsYears} />
          <TextField
            label={t("branding.statsPatients")}
            optional
            type="number"
            min={1}
            value={patients}
            onChange={(e) => setPatients(e.target.value)}
            error={err?.fields.statsPatients}
          />
        </Grid2>
        {err?.message && <Alert>{err.message}</Alert>}
        <div className="flex items-center gap-3">
          <Button type="submit" busy={save.isPending}>
            {t("common.save")}
          </Button>
          {flash && <span className="text-sm text-emerald-700">{flash}</span>}
        </div>
      </form>
    </Card>
  );
}
