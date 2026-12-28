"use client";

import { useState } from "react";

export type CallStat = { day: string; hour: number; calls: number; spoke: number; details: number; seconds: number };
type Bar = { key: string; name: string; tick: string; details: number; rest: number };

const DETAILS = "#1f9e82", REST = "#4f7fe0";
const date = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d));
const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
const many = (n: number) => `${n} ${n === 1 ? "call" : "calls"}`;

/** Each bar is all calls; the green part is the callers who left their details. */
function Bars({ bars, label, first }: { bars: Bar[]; label: string; first: string }) {
  const [on, setOn] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(...bars.map((b) => b.details + b.rest));
  const top = max <= 2 ? 2 : max + (max % 2);
  const used = bars.filter((b) => b.details + b.rest);
  return (
    <div>
      {table ? (
        <table className="dtable max-w-lg"><thead><tr><th scope="col">{first}</th><th scope="col" className="text-end!">Calls</th><th scope="col" className="text-end!">Left details</th></tr></thead>
          <tbody>{used.map((b) => <tr key={b.key}><td>{b.name}</td><td className="tnum text-end">{b.details + b.rest}</td><td className="tnum text-end">{b.details}</td></tr>)}</tbody></table>
      ) : (
        <div className="relative h-56 ps-9" role="group" aria-label={label}>
          {[1, 0.5, 0].map((k) => (
            <div key={k} className="absolute inset-x-0 border-t border-line" style={{ bottom: `calc(1.75rem + (100% - 2.75rem) * ${k})` }}><span className="tnum absolute -top-3 left-0 bg-[var(--panel,#06191c)] pr-2 text-[0.95rem] text-mute">{top * k}</span></div>
          ))}
          <div className="relative flex h-full" onPointerLeave={() => setOn(null)}>
            {bars.map((b, i) => {
              const all = b.details + b.rest;
              return (
                <div
                  key={b.key} tabIndex={all ? 0 : undefined} role={all ? "img" : undefined} aria-label={all ? `${b.name}: ${many(all)}, ${b.details} left details` : undefined}
                  onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} className="relative flex h-full min-w-0 flex-1 flex-col justify-end"
                >
                  <span className={`grow-bar mx-auto flex w-full max-w-6 flex-col gap-[2px] px-[1px] transition-opacity ${on !== null && on !== i ? "opacity-45" : ""}`} style={{ height: `calc((100% - 2.75rem) * ${all / top})`, animationDelay: `${i * 18}ms` }}>
                    {b.rest > 0 && <span className="block rounded-t-[4px]" style={{ flex: b.rest, background: REST }} />}
                    {b.details > 0 && <span className={`block ${b.rest ? "" : "rounded-t-[4px]"}`} style={{ flex: b.details, background: DETAILS }} />}
                  </span>
                  <span className="h-7 pt-1 text-[0.95rem] whitespace-nowrap text-mute"><span className="absolute left-1/2 -translate-x-1/2">{b.tick}</span></span>
                  {on === i && (
                    <span className={`pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-ink-3 px-3 py-2 whitespace-nowrap shadow-xl shadow-black/50 ${i > bars.length / 2 ? "right-1/2" : "left-1/2"}`}>
                      <span className="block text-[1rem] text-mute">{b.name}</span><span className="tnum block font-[600]">{many(all)}</span><span className="tnum block text-[1rem] text-mute">{b.details} left details</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6">
        {!table && <ul className="flex flex-wrap gap-x-5 text-[1rem] text-mute">{([["Left details", DETAILS], ["Did not", REST]] as const).map(([l, c]) => <li key={l} className="flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-[3px]" style={{ background: c }} />{l}</li>)}</ul>}
        <button type="button" className="text-link min-h-11" onClick={() => setTable(!table)}>{table ? "Show as a chart" : "Show as a table"}</button>
      </div>
    </div>
  );
}

export function CallCharts({ stats, days }: { stats: CallStat[]; days: string[] }) {
  const sum = (rows: CallStat[], k: "calls" | "spoke" | "details" | "seconds") => rows.reduce((n, r) => n + r[k], 0);
  const calls = sum(stats, "calls"), spoke = sum(stats, "spoke"), details = sum(stats, "details");
  const bar = (key: string, name: string, tick: string, rows: CallStat[]): Bar => ({ key, name, tick, details: sum(rows, "details"), rest: sum(rows, "calls") - sum(rows, "details") });
  const average = spoke ? Math.round(sum(stats, "seconds") / spoke) : 0;
  const steps = [["Called", calls], ["Spoke to the agent", spoke], ["Left their details", details]] as const;
  return (
    <div className="mb-6 grid items-start gap-6 xl:grid-cols-2">
      <section className="panel xl:col-span-2">
        <h2 className="text-[1.15rem] font-[600]">Last {days.length} days</h2>
        <div className="mt-4 grid gap-8 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-14">
          <dl className="flex flex-wrap gap-x-10 gap-y-4">
            {[["Calls", calls], ["Average call", `${Math.floor(average / 60)}:${String(average % 60).padStart(2, "0")}`], ["Became leads", `${calls ? Math.round((details / calls) * 100) : 0}%`]].map(([l, v]) => (
              <div key={l}><dt className="text-mute">{l}</dt><dd className="mt-1 text-[2.1rem] leading-tight">{v}</dd></div>
            ))}
          </dl>
          <ul className="space-y-3">
            {steps.map(([l, n], i) => (
              <li key={l} className="grid grid-cols-[10rem_minmax(0,1fr)_2.5rem] items-center gap-3 max-sm:grid-cols-[minmax(0,1fr)_2.5rem]">
                <span className="max-sm:col-span-2">{l}</span>
                <span className="block h-3"><span className="grow-line block h-full rounded-e-[4px]" style={{ width: `${calls ? (n / calls) * 100 : 0}%`, background: DETAILS, animationDelay: `${i * 160}ms` }} /></span>
                <span className="tnum text-end">{n}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="panel"><h2 className="mb-4 text-[1.15rem] font-[600]">Calls each day</h2><Bars first="Day" label="Calls each day" bars={days.map((d, i) => bar(d, date(d), (days.length - 1 - i) % 7 === 0 && i > 0 ? date(d) : "", stats.filter((s) => s.day === d)))} /></section>
      <section className="panel"><h2 className="mb-4 text-[1.15rem] font-[600]">When people call</h2><Bars first="Hour" label="Calls by hour of the day" bars={Array.from({ length: 24 }, (_, h) => bar(String(h), `${hourName(h)} to ${hourName((h + 1) % 24)}`, h % 6 === 0 ? hourName(h) : "", stats.filter((s) => s.hour === h)))} /></section>
    </div>
  );
}
