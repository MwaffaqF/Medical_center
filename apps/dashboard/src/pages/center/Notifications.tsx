import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api } from "../../api";
import { NOTIFICATIONS, notificationLink, useNotifications, useNotificationText } from "../../alerts";
import { useI18n } from "../../i18n";
import { StatusBadge } from "../../reception";
import type { NotificationItem } from "../../types";
import { Alert, Badge, Empty, Loading, PageHeader } from "../../ui";

type Filter = "all" | "booking" | "request";

/** All notifications from the last 30 days: online bookings and booking requests. */
export function NotificationsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const text = useNotificationText();
  const notifications = useNotifications();
  const [filter, setFilter] = useState<Filter>("all");
  const seen = useMutation({ mutationFn: api.reception.markNotificationsSeen, onSuccess: () => qc.invalidateQueries({ queryKey: NOTIFICATIONS }) });
  const unread = notifications.data?.unread ?? 0;

  // Opening this page counts as reading them (after the list has been shown once with its unread marks).
  useEffect(() => {
    if (!unread) return;
    const timer = window.setTimeout(() => seen.mutate(), 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread]);

  const items = (notifications.data?.items ?? []).filter((n) => filter === "all" || n.kind === filter);

  return (
    <>
      <PageHeader title={t("notif.title")} />
      <p className="-mt-3 mb-5 text-sm text-slate-600">{t("notif.intro")}</p>
      <div role="tablist" className="mb-4 flex gap-1 border-b border-slate-200">
        {(["all", "booking", "request"] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${filter === f ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}
          >
            {t(`notif.filter.${f}`)}
          </button>
        ))}
      </div>
      {notifications.isPending ? (
        <Loading />
      ) : notifications.error ? (
        <Alert>{t("error.generic")}</Alert>
      ) : items.length === 0 ? (
        <Empty>{t("notif.empty")}</Empty>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-surface ring-1 ring-slate-200">
          {items.map((n: NotificationItem) => (
            <li key={`${n.kind}:${n.id}`}>
              <Link to={notificationLink(n)} className="flex flex-wrap items-start gap-3 px-4 py-3 hover:bg-slate-50">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.unread ? "bg-red-500" : "bg-slate-200"}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{text.title(n)}</span>
                    {n.kind === "booking" ? (
                      <StatusBadge status={n.status as never} />
                    ) : (
                      <Badge>{t(`requestStatus.${n.status}` as never)}</Badge>
                    )}
                  </span>
                  <span className="mt-0.5 block text-sm text-slate-600">{text.detail(n)}</span>
                </span>
                <span className="text-end text-xs text-slate-400">
                  <span dir="ltr" className="block font-mono">
                    {n.referenceCode}
                  </span>
                  {text.ago(n.at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
