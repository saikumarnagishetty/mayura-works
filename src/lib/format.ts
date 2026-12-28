const zone = "Asia/Kolkata";
const rupees = (digits: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = rupees(0), withPaise = rupees(2);

/** ₹1,25,000 with Indian grouping; paise only when there are any. */
export const inr = (n: number | string | null | undefined) => { const v = Math.round(Number(n ?? 0) * 100) / 100; return (Number.isInteger(v) ? whole : withPaise).format(v); };
export const day = (d: string | null | undefined) => (d ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: d.length > 10 ? zone : "UTC" }).format(new Date(d)) : "");
export const when = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date(d));
/** Today in India as YYYY-MM-DD, whatever time zone the server runs in. */
export const today = (plus = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(Date.now() + plus * 864e5));
export const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** Value for <input type="datetime-local"> in Indian time. */
export const talkTime = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec`);
export const localInput = (d: string) => new Date(new Date(d).getTime() + 330 * 60000).toISOString().slice(0, 16);
/** A first name, or the full name when two people share the first one. */
export function shortName(people: readonly (readonly [string, string])[], id: string | null) {
  const full = people.find(([v]) => v === id)?.[1] ?? "", first = full.split(" ")[0];
  return people.filter(([, n]) => n.split(" ")[0] === first).length > 1 ? full : first;
}
/** One hour ago, so a meeting stays in "coming up" while it is happening. */
export const hourAgo = () => new Date(Date.now() - 36e5).toISOString();
export const isLate = (d: string | null | undefined) => Boolean(d && d < today());
