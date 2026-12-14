import * as THREE from "three";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";
import { FRAGMENTS } from "./content/fragments";
import { ITEM_LABELS, Items, type Pickup } from "./Items";
import { CATCH_DISTANCE, type PlayerNoise, Silbon, type SilbonState } from "./Silbon";
import { WhistleAudio } from "./WhistleAudio";
import { WORLD_LIMIT, World } from "./World";

const WALK_SPEED = 4; // meters per second
const RUN_SPEED = 6.5;
const CROUCH_SPEED = 1.8;
const EYE_HEIGHT = 1.7;
const CROUCH_EYE_HEIGHT = 1.0;
const PLAYER_RADIUS = 0.4;
const STAMINA_SECONDS = 5; // full sprint duration
const STAMINA_REGEN_PER_SECOND = 0.12;
const NIGHT_SECONDS = 480; // 18:00 → 06:00 in 8 real minutes
const BATTERY_SECONDS = 90; // full battery duration
const REACH = 2.4; // pick-up / interaction distance
const CHAPARRO_RANGE = 5;
const FRAGMENT_READ_SECONDS = 8;
const CODEX_KEY = "silbon.codex";

const NIGHT_COLOR = new THREE.Color(0x0a0d1a);
const DAWN_COLOR = new THREE.Color(0x6a5a7a);

export interface Inventory {
  matches: number;
  kerosene: number;
  aji: number;
  chaparro: number; // remaining uses
  bones: number;
}

export interface GameStatus {
  clock: string;
  stamina: number; // 0..1
  battery: number; // 0..1
  flashlightOn: boolean;
  inventory: Inventory;
  fragments: number; // collected this night
  firesLit: number;
  prompt: string | null; // "E — ..." hint
  message: string | null; // short feedback
  silbonState: SilbonState;
  silbonDistance: number;
}

export interface RunStats {
  won: boolean;
  survivedSeconds: number;
  score: number;
  clock: string;
  place: string;
  fragments: number;
  allFragments: boolean;
  inventory: Inventory;
  firesLit: number;
  nightProgress: number; // 0..1
  batteryEmpty: boolean;
}

export interface GameCallbacks {
  onLockChange: (locked: boolean) => void;
  onEnd: (stats: RunStats) => void;
  onStatus: (status: GameStatus) => void;
  onFragment: (index: number | null) => void; // null = close the reading panel
}

const emptyInventory = (): Inventory => ({ matches: 0, kerosene: 0, aji: 0, chaparro: 0, bones: 0 });

