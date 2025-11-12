"use client";
import React, { useMemo, useState } from "react";
import SpendCACChart from "./components/Charts/SpendCACChart";

type Source =
  | "LinkedIn"
  | "Facebook"
  | "Instagram"
  | "Google Search"
  | "YouTube";

type Subsource = "Paid" | "Organic" | "Paid-Brand" | "Paid-NonBrand";

type LeadDaily = {
  date: string;           // YYYY-MM-DD
  source: Source;
  subsource: Subsource;
  impressions: number;
  clicks: number;
  leads: number;
  spend: number;
  conversions: number;
};

type RowAgg = {
  source: Source;
  subsource: Subsource;
  impressions: number;
  clicks: number;
  leads: number;
  spend: number;
  conversions: number;
  cpl: number;        // spend / leads
  convRate: number;   // conversions / leads
  cac: number;        // spend / conversions
  trend: "up" | "down" | "flat";
};

const SOURCES: Array<[Source, Subsource[]]> = [
  ["LinkedIn", ["Paid", "Organic"]],
  ["Facebook", ["Paid"]],
  ["Instagram", ["Paid"]],
  ["Google Search", ["Paid-Brand", "Paid-NonBrand"]],
  ["YouTube", ["Paid"]],
];

// Add a baseline CTR per channel to synthesize clicks realistically
const PRIORS: Record<string, { leads: number; cpl: number; conv: number; impressions: number; ctr: number }> = {
  "LinkedIn:Paid": { leads: 180, cpl: 3.8, conv: 0.024, impressions: 6000, ctr: 0.009 },
  "LinkedIn:Organic": { leads: 320, cpl: 0, conv: 0.018, impressions: 8000, ctr: 0.006 },
  "Facebook:Paid": { leads: 400, cpl: 2.2, conv: 0.012, impressions: 12000, ctr: 0.012 },
  "Instagram:Paid": { leads: 340, cpl: 1.9, conv: 0.020, impressions: 10000, ctr: 0.010 },
  "Google Search:Paid-Brand": { leads: 22.0, cpl: 25, conv: 0.045, impressions: 5000, ctr: 0.040 },
  "Google Search:Paid-NonBrand": { leads: 28.0, cpl: 48, conv: 0.030, impressions: 7000, ctr: 0.030 },
  "YouTube:Paid": { leads: 160, cpl: 3.0, conv: 0.015, impressions: 9000, ctr: 0.005 },
};

function randn(mu: number, sigma: number) {
  const u = 1 - Math.random();
  const v = 1 - Math.random();
  return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function isoToday() { return new Date().toISOString().slice(0, 10); }
function isoNDaysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - (n - 1)); return d.toISOString().slice(0,10); }

function generateFakeData(days = 90): LeadDaily[] {
  const today = new Date();
  const data: LeadDaily[] = [];
  for (let d = days - 1; d >= 0; d--) {
    const date = new Date(today);
    date.setDate(today.getDate() - d);
    const ds = date.toISOString().slice(0, 10);
    for (const [source, subs] of SOURCES) {
      for (const subsource of subs) {
        const prior = PRIORS[`${source}:${subsource}`];
        const impressions = Math.max(0, Math.round(randn(prior.impressions, prior.impressions * 0.2)));
        const clicks = Math.max(0, Math.round(randn(impressions * prior.ctr, impressions * prior.ctr * 0.25)));
        const leads = Math.max(0, Math.round(randn(prior.leads, Math.max(1, prior.leads * 0.25))));
        const spendRaw = prior.cpl ? prior.cpl * leads : 0;
        const spend = Math.round(spendRaw * (0.9 + Math.random() * 0.2));
        const conversions = Math.max(0, Math.round(leads * (prior.conv * (0.8 + Math.random() * 0.4))));
        data.push({ date: ds, source, subsource, impressions, clicks, leads, spend, conversions });
      }
    }
  }
  return data;
}

