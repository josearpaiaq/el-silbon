import { getLang } from "../../core/i18n";

/**
 * In-game sounds that are not the whistle: the llano ambience loop,
 * synthesized dog barks and the pre-recorded "counting the bones" voice.
 */
export class SoundFx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private volume = 1;
  /** The final night's silence: the crickets stop. */
  private hushed = false;
  private ambience = new Audio("/audio/ambience-llano.mp3");
  private counting: HTMLAudioElement | null = null;
  /** Recorded barks (public/audio/sfx/bark-N.mp3), if present. Otherwise barks are synthesized. */
  private barkSamples: AudioBuffer[] = [];

  constructor() {
    this.ambience.loop = true;
    this.ambience.volume = AMBIENCE_VOLUME;
  }

  /** Master volume from the settings, 0..1. */
  setVolume(volume: number) {
    this.volume = volume;
    this.ambience.volume = this.hushed ? 0 : AMBIENCE_VOLUME * volume;
    if (this.counting) this.counting.volume = volume;
    if (this.master) this.master.gain.value = volume;
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  start() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = new GainNode(this.ctx, { gain: this.volume });
      this.master.connect(this.ctx.destination);
      void this.loadBarkSamples(this.ctx);
    }
    void this.ctx.resume();
    void this.ambience.play().catch(() => {});
    void this.counting?.play().catch(() => {});
  }

  /** Silences the llano (the crickets stop) or brings it back. */
  setHush(on: boolean) {
    this.hushed = on;
    this.ambience.volume = on ? 0 : AMBIENCE_VOLUME * this.volume;
  }

  pause() {
    void this.ctx?.suspend();
    this.ambience.pause();
    this.counting?.pause();
  }

  private async loadBarkSamples(ctx: AudioContext) {
    for (let i = 1; i <= BARK_SAMPLE_COUNT; i++) {
      try {
        const res = await fetch(`/audio/sfx/bark-${i}.mp3`);
        if (!res.ok || !res.headers.get("content-type")?.includes("audio")) continue;
        this.barkSamples.push(await ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {
        // missing or undecodable: keep the synthesized bark
      }
    }
  }

  /** A short burst of barks. volume 0..1 (by distance: far barks are quieter and muffled). */
  bark(volume: number) {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== "running" || volume <= 0.01) return;
    const t = ctx.currentTime;
    // Distance: quieter, darker and with more of the plains' echo.
    const distance = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 1200 + 6000 * volume });
    const gain = new GainNode(ctx, { gain: volume });
    const echo = new DelayNode(ctx, { delayTime: 0.11 });
    const echoGain = new GainNode(ctx, { gain: 0.3 * (1 - volume) + 0.08 });
    distance.connect(gain).connect(this.master);
    gain.connect(echo).connect(echoGain).connect(this.master);

    if (this.barkSamples.length) {
      const src = new AudioBufferSourceNode(ctx, {
        buffer: this.barkSamples[Math.floor(Math.random() * this.barkSamples.length)],
        playbackRate: 0.92 + Math.random() * 0.16,
      });
      src.connect(distance);
      src.start(t);
      return;
    }
    const count = 2 + Math.floor(Math.random() * 2);
    const pitch = 0.85 + Math.random() * 0.3; // each dog sounds a bit different
    let at = t;
    for (let i = 0; i < count; i++) {
      synthBark(ctx, distance, at, pitch * (1 - i * 0.04));
      at += 0.24 + Math.random() * 0.12;
    }
  }

  /** The chapel bells at dawn: a few heavy, ringing strikes from far away. */
  bells(strikes = 6) {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== "running") return;
    const far = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 2600 });
    far.connect(this.master);
    for (let i = 0; i < strikes; i++) {
      const at = ctx.currentTime + i * 1.25;
      const pitch = i % 2 ? 0.84 : 1; // two bells
      // Bell partials (hum, prime, tierce, quint, nominal) decaying at different rates.
      for (const [ratio, level, decay] of [[0.5, 0.25, 3.5], [1, 0.3, 2.6], [1.19, 0.18, 2], [1.5, 0.12, 1.6], [2, 0.1, 1.2]]) {
        const osc = new OscillatorNode(ctx, { frequency: 330 * pitch * ratio });
        const env = new GainNode(ctx, { gain: 0 });
        env.gain.setValueAtTime(0, at);
        env.gain.linearRampToValueAtTime(level, at + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
        osc.connect(env).connect(far);
        osc.start(at);
        osc.stop(at + decay);
      }
    }
  }

  /** One step wading through an estero. */
  splash(volume = 0.5) {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== "running") return;
    const at = ctx.currentTime;
    const src = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(ctx), playbackRate: 0.6 + Math.random() * 0.3 });
    const band = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 700 + Math.random() * 500, Q: 0.8 });
    const env = new GainNode(ctx, { gain: 0 });
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(volume * 0.5, at + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    src.connect(band).connect(env).connect(this.master);
    src.start(at);
    src.stop(at + 0.35);
  }

  /** Jump scare: a distorted, rising shriek of the whistle notes plus a noise burst. */
  scream() {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== "running") return;
    const t = ctx.currentTime;
    const master = new GainNode(ctx, { gain: 0 });
    master.gain.setValueAtTime(0, t);
    master.gain.linearRampToValueAtTime(0.8, t + 0.03);
    master.gain.setValueAtTime(0.8, t + 0.5);
    master.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    const shaper = new WaveShaperNode(ctx, { curve: distortionCurve() });
    shaper.connect(master).connect(this.master!);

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
    this.counting.volume = this.volume;
    void this.counting.play().catch(() => {});
    return COUNTING_SECONDS[getLang()];
  }

  stopCounting() {
    this.counting?.pause();
    this.counting = null;
  }
}

