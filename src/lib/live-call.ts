/** One voice call with Gemini Live, from the visitor's browser. */

const ADDRESS = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained";
export const CALL_SECONDS = 300;

export type Line = { who: "caller" | "agent"; text: string; turn: number };
export type EndReason = "caller" | "agent" | "time" | "lost";
type Events = {
  onLines: (lines: Line[]) => void;
  onTurn: (lines: Line[]) => void;
  onSpeaking: (speaking: boolean) => void;
  onTool: (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onEnd: (reason: EndReason) => void;
};
type ServerMessage = {
  setupComplete?: object;
  toolCall?: { functionCalls?: { id: string; name: string; args?: Record<string, unknown> }[] };
  serverContent?: {
    interrupted?: boolean; turnComplete?: boolean;
    inputTranscription?: { text?: string }; outputTranscription?: { text?: string };
    modelTurn?: { parts?: { inlineData?: { data: string } }[] };
  };
};

export class LiveCall {
  /** False when the visitor refused the microphone or has none. They can still type. */
  hasMic = false;
  private ctx = new AudioContext();
  private meter = this.ctx.createAnalyser();
  private micMeter = this.ctx.createAnalyser();
  private bins = new Uint8Array(256);
  private stream?: MediaStream;
  private ws?: WebSocket;
  private ready = false;
  private over = false;
  private lines: Line[] = [];
  private turn = 0;
  private playing = new Set<AudioBufferSourceNode>();
  private at = 0;
  private hangUp = false;

  /** Create it inside a click: browsers only allow sound that starts from one. */
  constructor(private on: Events) {
    this.meter.fftSize = this.micMeter.fftSize = 512;
    this.meter.connect(this.ctx.destination);
    void this.ctx.resume();
  }

  async openMic() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (this.over) return this.stream.getTracks().forEach((t) => t.stop());
      await this.ctx.audioWorklet.addModule("/call-mic.js");
      const mic = new AudioWorkletNode(this.ctx, "call-mic", { numberOfOutputs: 0 });
      mic.port.onmessage = (e: MessageEvent<Int16Array>) => {
        if (this.ready) this.send({ realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: btoa(String.fromCharCode(...new Uint8Array(e.data.buffer))) } } });
      };
      const source = this.ctx.createMediaStreamSource(this.stream);
      source.connect(mic);
      source.connect(this.micMeter);
      this.hasMic = true;
    } catch (e) {
      console.warn("Microphone not available:", e instanceof Error ? e.name : e);
    }
  }

  connect(token: string, model: string) {
    return new Promise<void>((connected, refused) => {
      if (this.over) return refused(new Error("ended"));
      const ws = (this.ws = new WebSocket(`${ADDRESS}?access_token=${encodeURIComponent(token)}`));
      ws.binaryType = "arraybuffer";
      const late = setTimeout(() => refused(new Error("timeout")), 12000);
      ws.onopen = () => this.send({ setup: { model: `models/${model}` } });
      ws.onclose = () => { clearTimeout(late); refused(new Error("closed")); if (this.ready) this.end("lost"); };
      ws.onmessage = (m: MessageEvent<string | ArrayBuffer>) => {
        const msg = JSON.parse(typeof m.data === "string" ? m.data : new TextDecoder().decode(m.data)) as ServerMessage;
        if (msg.setupComplete) {
          clearTimeout(late);
          this.ready = true;
          this.send({ realtimeInput: { text: "The call has just connected. Greet the caller." } });
          connected();
        }
        this.read(msg);
      };
    });
  }

  private send(message: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  private read({ toolCall, serverContent: c }: ServerMessage) {
    for (const call of toolCall?.functionCalls ?? []) void this.tool(call);
    if (!c) return;
    if (c.inputTranscription?.text) this.write("caller", c.inputTranscription.text);
    if (c.interrupted) this.silence();
    else for (const p of c.modelTurn?.parts ?? []) if (p.inlineData) this.play(p.inlineData.data);
    if (c.outputTranscription?.text) this.write("agent", c.outputTranscription.text);
    if (c.interrupted || c.turnComplete) {
      if (this.lines.some((l) => l.turn === this.turn && l.who === "agent")) this.turn++;
      this.on.onTurn(this.lines);
      this.settle();
    }
  }

  private async tool({ id, name, args }: { id: string; name: string; args?: Record<string, unknown> }) {
    let response: Record<string, unknown> = { ok: true };
    if (name === "end_call") this.hangUp = true;
    else response = await this.on.onTool(name, args ?? {}).catch(() => ({ ok: false, problem: "The details could not be saved." }));
    this.send({ toolResponse: { functionResponses: [{ id, name, response }] } });
    if (this.hangUp) setTimeout(() => this.settle(), 2500);
  }

  /** Words arrive in pieces, and the caller's can arrive after the answer has begun. */
  private write(who: Line["who"], text: string) {
    const i = this.lines.findIndex((l) => l.turn === this.turn && l.who === who);
    if (i >= 0) this.lines = this.lines.with(i, { ...this.lines[i], text: this.lines[i].text + text });
    else {
      const answer = who === "caller" ? this.lines.findIndex((l) => l.turn === this.turn) : -1;
      this.lines = this.lines.toSpliced(answer < 0 ? this.lines.length : answer, 0, { who, text: text.trimStart(), turn: this.turn });
    }
    this.on.onLines(this.lines);
  }

  type(text: string) {
    this.silence();
    if (this.lines.some((l) => l.turn === this.turn)) this.turn++;
    this.write("caller", text);
    this.send({ realtimeInput: { text } });
  }

  private play(data: string) {
    const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const pcm = new Int16Array(raw.buffer, 0, raw.length >> 1);
    if (!pcm.length || this.over) return;
    const buffer = this.ctx.createBuffer(1, pcm.length, 24000);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.meter);
    src.onended = () => { this.playing.delete(src); if (!this.playing.size) { this.on.onSpeaking(false); this.settle(); } };
    if (!this.playing.size) this.on.onSpeaking(true);
    this.playing.add(src);
    this.at = Math.max(this.at, this.ctx.currentTime + 0.04);
    src.start(this.at);
    this.at += buffer.duration;
  }

  private silence() {
    for (const s of this.playing) { s.onended = null; s.stop(); }
    if (this.playing.size) this.on.onSpeaking(false);
    this.playing.clear();
    this.at = 0;
  }

  /** Hangs up only after the goodbye has been heard. */
  private settle() {
    if (this.hangUp && !this.playing.size) this.end("agent");
  }

  /** How loud whoever is talking is right now, from 0 to 1. */
  level() {
    if (!this.playing.size && !this.hasMic) return 0;
    (this.playing.size ? this.meter : this.micMeter).getByteTimeDomainData(this.bins);
    let sum = 0;
    for (const b of this.bins) sum += ((b - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(sum / this.bins.length) * 2.6);
  }

  end(reason: EndReason) {
    if (this.over) return;
    this.over = true;
    this.ready = false;
    this.silence();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ws?.close();
    void this.ctx.close();
    this.on.onTurn(this.lines);
    this.on.onEnd(reason);
  }
}
