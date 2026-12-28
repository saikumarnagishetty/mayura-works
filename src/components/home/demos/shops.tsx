"use client";

import { useState } from "react";
import { Chat, Choice, inr, Pane, type Line } from "./parts";

/* 1. Dental clinic: a call, the way the assistant would handle it. */
const reasons = {
  "My tooth hurts": { ask: "I am sorry to hear that. Is the pain sharp right now, or does it come and go?", answers: ["Sharp right now", "It comes and goes"], slots: ["Today, 6:15 pm", "Tomorrow, 10:30 am"], type: "Tooth pain" },
  "I need a cleaning": { ask: "Happy to help. Is this your first visit to the clinic?", answers: ["Yes, first visit", "I have been before"], slots: ["Wednesday, 11:00 am", "Friday, 5:15 pm"], type: "Cleaning" },
  "I want to move my appointment": { ask: "Of course. Do you prefer mornings or evenings?", answers: ["Mornings", "Evenings"], slots: ["Thursday, 9:45 am", "Thursday, 6:30 pm"], type: "Reschedule" },
} as const;
type Reason = keyof typeof reasons;
const greeting = "Namaste, you have reached the clinic. I am the reception assistant. How can I help?";

export function DentalDemo() {
  const [lines, setLines] = useState<Line[]>([{ who: "us", text: greeting }]);
  const [reason, setReason] = useState<Reason | null>(null);
  const [answer, setAnswer] = useState("");
  const [slot, setSlot] = useState("");
  const [aloud, setAloud] = useState(false);

  const speak = (text: string) => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-IN";
    synth.speak(u);
  };
  const say = (them: string, us: string) => {
    setLines((l) => [...l, { who: "them", text: them }, { who: "us", text: us }]);
    if (aloud) speak(us);
  };
  const flow = reason ? reasons[reason] : null;

  return (
    <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
      <Pane title="Incoming call">
        <Chat lines={lines} label="Call transcript" />
        <div className="mt-5 flex flex-wrap gap-2">
          {!reason && (Object.keys(reasons) as Reason[]).map((r) => <Choice key={r} onClick={() => { setReason(r); say(r, reasons[r].ask); }}>{r}</Choice>)}
          {flow && !answer && flow.answers.map((a) => <Choice key={a} onClick={() => { setAnswer(a); say(a, `Thank you. I can offer ${flow.slots[0]} or ${flow.slots[1]}. Which suits you?`); }}>{a}</Choice>)}
          {flow && answer && !slot && flow.slots.map((s) => <Choice key={s} onClick={() => { setSlot(s); say(s, `Done. You are booked for ${s}. I will send a reminder two hours before.`); }}>{s}</Choice>)}
          {slot && <Choice onClick={() => { setLines([{ who: "us", text: greeting }]); setReason(null); setAnswer(""); setSlot(""); }}>Start another call</Choice>}
        </div>
        <label className="mt-6 flex w-fit items-center gap-3 text-ivory/85">
          <input type="checkbox" className="h-5 w-5 accent-gold" checked={aloud} onChange={(e) => { setAloud(e.target.checked); if (e.target.checked) speak(lines.filter((l) => l.who === "us").at(-1)?.text ?? greeting); else window.speechSynthesis?.cancel(); }} />
          Read the assistant aloud
        </label>
      </Pane>
      <Pane title="What the clinic receives">
        <dl className="space-y-3">
          {[["Reason", flow?.type ?? "Listening"], ["Detail", answer || "Waiting"], ["Slot", slot || "Not booked yet"], ["Priority", answer === "Sharp right now" ? "Call back within the hour" : flow ? "Normal" : "Unknown"]].map(([k, v]) => (
            <div key={k}><dt className="text-mute">{k}</dt><dd className="font-[540]">{v}</dd></div>
          ))}
        </dl>
      </Pane>
    </div>
  );
}

