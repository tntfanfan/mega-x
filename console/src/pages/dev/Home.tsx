import { resolveDeptDisplay, resolveDeptDesc } from "../../lib/depts";
/**
 * /dev/home — MyDepts gallery (For Builders). Lists the builder's departments
 * (draft / in-review / published) and links into the Studio. v0 mock-driven.
 */

import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { api, apiErrorMessage } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { DraftCard } from "../../lib/builderFixtures";
import { useToast } from "../../components/ui/Toast";
import { CardGridSkeleton } from "../../components/ui/Skeleton";

const STATE_COLOR: Record<string, string> = {
  draft: "text-spark-flare",
  ready: "text-spark-mint",
  in_review: "text-spark-blue",
  published: "text-spark-mint",
  publishing: "text-spark-blue",
  publish_failed: "text-fusion",
};

/** List items are DraftCards; published entries additionally carry version/_key. */
type DeptItem = DraftCard & { version?: string; _key?: string };

type OfficialCard = {
  id: string;
  name: string;
  emoji: string;
  short_desc?: string;
  edit?: { state: string; editor_user_id: string } | null;
};

export default function DevHome() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { me } = useAuth();
  const isAdmin = Boolean(me?.roles?.includes("admin"));
  const [items, setItems] = useState<DeptItem[]>([]);
  const [official, setOfficial] = useState<OfficialCard[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    api
      .get<{ items: DeptItem[] }>("/v1/dev/depts")
      .then((r) => { if (!cancelled) setItems(r.items); })
      .catch((e) => { if (!cancelled) toast.error(apiErrorMessage(e, t("dev.mydepts.load-error"))); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [toast, t]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    api
      .get<{ items: OfficialCard[] }>("/v1/dev/official")
      .then((r) => { if (!cancelled) setOfficial(r.items || []); })
      .catch(() => { /* non-admin 403 or flag off — hide the group */ });
    return () => { cancelled = true; };
  }, [isAdmin]);

  useEffect(() => load(), [load]);

  const onDelete = useCallback(async (e: React.MouseEvent, d: DeptItem) => {
    // Card is a <Link> — keep the click from navigating into the Studio.
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(t("dev.mydepts.delete-confirm", { name: d.name }))) return;
    try {
      const scope = d.version ? "published" : "draft";
      await api.delete(`/v1/dev/depts/${d.id}?scope=${scope}`);
      toast.info(t("dev.mydepts.deleted"));
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err, t("dev.mydepts.delete-error")));
    }
  }, [t, toast, load]);

  return (
    <section className="container py-10 space-y-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl text-heading">{t("dev.mydepts.title")}</h1>
          <p className="text-sm text-muted mt-1">{t("dev.mydepts.subtitle")}</p>
        </div>
        <Link to="/dev/depts/new/studio" className="rounded-md bg-primary text-bg px-4 py-1.5 text-sm font-medium hover:bg-accent transition shrink-0">
          {t("dev.mydepts.new")}
        </Link>
      </header>

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((d) => (
            <Link
              key={d._key ?? d.id}
              to={`/dev/depts/${d.id}/studio`}
              className="group rounded-md border border-border-solid bg-surface p-5 hover:border-primary transition-colors flex flex-col"
            >
              <div className="flex items-start justify-between">
                <span className="text-2xl">{d.emoji}</span>
                <div className="flex items-center gap-2">
                  <span className={`text-[11px] ${STATE_COLOR[d.state] ?? "text-muted"}`}>{t(`dev.dept.state.${d.state}`)}</span>
                  <button
                    type="button"
                    onClick={(e) => onDelete(e, d)}
                    title={t("dev.mydepts.delete")}
                    aria-label={t("dev.mydepts.delete")}
                    className="rounded px-1 text-sm leading-none text-muted opacity-0 group-hover:opacity-100 hover:text-fusion transition"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <h3 className="font-display text-lg text-heading mt-2 group-hover:text-primary">{d.name}</h3>
              <p className="text-[11px] text-muted mt-1 line-clamp-2">{d.mission}</p>
              <div className="mt-4 pt-3 border-t border-border-solid flex items-center justify-between text-[11px] text-muted">
                <span>{t("dev.mydepts.installs", { count: d.install_count })}</span>
                <span>{t("dev.mydepts.earnings", { amount: d.earnings_30d.toLocaleString() })}</span>
              </div>
              <span className="mt-2 text-xs text-primary group-hover:underline self-start">{t("dev.mydepts.open-studio")}</span>
            </Link>
          ))}
          <Link
            to="/dev/depts/new/studio"
            className="rounded-md border border-dashed border-border-solid bg-surface/40 p-5 flex flex-col items-center justify-center text-center hover:border-primary hover:bg-surface/80 transition-colors min-h-[160px]"
          >
            <div className="text-3xl text-primary opacity-70">＋</div>
            <h3 className="font-display text-base text-heading mt-2">{t("dev.mydepts.new")}</h3>
          </Link>
        </div>
      )}

      {isAdmin && official.length > 0 && (
        <section className="space-y-3 pt-6">
          <header>
            <h2 className="font-display text-xl text-heading">{t("dev.mydepts.official-title")}</h2>
            <p className="text-sm text-muted mt-1">{t("dev.mydepts.official-subtitle")}</p>
          </header>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {official.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={async () => {
                  try {
                    await api.post(`/v1/dev/official/${d.id}/edit?reuse=true`);
                    navigate(`/dev/official/${d.id}/studio`);
                  } catch (e) {
                    toast.error(apiErrorMessage(e, t("admin.templates.edit-failed")));
                  }
                }}
                className="text-start group rounded-md border border-border-solid bg-surface p-5 hover:border-primary transition-colors flex flex-col"
              >
                <div className="flex items-start justify-between">
                  <span className="text-2xl">{d.emoji}</span>
                  {d.edit && (
                    <span className="text-[11px] text-spark-flare">{t(`admin.templates.state.${d.edit.state}`, {defaultValue:d.edit.state})}</span>
                  )}
                </div>
                <h3 className="font-display text-lg text-heading mt-2 group-hover:text-primary">{resolveDeptDisplay(d.id, [d], t).name}</h3>
                <p className="text-[11px] text-muted mt-1 line-clamp-2">{resolveDeptDesc(d, t)}</p>
                <span className="mt-3 text-xs text-primary self-start">{t("dev.mydepts.official-edit")}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
