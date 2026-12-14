import * as THREE from "three";

export type SilbonState = "dormant" | "wander" | "stalk" | "chase";

const SPEED: Record<SilbonState, number> = {
  dormant: 0,
  wander: 1.6,
  stalk: 3.0,
  chase: 5.2, // faster than walking (4), slower than running (6.5)
};
const HEARING_RADIUS_RUN = 45; // hears a running player this far
const HEARING_RADIUS_WALK = 18;
const HEARING_RADIUS_CROUCH = 6;
const CHASE_DISTANCE = 16;
const LOSE_DISTANCE = 40;
const REPOSITION_DISTANCE = 70; // too far away: reappears closer, behind the player
export const CATCH_DISTANCE = 1.4;

export type PlayerNoise = "crouch" | "walk" | "run" | "still";

/**
 * El Silbón: a tall, thin low-poly figure with a wide hat and a sack of bones.
 * Simple state machine: dormant → wander → stalk (heard you) → chase (close).
 */
export class Silbon {
  readonly mesh = new THREE.Group();
  state: SilbonState = "dormant";
  private target = new THREE.Vector3();
  private lastKnownPlayer = new THREE.Vector3();
  private dormantTime = 0;

  constructor(private worldHalfSize: number) {
    this.mesh.add(createSilbonMesh());
  }

  /** Places him far from the player and keeps him dormant for a few seconds. */
  reset(player: THREE.Vector3, dormantSeconds = 10) {
    this.placeAround(player, 55);
    this.state = "dormant";
    this.dormantTime = dormantSeconds;
    this.pickWanderTarget();
  }

  update(delta: number, player: THREE.Vector3, noise: PlayerNoise) {
    const distance = this.distanceTo(player);

    if (this.state === "dormant") {
      this.dormantTime -= delta;
      if (this.dormantTime <= 0) this.state = "wander";
      return;
    }

    const hearing =
      noise === "run" ? HEARING_RADIUS_RUN
      : noise === "walk" ? HEARING_RADIUS_WALK
      : noise === "crouch" ? HEARING_RADIUS_CROUCH
      : 0;

    if (distance < CHASE_DISTANCE) {
      this.state = "chase";
    } else if (distance < hearing) {
      this.state = "stalk";
      this.lastKnownPlayer.copy(player);
    } else if (this.state === "chase" && distance > LOSE_DISTANCE) {
      this.state = "stalk";
      this.lastKnownPlayer.copy(player);
    }

    if (distance > REPOSITION_DISTANCE) {
      // Keeps the pressure on: he "appears" again somewhere around you.
      this.placeAround(player, 45);
      this.state = "wander";
    }

    let goal: THREE.Vector3;
    if (this.state === "chase") goal = player;
    else if (this.state === "stalk") goal = this.lastKnownPlayer;
    else goal = this.target;

    const toGoal = new THREE.Vector3(goal.x - this.mesh.position.x, 0, goal.z - this.mesh.position.z);
    const goalDistance = toGoal.length();

    if (goalDistance < 1) {
      if (this.state === "stalk") this.state = "wander";
      if (this.state === "wander") this.pickWanderTarget();
      return;
    }

    toGoal.normalize();
    this.mesh.position.addScaledVector(toGoal, SPEED[this.state] * delta);
    this.mesh.rotation.y = Math.atan2(toGoal.x, toGoal.z);
    // Subtle floating sway, more agitated while chasing.
    const t = performance.now() / 1000;
    const sway = this.state === "chase" ? 0.12 : 0.05;
    this.mesh.position.y = Math.sin(t * 2.2) * sway;
  }

  distanceTo(point: THREE.Vector3) {
    return Math.hypot(point.x - this.mesh.position.x, point.z - this.mesh.position.z);
  }

  private placeAround(center: THREE.Vector3, radius: number) {
    const angle = Math.random() * Math.PI * 2;
    const limit = this.worldHalfSize - 5;
    this.mesh.position.set(
      THREE.MathUtils.clamp(center.x + Math.cos(angle) * radius, -limit, limit),
      0,
      THREE.MathUtils.clamp(center.z + Math.sin(angle) * radius, -limit, limit),
    );
  }

  private pickWanderTarget() {
    const limit = this.worldHalfSize - 5;
    this.target.set((Math.random() * 2 - 1) * limit, 0, (Math.random() * 2 - 1) * limit);
  }
}

function createSilbonMesh(): THREE.Group {
  const group = new THREE.Group();
  const cloth = new THREE.MeshLambertMaterial({ color: 0x0d0d0f, flatShading: true });
  const skin = new THREE.MeshLambertMaterial({ color: 0x2a2620, flatShading: true });
  const sackMaterial = new THREE.MeshLambertMaterial({ color: 0x3b3022, flatShading: true });

  // Very tall, thin body (~3 m).
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 2.5, 5), cloth);
  body.position.y = 1.25;
  group.add(body);

  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), skin);
  head.position.y = 2.75;
  group.add(head);

  // Wide llanero hat (sombrero).
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.04, 8), cloth);
  brim.position.y = 2.92;
  group.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.25, 8), cloth);
  crown.position.y = 3.05;
  group.add(crown);

  // Long thin arms.
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 1.6, 4), cloth);
    arm.position.set(0.3 * side, 1.7, 0);
    arm.rotation.z = 0.12 * side;
    group.add(arm);
  }

  // Sack of bones on his back.
  const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), sackMaterial);
  sack.scale.set(1, 1.3, 0.8);
  sack.position.set(0, 1.9, -0.45);
  group.add(sack);

  // Two faint eyes, barely visible through the fog.
  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 4, 4), eyeMaterial);
    eye.position.set(0.07 * side, 2.78, 0.19);
    group.add(eye);
  }
  return group;
}