/* 2. Beauty parlour: service, stylist, time, reminder. */
const treatments = [{ n: "Haircut", m: 45, p: 600 }, { n: "Hair spa", m: 60, p: 1200 }, { n: "Facial", m: 75, p: 1500 }, { n: "Bridal trial", m: 120, p: 3500 }];
const stylists = ["Latha", "Farah", "Meena"];
const times = ["11:00 am", "12:30 pm", "2:00 pm", "3:30 pm", "5:00 pm", "6:30 pm"];
const taken = (s: number, t: number) => (s * 5 + t * 3) % 4 === 0;

export function ParlourDemo() {
  const [service, setService] = useState(1);
  const [stylist, setStylist] = useState(0);
  const [time, setTime] = useState<number | null>(null);
  const [booked, setBooked] = useState<string[]>([]);
  const key = (t: number) => `${stylist}-${t}`;
  const s = treatments[service];
  const isBooked = time !== null && booked.includes(key(time));
  return (
    <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
      <Pane title="Book a visit">
        <p className="mb-2 text-mute">Service</p>
        <div className="flex flex-wrap gap-2">{treatments.map((x, i) => <Choice key={x.n} on={service === i} onClick={() => setService(i)}>{x.n}, {inr(x.p)}</Choice>)}</div>
        <p className="mt-5 mb-2 text-mute">Stylist</p>
        <div className="flex flex-wrap gap-2">{stylists.map((x, i) => <Choice key={x} on={stylist === i} onClick={() => { setStylist(i); setTime(null); }}>{x}</Choice>)}</div>
        <p className="mt-5 mb-2 text-mute">Free times on Thursday</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{times.map((x, i) => <Choice key={x} on={time === i} disabled={taken(stylist, i) || (booked.includes(key(i)) && time !== i)} onClick={() => setTime(i)}>{x}</Choice>)}</div>
        <button type="button" className="btn btn-gold mt-6" disabled={time === null || isBooked} onClick={() => time !== null && setBooked((b) => [...b, key(time)])}>{isBooked ? "Booked" : "Book this time"}</button>
      </Pane>
      <Pane title="Sent to the customer">
        {isBooked && time !== null ? (
          <Chat label="Messages" lines={[
            { who: "us", text: `Your ${s.n.toLowerCase()} with ${stylists[stylist]} is booked for Thursday, ${times[time]}. It takes about ${s.m} minutes.` },
            { who: "us", text: "Reminder, two hours before: reply 1 to confirm or 2 to choose another time." },
          ]} />
        ) : <p className="text-ivory/80">Book a time to see the confirmation and the reminder. The slot then closes for everyone else.</p>}
      </Pane>
    </div>
  );
}

/* 3. Gym: who is in, who is about to leave. */
type Member = { id: number; plan: string; left: number; total: number; visits: number; told?: boolean };
const gym: Member[] = [
  { id: 104, plan: "Monthly", left: 26, total: 30, visits: 11 }, { id: 118, plan: "Quarterly", left: 41, total: 90, visits: 24 },
  { id: 131, plan: "Monthly", left: 3, total: 30, visits: 9 }, { id: 97, plan: "Monthly", left: 0, total: 30, visits: 2 }, { id: 142, plan: "Yearly", left: 210, total: 365, visits: 63 },
];

export function GymDemo() {
  const [list, setList] = useState(gym);
  const [only, setOnly] = useState(false);
  const patch = (id: number, f: (m: Member) => Partial<Member>) => setList((l) => l.map((m) => (m.id === id ? { ...m, ...f(m) } : m)));
  const due = list.filter((m) => m.left <= 5);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Choice on={!only} onClick={() => setOnly(false)}>All members</Choice>
        <Choice on={only} onClick={() => setOnly(true)}>Ending soon ({due.length})</Choice>
      </div>
      <ul className="mt-5 divide-y divide-line">
        {(only ? due : list).map((m) => (
          <li key={m.id} className="grid items-center gap-x-6 gap-y-3 py-4 sm:grid-cols-[9rem_1fr_auto]">
            <div><p className="font-[600]">Member {m.id}</p><p className="text-mute">{m.plan}, <span className="tnum">{m.visits}</span> visits</p></div>
            <div>
              <p className={m.left <= 5 ? "text-alert" : ""}>{m.left === 0 ? "Plan has ended" : `${m.left} days left`}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ivory/12"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${(m.left / m.total) * 100}%`, background: m.left <= 5 ? "#ff9d8a" : "#5b8bec" }} /></div>
            </div>
            <div className="flex gap-2">
              {m.left <= 5 && <Choice disabled={m.told} onClick={() => patch(m.id, () => ({ told: true }))}>{m.told ? "Reminder sent" : "Send reminder"}</Choice>}
              {m.left <= 5 ? <Choice onClick={() => patch(m.id, (x) => ({ left: x.total, told: false }))}>Renew</Choice> : <Choice onClick={() => patch(m.id, (x) => ({ visits: x.visits + 1 }))}>Check in</Choice>}
            </div>
          </li>
        ))}
        {only && !due.length && <li className="py-6 text-ivory/80">Every plan is active. Nothing to chase today.</li>}
      </ul>
    </div>
  );
}

