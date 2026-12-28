"use client";

import { useState } from "react";
import { Chat, Choice, inr, Pane, type Line } from "./parts";

/* 5. Agricultural shop: is it in stock, and will you keep one for me? */
const crops = ["Paddy", "Cotton", "Chilli"] as const;
const stages = ["Sowing", "Growing", "Flowering"] as const;
type Item = { n: string; unit: string; p: number; stock: number; crops: string[]; stages: string[] };
const goods: Item[] = [
  { n: "Paddy seed", unit: "25 kg bag", p: 1050, stock: 18, crops: ["Paddy"], stages: ["Sowing"] },
  { n: "Cotton seed", unit: "475 g pack", p: 850, stock: 7, crops: ["Cotton"], stages: ["Sowing"] },
  { n: "Chilli seed", unit: "10 g pack", p: 620, stock: 3, crops: ["Chilli"], stages: ["Sowing"] },
  { n: "Urea", unit: "45 kg bag", p: 270, stock: 42, crops: ["Paddy", "Cotton", "Chilli"], stages: ["Growing"] },
  { n: "Neem oil", unit: "1 litre", p: 480, stock: 6, crops: ["Cotton", "Chilli"], stages: ["Growing", "Flowering"] },
  { n: "Drip pipe", unit: "100 m roll", p: 1400, stock: 11, crops: ["Cotton", "Chilli"], stages: ["Sowing", "Growing"] },
  { n: "Potash", unit: "50 kg bag", p: 1700, stock: 0, crops: ["Paddy", "Cotton", "Chilli"], stages: ["Flowering"] },
];

