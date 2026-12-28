"use client";

/** Small pieces shared by the seven demos. */
export function Choice({ on, onClick, disabled, children }: { on?: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return <button type="button" className="choice" aria-pressed={on ?? undefined} disabled={disabled} onClick={onClick}>{children}</button>;
}

export function Pane({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-[10px] bg-ink-3 p-5 md:p-6 ${className}`}>
      <h3 className="font-[600]">{title}</h3>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export type Line = { who: "them" | "us"; text: string };

export function Chat({ lines, label }: { lines: Line[]; label: string }) {
  return (
    <ol className="space-y-3" aria-live="polite" aria-label={label}>
      {lines.map((l, i) => (
        <li
          key={i}
          ref={i === lines.length - 1 && i > 1 ? (el) => { el?.scrollIntoView({ block: "nearest" }); } : undefined}
          className={`w-fit max-w-[88%] px-4 py-2.5 leading-snug ${l.who === "us" ? "ml-auto rounded-[16px_16px_3px_16px] bg-(--hue) text-white" : "rounded-[16px_16px_16px_3px] bg-ivory/10"}`}
        >
          <span className="sr-only">{l.who === "us" ? "Assistant: " : "Customer: "}</span>{l.text}
        </li>
      ))}
    </ol>
  );
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