/* 4. Restaurant: table to kitchen without repeating anything. */
const menu = [{ n: "Masala dosa", p: 90 }, { n: "Veg biryani", p: 180 }, { n: "Paneer tikka", p: 220 }, { n: "Filter coffee", p: 40 }, { n: "Sweet lassi", p: 60 }];
type Ticket = { no: number; items: string[]; note: string; state: number };
const states = ["New", "Cooking", "Ready", "Served"];

export function RestaurantDemo() {
  const [cart, setCart] = useState<number[]>([1, 0, 0, 1, 0]);
  const [note, setNote] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([{ no: 21, items: ["3 x Idli", "2 x Tea"], note: "One parcel", state: 1 }]);
  const add = (i: number, d: number) => setCart((c) => c.map((n, k) => (k === i ? Math.max(0, n + d) : n)));
  const total = cart.reduce((s, n, i) => s + n * menu[i].p, 0);
  const send = () => {
    setTickets((t) => [{ no: Math.max(...t.map((x) => x.no)) + 1, items: cart.flatMap((n, i) => (n ? [`${n} x ${menu[i].n}`] : [])), note, state: 0 }, ...t].slice(0, 4));
    setCart(menu.map(() => 0));
    setNote("");
  };
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Pane title="Guest's phone, table 7">
        <ul className="divide-y divide-line">
          {menu.map((m, i) => (
            <li key={m.n} className="flex items-center justify-between gap-4 py-2.5">
              <span>{m.n}<span className="block text-mute">{inr(m.p)}</span></span>
              <span className="flex items-center gap-1">
                <button type="button" className="step" aria-label={`One less ${m.n}`} disabled={!cart[i]} onClick={() => add(i, -1)}>−</button>
                <span className="tnum w-7 text-center" aria-live="polite">{cart[i]}</span>
                <button type="button" className="step" aria-label={`One more ${m.n}`} onClick={() => add(i, 1)}>+</button>
              </span>
            </li>
          ))}
        </ul>
        <label className="field-label mt-4" htmlFor="demo-note">Note for the kitchen</label>
        <input id="demo-note" className="field" value={note} maxLength={60} placeholder="Less spicy" onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="btn btn-gold mt-6" disabled={!total} onClick={send}>Send order, {inr(total)}</button>
      </Pane>
      <Pane title="Kitchen screen">
        <ul className="space-y-3">
          {tickets.map((t) => (
            <li key={t.no} className="rounded-[6px] bg-ivory p-4 text-ink">
              <div className="flex items-center justify-between gap-3"><p className="tnum text-lg font-[650]">Order {t.no}</p><p className="font-[560]">{states[t.state]}</p></div>
              <p className="mt-1">{t.items.join(", ")}</p>
              {t.note && <p className="mt-1 font-[560] text-[#8a4310]">{t.note}</p>}
              {t.state < 3 && <button type="button" className="mt-3 min-h-10 rounded-full bg-ink px-4 text-ivory" onClick={() => setTickets((l) => l.map((x) => (x.no === t.no ? { ...x, state: x.state + 1 } : x)))}>Mark {states[t.state + 1].toLowerCase()}</button>}
            </li>
          ))}
        </ul>
      </Pane>
    </div>
  );
}
