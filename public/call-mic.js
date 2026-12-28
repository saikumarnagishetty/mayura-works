// Turns the microphone into 16 kHz, 16-bit sound in pieces of 40 ms, which is what the agent listens to.
class CallMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.wait = this.step;
    this.sum = 0;
    this.count = 0;
    this.last = 0;
    this.out = new Int16Array(640);
    this.n = 0;
  }
  process(inputs) {
    const sound = inputs[0][0];
    if (!sound) return true;
    for (const s of sound) {
      this.sum += s;
      this.count++;
      this.wait--;
      while (this.wait <= 0) {
        if (this.count) this.last = this.sum / this.count;
        this.out[this.n++] = Math.max(-1, Math.min(1, this.last)) * 32767;
        this.sum = this.count = 0;
        this.wait += this.step;
        if (this.n === this.out.length) {
          this.port.postMessage(this.out.slice());
          this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("call-mic", CallMic);