function aggregate(windowed: LeadDaily[]): RowAgg[] {
  const key = (r: LeadDaily) => `${r.source}||${r.subsource}`;
  const map = new Map<string, RowAgg>();
  windowed.forEach((r) => {
    const k = key(r);
    const g = map.get(k) ?? {
      source: r.source,
      subsource: r.subsource,
      impressions: 0,
      clicks: 0,
      leads: 0,
      spend: 0,
      conversions: 0,
      cpl: 0,
      convRate: 0,
      cac: 0,
      trend: "flat" as const,
    };
    g.impressions += r.impressions;
    g.clicks += r.clicks;
    g.leads += r.leads;
    g.spend += r.spend;
    g.conversions += r.conversions;
    map.set(k, g);
  });

  return [...map.values()].map((g) => {
    const cpl = g.leads ? g.spend / g.leads : 0;
    const convRate = g.leads ? g.conversions / g.leads : 0;
    const cac = g.conversions ? g.spend / g.conversions : 0;
    return { ...g, cpl, convRate, cac };
  });
}

function formatUSD(n: number) {
  return n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}
function pct(n: number) { return (n * 100).toFixed(1) + "%"; }

function toCSV(rows: RowAgg[]) {
  const header = ["Source", "Subsource", "Impressions", "Clicks", "Leads", "Spend", "CPL", "Conv Rate", "CAC"];
  const lines = rows.map((r) => [
    r.source,
    r.subsource,
    r.impressions,
    r.clicks,
    r.leads,
    r.spend.toFixed(2),
    r.cpl.toFixed(2),
    (r.convRate * 100).toFixed(2) + "%",
    r.cac.toFixed(2),
  ].join(","));
  return [header.join(","), ...lines].join("\n");
}

function downloadFile(name: string, content: string, mime = "text/csv") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function periodBounds(startISO: string, endISO: string) {
  const days = Math.round((new Date(endISO).getTime() - new Date(startISO).getTime()) / 86400000) + 1;
  const prevEnd = new Date(startISO);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (days - 1));
  return {
    prevStart: prevStart.toISOString().slice(0,10),
    prevEnd: prevEnd.toISOString().slice(0,10),
    days,
  };
}

type ForecastRow = {
  source: Source;
  subsource: Subsource;
  currentLeads: number;
  currentConversions: number;
  currentCAC: number;
  forecastLeads: number;
  forecastConversions: number;
  forecastCAC: number;
  deltaCAC: number; // forecast - current
};

function aggregateWindow(all: LeadDaily[], startISO: string, endISO: string) {
  const windowed = all.filter((r) => r.date >= startISO && r.date <= endISO);
  return aggregate(windowed);
}

function buildForecast(all: LeadDaily[], startISO: string, endISO: string, dampen = 0.5): ForecastRow[] {
  const { prevStart, prevEnd } = periodBounds(startISO, endISO);
  const cur = aggregateWindow(all, startISO, endISO);
  const prev = aggregateWindow(all, prevStart, prevEnd);
  const prevMap = new Map<string, RowAgg>(
    prev.map((r) => [`${r.source}||${r.subsource}`, r])
  );

  return cur.map((r) => {
    const key = `${r.source}||${r.subsource}`;
    const p = prevMap.get(key);
    // growth factors (guard zeros)
    const gLeads = p && p.leads > 0 ? (r.leads - p.leads) / p.leads : 0;
    const gConv = p && p.conversions > 0 ? (r.conversions - p.conversions) / p.conversions : 0;
    const fLeads = Math.max(0, Math.round(r.leads * (1 + dampen * gLeads)));
    const fConv = Math.max(0, Math.round(r.conversions * (1 + dampen * gConv)));
    const curCAC = r.conversions ? r.spend / r.conversions : 0;
    const fCAC = fConv ? r.spend / fConv : 0; // keep spend constant for v1
    return {
      source: r.source,
      subsource: r.subsource,
      currentLeads: r.leads,
      currentConversions: r.conversions,
      currentCAC: curCAC,
      forecastLeads: fLeads,
      forecastConversions: fConv,
      forecastCAC: fCAC,
      deltaCAC: fCAC - curCAC,
    };
  });
}


