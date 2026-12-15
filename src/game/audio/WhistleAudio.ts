import * as THREE from "three";

// Do-re-mi-fa-sol-la-si, one octave up (C6..B6): a human whistle range.
const NOTES = [1046.5, 1174.7, 1318.5, 1396.9, 1568.0, 1760.0, 1975.5];
const NOTE_SECONDS = 0.38;
const PHRASE_GAP_SECONDS = 5;

const NEAR = 5;
const FAR = 60;
const SILENT_BEYOND = 95;

/**
 * El Silbón's whistle with the legend's inverted rule:
 * direction is honest (3D panning), but loudness is inverted —
 * loud when he is far, faint when he is close.
 */
export class WhistleAudio {
  private ctx: AudioContext | null = null;
  private panner!: PannerNode;
  private distanceGain!: GainNode;
  private master!: GainNode;
  private volume = 1;
  private nextPhraseAt = 0;

  /** Master volume from the settings, 0..1. */
  setVolume(volume: number) {
    this.volume = volume;
    if (this.master) this.master.gain.value = volume;
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    this.ctx = new AudioContext();
    this.panner = new PannerNode(this.ctx, {
      panningModel: "HRTF",
      distanceModel: "linear",
      rolloffFactor: 0, // we handle loudness ourselves (inverted)
    });
    this.distanceGain = new GainNode(this.ctx, { gain: 0 });
    this.master = new GainNode(this.ctx, { gain: this.volume });
    this.panner.connect(this.distanceGain).connect(this.master).connect(this.ctx.destination);
    this.nextPhraseAt = this.ctx.currentTime + 1;
  }

  suspend() {
    void this.ctx?.suspend();
  }

  /** Call every frame with the listener (camera) and Silbón positions. */
  update(camera: THREE.Camera, silbonPosition: THREE.Vector3, active: boolean) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;

    const listener = ctx.listener;
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    const p = camera.position;
    if (listener.positionX) {
      listener.positionX.value = p.x;
      listener.positionY.value = p.y;
      listener.positionZ.value = p.z;
      listener.forwardX.value = forward.x;
      listener.forwardY.value = forward.y;
      listener.forwardZ.value = forward.z;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    } else {
      listener.setPosition(p.x, p.y, p.z);
      listener.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
    }
    this.panner.positionX.value = silbonPosition.x;
    this.panner.positionY.value = 2.7;
    this.panner.positionZ.value = silbonPosition.z;

    const distance = Math.hypot(p.x - silbonPosition.x, p.z - silbonPosition.z);
    this.distanceGain.gain.setTargetAtTime(active ? invertedGain(distance) : 0, ctx.currentTime, 0.2);

    if (active && ctx.currentTime >= this.nextPhraseAt) {
      this.playPhrase(ctx.currentTime);
      this.nextPhraseAt = ctx.currentTime + NOTES.length * NOTE_SECONDS + PHRASE_GAP_SECONDS + Math.random() * 3;
    }
  }

  /** Breaks the pause between phrases: he whistles right now (after the final night's silence). */
  whistleNow() {
    if (this.ctx) this.nextPhraseAt = this.ctx.currentTime;
  }

  private playPhrase(at: number) {
    const ctx = this.ctx!;
    const osc = new OscillatorNode(ctx, { type: "sine", frequency: NOTES[0] });
    const vibrato = new OscillatorNode(ctx, { frequency: 5.5 });
    const vibratoDepth = new GainNode(ctx, { gain: 18 });
    const envelope = new GainNode(ctx, { gain: 0 });

    vibrato.connect(vibratoDepth).connect(osc.frequency);
    osc.connect(envelope).connect(this.panner);

    NOTES.forEach((freq, i) => {
      const t = at + i * NOTE_SECONDS;
      osc.frequency.setTargetAtTime(freq, t, 0.03); // slight glide between notes
      envelope.gain.setTargetAtTime(0.35, t, 0.02);
      envelope.gain.setTargetAtTime(0.12, t + NOTE_SECONDS * 0.75, 0.03);
    });
    const end = at + NOTES.length * NOTE_SECONDS;
    envelope.gain.setTargetAtTime(0, end, 0.08);

    osc.start(at);
    vibrato.start(at);
    osc.stop(end + 0.5);
    vibrato.stop(end + 0.5);
  }
}

/** Close → faint, far → loud, very far → silent. */
function invertedGain(distance: number) {
  const t = THREE.MathUtils.clamp((distance - NEAR) / (FAR - NEAR), 0, 1);
  const fadeOut = distance > SILENT_BEYOND ? Math.max(0, 1 - (distance - SILENT_BEYOND) / 20) : 1;
  return (0.08 + 0.92 * t) * fadeOut;
}
