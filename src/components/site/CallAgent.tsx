"use client";

import { useEffect, useRef, useState } from "react";
import { saveCaller, saveTranscript, startCall } from "@/app/actions/call";
import { Mark } from "@/components/Mark";
import { CALL_SECONDS, LiveCall, type EndReason, type Line } from "@/lib/live-call";
import { SectionLink } from "./Nav";
import { VoiceFan } from "./VoiceFan";

type Phase = "closed" | "ready" | "connecting" | "live" | "ended";
const goodbye: Record<EndReason, string> = {
  caller: "Call ended.", agent: "Call ended.", time: "Calls last five minutes, so this one has ended. You can call again.",
  lost: "The connection dropped. Check your internet and call again.",
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const forRecord = (lines: Line[]) => lines.slice(-200).map(({ who, text }) => ({ who, text: text.trim().slice(0, 4000) })).filter((l) => l.text);

/** The call stays open while the visitor moves around the site. */
export function CallAgent() {
  const [phase, setPhase] = useState<Phase>("closed");
  const [speaking, setSpeaking] = useState(false);
  const [mic, setMic] = useState(true);
  const [lines, setLines] = useState<Line[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [note, setNote] = useState("");
  const [passedOn, setPassedOn] = useState("");
  const call = useRef<LiveCall | null>(null);
  const fan = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLButtonElement>(null);

  useEffect(() => () => call.current?.end("caller"), []);
  useEffect(() => { if (phase === "ready" || phase === "live") main.current?.focus({ preventScroll: true }); }, [phase]);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [lines]);

  useEffect(() => {
    if (phase !== "live") return;
    const began = Date.now();
    const tick = setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setSeconds(s);
      if (s >= CALL_SECONDS) call.current?.end("time");
    }, 500);
    let frame = 0;
    const heard: number[] = Array(25).fill(0); // the last moments, so the voice travels along the fan
    const paint = () => {
      heard.unshift(heard[0] + ((call.current?.level() ?? 0) - heard[0]) * 0.3);
      heard.pop();
      for (let n = 0; n <= 6; n++) fan.current?.style.setProperty(`--v${n}`, heard[n * 4].toFixed(3));
      frame = requestAnimationFrame(paint);
    };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) paint();
    return () => { clearInterval(tick); cancelAnimationFrame(frame); };
  }, [phase]);

  async function begin() {
    setPhase("connecting"); setLines([]); setSeconds(0); setNote(""); setPassedOn(""); setSpeaking(false);
    let id = "", since = 0;
    const live = new LiveCall({
      onLines: setLines,
      onSpeaking: setSpeaking,
      onTurn: (all) => { const said = forRecord(all); if (id && said.length) void saveTranscript(id, said, since ? Math.min(900, Math.round((Date.now() - since) / 1000)) : 0).catch(() => {}); },
      onTool: async (name, args) => {
        if (name !== "save_caller") return { ok: false, problem: "Unknown request." };
        const saved = await saveCaller(id, args);
        if (saved.ok) setPassedOn([args.name, args.phone || args.email].filter(Boolean).join(", "));
        return saved;
      },
      onEnd: (why) => { setSpeaking(false); setNote(goodbye[why]); setPhase("ended"); },
    });
    call.current = live;
    try {
      await live.openMic();
      if (call.current !== live) return;
      setMic(live.hasMic);
      const go = await startCall();
      if (call.current !== live) return;
      if (!go.ok) { call.current = null; live.end("lost"); setNote(go.message); return; }
      id = go.id;
      await live.connect(go.token, go.model);
      if (call.current !== live) return;
      since = Date.now();
      setPhase("live");
    } catch {
      if (call.current !== live) return;
      live.end("lost");
      setNote("The call did not connect. Check your internet and try again.");
    }
  }

  function close() {
    const live = call.current;
    call.current = null;
    live?.end("caller");
    setPhase("closed");
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  }

  if (phase === "closed") return (
    <button ref={opener} type="button" onClick={() => setPhase("ready")} className="behind-intro btn fixed right-4 bottom-4 z-30 min-h-12! gap-2.5! border border-gold/60 bg-ink-2 px-5! shadow-[0_12px_40px_-10px_#000] hover:border-gold hover:text-gold sm:right-6 sm:bottom-6">
      <Mark className="h-7 w-auto" />Talk to our AI agent
    </button>
  );

  const status = phase === "connecting" ? "Connecting" : phase === "live" ? (speaking ? "Speaking" : mic ? "Listening" : "Waiting for your message") : "";
  return (
    <section
      aria-label="Call with the AI agent" data-lenis-prevent onKeyDown={(e) => { if (e.key === "Escape" && (phase === "ready" || phase === "ended")) close(); }}
      className="fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col rounded-t-2xl border border-line bg-ink-2 p-5 shadow-[0_20px_70px_-10px_#000] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[24rem] sm:rounded-2xl"
    >
      <div ref={fan} className="mx-auto w-full max-w-[19rem] shrink-0"><VoiceFan open={phase === "live" ? 1 : phase === "connecting" ? 0.6 : 0.3} /></div>
      <div className="mt-3 flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[1.3rem] leading-tight">MAYURA WORKS AI agent</h2>
          <p role="status" className="text-mute">{status}{phase === "live" && <span aria-hidden className="tnum ms-3">{clock(seconds)}</span>}</p>
        </div>
        {(phase === "ready" || phase === "ended") && <button type="button" onClick={close} className="-me-2 min-h-11 self-start px-2 hover:text-gold">Close</button>}
      </div>

      {phase === "ready" && (
        <>
          <p className="mt-4">Ask about websites, apps, AI or anything we make. Speak in Telugu, Hindi or English.</p>
          <p className="mt-3 text-[1rem] text-mute">You will talk to an AI, not a person. Google processes your voice to answer, and the founders keep a written copy of the call. <a className="text-link" href="/privacy">Privacy policy</a></p>
          <button ref={main} type="button" onClick={begin} className="btn btn-gold mt-5 w-full">Start the call</button>
        </>
      )}

      {lines.length > 0 && (
        <div ref={log} role="log" aria-live="off" aria-label="What was said" tabIndex={0} className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain border-t border-line pt-4 sm:max-h-64">
          {lines.map((l) => <p key={`${l.turn}-${l.who}`} className={l.who === "agent" ? "" : "text-teal"}><span className="sr-only">{l.who === "agent" ? "Agent: " : "You: "}</span>{l.text}</p>)}
        </div>
      )}
      {passedOn && <p role="status" className="mt-4 rounded-lg border border-gold/50 px-3 py-2">Passed to the founders: {passedOn}</p>}
      {phase === "live" && !mic && <p className="mt-4 text-mute">Your microphone is off, so type instead. To speak, allow the microphone in your browser and call again.</p>}

      {(phase === "live" || phase === "connecting") && (
        <>
          {phase === "live" && (
            <form
              className="mt-3 flex items-end gap-3"
              onSubmit={(e) => { e.preventDefault(); const box = e.currentTarget.elements.namedItem("say") as HTMLInputElement; const text = box.value.trim(); if (text) call.current?.type(text); box.value = ""; }}
            >
              <label className="min-w-0 flex-1"><span className="sr-only">Type a message</span><input name="say" maxLength={500} autoComplete="off" placeholder="Or type here" className="field" /></label>
              <button className="min-h-11 px-2 font-[560] hover:text-gold">Send</button>
            </form>
          )}
          <button ref={main} type="button" onClick={() => (phase === "live" ? call.current?.end("caller") : close())} className="btn btn-line mt-4 w-full">{phase === "live" ? "End the call" : "Cancel"}</button>
        </>
      )}

      {phase === "ended" && (
        <>
          <p role="status" className="mt-4">{note}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={begin} className="btn btn-gold">Call again</button>
            <SectionLink id="enquiry" onClick={close} className="text-link py-2">Write to us instead</SectionLink>
          </div>
        </>
      )}
    </section>
  );
}
