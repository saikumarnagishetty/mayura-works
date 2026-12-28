"use client";

import { DndContext, DragOverlay, PointerSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import Link from "next/link";
import { useState, useTransition } from "react";
import { moveLead } from "@/app/admin/actions";
import { inr, shortName } from "@/lib/format";
import { leadStages, type Lead, type LeadStage } from "@/lib/types";

type People = readonly (readonly [string, string])[];

const marks: Record<LeadStage, string> = {
  new_lead: "bg-teal", contacted: "bg-teal", meeting_scheduled: "bg-azure", proposal_sent: "bg-azure", negotiation: "bg-gold",
  confirmed: "bg-plume", in_progress: "bg-plume", completed: "bg-plume", lost: "bg-[#ff7d66]",
};

function Face({ lead, owner, lifted }: { lead: Lead; owner: string; lifted?: boolean }) {
  return (
    <div className={`rounded-lg border bg-ink-3 p-3 ${lifted ? "rotate-2 border-gold shadow-2xl shadow-black/60" : "border-line"}`}>
      <Link href={`/admin/leads/${lead.id}`} className="block leading-snug font-[560] [overflow-wrap:anywhere] hover:text-gold" draggable={false}>{lead.title}</Link>
      {lead.contact_name && <p className="mt-1 text-[1rem] text-mute">{lead.contact_name}</p>}
      {lead.next_step && <p className="mt-2 text-[1rem]">Next: {lead.next_step}</p>}
      {(owner || lead.value_inr !== null) && <p className="mt-2 flex justify-between gap-3 text-[1rem] text-ivory/80"><span className="truncate">{owner || "No owner"}</span>{lead.value_inr !== null && <span className="tnum">{inr(lead.value_inr)}</span>}</p>}
    </div>
  );
}

function Card({ lead, owner, onStage }: { lead: Lead; owner: string; onStage: (s: LeadStage) => void }) {
  const { setNodeRef: dragRef, listeners, isDragging } = useDraggable({ id: lead.id });
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: `card:${lead.id}` });
  return (
    <li ref={dropRef} className={`relative pt-2 ${isDragging ? "opacity-35" : ""} ${isOver && !isDragging ? "before:absolute before:inset-x-0 before:top-0.5 before:h-0.5 before:rounded before:bg-gold" : ""}`}>
      {/* pointer users drag the card; everyone else has the stage list below it */}
      <div ref={dragRef} {...listeners} className="cursor-grab touch-manipulation select-none active:cursor-grabbing"><Face lead={lead} owner={owner} /></div>
      <select aria-label={`Stage of ${lead.title}`} value={lead.stage} onChange={(e) => onStage(e.target.value as LeadStage)} className="mt-1 min-h-9 w-full cursor-pointer rounded-md bg-transparent px-2 text-[0.98rem] text-mute hover:bg-ivory/8 hover:text-ivory">
        {leadStages.map(([v, l]) => <option key={v} value={v} className="bg-ink-3">{l}</option>)}
      </select>
    </li>
  );
}

function Column({ stage, title, leads, children }: { stage: LeadStage; title: string; leads: Lead[]; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `stage:${stage}` });
  const total = leads.reduce((n, l) => n + Number(l.value_inr ?? 0), 0);
  return (
    <section ref={setNodeRef} aria-labelledby={`s-${stage}`} className={`flex w-[17.5rem] shrink-0 snap-start flex-col rounded-xl border p-3 transition-colors ${isOver ? "border-gold/70 bg-gold/8" : "border-line bg-ink-2/80"}`}>
      <header className="flex items-center gap-2.5 px-1">
        <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${marks[stage]}`} />
        <h2 id={`s-${stage}`} className="flex-1 font-[600]">{title}</h2>
        <span className="tnum text-mute" aria-label={`${leads.length} leads`}>{leads.length}</span>
      </header>
      {total > 0 && <p className="tnum px-1 text-[1rem] text-mute">{inr(total)}</p>}
      <ul className="min-h-24 flex-1">{children}</ul>
    </section>
  );
}

/** Nine stages, drag to move. The move shows at once and is undone if it cannot be saved. */
export function Pipeline({ leads, people }: { leads: Lead[]; people: People }) {
  const [from, setFrom] = useState(leads);
  const [list, setList] = useState(leads);
  if (from !== leads) { setFrom(leads); setList(leads); }
  const [held, setHeld] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [, start] = useTransition();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 7 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }));
  const inStage = (s: string) => list.filter((l) => l.stage === s).sort((a, b) => a.position - b.position);
  const owner = (id: string | null) => shortName(people, id);
  const active = list.find((l) => l.id === held);

  function move(id: string, stage: LeadStage, before?: string) {
    const lead = list.find((l) => l.id === id);
    if (!lead || before === id) return;
    const row = inStage(stage).filter((l) => l.id !== id);
    const at = before ? row.findIndex((l) => l.id === before) : 0;
    const next = row[at]?.position, prev = row[at - 1]?.position;
    const position = next === undefined ? 0 : prev === undefined ? next - 1 : (next + prev) / 2;
    const old = list;
    setList(list.map((l) => (l.id === id ? { ...l, stage, position } : l)));
    setNote("");
    start(async () => {
      const r = await moveLead(id, stage, position).catch(() => ({ ok: false, message: "" }));
      if (r.ok) setNote(`${lead.title} moved to ${leadStages.find(([v]) => v === stage)?.[1]}.`);
      else { setList(old); setNote(r.message || "The move was not saved. Check your connection and try again."); }
    });
  }

  function drop({ active: a, over }: DragEndEvent) {
    setHeld(null);
    if (!over) return;
    const [kind, id] = String(over.id).split(":");
    const target = kind === "card" ? list.find((l) => l.id === id) : undefined;
    if (kind === "stage") move(String(a.id), id as LeadStage);
    else if (target) move(String(a.id), target.stage, target.id);
  }

  return (
    <DndContext
      id="pipeline" sensors={sensors}
      // a card under the pointer wins over the column behind it
      collisionDetection={(args) => { const hits = pointerWithin(args); const cards = hits.filter((h) => String(h.id).startsWith("card:")); return cards.length ? cards : hits; }}
      onDragStart={(e) => setHeld(String(e.active.id))} onDragCancel={() => setHeld(null)} onDragEnd={drop}
    >
      <p role="status" className="mb-3 min-h-6 text-mute">{note || "Drag a card to another stage, or use the list under it."}</p>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-6 sm:-mx-8 sm:scroll-px-8 sm:px-8" tabIndex={0} role="region" aria-label="Pipeline stages">
        {leadStages.map(([stage, title]) => {
          const row = inStage(stage);
          return (
            <Column key={stage} stage={stage} title={title} leads={row}>
              {row.map((l) => <Card key={l.id} lead={l} owner={owner(l.owner_id)} onStage={(s) => move(l.id, s)} />)}
            </Column>
          );
        })}
      </div>
      <DragOverlay dropAnimation={null}>{active ? <Face lead={active} owner={owner(active.owner_id)} lifted /> : null}</DragOverlay>
    </DndContext>
  );
}
