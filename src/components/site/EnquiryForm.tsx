"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { submitEnquiry, type EnquiryState } from "@/app/actions/enquiry";
import { services } from "@/content/services";
import { budgetRanges } from "@/content/site";
import { attachmentLimits, checkEnquiry, readAttachments, readEnquiry, type EnquiryErrors } from "@/lib/enquiry";

type FieldName = keyof EnquiryErrors;

function Field({ name, label, hint, error, children }: { name: FieldName; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={`f-${name}`} className="field-label">
        {label}{hint && <span className="font-[400] text-mute"> ({hint})</span>}
      </label>
      {children}
      {error && <p id={`e-${name}`} className="field-error">{error}</p>}
    </div>
  );
}

export function EnquiryForm({ service }: { service?: string }) {
  const [state, dispatch, sending] = useActionState<EnquiryState, FormData>(submitEnquiry, { status: "idle" });
  const [local, setLocal] = useState<EnquiryErrors | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const opened = useRef(0); // when the visitor first touched the form
  const done = useRef<HTMLHeadingElement>(null);
  const errors = local ?? state.errors ?? {};

  const focusFirst = (e: EnquiryErrors) => {
    const first = Object.keys(e)[0];
    if (first) requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus());
  };

  useEffect(() => {
    if (state.status === "sent") done.current?.focus();
    if (state.status === "error" && state.errors) focusFirst(state.errors);
  }, [state]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const found = checkEnquiry(readEnquiry(data), readAttachments(data));
    if (Object.keys(found).length) {
      setLocal(found);
      focusFirst(found);
      return;
    }
    setLocal(null);
    data.set("opened_at", String(opened.current));
    startTransition(() => dispatch(data));
  };

  if (state.status === "sent")
    return (
      <div className="border-l-2 border-gold py-4 pl-8">
        <h3 ref={done} tabIndex={-1} className="display display-md outline-none">Your enquiry is with us.</h3>
        <p className="lede mt-4 max-w-[36ch]">One of the three founders will read it and reply by email. Your reference is <strong className="tnum font-[600] text-gold">{state.reference}</strong>.</p>
        {state.message && <p className="mt-4 text-alert">{state.message}</p>}
      </div>
    );

  const props = (name: FieldName) => ({
    id: `f-${name}`,
    name,
    className: "field",
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `e-${name}` : undefined,
  });
  const problem = local ? "Some details need another look." : state.status === "error" ? state.message : null;

  return (
    <form
      ref={form} action={dispatch} onSubmit={submit} noValidate className="grid gap-9"
      onFocus={() => { opened.current ||= Date.now(); }}
    >
      <div aria-hidden className="absolute -left-[200vw] h-px w-px overflow-hidden">
        <label>Leave this empty<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <div className="grid gap-9 sm:grid-cols-2">
        <Field name="full_name" label="Full name" error={errors.full_name}><input {...props("full_name")} type="text" autoComplete="name" maxLength={120} /></Field>
        <Field name="business_name" label="Business name" hint="optional" error={errors.business_name}><input {...props("business_name")} type="text" autoComplete="organization" maxLength={160} /></Field>
        <Field name="email" label="Email address" error={errors.email}><input {...props("email")} type="email" autoComplete="email" inputMode="email" maxLength={200} /></Field>
        <Field name="phone" label="Phone number" error={errors.phone}><input {...props("phone")} type="tel" autoComplete="tel" inputMode="tel" maxLength={30} /></Field>
      </div>

      <fieldset aria-describedby={errors.services ? "e-services" : undefined}>
        <legend className="field-label mb-3!">What do you need?</legend>
        <div className="flex flex-wrap gap-2.5">
          {services.map((s) => (
            <label key={s.slug} className="chip">
              <input type="checkbox" name="services" value={s.name} defaultChecked={s.slug === service} className="sr-only" />
              {s.name}
            </label>
          ))}
        </div>
        {errors.services && <p id="e-services" className="field-error">{errors.services}</p>}
      </fieldset>

      <div className="grid gap-9 sm:grid-cols-2">
        <Field name="budget_range" label="Budget range in rupees" error={errors.budget_range}>
          <select {...props("budget_range")} defaultValue="">
            <option value="" disabled>Choose a range</option>
            {budgetRanges.map((b) => <option key={b}>{b}</option>)}
          </select>
        </Field>
        <Field name="deadline" label="Preferred deadline" hint="optional" error={errors.deadline}>
          <input {...props("deadline")} type="date" onFocus={(e) => { e.currentTarget.min = new Date().toLocaleDateString("en-CA"); }} />
        </Field>
      </div>

      <Field name="description" label="About the project" error={errors.description}>
        <textarea {...props("description")} rows={4} maxLength={5000} placeholder="What are you planning, and what should change when it is done?" />
      </Field>

      <Field name="attachments" label="Attachments" hint="optional, up to 3 files, 4 MB in total" error={errors.attachments}>
        <input
          {...props("attachments")} type="file" multiple accept={attachmentLimits.accept}
          className="field file:mr-4 file:cursor-pointer file:rounded-full file:border file:border-solid file:border-ivory/40 file:bg-transparent file:px-4 file:py-1 file:text-ivory hover:file:border-gold"
          onChange={(e) => setFiles([...(e.target.files ?? [])].map((f) => f.name))}
        />
        {files.length > 1 && <p className="mt-2 text-mute">{files.join(", ")}</p>}
      </Field>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <button type="submit" className="btn btn-gold" disabled={sending}>{sending ? "Sending" : "Send enquiry"}</button>
        <p className="max-w-[34ch] text-[0.96rem] text-mute">We use these details only to reply to you. Read our <Link href="/privacy" className="text-link">privacy policy</Link>.</p>
      </div>
      <p role="alert" className="text-alert empty:hidden">{problem}</p>
    </form>
  );
}
