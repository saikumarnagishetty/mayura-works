import Link from "next/link";

export function Page({ title, back, actions, children }: { title: string; back?: [string, string]; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          {back && <Link href={back[0]} className="text-link mb-1 inline-block py-1 ">{back[1]}</Link>}
          <h1 className="display text-[clamp(1.9rem,3vw,2.5rem)]! leading-[1.1]!">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </header>
      {children}
    </>
  );
}

export function Panel({ title, action, children, className = "" }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-[1.15rem] font-[600]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-2 text-mute">{children}</p>;

const tones: Record<string, string> = {
  good: "bg-plume", wait: "bg-gold", bad: "bg-[#ff7d66]", info: "bg-azure", quiet: "bg-mute",
};
const toneOf: Record<string, keyof typeof tones> = {
  paid: "good", completed: "good", done: "good", resolved: "good", converted: "good", confirmed: "good",
  overdue: "bad", lost: "bad", cancelled: "bad", declined: "bad", high: "bad", spam: "quiet", void: "quiet", draft: "quiet", low: "quiet", upcoming: "quiet", todo: "quiet", on_hold: "quiet", read: "quiet", normal: "quiet",
  due: "wait", part_paid: "wait", review: "wait", new: "wait", open: "wait", negotiation: "wait",
};

/** The word carries the meaning; the dot only helps the eye find it. */
export const Status = ({ value, children }: { value: string; children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-2 whitespace-nowrap"><span aria-hidden className={`h-2.5 w-2.5 rounded-full ${tones[toneOf[value] ?? "info"]}`} />{children}</span>
);

export function Progress({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-3">
      <div role="progressbar" aria-label="Progress" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-ivory/14">
        <div className="h-full rounded-full bg-gold" style={{ width: `${value}%` }} />
      </div>
      <span className="tnum w-11 text-end">{value}%</span>
    </div>
  );
}

export function Table({ head, children, label }: { head: string[]; children: React.ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="dtable">
        <thead><tr>{head.map((h) => <th key={h} scope="col" className={h.startsWith(">") ? "text-end!" : ""}>{h.replace(">", "")}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Tabs({ items, current }: { items: (readonly [href: string, label: string])[]; current: string }) {
  return (
    <nav aria-label="Filter" className="mb-6 flex flex-wrap gap-1">
      {items.map(([href, l]) => (
        <Link key={href} href={href} aria-current={href === current ? "page" : undefined} className="rounded-full px-4 py-2 hover:bg-ivory/8 aria-[current]:bg-ivory/14 aria-[current]:font-[560]">{l}</Link>
      ))}
    </nav>
  );
}

/** Any failure to load is shown, never passed off as an empty list. */
export function LoadError({ error }: { error?: { message?: string } | null }) {
  return error ? <p role="alert" className="mb-6 rounded-lg border border-alert/50 px-4 py-3 text-alert">Some records did not load. Refresh the page. If it continues, check the database connection.</p> : null;
}
