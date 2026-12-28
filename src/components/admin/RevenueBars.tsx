"use client";

import { useState } from "react";
import { inr } from "@/lib/format";

export type MonthRow = { month: string; received: number; payments: number };
const name = (m: string, long = false) => new Intl.DateTimeFormat("en-IN", { month: long ? "long" : "short", ...(long ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(m));
const short = (n: number) => (n >= 1e7 ? `₹${+(n / 1e7).toFixed(1)} Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)} L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}K` : `₹${n}`);

/** A round number at or above the tallest bar, so the grid lines read cleanly. */
function ceiling(max: number) {
  const p = 10 ** Math.floor(Math.log10(max || 1000));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((k) => k >= max) ?? max;
}

/** Money received per month. One series, so no legend; exact figures on hover, focus or in the table. */
export function RevenueBars({ rows }: { rows: MonthRow[] }) {
  const [on, setOn] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const top = ceiling(Math.max(...rows.map((r) => r.received)));
  const best = rows.reduce((b, r, i) => (r.received > rows[b].received ? i : b), 0);
  return (
    <div>
      {table ? (
        <table className="dtable max-w-lg"><thead><tr><th scope="col">Month</th><th scope="col" className="text-end!">Received</th><th scope="col" className="text-end!">Payments</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.month}><td>{name(r.month, true)}</td><td className="tnum text-end">{inr(r.received)}</td><td className="tnum text-end">{r.payments}</td></tr>)}</tbody></table>
      ) : (
        <div className="relative h-64 ps-14" role="group" aria-label="Money received by month">
          {[1, 0.5, 0].map((k) => (
            <div key={k} className="absolute inset-x-0 border-t border-line" style={{ bottom: `calc(1.75rem + (100% - 3.75rem) * ${k})` }}><span className="tnum absolute -top-3 left-0 bg-[var(--panel,#06191c)] pr-2 text-[0.95rem] text-mute">{short(top * k)}</span></div>
          ))}
          <div className="relative flex h-full" onPointerLeave={() => setOn(null)}>
            {rows.map((r, i) => (
              <button
                key={r.month} type="button" aria-label={`${name(r.month, true)}: ${inr(r.received)} from ${r.payments} ${r.payments === 1 ? "payment" : "payments"}`}
                onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}
                className="group relative flex h-full min-w-0 flex-1 cursor-default flex-col justify-end"
              >
                <span className="relative mx-auto block w-full max-w-6 px-[1px]" style={{ height: `calc((100% - 3.75rem) * ${r.received / top})` }}>
                  <span className={`block h-full w-full rounded-t-[4px] transition-opacity ${on !== null && on !== i ? "opacity-45" : ""}`} style={{ background: "#1f9e82" }} />
                  {i === best && r.received > 0 && on === null && <span className="tnum absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap">{short(r.received)}</span>}
                </span>
                <span className="h-7 pt-1 text-center text-[0.95rem] text-mute max-sm:text-[0.8rem]">{name(r.month)}</span>
                {on === i && (
                  <span className={`pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-ink-3 px-3 py-2 text-start whitespace-nowrap shadow-xl shadow-black/50 ${i > rows.length / 2 ? "right-1/2" : "left-1/2"}`}>
                    <span className="block text-[1rem] text-mute">{name(r.month, true)}</span><span className="tnum block font-[600]">{inr(r.received)}</span>
                    <span className="block text-[1rem] text-mute">{r.payments} {r.payments === 1 ? "payment" : "payments"}</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="button" className="text-link mt-4 min-h-11" onClick={() => setTable(!table)}>{table ? "Show as a chart" : "Show as a table"}</button>
    </div>
  );
}
