import * as THREE from "three";

/** Radius of the ring around a lit campfire that El Silbón cannot enter. */
export const CAMPFIRE_SAFE_RADIUS = 6;

export class Campfire {
  lit = false;
  /** Seconds of fuel left, and how much it was lit with (the flame dies down in the last quarter). */
  private burnLeft = 0;
  private burnTotal = 1;
  readonly group = new THREE.Group();
  private light = new THREE.PointLight(0xff8a3a, 0, 22, 1.6);
  private flame: THREE.Mesh;
  /** Ring on the ground showing where El Silbón cannot enter. */
  private ring: THREE.Mesh;
  private embers: THREE.Mesh;

  constructor(readonly position: THREE.Vector3) {
    this.group.position.copy(position);
    const stone = new THREE.MeshLambertMaterial({ color: 0x55524c, flatShading: true });
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stone);
      const a = (i / 8) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7);
      this.group.add(s);
    }
    const wood = new THREE.MeshLambertMaterial({ color: 0x3d2a1a, flatShading: true });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 5), wood);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 3) * Math.PI;
      log.position.y = 0.12;
      this.group.add(log);
    }
    this.flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 1, 5),
      new THREE.MeshBasicMaterial({ color: 0xffa040 }),
    );
    this.flame.position.y = 0.6;
    this.flame.visible = false;
    this.light.position.y = 1.2;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(CAMPFIRE_SAFE_RADIUS - 0.25, CAMPFIRE_SAFE_RADIUS, 48),
      new THREE.MeshBasicMaterial({ color: 0xb05a20, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.32; // above the bumpy ground
    this.ring.visible = false;
    // Cold embers: a faint red glow so unlit campfires can be spotted up close.
    this.embers = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0x7a2a10 }),
    );
    this.embers.position.y = 0.12;
    this.group.add(this.flame, this.light, this.ring, this.embers);
  }

  ignite(seconds: number) {
    this.lit = true;
    this.burnLeft = this.burnTotal = seconds;
    this.flame.visible = true;
    this.ring.visible = true;
    this.embers.visible = false;
  }

  extinguish() {
    this.lit = false;
    this.flame.visible = false;
    this.ring.visible = false;
    this.embers.visible = true;
    this.light.intensity = 0;
  }

  /** Burns fuel; returns true when the fire has just gone out. */
  burn(delta: number) {
    if (!this.lit) return false;
    this.burnLeft -= delta;
    if (this.burnLeft > 0) return false;
    this.extinguish();
    return true;
  }

  update(time: number) {
    if (!this.lit) return;
    const strength = Math.min(1, this.burnLeft / (this.burnTotal * 0.25)); // 1 until the last quarter
    const flicker = 0.85 + Math.sin(time * 13) * 0.08 + Math.sin(time * 7.3) * 0.07;
    this.light.intensity = 25 * flicker * (0.25 + 0.75 * strength);
    this.flame.scale.set(0.5 + 0.5 * strength, flicker * 1.1 * (0.3 + 0.7 * strength), 0.5 + 0.5 * strength);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.22 * strength;
  }
}