const AMBIENCE_VOLUME = 0.45;
const BARK_SAMPLE_COUNT = 4;

/**
 * One synthesized bark: a harsh, pitch-bent voice (fundamental + rough subharmonic)
 * shaped by two mouth formants, with a breathy noise attack.
 */
function synthBark(ctx: AudioContext, out: AudioNode, t: number, pitch: number) {
  const dur = 0.16 + Math.random() * 0.05;
  const f0 = 430 * pitch;
  const voice = new OscillatorNode(ctx, { type: "sawtooth" });
  voice.frequency.setValueAtTime(f0 * 0.75, t);
  voice.frequency.exponentialRampToValueAtTime(f0 * 1.25, t + 0.035); // "w-"
  voice.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + dur); // "-oof"
  const rough = new OscillatorNode(ctx, { type: "square" });
  rough.frequency.setValueAtTime(f0 * 0.38, t);
  rough.frequency.exponentialRampToValueAtTime(f0 * 0.3, t + dur);
  const roughGain = new GainNode(ctx, { gain: 0.35 });
  const breath = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(ctx) });
  const breathGain = new GainNode(ctx, { gain: 0.6 });
  breathGain.gain.setValueAtTime(0.6, t);
  breathGain.gain.exponentialRampToValueAtTime(0.05, t + 0.06);

  const shaper = new WaveShaperNode(ctx, { curve: distortionCurve(), oversample: "2x" });
  const pre = new GainNode(ctx, { gain: 0.4 });
  const formant1 = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 950 * pitch, Q: 2.5 });
  const formant2 = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 2300 * pitch, Q: 4 });
  const formant2Gain = new GainNode(ctx, { gain: 0.5 });
  const body = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 4000 });
  const env = new GainNode(ctx, { gain: 0 });
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(1.4, t + 0.008);
  env.gain.setTargetAtTime(0.9, t + 0.02, 0.03);
  env.gain.setTargetAtTime(0, t + dur * 0.7, 0.03);

  voice.connect(pre);
  rough.connect(roughGain).connect(pre);
  breath.connect(breathGain).connect(pre);
  pre.connect(shaper);
  shaper.connect(formant1).connect(body);
  shaper.connect(formant2).connect(formant2Gain).connect(body);
  body.connect(env).connect(out);
  for (const node of [voice, rough, breath]) {
    node.start(t);
    node.stop(t + dur + 0.2);
  }
}

/** How long the player has to leave the house once the counting starts. */
const COUNTING_SECONDS = { es: 15.5, en: 12 }; // when the voice says "siete" / "seven"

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