export default function Page() {
  // full dataset (90 days so presets like 90d work)
  const [all, setAll] = useState<LeadDaily[]>(() => generateFakeData(90));
  const [sortBy, setSortBy] = useState<keyof RowAgg>("cac");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [days, setDays] = useState<number>(14); // presets window

  const end = isoToday();
  const start = isoNDaysAgo(days);

  // filter to selected window then aggregate
  const rows = useMemo(() => {
    const windowed = all.filter((r) => r.date >= start && r.date <= end);
    const aggregated = aggregate(windowed);
    return [...aggregated].sort((a, b) => {
      const av = a[sortBy] as any;
      const bv = b[sortBy] as any;
      if (av < bv) return dir === "asc" ? -1 : 1;
      if (av > bv) return dir === "asc" ? 1 : -1;
      return 0;
    });
  }, [all, start, end, sortBy, dir]);

  const totals = useMemo(() => {
    const t = rows.reduce(
      (a, r) => {
        a.impressions += r.impressions;
        a.clicks += r.clicks;
        a.leads += r.leads;
        a.spend += r.spend;
        a.conversions += r.conversions;
        return a;
      },
      { impressions: 0, clicks: 0, leads: 0, spend: 0, conversions: 0 }
    );
    const cpl = t.leads ? t.spend / t.leads : 0;
    const convRate = t.leads ? t.conversions / t.leads : 0;
    const cac = t.conversions ? t.spend / t.conversions : 0;
    return { ...t, cpl, convRate, cac };
  }, [rows]);

  function toggleSort(col: keyof RowAgg) {
    if (sortBy === col) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setDir(col === "source" || col === "subsource" ? "asc" : "desc");
    }
  }

  const presets = [
    { label: "Last 7 days", days: 7 },
    { label: "Last 14 days", days: 14 },
    { label: "Last 28 days", days: 28 },
    { label: "Last 90 days", days: 90 },
  ];

  // ---- Meaningful Changes state ----
  type Insight = { dateRange: string; hypothesis: string; result: string; insight: string };
  const [insights, setInsights] = useState<Insight[]>([
    {
      dateRange: "Sept 1 – Oct 31",
      hypothesis: "No organic social media test (no incremental growth)",
      result: "Organic social drove meaningful impressions that were later captured by paid channels.",
      insight: "Organic reach fuels remarketing efficiency; keep organic active alongside paid.",
    },
  ]);
  const [form, setForm] = useState<Insight>({ dateRange: "", hypothesis: "", result: "", insight: "" });

  function addInsight() {
    if (!form.dateRange && !form.hypothesis && !form.result && !form.insight) return;
    setInsights((prev) => [{ ...form }, ...prev]);
    setForm({ dateRange: "", hypothesis: "", result: "", insight: "" });
  }

  // Find LinkedIn Paid row (current window aggregation)
  const liPaid = rows.find(r => r.source === "LinkedIn" && r.subsource === "Paid");

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <header className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Lead CAC Comparison</h1>
            <p className="text-sm text-gray-600">Fake data demo: CAC = CPL / Conversion Rate. Presets filter the date window.</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setAll(generateFakeData(90))}
              className="px-3 py-2 rounded-lg border bg-white shadow-sm hover:shadow"
            >
              Reseed Data
            </button>
            <button
              onClick={() => downloadFile(`lead-cac-${start}_to_${end}.csv`, toCSV(rows))}
              className="px-3 py-2 rounded-lg border bg-white shadow-sm hover:shadow"
            >
              Download CSV
            </button>
          </div>
        </header>

        {/* Preset date range buttons */}
        <section className="mb-4 flex flex-wrap items-center gap-2">
          {presets.map((p) => (
            <button
              key={p.days}
              onClick={() => setDays(p.days)}
              className={`px-3 py-2 rounded-full border ${days === p.days ? "bg-black text-white" : "bg-white hover:bg-gray-100"}`}
            >
              {p.label}
            </button>
          ))}
          <span className="text-sm text-gray-700 ml-2">Window: {start} → {end}</span>
        </section>

        <div className="overflow-auto rounded-xl border bg-white shadow">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-100 text-left">
                {(
                  [
                    ["source", "Source"],
                    ["subsource", "Subsource"],
                    ["impressions", "Impressions"],
                    ["clicks", "Clicks"],
                    ["leads", "Leads"],
                    ["spend", "Spend"],
                    ["cpl", "CPL"],
                    ["convRate", "Conv Rate"],
                    ["cac", "CAC"],
                  ] as Array<[keyof RowAgg, string]>
                ).map(([key, label]) => (
                  <th
                    key={key}
                    className="px-3 py-2 font-semibold cursor-pointer select-none"
                    onClick={() => toggleSort(key)}
                  >
                    <div className="flex items-center gap-1">
                      <span>{label}</span>
                      {sortBy === key && (
                        <span className="text-xs text-gray-500">{dir === "asc" ? "▲" : "▼"}</span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={i % 2 ? "bg-white" : "bg-gray-50/60"}>
                  <td className="px-3 py-2 whitespace-nowrap">{r.source}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{r.subsource}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.impressions.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.clicks.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.leads.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatUSD(r.spend)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatUSD(r.cpl)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{pct(r.convRate)}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold">{formatUSD(r.cac)}</td>
                </tr>
              ))}
              <tr className="bg-gray-200 font-semibold">
                <td className="px-3 py-2" colSpan={2}>Total</td>
                <td className="px-3 py-2 text-right tabular-nums">{totals.impressions.toLocaleString()}</td>
                <td className="px-3 py-2 text-right tabular-nums">{totals.clicks.toLocaleString()}</td>
                <td className="px-3 py-2 text-right tabular-nums">{totals.leads.toLocaleString()}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatUSD(totals.spend)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatUSD(totals.cpl)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{pct(totals.convRate)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatUSD(totals.cac)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Meaningful Changes */}
        <section className="mt-10">
          <h2 className="text-xl font-bold mb-3">Meaningful Changes</h2>

          {/* Add Insight form */}
          <div className="mb-4 grid gap-2 sm:grid-cols-2">
            <input
              className="px-3 py-2 rounded-lg border bg-white"
              placeholder="Date range (e.g., Sept 1 – Oct 31)"
              value={form.dateRange}
              onChange={(e) => setForm({ ...form, dateRange: e.target.value })}
            />
            <input
              className="px-3 py-2 rounded-lg border bg-white"
              placeholder="Hypothesis"
              value={form.hypothesis}
              onChange={(e) => setForm({ ...form, hypothesis: e.target.value })}
            />
            <input
              className="px-3 py-2 rounded-lg border bg-white"
              placeholder="Result"
              value={form.result}
              onChange={(e) => setForm({ ...form, result: e.target.value })}
            />
            <input
              className="px-3 py-2 rounded-lg border bg-white"
              placeholder="Insight"
              value={form.insight}
              onChange={(e) => setForm({ ...form, insight: e.target.value })}
            />
            <div>
              <button
                onClick={addInsight}
                className="mt-2 px-3 py-2 rounded-lg border bg-white shadow-sm hover:shadow"
              >
                Add Insight
              </button>
            </div>
          </div>

          {/* Insight cards */}
          {insights.map((i, idx) => (
            <div key={idx} className="border rounded-xl bg-white p-4 mb-3 shadow-sm">
              <p className="text-sm text-gray-600 mb-1">{i.dateRange}</p>
              <p><strong>Hypothesis:</strong> {i.hypothesis}</p>
              <p><strong>Result:</strong> {i.result}</p>
              <p><strong>Insight:</strong> {i.insight}</p>
            </div>
          ))}
        </section>

        <section className="mt-10">
          {/* Render chart with that baseline (fallback to 200 if missing) */}
          <SpendCACChart baselineCAC={liPaid?.cac ?? 200} />
        </section>
      </div>
    </div>
  );
}
