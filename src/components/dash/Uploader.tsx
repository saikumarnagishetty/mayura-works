"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import type { ActionState } from "@/lib/action";

type Saved = { project_id: string; kind: string; path: string; name: string; size_bytes: number; mime: string };
const LIMIT = 50 * 1024 * 1024, PIECE = 5 * 1024 * 1024; // the size and count are checked again in api/upload

/** Sends each file in pieces to private storage, then records it on the project. */
export function Uploader({ projectId, kinds, record, label = "Add files" }: { projectId: string; kinds: readonly (readonly [string, string])[]; record: (f: Saved) => Promise<ActionState>; label?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [kind, setKind] = useState(kinds[0][0]);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [over, setOver] = useState(false);

  async function send(files: File[]) {
    if (!files.length || busy) return;
    setNote(null);
    const missed: string[] = [];
    for (const [i, file] of files.entries()) {
      setBusy(files.length > 1 ? `Uploading ${i + 1} of ${files.length}…` : `Uploading ${file.name}…`);
      if (file.size > LIMIT) { missed.push(`${file.name} is over 50 MB`); continue; }
      const safe = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").slice(-80) || "file";
      const path = `${projectId}/${kind}/${crypto.randomUUID()}-${safe}`;
      let sent = true;
      for (let n = 0; sent && (n === 0 || n * PIECE < file.size); n++)
        sent = await fetch(`/api/upload?piece=${n}&path=${encodeURIComponent(path)}`, { method: "PUT", body: file.slice(n * PIECE, (n + 1) * PIECE), headers: { "Content-Type": "application/octet-stream" } }).then((r) => r.ok, () => false);
      if (!sent) { missed.push(`${file.name} did not upload`); continue; }
      const saved = await record({ project_id: projectId, kind, path, name: file.name.slice(-255), size_bytes: file.size, mime: file.type.slice(0, 200) }).catch(() => ({ ok: false }) as ActionState);
      if (!saved.ok) missed.push(`${file.name} was not saved`);
    }
    setBusy("");
    if (input.current) input.current.value = "";
    setNote(missed.length ? { ok: false, text: `${missed.join(", ")}. Try those again.` } : { ok: true, text: files.length > 1 ? `${files.length} files uploaded.` : "Uploaded." });
    router.refresh();
  }

  return (
    <div
      className={`rounded-lg border border-dashed p-4 transition-colors ${over ? "border-gold bg-gold/8" : "border-ivory/28"}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void send([...e.dataTransfer.files]); }}
    >
      <div className="flex flex-wrap items-end gap-3">
        {kinds.length > 1 && (
          <div className="min-w-56 flex-1">
            <label htmlFor={`${id}-k`} className="mb-1.5 block text-[1rem] font-[520]">Who is it for?</label>
            <select id={`${id}-k`} className="dfield" value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </div>
        )}
        <input ref={input} id={id} type="file" multiple className="peer sr-only" disabled={Boolean(busy)} onChange={(e) => void send([...(e.target.files ?? [])])} />
        <label htmlFor={id} className="dbtn dbtn-main cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-gold">{busy || label}</label>
        <span className="py-2 text-mute">or drop them here. 50 MB each.</span>
      </div>
      <p role="status" className={`text-[1rem] ${note ? "mt-3" : ""} ${note?.ok ? "text-plume" : "text-alert"}`}>{note?.text}</p>
    </div>
  );
}
