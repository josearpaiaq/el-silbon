import * as THREE from "three";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";
import { t } from "../core/i18n";
import { FRAGMENT_COUNT, fragments } from "./data/fragments";
import { type ItemKind, Items, type Pickup } from "./world/Items";
import { PostFx } from "./render/PostFx";
import { CATCH_DISTANCE, type PlayerNoise, Silbon, type SilbonState } from "./silbon/Silbon";
import { SoundFx } from "./audio/SoundFx";
import { Apparition } from "./silbon/Apparition";
import { createFlashlightModel, createPlayerBody } from "./player/models";
import { WhistleAudio } from "./audio/WhistleAudio";
import { onSettings } from "../core/settings";
import { NIGHT_COUNT, nightConfig } from "./data/nights";
import type { Campfire } from "./world/Campfire";
import type { House } from "./world/House";
import { FIRES_FOR_CHAPEL, type PlaceId, WORLD_LIMIT, World } from "./world/World";

const WALK_SPEED = 4; // meters per second
const RUN_SPEED = 6.5;
const CROUCH_SPEED = 1.8;
const EYE_HEIGHT = 1.7;
const CROUCH_EYE_HEIGHT = 1.0;
const PLAYER_RADIUS = 0.4;
const STAMINA_SECONDS = 5; // full sprint duration
const STAMINA_REGEN_PER_SECOND = 0.12;
const BATTERY_SECONDS = 90; // full battery duration
const REACH = 2.4; // interaction distance (campfires, house doors)
const PICKUP_RADIUS = 1.6; // items are picked up automatically when you walk over them
const CHAPARRO_RANGE = 5;
const SCARE_SECONDS = 1.4; // jump scare before the end screen
const HIDE_SAFE_SECONDS = 15; // hiding longer than this triggers the bone counting
const MINIMAP_RANGE = 60; // meters shown around the player
const ITEM_ICONS: Record<ItemKind, string> = {
  matches: "🧰",
  kerosene: "🛢️",
  aji: "🌶️",
  chaparro: "🪢",
  battery: "🔋",
  bone: "🦴",
  fragment: "📜",
};
const HIDE_COOLDOWN_SECONDS = 10;
const CODEX_KEY = "silbon.codex";

const NIGHT_COLOR = new THREE.Color(0x121a30);
const DAWN_COLOR = new THREE.Color(0x6a5a7a);
// The dawn race: at RACE_AT of the night the chapel bells ring and you must run there.
const RACE_AT = 0.9; // 04:48
const RACE_MARGIN = 1.5; // time to reach the door running straight, times this...
const RACE_EXTRA = 8; // ...plus this many seconds
const RACE_SECONDS: [number, number] = [20, 100];
const RACE_HEAD_START = 30; // he starts at most this far behind you
const RACE_SILBON_SPEED = RUN_SPEED * 0.85; // close behind, but you can outrun him
const DOOR_OPENS_WITHIN = 14; // the chapel door swings open as you approach
const CANDLE_SECONDS = 0.35; // the finale: candles light up one by one...
const FINALE_HOLD = 2.5; // ...then a moment of peace before the end screen
const CHAPEL_BONUS = 1500;
const BLOOD_NIGHT_COLOR = new THREE.Color(0x24131c); // final night: the blood moon tints the sky
const SILENCE_SECONDS = 6; // final night: the llano goes quiet while he closes in...
const SILENCE_COOLDOWN = 40; // ...not more often than this
const SILENCE_RANGE: [number, number] = [18, 35]; // he is stalking you from this close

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
  hidden: boolean;
  counting: boolean;
  scaring: boolean;
  objective: string;
  safe: boolean;
  silbonState: SilbonState;
  silbonDistance: number;
  night: number;
  /** Fragment shown on screen right after picking it up, if any. */
  reading: number | null;
}

export interface RunStats {
  won: boolean;
  survivedSeconds: number;
  score: number;
  clock: string;
  place: PlaceId;
  fragments: number;
  allFragments: boolean;
  inventory: Inventory;
  firesLit: number;
  nightProgress: number; // 0..1
  batteryEmpty: boolean;
  countedAtDoor: boolean;
  night: number;
}

export interface GameCallbacks {
  onLockChange: (locked: boolean) => void;
  onEnd: (stats: RunStats) => void;
  onStatus: (status: GameStatus) => void;
  /** L pressed: pause and open the legend, focused on this fragment (null = the first one). */
  onOpenLegend: (focus: number | null) => void;
}

const emptyInventory = (): Inventory => ({ matches: 0, kerosene: 0, aji: 0, chaparro: 0, bones: 0 });

