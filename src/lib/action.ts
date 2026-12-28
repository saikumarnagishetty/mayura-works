import { z } from "zod";

/** What every dashboard form action returns. */
export type ActionState = { ok?: boolean; message?: string; errors?: Record<string, string>; link?: string; at?: number };
export type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

export const done = (message: string, extra: Partial<ActionState> = {}): ActionState => ({ ok: true, message, at: Date.now(), ...extra });

/** Turns a database error into something a person can act on. Rules written by us (P0001) are already plain. */
export function failed(error: { code?: string; message?: string } | null | undefined, fallback = "Not saved. Check your connection and try again."): ActionState {
  const known: Record<string, string> = {
    P0001: error?.message ?? fallback,
    "42501": "Your account does not have access to do that.",
    "23503": "Other records still use this, so it cannot be deleted. Remove those first.",
    "23505": "That already exists. Use a different value.",
    "23514": "One of the values is not allowed. Check the form and save again.",
  };
  if (error && !known[error.code ?? ""]) console.error("[action]", error.code, error.message);
  return { ok: false, message: known[error?.code ?? ""] ?? fallback, at: Date.now() };
}

/** Reads a form through a schema. Returns either the values or an error state for the form. */
export function read<S extends z.ZodType>(schema: S, form: FormData): { data: z.infer<S>; bad?: undefined } | { data?: undefined; bad: ActionState } {
  const raw: Record<string, unknown> = {};
  for (const [k, v] of form) if (typeof v === "string" && !k.startsWith("$")) raw[k] = v;
  const r = schema.safeParse(raw);
  if (r.success) return { data: r.data };
  const errors: Record<string, string> = {};
  for (const i of r.error.issues) errors[String(i.path[0] ?? "form")] ??= i.message;
  return { bad: { ok: false, message: "Check the marked fields.", errors, at: Date.now() } };
}

export const f = {
  text: (max: number, required?: string) => (required ? z.string().trim().min(1, required).max(max, `Keep this under ${max} characters.`) : z.string().trim().max(max, `Keep this under ${max} characters.`).default("")),
  id: z.uuid("Choose one from the list."),
  optionalId: z.uuid().or(z.literal("")).default("").transform((v) => v || null),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  optionalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).default("").transform((v) => v || null),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter an email address like name@example.com.")),
  optionalEmail: z.string().trim().toLowerCase().pipe(z.email("Enter an email address like name@example.com.").or(z.literal(""))).default(""),
  number: (min: number, max: number, msg: string) => z.string().transform((v) => Number(v.replace(/[,\s₹]/g, ""))).pipe(z.number(msg).min(min, msg).max(max, msg)),
  optionalMoney: z.string().default("").transform((v) => (v.trim() ? Number(v.replace(/[,\s₹]/g, "")) : null)).pipe(z.number("Enter an amount in rupees.").min(0, "Enter an amount in rupees.").max(9_999_999_999).nullable()),
  oneOf: (list: readonly (readonly [string, string])[]) => z.enum(list.map(([v]) => v) as [string, ...string[]], "Choose one from the list."),
  url: z.string().trim().default("").refine((v) => !v || /^https:\/\/[^\s]+\.[^\s]+$/.test(v), "Start the link with https://"),
};
