import * as THREE from "three";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";

const WALK_SPEED = 4; // meters per second
const EYE_HEIGHT = 1.7;
const WORLD_SIZE = 200;

/**
 * Skeleton 3D world: a night-time plain (llano) with fog, moonlight,
 * low-poly palm trees and first-person movement (WASD + mouse).
 * Game logic (El Silbón, items, safe zones) will be added on top of this.
 */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
  private controls: PointerLockControls;
  private clock = new THREE.Clock();
  private keys = new Set<string>();
  private frameId = 0;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.camera.position.set(0, EYE_HEIGHT, 0);
    this.controls = new PointerLockControls(this.camera, this.renderer.domElement);

    this.buildWorld();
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

  onLockChange(callback: (locked: boolean) => void) {
    this.controls.addEventListener("lock", () => callback(true));
    this.controls.addEventListener("unlock", () => callback(false));
  }

  dispose() {
    cancelAnimationFrame(this.frameId);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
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
    if (this.controls.isLocked) this.move(delta);
    this.renderer.render(this.scene, this.camera);
  };

  private move(delta: number) {
    const forward = Number(this.keys.has("KeyW")) - Number(this.keys.has("KeyS"));
    const right = Number(this.keys.has("KeyD")) - Number(this.keys.has("KeyA"));
    const step = WALK_SPEED * delta;
    this.controls.moveForward(forward * step);
    this.controls.moveRight(right * step);

    const limit = WORLD_SIZE / 2 - 2;
    const p = this.camera.position;
    p.x = THREE.MathUtils.clamp(p.x, -limit, limit);
    p.z = THREE.MathUtils.clamp(p.z, -limit, limit);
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
