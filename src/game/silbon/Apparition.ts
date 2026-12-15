import * as THREE from "three";
import { createSilbonMesh } from "./Silbon";

const FIRST_WAIT: [number, number] = [15, 30]; // seconds before the first one
const WAIT: [number, number] = [25, 45]; // seconds between apparitions
const SHOW_SECONDS = 2.5;
const DISTANCE: [number, number] = [16, 24];
const SIDE_ANGLE: [number, number] = [0.45, 0.6]; // radians off your line of sight (~25–35°)
const LOOK_ANGLE = 0.15; // look straight at him (~8°) and he is gone
const MIN_VISIBLE = 0.3; // ...but only after you had time to notice him

const rand = ([min, max]: [number, number]) => min + Math.random() * (max - min);

/**
 * The final night: El Silbón shows up for an instant at the edge of your sight,
 * standing still and watching you, and is gone when you look at him. Harmless.
 */
export class Apparition {
  readonly mesh = createSilbonMesh([]);
  private wait = 0;
  private left = 0;

  constructor() {
    this.mesh.visible = false;
  }

  reset() {
    this.mesh.visible = false;
    this.wait = rand(FIRST_WAIT);
  }

  /** `allowed`: nothing else is going on (not hiding, the real one is not close). */
  update(delta: number, camera: THREE.Camera, allowed: boolean) {
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();

    if (this.mesh.visible) {
      this.left -= delta;
      const toHim = new THREE.Vector3(
        this.mesh.position.x - camera.position.x,
        0,
        this.mesh.position.z - camera.position.z,
      ).normalize();
      const lookedAt = Math.acos(THREE.MathUtils.clamp(forward.dot(toHim), -1, 1)) < LOOK_ANGLE;
      if (this.left <= 0 || (lookedAt && SHOW_SECONDS - this.left > MIN_VISIBLE)) this.vanish();
      return;
    }
    if (!allowed || (this.wait -= delta) > 0) return;

    const angle = rand(SIDE_ANGLE) * (Math.random() < 0.5 ? -1 : 1);
    const dir = forward.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    const distance = rand(DISTANCE);
    this.mesh.position.set(camera.position.x + dir.x * distance, 0, camera.position.z + dir.z * distance);
    this.mesh.rotation.y = Math.atan2(camera.position.x - this.mesh.position.x, camera.position.z - this.mesh.position.z);
    this.mesh.visible = true;
    this.left = SHOW_SECONDS;
  }

  vanish() {
    this.mesh.visible = false;
    this.wait = rand(WAIT);
  }
}
