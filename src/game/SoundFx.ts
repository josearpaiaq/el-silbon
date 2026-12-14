import { getLang } from "../i18n";

/**
 * In-game sounds that are not the whistle: the llano ambience loop,
 * synthesized dog barks and the pre-recorded "counting the bones" voice.
 */
export class SoundFx {
  private ctx: AudioContext | null = null;
  private ambience = new Audio("/audio/ambience-llano.mp3");
  private counting: HTMLAudioElement | null = null;

  constructor() {
    this.ambience.loop = true;
    this.ambience.volume = 0.45;
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  start() {
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
    void this.ambience.play().catch(() => {});
    void this.counting?.play().catch(() => {});
  }

  pause() {
    void this.ctx?.suspend();
    this.ambience.pause();
    this.counting?.pause();
  }

  /** Two short barks. volume 0..1 (by distance to the player). */
  bark(volume: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || volume <= 0.01) return;
    for (const offset of [0, 0.28]) {
      const t = ctx.currentTime + offset;
      const noise = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(ctx) });
      const tone = new OscillatorNode(ctx, { type: "sawtooth", frequency: 420 });
      tone.frequency.setValueAtTime(420, t);
      tone.frequency.exponentialRampToValueAtTime(260, t + 0.15);
      const filter = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 800, Q: 1.2 });
      const env = new GainNode(ctx, { gain: 0 });
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.5 * volume, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      noise.connect(filter);
      tone.connect(filter);
      filter.connect(env).connect(ctx.destination);
      noise.start(t);
      tone.start(t);
      noise.stop(t + 0.2);
      tone.stop(t + 0.2);
    }
  }

  /** Jump scare: a distorted, rising shriek of the whistle notes plus a noise burst. */
  scream() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const t = ctx.currentTime;
    const master = new GainNode(ctx, { gain: 0 });
    master.gain.setValueAtTime(0, t);
    master.gain.linearRampToValueAtTime(0.8, t + 0.03);
    master.gain.setValueAtTime(0.8, t + 0.5);
    master.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    const shaper = new WaveShaperNode(ctx, { curve: distortionCurve() });
    shaper.connect(master).connect(ctx.destination);

    for (const f of [1047, 1109, 1568]) {
      // C6, C#6 and G6: a dissonant version of his own notes
      const osc = new OscillatorNode(ctx, { type: "sawtooth", frequency: f });
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.35);
      osc.frequency.exponentialRampToValueAtTime(f * 0.5, t + 1.5);
      const gain = new GainNode(ctx, { gain: 0.25 });
      osc.connect(gain).connect(shaper);
      osc.start(t);
      osc.stop(t + 1.5);
    }
    const noise = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(ctx), loop: true });
    const hiss = new BiquadFilterNode(ctx, { type: "highpass", frequency: 1200 });
    noise.connect(hiss).connect(shaper);
    noise.start(t);
    noise.stop(t + 1.5);
  }

  /** Whispered "uno... dos... tres..." at the door. Returns how many seconds it lasts. */
  startCounting(): number {
    this.stopCounting();
    this.counting = new Audio(`/audio/endings/counting.${getLang()}.mp3`);
    void this.counting.play().catch(() => {});
    return COUNTING_SECONDS;
  }

  stopCounting() {
    this.counting?.pause();
    this.counting = null;
  }
}

/** How long the player has to leave the house once the counting starts. */
export const COUNTING_SECONDS = 14; // voice reaches "siete" / "seven"

function distortionCurve() {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / curve.length) * 2 - 1;
    curve[i] = Math.tanh(x * 6);
  }
  return curve;
}

let cachedNoise: AudioBuffer | null = null;
function noiseBuffer(ctx: AudioContext) {
  if (cachedNoise) return cachedNoise;
  cachedNoise = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
  const data = cachedNoise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return cachedNoise;
}
