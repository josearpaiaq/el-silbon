import * as THREE from "three";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";
import { CATCH_DISTANCE, type PlayerNoise, Silbon, type SilbonState } from "./Silbon";
import { WhistleAudio } from "./WhistleAudio";

const WALK_SPEED = 4; // meters per second
const RUN_SPEED = 6.5;
const CROUCH_SPEED = 1.8;
const EYE_HEIGHT = 1.7;
const CROUCH_EYE_HEIGHT = 1.0;
const STAMINA_SECONDS = 5; // full sprint duration
const STAMINA_REGEN_PER_SECOND = 0.12;
const WORLD_SIZE = 200;

export interface GameStatus {
  stamina: number; // 0..1
  silbonState: SilbonState;
  silbonDistance: number;
}

export interface GameCallbacks {
  onLockChange: (locked: boolean) => void;
  onDeath: (stats: { survivedSeconds: number }) => void;
  onStatus: (status: GameStatus) => void;
}

/**
 * 3D world: a night-time plain (llano) with fog, moonlight, low-poly palm trees,
 * first-person movement (WASD, Shift run, C crouch) and El Silbón hunting the player.
 */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
  private controls: PointerLockControls;
  private clock = new THREE.Clock();
  private keys = new Set<string>();
  private frameId = 0;
  private silbon = new Silbon(WORLD_SIZE / 2);
  private whistle = new WhistleAudio();
  private stamina = 1;
  private exhausted = false;
  private alive = true;
  private survivedSeconds = 0;
  private statusTimer = 0;

  constructor(
    private container: HTMLElement,
    private callbacks: GameCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.controls = new PointerLockControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener("lock", () => {
      this.whistle.start();
      callbacks.onLockChange(true);
    });
    this.controls.addEventListener("unlock", () => {
      this.whistle.suspend();
      callbacks.onLockChange(false);
    });

    this.buildWorld();
    this.scene.add(this.silbon.mesh);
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

  /** Starts a new night. */
  reset() {
    this.camera.position.set(0, EYE_HEIGHT, 0);
    this.camera.rotation.set(0, 0, 0);
    this.stamina = 1;
    this.exhausted = false;
    this.alive = true;
    this.survivedSeconds = 0;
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

  private buildWorld() {
    const night = new THREE.Color(0x0a0d1a);
    this.scene.background = night;
    this.scene.fog = new THREE.FogExp2(night, 0.045);

    this.scene.add(new THREE.HemisphereLight(0x3a4a7a, 0x0b0b0b, 0.6));
    const moon = new THREE.DirectionalLight(0x9fb4ff, 0.8);
    moon.position.set(-30, 60, -20);
    this.scene.add(moon);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 64, 64),
      new THREE.MeshLambertMaterial({ color: 0x2c3a1e, flatShading: true }),
    );
    ground.rotation.x = -Math.PI / 2;
    // Gentle bumps for a low-poly look.
    const pos = ground.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.random() * 0.3);
    ground.geometry.computeVertexNormals();
    this.scene.add(ground);

    for (let i = 0; i < 80; i++) {
      const palm = this.createPalm();
      palm.position.set(
        (Math.random() - 0.5) * WORLD_SIZE * 0.9,
        0,
        (Math.random() - 0.5) * WORLD_SIZE * 0.9,
      );
      palm.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(palm);
    }
  }

  private createPalm(): THREE.Group {
    const palm = new THREE.Group();
    const height = 5 + Math.random() * 3;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.25, height, 6),
      new THREE.MeshLambertMaterial({ color: 0x4a3626, flatShading: true }),
    );
    trunk.position.y = height / 2;
    palm.add(trunk);

    const leafMaterial = new THREE.MeshLambertMaterial({ color: 0x1f4a24, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3, 4), leafMaterial);
      leaf.position.y = height;
      leaf.rotation.z = Math.PI / 2.6;
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / 6) * Math.PI * 2;
      pivot.add(leaf);
      leaf.position.x = 1.3;
      palm.add(pivot);
    }
    return palm;
  }

  private loop = () => {
    this.frameId = requestAnimationFrame(this.loop);
    const delta = Math.min(this.clock.getDelta(), 0.1);
    const playing = this.controls.isLocked && this.alive;

    if (playing) {
      this.survivedSeconds += delta;
      const noise = this.move(delta);
      this.silbon.update(delta, this.camera.position, noise);
      if (this.silbon.distanceTo(this.camera.position) < CATCH_DISTANCE) this.die();
    }
    this.whistle.update(this.camera, this.silbon.mesh.position, playing && this.silbon.state !== "dormant");
    this.reportStatus(delta);
    this.renderer.render(this.scene, this.camera);
  };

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
    // Normalize so diagonal movement is not faster.
    const length = Math.hypot(forward, right) || 1;
    this.controls.moveForward((forward / length) * step);
    this.controls.moveRight((right / length) * step);

    const p = this.camera.position;
    const limit = WORLD_SIZE / 2 - 2;
    p.x = THREE.MathUtils.clamp(p.x, -limit, limit);
    p.z = THREE.MathUtils.clamp(p.z, -limit, limit);
    const targetEye = crouching ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    p.y = THREE.MathUtils.lerp(p.y, targetEye, Math.min(1, delta * 10));

    if (!moving) return "still";
    return running ? "run" : crouching ? "crouch" : "walk";
  }

  private die() {
    this.alive = false;
    this.callbacks.onDeath({ survivedSeconds: Math.round(this.survivedSeconds) });
    this.controls.unlock();
  }

  /** Throttled HUD updates (React does not need 60 updates per second). */
  private reportStatus(delta: number) {
    this.statusTimer += delta;
    if (this.statusTimer < 0.1) return;
    this.statusTimer = 0;
    this.callbacks.onStatus({
      stamina: this.stamina,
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

  private onKeyDown = (e: KeyboardEvent) => this.keys.add(e.code);
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
}