/**
 * One night in the llano: first/third-person movement, items, campfires, the chapel,
 * hiding in houses, guard dogs, the night clock and El Silbón hunting the player.
 */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private postFx: PostFx;
  private scene = new THREE.Scene();
  /** First-person "head": moved by the controls, carries the flashlight and the audio listener. */
  private camera = new THREE.PerspectiveCamera(70, 1, 0.05, 500);
  /** Over-the-shoulder camera used in third-person mode. */
  private followCamera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
  /** Camera used while looking back over the shoulder (Space). */
  private lookCamera = new THREE.PerspectiveCamera(70, 1, 0.05, 500);
  private lookBack = 0; // 0 = looking forward, 1 = fully turned around
  /** Flashlight in your hand (first person) and in the llanero's hand (third person). */
  private flashlightViewModel = createFlashlightModel(true);
  private flashlightInHand = createFlashlightModel(false);
  private thirdPerson = false;
  private player = createPlayerBody();
  private body = this.player.root;
  /** Walk cycle: phase advances with the distance walked. */
  private stridePhase = 0;
  private strideAmount = 0; // 0 = standing, 1 = full sprint
  private lastPosition = new THREE.Vector3();
  private controls: PointerLockControls;
  private clock = new THREE.Clock();
  private keys = new Set<string>();
  private frameId = 0;
  private world: World;
  private items: Items;
  private silbon = new Silbon(WORLD_LIMIT);
  private apparition = new Apparition();
  private silenceLeft = 0;
  /** The dawn race (seconds left until sunrise) and the finale inside the chapel. */
  private race: { left: number; total: number } | null = null;
  private finale: { time: number } | null = null;
  private reachedChapel = false;
  private wadeTimer = 0;
  private silenceCooldown = 0;
  private whistle = new WhistleAudio();
  private sound = new SoundFx();
  private unsubscribeSettings: () => void;
  private flashlight = new THREE.SpotLight(0xfff1d0, 0, 38, 0.45, 0.5, 1.2);
  /** A candle inside the house you hide in (one shared light, moved from house to house). */
  private candle = new THREE.PointLight(0xffa860, 0, 7, 1.5);

  // Night state
  private alive = true;
  private ended = false;
  /** Jump scare in progress (he caught you): the end screen comes after it. */
  private scare: { time: number; countedAtDoor: boolean; base: THREE.Vector3 } | null = null;
  /** Campaign night being played, 1..NIGHT_COUNT. */
  night = 1;
  /** Last fragment picked up this night (L opens the legend on it). */
  private lastFragment: number | null = null;
  /** Fragment shown on screen right after picking it up (the night keeps running), and for how long. */
  private reading: { index: number; timeLeft: number } | null = null;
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
  private statusTimer = 0;
  // Hiding
  private minimap = document.createElement("canvas");
  private showMinimap = true;
  /** Seconds left of the current look at the minimap, and until it can be opened again. */
  private mapLeft = 0;
  private mapCooldown = 0;
  /** Campfires lit at least once tonight: they count for the chapel even after they burn out. */
  private firesThisNight = new Set<Campfire>();
  private hiddenIn: House | null = null;
  private hiddenTime = 0;
  private hideCooldown = 0;
  private countingLeft = 0; // > 0 while the bones are being counted at the door

  constructor(
    private container: HTMLElement,
    private callbacks: GameCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.postFx = new PostFx(this.renderer, this.scene, this.camera);
    this.minimap.className = "minimap";
    this.minimap.width = this.minimap.height = 180;
    container.appendChild(this.minimap);

    this.world = new World(this.scene);
    this.items = new Items(this.scene, this.world);
    this.scene.add(this.silbon.mesh, this.apparition.mesh, this.body, this.candle);
    this.body.visible = false;

    // Flashlight attached to the head camera.
    this.scene.add(this.camera);
    this.camera.add(this.flashlight);
    this.flashlight.position.set(0.3, -0.2, -0.8); // ahead of the body, so it never lights the player model
    this.camera.add(this.flashlight.target);
    this.flashlightViewModel.position.set(0.3, -0.3, -0.6);
    this.flashlightViewModel.rotation.set(-Math.PI / 2 + 0.12, 0, 0.18); // points forward, slightly tilted
    this.flashlightViewModel.scale.setScalar(0.85);
    this.camera.add(this.flashlightViewModel);
    this.flashlightInHand.position.set(0, -0.68, 0.06);
    this.flashlightInHand.rotation.x = Math.PI / 2; // points where the llanero faces
    this.player.arms[0].add(this.flashlightInHand); // right hand
    this.flashlight.target.position.set(0, 0, -6);

    this.controls = new PointerLockControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener("lock", () => {
      this.whistle.start();
      this.sound.start();
      callbacks.onLockChange(true);
    });
    this.controls.addEventListener("unlock", () => {
      this.whistle.suspend();
      this.sound.pause();
      callbacks.onLockChange(false);
    });
    this.unsubscribeSettings = onSettings((s) => {
      this.controls.pointerSpeed = s.sensitivity;
      this.whistle.setVolume(s.volume);
      this.sound.setVolume(s.volume);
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
    // Browsers may refuse (e.g. right after leaving, or from the Esc key): just stay paused.
    void Promise.resolve(this.renderer.domElement.requestPointerLock()).catch(() => {});
  }

  unlockPointer() {
    this.controls.unlock();
  }

  /** Fragments ever read (persisted in the browser). */
  static loadCodex(): number[] {
    try {
      return JSON.parse(localStorage.getItem(CODEX_KEY) ?? "[]");
    } catch {
      return [];
    }
  }

  /** Starts a night of the campaign (default: replay the current one). */
  reset(night = this.night) {
    this.night = Math.min(Math.max(night, 1), NIGHT_COUNT);
    this.camera.position.set(0, EYE_HEIGHT, 0);
    this.camera.rotation.set(0, 0, 0);
    this.lastPosition.copy(this.camera.position);
    this.alive = true;
    this.ended = false;
    this.scare = null;
    this.lastFragment = null;
    this.reading = null;
    this.showMinimap = true; // a first look to get your bearings
    this.mapLeft = nightConfig(this.night).mapSeconds;
    this.mapCooldown = 0;
    this.firesThisNight.clear();
    this.nightProgress = 0;
    this.survivedSeconds = 0;
    this.stamina = 1;
    this.exhausted = false;
    this.battery = 1;
    this.setFlashlight(false);
    this.inventory = { ...emptyInventory(), matches: 1 }; // you always carry matches
    this.fragmentsThisNight.clear();
    this.say(t(this.night === 1 ? "msg.intro" : "msg.introLater"), 9);
    this.hiddenIn = null;
    this.candle.intensity = 0;
    this.hiddenTime = 0;
    this.hideCooldown = 0;
    this.countingLeft = 0;
    this.sound.stopCounting();
    this.world.resetNight();
    this.world.setBloodMoon(nightConfig(this.night).dread);
    this.updateSky();
    this.apparition.reset();
    this.race = null;
    this.finale = null;
    this.reachedChapel = false;
    this.wadeTimer = 0;
    this.silenceLeft = 0;
    this.silenceCooldown = SILENCE_COOLDOWN / 2;
    this.sound.setHush(false);
    this.items.respawn(this.camera.position, nightConfig(this.night).spawn);
    this.silbon.reset(this.camera.position, nightConfig(this.night).dormantSeconds);
  }

  dispose() {
    cancelAnimationFrame(this.frameId);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.whistle.suspend();
    this.sound.pause();
    this.unsubscribeSettings();
    this.controls.dispose();
    this.postFx.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.minimap.remove();
  }

  private loop = () => {
    this.frameId = requestAnimationFrame(this.loop);
    const delta = Math.min(this.clock.getDelta(), 0.1);
    const time = this.clock.elapsedTime;
    const playing = this.controls.isLocked && this.alive;

    if (playing) this.tick(delta);
    if (this.scare) this.updateScare(delta);
    this.world.update(time);
    this.items.update(time);
    this.whistle.update(
      this.camera,
      this.silbon.mesh.position,
      playing && this.silbon.state !== "dormant" && this.silenceLeft <= 0,
    );
    this.reportStatus(delta);
    // Hold Space to look back over your shoulder (smooth 180° turn).
    const wantsLookBack = this.keys.has("Space") && this.alive && !this.scare;
    this.lookBack = THREE.MathUtils.clamp(this.lookBack + (wantsLookBack ? delta : -delta) * 6, 0, 1);
    this.render(time);
  };

  private tick(delta: number) {
    this.survivedSeconds += delta;
    if (this.race) {
      // From the bells on, the clock is set by how far you were from the chapel.
      this.race.left -= delta;
      this.nightProgress = RACE_AT + (1 - RACE_AT) * (1 - Math.max(0, this.race.left) / this.race.total);
    } else if (!this.finale) {
      const rate = this.world.chapelLit ? 2 : 1;
      this.nightProgress = Math.min(RACE_AT, this.nightProgress + (delta / nightConfig(this.night).seconds) * rate);
      if (this.nightProgress >= RACE_AT) this.startRace();
    }
    this.updateSky();
    if (this.finale) return this.updateFinale(delta);

    const noise = this.hiddenIn ? "still" : this.move(delta);
    this.animateBody(delta);
    if (!this.hiddenIn) {
      // Everything is picked up by walking over it, except bones: those are a risky choice (E).
      const item = this.items.nearest(this.camera.position, PICKUP_RADIUS, (i) => i.kind !== "bone");
      if (item) this.pickUp(item);
    }
    this.updateFlashlight(delta);
    this.updateHiding(delta);
    this.updateDogs(delta);

    const safeZones = this.world.safeZones();
    if (this.hiddenIn) safeZones.push({ x: this.hiddenIn.position.x, z: this.hiddenIn.position.z, r: 5 });
    this.silbon.update(delta, this.camera.position, {
      noise,
      flashlightOn: this.flashlightOn,
      speedMultiplier: nightConfig(this.night).silbonSpeed * (1 + this.nightProgress * 0.3),
      perception: nightConfig(this.night).perception,
      safeZones,
      hunting: !!this.race,
      maxSpeed: this.race ? RACE_SILBON_SPEED : undefined,
    });
    if (this.race) this.updateRace();

    // Inside a safe zone he can't touch you; while he backs away (ají, chaparro) he can't either.
    const playerSafe = safeZones.some((z) => Math.hypot(this.camera.position.x - z.x, this.camera.position.z - z.z) < z.r);
    this.updateDread(delta, playerSafe);
    if (this.finale) return;
    if (this.nightProgress >= 1) this.dawn(playerSafe);
    else if (!this.hiddenIn && !playerSafe && !this.silbon.retreating && this.silbon.distanceTo(this.camera.position) < CATCH_DISTANCE) this.caught();

    if (this.messageTimer > 0 && (this.messageTimer -= delta) <= 0) this.message = null;
    if (this.reading && (this.reading.timeLeft -= delta) <= 0) this.reading = null;
    for (const fire of this.world.campfires) {
      if (fire.burn(delta) && fire.position.distanceTo(this.camera.position) < 20) this.say(t("msg.fireOut"), 5);
    }
    if (this.showMinimap && (this.mapLeft -= delta) <= 0) this.closeMap();
    else if (!this.showMinimap) this.mapCooldown = Math.max(0, this.mapCooldown - delta);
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
      // At dawn you run on fear alone: no stamina drain during the race to the chapel.
      if (!this.race) this.stamina = Math.max(0, this.stamina - delta / STAMINA_SECONDS);
      if (this.stamina === 0) this.exhausted = true;
    } else {
      this.stamina = Math.min(1, this.stamina + STAMINA_REGEN_PER_SECOND * delta);
      if (this.exhausted && this.stamina > 0.3) this.exhausted = false;
    }

    // Wading through an estero: slower, lower, and every step splashes.
    const p = this.camera.position;
    const depth = this.world.waterDepthAt(p.x, p.z);
    const speed = (running ? RUN_SPEED : crouching ? CROUCH_SPEED : WALK_SPEED) * (1 - 0.45 * depth);
    const step = speed * delta;
    if (moving && depth > 0.05 && (this.wadeTimer -= delta) <= 0) {
      this.world.ripple(p.x, p.z);
      this.sound.splash(running ? 0.8 : 0.5);
      this.wadeTimer = running ? 0.3 : 0.5;
    }
    const length = Math.hypot(forward, right) || 1; // diagonal movement is not faster
    this.controls.moveForward((forward / length) * step);
    this.controls.moveRight((right / length) * step);

    this.world.resolveCollision(p, PLAYER_RADIUS);
    const eye = (crouching ? CROUCH_EYE_HEIGHT : EYE_HEIGHT) - 0.35 * depth;
    p.y = THREE.MathUtils.lerp(p.y, eye, Math.min(1, delta * 10));

    if (!moving) return "still";
    return running ? "run" : crouching ? "crouch" : "walk";
  }

  /** Procedural walk/run cycle from the real speed (legs and arms swing, torso leans, body bobs). */
  private animateBody(delta: number) {
    const p = this.camera.position;
    const speed = Math.hypot(p.x - this.lastPosition.x, p.z - this.lastPosition.z) / Math.max(delta, 0.001);
    this.lastPosition.copy(p);
    const target = THREE.MathUtils.clamp(speed / RUN_SPEED, 0, 1);
    this.strideAmount = THREE.MathUtils.lerp(this.strideAmount, target, Math.min(1, delta * 10));
    this.stridePhase += speed * delta * 2.2;

    const swing = Math.sin(this.stridePhase) * (0.25 + this.strideAmount * 0.75) * Math.min(1, this.strideAmount * 4);
    const [legL, legR] = this.player.legs;
    const [armL, armR] = this.player.arms;
    legL.rotation.x = swing;
    legR.rotation.x = -swing;
    armL.rotation.x = -swing * 0.9;
    armR.rotation.x = swing * 0.9;
    this.player.upper.rotation.x = this.strideAmount * 0.25; // leans forward when running
    this.player.root.userData.bob = Math.abs(Math.sin(this.stridePhase)) * 0.06 * this.strideAmount;
  }

  private updateFlashlight(delta: number) {
    if (!this.flashlightOn) return;
    this.battery = Math.max(0, this.battery - delta / BATTERY_SECONDS);
    if (this.battery === 0) {
      this.setFlashlight(false);
      this.say(t("msg.noBattery"));
    } else if (this.battery < 0.15) {
      // Low battery flicker.
      this.flashlight.intensity = Math.random() < 0.1 ? 5 : 40;
    }
  }

  private setFlashlight(on: boolean) {
    this.flashlightOn = on;
    this.flashlight.intensity = on ? 40 : 0;
    this.flashlightViewModel.visible = on;
    this.flashlightInHand.visible = on;
  }

  /**
   * The bells ring: run to the chapel. Time until sunrise is set from how far you are from its
   * door (running straight there, with a margin), so dawn never comes halfway nor makes you wait.
   */
  private startRace() {
    const p = this.camera.position;
    const door = this.world.chapel.doorPoint;
    const distance = Math.hypot(p.x - door.x, p.z - door.z);
    const [min, max] = RACE_SECONDS;
    const seconds = THREE.MathUtils.clamp((distance / RUN_SPEED) * RACE_MARGIN + RACE_EXTRA, min, max);
    this.race = { left: seconds, total: seconds };
    this.sound.bells();
    this.say(t("msg.bells"), 6);
    this.showMinimap = true; // the chapel stays on the map during the race
    this.mapLeft = seconds + 5;
    this.apparition.vanish();
    this.silenceLeft = 0;
    this.sound.setHush(false);
    // He comes for you, from behind, close enough to be seen.
    if (!this.silbon.retreating && this.silbon.distanceTo(p) > RACE_HEAD_START) {
      const away = new THREE.Vector3(p.x - door.x, 0, p.z - door.z).normalize();
      this.silbon.hunt(new THREE.Vector3(p.x, 0, p.z).addScaledVector(away, RACE_HEAD_START));
    } else this.silbon.hunt(this.silbon.mesh.position);
  }

  private updateRace() {
    const p = this.camera.position;
    const chapel = this.world.chapel;
    if (Math.hypot(p.x - chapel.doorPoint.x, p.z - chapel.doorPoint.z) < DOOR_OPENS_WITHIN) chapel.openDoor();
    if (chapel.contains(p)) this.startFinale();
  }

  /** Inside the chapel: the door closes behind you, the candles light up, the sun rises. */
  private startFinale() {
    this.race = null;
    this.finale = { time: 0 };
    this.reachedChapel = true;
    this.world.chapel.closeDoor();
    this.silbon.freeze(Infinity);
    this.silbon.mesh.visible = false;
    this.sound.bells(3);
    this.say(t("msg.chapelSafe"), 6);
  }

  private updateFinale(delta: number) {
    const finale = this.finale!;
    finale.time += delta;
    this.nightProgress = Math.min(1, this.nightProgress + delta / 5);
    this.world.chapel.lightCandles(Math.floor(finale.time / CANDLE_SECONDS));
    this.animateBody(delta);
    if (this.messageTimer > 0 && (this.messageTimer -= delta) <= 0) this.message = null;
    if (finale.time > this.world.chapel.candleCount * CANDLE_SECONDS + FINALE_HOLD) this.end(true);
  }

  /** Sunrise caught you outside the chapel: safe only by a fire or hidden; in the open, he takes you. */
  private dawn(playerSafe: boolean) {
    if (this.hiddenIn || playerSafe) this.end(true);
    else this.die();
  }

  /**
   * The final night only: harmless apparitions at the edge of your sight, and the silence:
   * when he stalks you from close by, the whistle and the crickets stop... until he whistles again.
   */
  private updateDread(delta: number, playerSafe: boolean) {
    if (!nightConfig(this.night).dread) return;
    const distance = this.silbon.distanceTo(this.camera.position);
    const calm = !this.hiddenIn && this.reading === null && this.silbon.state !== "chase" && distance > 30;
    this.apparition.update(delta, this.camera, calm && this.nightProgress < 0.85);

    if (this.silenceLeft > 0) {
      if ((this.silenceLeft -= delta) > 0) return;
      this.sound.setHush(false);
      this.whistle.whistleNow();
      this.silenceCooldown = SILENCE_COOLDOWN;
      return;
    }
    if ((this.silenceCooldown -= delta) > 0) return;
    const [near, far] = SILENCE_RANGE;
    if (this.silbon.state === "stalk" && distance > near && distance < far && !this.hiddenIn && !playerSafe) {
      this.silenceLeft = SILENCE_SECONDS;
      this.sound.setHush(true);
      this.silbon.attract(this.camera.position);
    }
  }

  private updateSky() {
    // The last 15% of the night slowly turns into dawn.
    const dawn = THREE.MathUtils.clamp((this.nightProgress - 0.85) / 0.15, 0, 1);
    const night = nightConfig(this.night).dread ? BLOOD_NIGHT_COLOR : NIGHT_COLOR;
    const color = night.clone().lerp(DAWN_COLOR, dawn);
    this.scene.background = color;
    (this.scene.fog as THREE.FogExp2).color.copy(color);
  }

  // ---------------------------------------------------------------- houses & dogs

  private updateHiding(delta: number) {
    if (this.hideCooldown > 0) this.hideCooldown -= delta;
    if (!this.hiddenIn) return;
    this.hiddenTime += delta;

    if (this.countingLeft > 0) {
      this.countingLeft -= delta;
      if (this.countingLeft <= 0) this.die(true); // nobody heard the counting in time
    } else if (this.hiddenTime > HIDE_SAFE_SECONDS) {
      // The legend: he drops his sack at the door and counts the bones.
      this.countingLeft = this.sound.startCounting();
      this.say(t("msg.counting"), this.countingLeft);
    }
  }

  private hide(house: House) {
    this.hiddenIn = house;
    this.hiddenTime = 0;
    this.setFlashlight(false);
    // Crouched in the back corner of the room, watching the open doorway.
    this.camera.position.set(house.position.x + 0.8, EYE_HEIGHT - 0.4, house.position.z - 1.5);
    this.camera.lookAt(house.door.x, 1.0, house.door.z + 6);
    if (house.doorMesh) house.doorMesh.visible = false;
    this.candle.position.set(house.position.x - 1.6, 0.9, house.position.z - 1.6);
    this.candle.intensity = 4;
    this.say(t("msg.hidden"));
  }

  private leaveHouse() {
    const house = this.hiddenIn!;
    if (house.doorMesh) house.doorMesh.visible = true;
    this.candle.intensity = 0;
    const wasCounting = this.countingLeft > 0;
    this.hiddenIn = null;
    this.countingLeft = 0;
    this.hideCooldown = HIDE_COOLDOWN_SECONDS;
    this.sound.stopCounting();
    this.camera.position.set(house.door.x, EYE_HEIGHT, house.door.z);
    if (wasCounting) {
      // You heard him: he was right there at the door.
      this.silbon.placeNear(house.door, 9);
      this.silbon.freeze(1.5);
    }
  }

  private updateDogs(delta: number) {
    const { started, tired } = this.world.updateDogs(delta, this.silbon.mesh.position);
    for (const house of this.world.houses) {
      if (!house.barking) continue;
      // Bark every ~0.9 s; louder when the player is close to the dog.
      if (Math.random() < delta / 0.9) {
        const d = house.position.distanceTo(new THREE.Vector3(this.camera.position.x, 0, this.camera.position.z));
        this.sound.bark(THREE.MathUtils.clamp(1 - d / 70, 0, 1));
      }
    }
    if (started.length) this.say(t("msg.dogBarks"));
    if (tired.length) this.say(t("msg.dogTired"));
  }

  // ---------------------------------------------------------------- interaction

  /** What E would do right now (for the HUD prompt). */
  private currentAction(): { label: string; run: () => void } | null {
    if (this.hiddenIn) return { label: t("prompt.leave"), run: () => this.leaveHouse() };

    const p = this.camera.position;
    const bone = this.items.nearest(p, REACH, (i) => i.kind === "bone");
    if (bone) return { label: t("prompt.bone"), run: () => this.pickUp(bone) };

    const fire = this.world.campfires.find((f) => !f.lit && f.position.distanceTo(p) < REACH + 1);
    if (fire) {
      return {
        label: t("prompt.campfire"),
        run: () => {
          if (this.inventory.matches === 0) return this.say(t("msg.needMatches"));
          if (this.inventory.kerosene === 0) return this.say(t("msg.needKerosene"));
          this.inventory.kerosene--;
          fire.ignite(nightConfig(this.night).fireSeconds);
          const relit = this.firesThisNight.has(fire);
          this.firesThisNight.add(fire);
          const lit = this.firesThisNight.size;
          if (relit) {
            this.say(t("msg.fireRelit"));
          } else if (lit === FIRES_FOR_CHAPEL) {
            this.world.lightChapel();
            this.say(t("msg.chapelLit"), 5);
          } else if (lit < FIRES_FOR_CHAPEL) {
            this.say(t("msg.fireLit", { lit, total: FIRES_FOR_CHAPEL }), 5);
          } else {
            this.say(t("msg.fireExtra"));
          }
        },
      };
    }

    const house = this.world.houses.find((h) => Math.hypot(h.door.x - p.x, h.door.z - p.z) < REACH);
    if (house && this.hideCooldown <= 0) return { label: t("prompt.hide"), run: () => this.hide(house) };
    if (this.reading) return { label: t("prompt.closeFragment"), run: () => (this.reading = null) };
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
        this.say(t("msg.boneHeard"));
        return;
      case "fragment":
        this.readFragment(item.fragmentIndex!);
        return;
    }
    this.say(t("msg.picked", { item: t(`item.${item.kind}`) }));
  }

  /** Fragments don't pause the night: they go to the codex, and L opens it to read them. */
  private readFragment(index: number) {
    this.fragmentsThisNight.add(index);
    const codex = new Set(Game.loadCodex());
    codex.add(index);
    try {
      localStorage.setItem(CODEX_KEY, JSON.stringify([...codex]));
    } catch {
      // Storage unavailable (private mode): the codex just won't persist.
    }
    this.lastFragment = index;
    // Long enough to read it calmly (~3 words per second), E puts it away sooner.
    const words = fragments()[index].text.split(/\s+/).length;
    this.reading = { index, timeLeft: Math.max(8, words / 3 + 3) };
  }

  /** M: a short look at the map; after it closes you have to wait before the next one. */
  private toggleMap() {
    if (this.showMinimap) return this.closeMap();
    if (this.mapCooldown > 0) return this.say(t("msg.mapCooldown", { s: Math.ceil(this.mapCooldown) }));
    this.showMinimap = true;
    this.mapLeft = nightConfig(this.night).mapSeconds;
  }

  private closeMap() {
    this.showMinimap = false;
    this.mapCooldown = nightConfig(this.night).mapCooldown;
  }

  /** Pauses the night and shows the legend (L). */
  private openLegend() {
    this.callbacks.onOpenLegend(this.lastFragment);
    this.controls.unlock();
  }

  private useChaparro() {
    if (this.inventory.chaparro === 0) return this.say(t("msg.noChaparro"));
    if (this.silbon.distanceTo(this.camera.position) > CHAPARRO_RANGE) return this.say(t("msg.tooFar"));
    this.inventory.chaparro--;
    this.silbon.knockBack(this.camera.position, 25);
    this.silbon.freeze(3);
    this.say(t("msg.chaparro"));
  }

  private caught() {
    if (this.inventory.aji > 0) {
      this.inventory.aji--;
      this.silbon.knockBack(this.camera.position, 20);
      this.silbon.freeze(5);
      this.say(t("msg.aji"));
      return;
    }
    this.die();
  }

  /** He got you: jump scare first, then the end screen. */
  private die(countedAtDoor = false) {
    if (!this.alive) return;
    this.alive = false;
    this.sound.stopCounting();
    this.message = null;
    this.scare = { time: 0, countedAtDoor, base: this.camera.position.clone() };
    this.silbon.lunge(this.camera);
    this.flashlight.intensity = 8; // barely light his face
    this.sound.scream();
  }

  private updateScare(delta: number) {
    const scare = this.scare!;
    scare.time += delta;
    const shake = 0.07 * Math.max(0, 1 - scare.time / SCARE_SECONDS);
    this.camera.position.copy(scare.base).add(
      new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake),
    );
    this.flashlight.intensity = Math.random() < 0.3 ? 0.5 : 8;
    if (scare.time >= SCARE_SECONDS) {
      this.scare = null;
      this.camera.position.copy(scare.base);
      this.end(false, scare.countedAtDoor);
    }
  }

  private end(won: boolean, countedAtDoor = false) {
    if (this.ended) return;
    this.ended = true;
    this.alive = false;
    this.sound.stopCounting();
    const fragments = this.fragmentsThisNight.size;
    const allFragments = fragments === FRAGMENT_COUNT;
    const fires = this.firesThisNight.size;
    const score = Math.round(
      (Math.round(this.survivedSeconds) +
        fragments * 100 +
        this.inventory.bones * 50 +
        fires * 150 +
        (won ? 1000 : 0) +
        (won && allFragments ? 2000 : 0) +
        (this.reachedChapel ? CHAPEL_BONUS : 0)) *
        nightConfig(this.night).scoreFactor,
    );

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
      countedAtDoor,
      night: this.night,
    });
    this.controls.unlock();
  }

  private say(text: string, seconds = 3) {
    this.message = text;
    this.messageTimer = seconds;
  }

  private clockString() {
    const totalMinutes = 18 * 60 + Math.floor(this.nightProgress * 12 * 60);
    const h = Math.floor(totalMinutes / 60) % 24;
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, "0")}:${String(m - (m % 10)).padStart(2, "0")}`;
  }

  // ---------------------------------------------------------------- rendering

  private render(time: number) {
    const turn = Math.PI * easeInOut(this.lookBack);
    if (!this.thirdPerson || this.scare || this.hiddenIn) {
      this.body.visible = false;
      if (turn === 0) {
        this.postFx.render(this.camera, time);
        return;
      }
      // Same eyes, head turned around the vertical axis.
      this.lookCamera.position.copy(this.camera.position);
      this.lookCamera.quaternion
        .setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn)
        .multiply(this.camera.quaternion);
      this.postFx.render(this.lookCamera, time);
      return;
    }
    // Body under the head, facing where the player looks; camera behind the shoulder.
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const p = this.camera.position;
    this.body.visible = !this.hiddenIn;
    this.body.position.set(p.x, this.body.userData.bob ?? 0, p.z);
    this.body.rotation.y = Math.atan2(forward.x, forward.z);
    this.body.scale.y = p.y / EYE_HEIGHT; // crouching

    // Over the shoulder; looking back swings the camera around to the front of the llanero.
    const view = forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    const right = new THREE.Vector3(view.z, 0, -view.x).multiplyScalar(-0.6);
    this.followCamera.position.copy(p).addScaledVector(view, -3.2).add(right).setY(p.y + 0.9);
    this.followCamera.lookAt(p.clone().addScaledVector(view, 4));
    this.postFx.render(this.followCamera, time);
  }

  /** What the player should do next (always visible in the HUD). */
  private objective(): string {
    if (this.finale) return t("obj.saved");
    if (this.race) return t("obj.race", { s: Math.max(0, Math.ceil(this.race.left)) });
    if (this.world.chapelLit) return t("obj.dawn");
    const lit = this.firesThisNight.size;
    const next = this.inventory.kerosene > 0 ? t("obj.goToFire") : t("obj.findKerosene");
    return `${t("obj.fires", { lit })} · ${next}`;
  }

  private isSafe() {
    const p = this.camera.position;
    return !!this.hiddenIn || this.world.safeZones().some((z) => Math.hypot(z.x - p.x, z.z - p.z) < z.r);
  }

  /**
   * Round minimap centered on the player (north up), MINIMAP_RANGE meters around.
   * Items and El Silbón appear only inside that range; campfires and the chapel
   * outside it stick to the edge so you always know where to head.
   */
  private drawMinimap() {
    const visible = this.showMinimap && this.controls.isLocked && this.alive;
    this.minimap.style.display = visible ? "block" : "none";
    if (!visible) return;
    const ctx = this.minimap.getContext("2d")!;
    const size = this.minimap.width;
    const radius = size / 2;
    const scale = (radius - 10) / MINIMAP_RANGE;
    const me = this.camera.position;
    /** Map coordinates; `clamp` pins far landmarks to the edge (returns null if out of range otherwise). */
    const toMap = (x: number, z: number, clamp = false): [number, number] | null => {
      let dx = (x - me.x) * scale;
      let dz = (z - me.z) * scale;
      const d = Math.hypot(dx, dz);
      const max = radius - 10;
      if (d > max) {
        if (!clamp) return null;
        dx = (dx / d) * max;
        dz = (dz / d) * max;
      }
      return [radius + dx, radius + dz];
    };
    const icon = (glyph: string, at: [number, number] | null, px = 14, alpha = 1) => {
      if (!at) return;
      ctx.globalAlpha = alpha;
      ctx.font = `${px}px sans-serif`;
      ctx.fillText(glyph, at[0], at[1]);
      ctx.globalAlpha = 1;
    };

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(10, 12, 8, 0.75)";
    ctx.fill();
    ctx.clip();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const item of this.items.all()) {
      icon(ITEM_ICONS[item.kind], toMap(item.mesh.position.x, item.mesh.position.z), 12);
    }
    for (const h of this.world.houses) icon(h.barking ? "🐕" : "🏚️", toMap(h.position.x, h.position.z), 15);
    for (const f of this.world.campfires) {
      const at = toMap(f.position.x, f.position.z, true);
      if (f.lit) icon("🔥", at, 15);
      else if (at) {
        ctx.beginPath();
        ctx.arc(at[0], at[1], 5, 0, Math.PI * 2);
        ctx.strokeStyle = "#ff8a3a";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    icon("⛪", toMap(this.world.chapelPosition.x, this.world.chapelPosition.z, true), 16, this.world.chapelLit ? 1 : 0.6);
    const silbon = this.silbon.mesh.position;
    if (Math.hypot(silbon.x - me.x, silbon.z - me.z) < MINIMAP_RANGE) icon("💀", toMap(silbon.x, silbon.z), 16);

    // Player: arrow pointing where you look.
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    ctx.translate(radius, radius);
    ctx.rotate(Math.atan2(forward.z, forward.x));
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-5, -5);
    ctx.closePath();
    ctx.fillStyle = "#5ac8e0";
    ctx.fill();
    ctx.restore();

    // Time left of this look: a ring around the edge that shrinks (red when about to close).
    const left = this.mapLeft / nightConfig(this.night).mapSeconds;
    ctx.beginPath();
    ctx.arc(radius, radius, radius - 2.5, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
    ctx.strokeStyle = this.mapLeft < 3 ? "#e0503a" : "rgba(232, 226, 208, 0.75)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  /** Throttled HUD updates (React does not need 60 updates per second). */
  private reportStatus(delta: number) {
    this.statusTimer += delta;
    if (this.statusTimer < 0.1) return;
    this.statusTimer = 0;
    this.drawMinimap();
    this.callbacks.onStatus({
      clock: this.clockString(),
      stamina: this.stamina,
      battery: this.battery,
      flashlightOn: this.flashlightOn,
      inventory: { ...this.inventory },
      fragments: this.fragmentsThisNight.size,
      night: this.night,
      firesLit: this.firesThisNight.size,
      prompt: this.alive ? (this.currentAction()?.label ?? null) : null,
      message: this.message,
      hidden: !!this.hiddenIn,
      counting: this.countingLeft > 0,
      scaring: !!this.scare,
      objective: this.objective(),
      safe: this.isSafe(),
      silbonState: this.silbon.state,
      silbonDistance: this.silbon.distanceTo(this.camera.position),
      reading: this.alive ? (this.reading?.index ?? null) : null,
    });
  }

  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.container;
    this.renderer.setSize(w, h);
    this.postFx.setSize(w, h);
    for (const cam of [this.camera, this.followCamera, this.lookCamera]) {
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (!this.controls.isLocked || !this.alive || e.repeat) return;
    if (e.code === "KeyE") this.currentAction()?.run();
    if (e.code === "KeyF" && !this.hiddenIn) {
      if (this.battery > 0) this.setFlashlight(!this.flashlightOn);
      else this.say(t("msg.noBatteryShort"));
    }
    if (e.code === "KeyQ") this.useChaparro();
    if (e.code === "KeyM") this.toggleMap();
    if (e.code === "KeyL") this.openLegend();
    if (e.code === "KeyV") {
      this.thirdPerson = !this.thirdPerson;
      this.say(t(this.thirdPerson ? "msg.camera3rd" : "msg.camera1st"));
    }
  };

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
}

const easeInOut = (x: number) => x * x * (3 - 2 * x);
