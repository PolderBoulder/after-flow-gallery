import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { PageHeader, Section, Stat } from "@/components/ui/primitives";
import { clampInt } from "@/lib/utils";

export const metadata = { title: "Analytics" };

/** Date n days before now (module-level so render stays pure for the React compiler lint). */
function daysAgo(n: number) {
  return new Date(Date.now() - n * 86400e3);
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireRole("admin");
  const days = clampInt((await searchParams).days, 1, 365, 30);
  const s = await getSettings();
  const db = await createUserClient();
  const since = daysAgo(days).toISOString();
  const [{ data: summary }, { data: daily }, { data: popular }, { data: devices }, { data: refs }] = await Promise.all([
    db.rpc("analytics_summary", { p_days: days }),
    db.rpc("analytics_daily", { p_days: days }),
    db.rpc("popular_events", { p_days: days, p_limit: 10 }),
    db.from("analytics_events").select("device").gte("created_at", since).limit(50000),
    db.from("analytics_events").select("referrer_host").gte("created_at", since).neq("referrer_host", "").limit(50000),
  ]);
  const sum = new Map((summary ?? []).map((r) => [r.kind, Number(r.total)]));
  const byDay = new Map<string, number>();
  for (const r of daily ?? []) if (r.kind !== "download" && r.kind !== "zip_download" && r.kind !== "share") byDay.set(r.day, (byDay.get(r.day) ?? 0) + Number(r.total));
  const dayList = Array.from({ length: Math.min(days, 90) }, (_, i) => {
    const d = daysAgo(Math.min(days, 90) - 1 - i).toISOString().slice(0, 10);
    return { day: d, total: byDay.get(d) ?? 0 };
  });
  const max = Math.max(1, ...dayList.map((d) => d.total));
  const count = <T extends string>(rows: Record<string, T>[] | null, key: string) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r[key] || "unknown", (m.get(r[key] || "unknown") ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Insights" title="Analytics" actions={
        <div className="flex gap-1 text-sm">{[7, 30, 90, 365].map((d) => (
          <Link key={d} href={`/admin/analytics?days=${d}`} className={`border px-3 py-1.5 ${d === days ? "border-accent text-accent" : "border-line text-muted"}`}>{d}d</Link>
        ))}</div>
      }>
        {s.privacy.analyticsEnabled ? "Cookieless counts — real visits only, nothing estimated." : "Analytics collection is switched off in Settings."}
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Page views" value={sum.get("page_view") ?? 0} />
        <Stat label="Gallery views" value={sum.get("event_view") ?? 0} />
        <Stat label="Photo views" value={sum.get("photo_view") ?? 0} />
        <Stat label="Downloads" value={sum.get("download") ?? 0} />
        <Stat label="ZIP downloads" value={sum.get("zip_download") ?? 0} />
        <Stat label="Shares" value={sum.get("share") ?? 0} />
      </div>
      <Section title="Views per day">
        <div className="flex h-40 items-end gap-[2px]" role="img" aria-label="Daily views chart">
          {dayList.map((d) => (
            <div key={d.day} className="group relative flex-1 bg-accent/70 hover:bg-accent" style={{ height: `${(d.total / max) * 100}%`, minHeight: d.total ? 2 : 0 }}>
              <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap bg-surface px-1.5 text-[10px] group-hover:block">{d.day}: {d.total}</span>
            </div>
          ))}
        </div>
        <table className="sr-only"><tbody>{dayList.map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.total}</td></tr>)}</tbody></table>
      </Section>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Popular events">
          <ul className="divide-y divide-line text-sm">{(popular ?? []).map((e) => (
            <li key={e.event_id} className="flex justify-between gap-2 py-2"><span className="truncate">{e.title}</span><span className="tabular-nums text-muted">{e.views}</span></li>
          ))}{!popular?.length && <li className="py-2 text-muted">No data yet.</li>}</ul>
        </Section>
        <Section title="Devices">
          <ul className="divide-y divide-line text-sm">{count(devices as Record<string, string>[], "device").map(([k, v]) => (
            <li key={k} className="flex justify-between py-2"><span>{k}</span><span className="tabular-nums text-muted">{v}</span></li>
          ))}{!devices?.length && <li className="py-2 text-muted">No data yet.</li>}</ul>
        </Section>
        <Section title="Referrers">
          <ul className="divide-y divide-line text-sm">{count(refs as Record<string, string>[], "referrer_host").map(([k, v]) => (
            <li key={k} className="flex justify-between py-2"><span className="truncate">{k}</span><span className="tabular-nums text-muted">{v}</span></li>
          ))}{!refs?.length && <li className="py-2 text-muted">No data yet.</li>}</ul>
        </Section>
      </div>
    </div>
  );
}
