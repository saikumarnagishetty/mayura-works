"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import type { Action, ActionState } from "@/lib/action";

const Ctx = createContext<{ state: ActionState; busy: boolean }>({ state: {}, busy: false });

type FormProps = {
  action: Action;
  /** Fixed values sent with the form, such as the id of the record. */
  hidden?: Record<string, string | null | undefined>;
  submit?: string;
  confirm?: string;
  /** Clear the fields after saving, for "add another" forms. */
  clear?: boolean;
  onDone?: () => void;
  className?: string;
  quiet?: boolean;
  danger?: boolean;
  children?: React.ReactNode;
};

/** Keeps what was typed when something goes wrong, and says what happened in one place. */
export function Form({ action, hidden, submit = "Save", confirm, clear, onDone, className = "space-y-4", quiet, danger, children }: FormProps) {
  const [state, run, busy] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  const last = useRef(0);
  useEffect(() => {
    if (!state.ok || !state.at || state.at === last.current) return;
    last.current = state.at;
    if (clear) form.current?.reset();
    if (!state.link) onDone?.();
  }, [state, clear, onDone]);
  return (
    <Ctx.Provider value={{ state, busy }}>
      <form
        ref={form} className={className} noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (confirm && !window.confirm(confirm)) return;
          const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          for (const [k, v] of Object.entries(hidden ?? {})) data.set(k, v ?? "");
          startTransition(() => run(data));
        }}
      >
        {children}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button className={`dbtn ${danger ? "dbtn-danger" : quiet ? "" : "dbtn-main"}`} disabled={busy}>{busy ? "Working…" : submit}</button>
          <p role="status" className={`text-[1rem] ${state.ok ? "text-plume" : "text-alert"}`}>{!busy && state.message}</p>
        </div>
        {state.link && <CopyLink link={state.link} />}
      </form>
    </Ctx.Provider>
  );
}

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <input readOnly value={link} aria-label="Private link" className="dfield min-w-0 flex-1" onFocus={(e) => e.target.select()} />
      <button type="button" className="dbtn" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>{copied ? "Copied" : "Copy link"}</button>
    </div>
  );
}

type Base = { name: string; label: string; hint?: string; className?: string; hideLabel?: boolean };

function Wrap({ name, label, hint, className = "", hideLabel, children }: Base & { children: (p: { id: string; name: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode }) {
  const id = useId();
  const error = useContext(Ctx).state.errors?.[name];
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block text-[1rem] font-[520]"}>{label}</label>
      {children({ id, name, "aria-invalid": error ? true : undefined, "aria-describedby": note ? `${id}-n` : undefined })}
      {note && <p id={`${id}-n`} className={`mt-1 text-[0.98rem] ${error ? "text-alert" : "text-mute"}`}>{note}</p>}
    </div>
  );
}

/** An error for something that is not a single field, such as a list of lines. */
export function FormError({ name }: { name: string }) {
  const error = useContext(Ctx).state.errors?.[name];
  return error ? <p role="alert" className="mt-2 text-alert">{error}</p> : null;
}

export function Field({ name, label, hint, className, hideLabel, ...input }: Base & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "className">) {
  return <Wrap {...{ name, label, hint, className, hideLabel }}>{(p) => <input {...input} {...p} className="dfield" />}</Wrap>;
}

export function Area({ name, label, hint, className, hideLabel, ...input }: Base & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "name" | "className">) {
  return <Wrap {...{ name, label, hint, className, hideLabel }}>{(p) => <textarea rows={4} {...input} {...p} className="dfield" />}</Wrap>;
}

export function Select({ name, label, hint, className, hideLabel, options, empty, ...input }: Base & { options: readonly (readonly [string, string])[]; empty?: string } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "name" | "className">) {
  return (
    <Wrap {...{ name, label, hint, className, hideLabel }}>
      {(p) => (
        <select {...input} {...p} className="dfield">
          {empty !== undefined && <option value="">{empty}</option>}
          {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      )}
    </Wrap>
  );
}

/** A select that saves as soon as it changes, for statuses in lists. */
export function QuickSelect({ action, hidden, name, label, value, options }: { action: Action; hidden: Record<string, string>; name: string; label: string; value: string; options: readonly (readonly [string, string])[] }) {
  const [state, run, busy] = useActionState(action, {});
  return (
    <>
      <select
        key={value} aria-label={label} defaultValue={value} disabled={busy} className="dfield w-auto! py-1! min-h-10!"
        onChange={(e) => {
          const data = new FormData();
          for (const [k, v] of Object.entries(hidden)) data.set(k, v);
          data.set(name, e.target.value);
          startTransition(() => run(data));
        }}
      >
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {state.ok === false && <span role="alert" className="ml-2 text-[0.92rem] text-alert">{state.message}</span>}
    </>
  );
}

/** Opens a form in a dialog and closes it once the form has saved. */
export function Modal({ open: label, title, main, children }: { open: string; title: string; main?: boolean; children: (close: () => void) => React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState(false);
  const close = () => setShown(false);
  useEffect(() => { if (shown) ref.current?.showModal(); else ref.current?.close(); }, [shown]);
  return (
    <>
      <button type="button" className={`dbtn ${main ? "dbtn-main" : ""}`} onClick={() => setShown(true)}>{label}</button>
      <dialog ref={ref} aria-label={title} onClose={close} className="demo m-auto max-h-[90dvh] w-[min(38rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-line bg-ink-3 p-6 text-ivory backdrop:bg-ink/75">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="display text-[1.6rem] leading-tight">{title}</h2>
          <button type="button" className="dbtn -mt-1" onClick={close}>Close</button>
        </div>
        {shown && children(close)}
      </dialog>
    </>
  );
}