export function AgriDemo() {
  const [crop, setCrop] = useState<string>("Cotton");
  const [stage, setStage] = useState<string>("Growing");
  const [held, setHeld] = useState<Record<string, number>>({});
  const list = goods.filter((g) => g.crops.includes(crop) && g.stages.includes(stage));
  const kept = goods.filter((g) => held[g.n]);
  return (
    <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
      <Pane title="Find what your field needs">
        <p className="mb-2 text-mute">Crop</p>
        <div className="flex flex-wrap gap-2">{crops.map((c) => <Choice key={c} on={crop === c} onClick={() => setCrop(c)}>{c}</Choice>)}</div>
        <p className="mt-5 mb-2 text-mute">Stage</p>
        <div className="flex flex-wrap gap-2">{stages.map((s) => <Choice key={s} on={stage === s} onClick={() => setStage(s)}>{s}</Choice>)}</div>
        <ul className="mt-6 divide-y divide-line">
          {list.map((g) => {
            const left = g.stock - (held[g.n] ?? 0);
            return (
              <li key={g.n} className="flex items-center justify-between gap-4 py-3">
                <span><span className="font-[560]">{g.n}</span>, {g.unit}<span className={`block ${left < 5 ? "text-gold" : "text-mute"}`}>{inr(g.p)}, {left ? `${left} in the shop` : "none left today"}</span></span>
                <Choice disabled={!left} onClick={() => setHeld((h) => ({ ...h, [g.n]: (h[g.n] ?? 0) + 1 }))}>Reserve</Choice>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-mute">Sample suggestions. Follow local agriculture officers for real crop advice.</p>
      </Pane>
      <Pane title="Kept at the counter">
        {kept.length ? (
          <>
            <ul className="space-y-2">{kept.map((g) => <li key={g.n} className="flex justify-between gap-4"><span>{held[g.n]} x {g.n}</span><span className="tnum">{inr(held[g.n] * g.p)}</span></li>)}</ul>
            <p className="mt-4 flex justify-between border-t border-line pt-3 font-[600]"><span>Pay at the shop</span><span className="tnum">{inr(kept.reduce((s, g) => s + held[g.n] * g.p, 0))}</span></p>
            <div className="mt-4"><Choice onClick={() => setHeld({})}>Release all</Choice></div>
          </>
        ) : <p className="text-ivory/80">Reserve an item and it is held until the evening. The stock count drops for the next person who looks.</p>}
      </Pane>
    </div>
  );
}

/* 6. Customer support: answer the usual, hand over the unusual. */
const answers: { words: string[]; q: string; a: string }[] = [
  { words: ["where", "track", "status", "delivery", "arrive"], q: "Where is my order?", a: "Order 5512 left the warehouse this morning. It should reach you tomorrow before 6 pm." },
  { words: ["return", "refund", "exchange", "money back"], q: "How do I return something?", a: "You can return it within 7 days. I have opened a return for order 5512. Keep the packet ready and we will collect it." },
  { words: ["open", "timing", "hours", "sunday", "close"], q: "Are you open on Sunday?", a: "Yes, from 10 am to 2 pm on Sundays, and 10 am to 8 pm on other days." },
  { words: ["pay", "upi", "card", "cash", "cod"], q: "Can I pay by UPI?", a: "Yes. UPI, cards and cash on delivery all work." },
];

export function SupportDemo() {
  const [lines, setLines] = useState<Line[]>([{ who: "us", text: "Hello. Ask me about an order, a return, timings or payment." }]);
  const [text, setText] = useState("");
  const [solved, setSolved] = useState(0);
  const [passed, setPassed] = useState<string[]>([]);
  const ask = (q: string) => {
    const s = q.trim();
    if (!s) return;
    const hit = answers.find((a) => a.words.some((w) => s.toLowerCase().includes(w)));
    setLines((l) => [...l, { who: "them", text: s }, { who: "us", text: hit ? hit.a : "That needs a person. I have passed it on with this conversation, so you will not have to repeat yourself." }]);
    if (hit) setSolved((n) => n + 1);
    else setPassed((p) => [...p, s]);
    setText("");
  };
  return (
    <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
      <Pane title="Chat with the shop">
        <div className="max-h-[22rem] overflow-y-auto pr-1" data-lenis-prevent><Chat lines={lines} label="Conversation" /></div>
        <div className="mt-5 flex flex-wrap gap-2">{answers.map((a) => <Choice key={a.q} onClick={() => ask(a.q)}>{a.q}</Choice>)}</div>
        <form className="mt-4 flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <div className="flex-1"><label className="field-label" htmlFor="demo-ask">Or type your own</label><input id="demo-ask" className="field" value={text} maxLength={140} placeholder="My parcel is torn" onChange={(e) => setText(e.target.value)} /></div>
          <button type="submit" className="btn btn-gold">Ask</button>
        </form>
      </Pane>
      <Pane title="What the team sees">
        <p><span className="tnum display text-4xl">{solved}</span><span className="ml-3">answered automatically</span></p>
        <p className="mt-5 text-mute">Waiting for a person</p>
        {passed.length ? <ul className="mt-2 space-y-2">{passed.map((p, i) => <li key={i} className="border-l-2 border-gold pl-3">{p}</li>)}</ul> : <p className="mt-2 text-ivory/80">Nothing. Ask something unusual to see a handover.</p>}
      </Pane>
    </div>
  );
}

/* 7. Lead generation: three questions, one honest order of priority. */
const questions = [
  { q: "When do you want to start?", a: [["This week", 40], ["This month", 25], ["Just looking", 5]] },
  { q: "Do you have a budget in mind?", a: [["Yes, approved", 35], ["Roughly", 20], ["Not yet", 5]] },
  { q: "Who will decide?", a: [["I will", 25], ["Me and a partner", 15], ["Someone else", 5]] },
] as const;
const sample = [{ n: "Comparing three quotes", s: 64 }, { n: "Asked for a price list", s: 41 }, { n: "Opened the page twice", s: 18 }];

export function LeadsDemo() {
  const [picked, setPicked] = useState<(number | null)[]>([null, null, null]);
  const done = picked.every((p) => p !== null);
  const score = picked.reduce<number>((s, p, i) => s + (p === null ? 0 : questions[i].a[p][1]), 0);
  const list = [...sample.map((x) => ({ ...x, you: false })), ...(done ? [{ n: "Your enquiry", s: score, you: true }] : [])].sort((a, b) => b.s - a.s);
  return (
    <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
      <Pane title="Three quick questions">
        <div className="space-y-6">
          {questions.map((q, i) => (
            <fieldset key={q.q}>
              <legend className="mb-2">{q.q}</legend>
              <div className="flex flex-wrap gap-2">{q.a.map(([label], k) => <Choice key={label} on={picked[i] === k} onClick={() => setPicked((p) => p.map((v, j) => (j === i ? k : v)))}>{label}</Choice>)}</div>
            </fieldset>
          ))}
        </div>
      </Pane>
      <Pane title="Today's call list">
        <ol className="space-y-2" aria-live="polite">
          {list.map((l, i) => (
            <li key={l.n} className={`flex items-center justify-between gap-4 rounded-[6px] px-4 py-3 ${l.you ? "bg-gold text-ink" : "bg-ivory/7"}`}>
              <span className="font-[540]">{i + 1}. {l.n}</span><span className="tnum text-xl font-[600]">{l.s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-ivory/80">{done ? (list[0].you ? "You would get the first call this morning." : "You would hear back after warmer enquiries.") : "Answer all three to see where you land."}</p>
      </Pane>
    </div>
  );
}