/**
 * One night in the llano: first-person movement, items, campfires, the chapel,
 * the night clock and El Silbón hunting the player.
 */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
  private controls: PointerLockControls;
  private clock = new THREE.Clock();
  private keys = new Set<string>();
  private frameId = 0;
  private world: World;
  private items: Items;
  private silbon = new Silbon(WORLD_LIMIT);
  private whistle = new WhistleAudio();
  private flashlight = new THREE.SpotLight(0xfff1d0, 0, 38, 0.45, 0.5, 1.2);

  // Night state
  private alive = true;
  private nightProgress = 0; // 0..1
  private survivedSeconds = 0;
  private stamina = 1;
  private exhausted = false;
  private battery = 1;
  private flashlightOn = false;
  private inventory = emptyInventory();
  private fragmentsThisNight = new Set<number>();
  private message: string | null = null;
  private messageTimer = 0;
  private readingTimer = 0;
  private statusTimer = 0;

  constructor(
    private container: HTMLElement,
    private callbacks: GameCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.world = new World(this.scene);
    this.items = new Items(this.scene, this.world);
    this.scene.add(this.silbon.mesh);

    // Flashlight attached to the camera.
    this.scene.add(this.camera);
    this.camera.add(this.flashlight);
    this.flashlight.position.set(0.3, -0.2, 0);
    this.camera.add(this.flashlight.target);
    this.flashlight.target.position.set(0, 0, -1);

    this.controls = new PointerLockControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener("lock", () => {
      this.whistle.start();
      callbacks.onLockChange(true);
    });
    this.controls.addEventListener("unlock", () => {
      this.whistle.suspend();
      callbacks.onLockChange(false);
    });

    this.reset();
    this.resize();
    window.addEventListener("resize", this.resize);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.loop();
  }

  /** Must be called from a user gesture (click). */
  lockPointer() {
    this.controls.lock();
  }

  /** Fragments ever read (persisted in the browser; later also in the player's account). */
  static loadCodex(): number[] {
    try {
      return JSON.parse(localStorage.getItem(CODEX_KEY) ?? "[]");
    } catch {
      return [];
    }
  }

  /** Starts a new night. */
  reset() {
    this.camera.position.set(0, EYE_HEIGHT, 0);
    this.camera.rotation.set(0, 0, 0);
    this.alive = true;
    this.nightProgress = 0;
    this.survivedSeconds = 0;
    this.stamina = 1;
    this.exhausted = false;
    this.battery = 1;
    this.setFlashlight(false);
    this.inventory = emptyInventory();
    this.fragmentsThisNight.clear();
    this.message = null;
    this.readingTimer = 0;
    this.world.resetNight();
    this.items.respawn(this.camera.position);
    this.silbon.reset(this.camera.position);
  }

  dispose() {
    cancelAnimationFrame(this.frameId);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.whistle.suspend();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private loop = () => {
    this.frameId = requestAnimationFrame(this.loop);
    const delta = Math.min(this.clock.getDelta(), 0.1);
    const time = this.clock.elapsedTime;
    const playing = this.controls.isLocked && this.alive;

    if (playing) this.tick(delta);
    this.world.update(time);
    this.items.update(time);
    this.whistle.update(this.camera, this.silbon.mesh.position, playing && this.silbon.state !== "dormant");
    this.reportStatus(delta);
    this.renderer.render(this.scene, this.camera);
  };

  private tick(delta: number) {
    this.survivedSeconds += delta;
    const allFiresLit = this.world.chapelLit;
    this.nightProgress = Math.min(1, this.nightProgress + (delta / NIGHT_SECONDS) * (allFiresLit ? 2 : 1));
    this.updateSky();

    const noise = this.move(delta);
    this.updateFlashlight(delta);
    this.silbon.update(delta, this.camera.position, {
      noise,
      flashlightOn: this.flashlightOn,
      speedMultiplier: 1 + this.nightProgress * 0.3,
      safeZones: this.world.safeZones(),
    });

    if (this.silbon.distanceTo(this.camera.position) < CATCH_DISTANCE) this.caught();
    if (this.nightProgress >= 1) this.end(true);

    if (this.messageTimer > 0 && (this.messageTimer -= delta) <= 0) this.message = null;
    if (this.readingTimer > 0 && (this.readingTimer -= delta) <= 0) this.callbacks.onFragment(null);
  }

  private move(delta: number): PlayerNoise {
    const forward = Number(this.keys.has("KeyW")) - Number(this.keys.has("KeyS"));
    const right = Number(this.keys.has("KeyD")) - Number(this.keys.has("KeyA"));
    const moving = forward !== 0 || right !== 0;
    const crouching = this.keys.has("KeyC") || this.keys.has("ControlLeft");
    const wantsRun = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const running = moving && wantsRun && !crouching && !this.exhausted;

    // Stamina: drains while running; once empty you must recover 30% before running again.
    if (running) {
      this.stamina = Math.max(0, this.stamina - delta / STAMINA_SECONDS);
      if (this.stamina === 0) this.exhausted = true;
    } else {
      this.stamina = Math.min(1, this.stamina + STAMINA_REGEN_PER_SECOND * delta);
      if (this.exhausted && this.stamina > 0.3) this.exhausted = false;
    }

    const speed = running ? RUN_SPEED : crouching ? CROUCH_SPEED : WALK_SPEED;
    const step = speed * delta;
    const length = Math.hypot(forward, right) || 1; // diagonal movement is not faster
    this.controls.moveForward((forward / length) * step);
    this.controls.moveRight((right / length) * step);

    const p = this.camera.position;
    this.world.resolveCollision(p, PLAYER_RADIUS);
    p.y = THREE.MathUtils.lerp(p.y, crouching ? CROUCH_EYE_HEIGHT : EYE_HEIGHT, Math.min(1, delta * 10));

    if (!moving) return "still";
    return running ? "run" : crouching ? "crouch" : "walk";
  }

  private updateFlashlight(delta: number) {
    if (!this.flashlightOn) return;
    this.battery = Math.max(0, this.battery - delta / BATTERY_SECONDS);
    if (this.battery === 0) {
      this.setFlashlight(false);
      this.say("La linterna se quedó sin batería");
    } else if (this.battery < 0.15) {
      // Low battery flicker.
      this.flashlight.intensity = Math.random() < 0.1 ? 5 : 40;
    }
  }

  private setFlashlight(on: boolean) {
    this.flashlightOn = on;
    this.flashlight.intensity = on ? 40 : 0;
  }

  private updateSky() {
    // The last 15% of the night slowly turns into dawn.
    const dawn = THREE.MathUtils.clamp((this.nightProgress - 0.85) / 0.15, 0, 1);
    const color = NIGHT_COLOR.clone().lerp(DAWN_COLOR, dawn);
    this.scene.background = color;
    (this.scene.fog as THREE.FogExp2).color.copy(color);
  }

  // ---------------------------------------------------------------- interaction

  /** What E would do right now (for the HUD prompt). */
  private currentAction(): { label: string; run: () => void } | null {
    const p = this.camera.position;
    const item = this.items.nearest(p, REACH);
    if (item) return { label: `E — recoger ${ITEM_LABELS[item.kind]}`, run: () => this.pickUp(item) };

    const fire = this.world.campfires.find((f) => !f.lit && f.position.distanceTo(p) < REACH + 1);
    if (fire) {
      return {
        label: "E — encender la fogata (fósforos + kerosene)",
        run: () => {
          if (this.inventory.matches === 0) return this.say("Necesitas fósforos");
          if (this.inventory.kerosene === 0) return this.say("Necesitas kerosene");
          this.inventory.kerosene--;
          fire.ignite();
          const lit = this.world.campfires.filter((f) => f.lit).length;
          if (lit === this.world.campfires.length) {
            this.world.lightChapel();
            this.say("Las velas de la capilla se encendieron. La noche pasa más rápido.");
          } else {
            this.say(`Fogata encendida (${lit}/${this.world.campfires.length}). Aquí no puede entrar.`);
          }
        },
      };
    }
    return null;
  }

  private pickUp(item: Pickup) {
    this.items.take(item);
    switch (item.kind) {
      case "matches":
        this.inventory.matches++;
        break;
      case "kerosene":
        this.inventory.kerosene++;
        break;
      case "aji":
        this.inventory.aji++;
        break;
      case "chaparro":
        this.inventory.chaparro += 2;
        break;
      case "battery":
        this.battery = Math.min(1, this.battery + 0.5);
        break;
      case "bone":
        this.inventory.bones++;
        this.silbon.attract(this.camera.position);
        this.say("Algo en la oscuridad ha oído el hueso...");
        return;
      case "fragment":
        this.readFragment(item.fragmentIndex!);
        return;
    }
    this.say(`Recogiste ${ITEM_LABELS[item.kind]}`);
  }

  private readFragment(index: number) {
    this.fragmentsThisNight.add(index);
    const codex = new Set(Game.loadCodex());
    codex.add(index);
    try {
      localStorage.setItem(CODEX_KEY, JSON.stringify([...codex]));
    } catch {
      // Storage unavailable (private mode): the codex just won't persist.
    }
    this.silbon.freeze(FRAGMENT_READ_SECONDS - 2);
    this.readingTimer = FRAGMENT_READ_SECONDS;
    this.callbacks.onFragment(index);
  }

  private useChaparro() {
    if (this.inventory.chaparro === 0) return this.say("No tienes chaparro");
    if (this.silbon.distanceTo(this.camera.position) > CHAPARRO_RANGE) return this.say("Está demasiado lejos");
    this.inventory.chaparro--;
    this.silbon.knockBack(this.camera.position, 25);
    this.silbon.freeze(3);
    this.say("¡Chaparrazo! Huyó al llano.");
  }

  private caught() {
    if (this.inventory.aji > 0) {
      this.inventory.aji--;
      this.silbon.knockBack(this.camera.position, 20);
      this.silbon.freeze(5);
      this.say("¡El ají lo hizo retroceder!");
      return;
    }
    this.end(false);
  }

  private end(won: boolean) {
    if (!this.alive) return; // caught and dawn in the same frame
    this.alive = false;
    this.callbacks.onFragment(null);
    const fragments = this.fragmentsThisNight.size;
    const allFragments = fragments === FRAGMENTS.length;
    const fires = this.world.campfires.filter((f) => f.lit).length;
    const score =
      Math.round(this.survivedSeconds) +
      fragments * 100 +
      this.inventory.bones * 50 +
      fires * 150 +
      (won ? 1000 : 0) +
      (won && allFragments ? 2000 : 0);

    this.callbacks.onEnd({
      won,
      survivedSeconds: Math.round(this.survivedSeconds),
      score,
      clock: this.clockString(),
      place: this.world.describePlace(this.camera.position),
      fragments,
      allFragments,
      inventory: { ...this.inventory },
      firesLit: fires,
      nightProgress: this.nightProgress,
      batteryEmpty: this.battery === 0,
    });
    this.controls.unlock();
  }

  private say(text: string) {
    this.message = text;
    this.messageTimer = 3;
  }

  private clockString() {
    const totalMinutes = 18 * 60 + Math.floor(this.nightProgress * 12 * 60);
    const h = Math.floor(totalMinutes / 60) % 24;
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, "0")}:${String(m - (m % 10)).padStart(2, "0")}`;
  }

  /** Throttled HUD updates (React does not need 60 updates per second). */
  private reportStatus(delta: number) {
    this.statusTimer += delta;
    if (this.statusTimer < 0.1) return;
    this.statusTimer = 0;
    this.callbacks.onStatus({
      clock: this.clockString(),
      stamina: this.stamina,
      battery: this.battery,
      flashlightOn: this.flashlightOn,
      inventory: { ...this.inventory },
      fragments: this.fragmentsThisNight.size,
      firesLit: this.world.campfires.filter((f) => f.lit).length,
      prompt: this.alive ? (this.currentAction()?.label ?? null) : null,
      message: this.message,
      silbonState: this.silbon.state,
      silbonDistance: this.silbon.distanceTo(this.camera.position),
    });
  }

  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.container;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (!this.controls.isLocked || !this.alive || e.repeat) return;
    if (e.code === "KeyE") this.currentAction()?.run();
    if (e.code === "KeyF") {
      if (this.battery > 0) this.setFlashlight(!this.flashlightOn);
      else this.say("Sin batería");
    }
    if (e.code === "KeyQ") this.useChaparro();
  };

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
}
