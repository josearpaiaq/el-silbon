import * as THREE from "three";
import type { Circle } from "./World";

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
const FLASHLIGHT_SIGHT = 32; // sees the flashlight beam this far
const CHASE_DISTANCE = 16;
const LOSE_DISTANCE = 40;
const REPOSITION_DISTANCE = 70; // too far away: reappears closer to the player
export const CATCH_DISTANCE = 1.4;

export type PlayerNoise = "crouch" | "walk" | "run" | "still";

export interface SilbonContext {
  noise: PlayerNoise;
  flashlightOn: boolean;
  speedMultiplier: number; // grows as the night advances
  safeZones: Circle[]; // lit campfires / chapel: he cannot enter
}

/**
 * El Silbón: a tall, thin low-poly figure with a wide hat and a sack of bones.
 * Simple state machine: dormant → wander → stalk (heard/saw you) → chase (close).
 */
export class Silbon {
  readonly mesh = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private mouth = createMouth();
  state: SilbonState = "dormant";
  private target = new THREE.Vector3();
  private lastKnownPlayer = new THREE.Vector3();
  private dormantTime = 0;

  constructor(private worldLimit: number) {
    this.mesh.add(createSilbonMesh(this.eyes), this.mouth);
  }

  /** Places him far from the player and keeps him dormant for a few seconds. */
  reset(player: THREE.Vector3, dormantSeconds = 10) {
    this.placeAround(player, 55);
    this.freeze(dormantSeconds);
    this.mouth.visible = false;
    for (const eye of this.eyes) {
      eye.scale.setScalar(1);
      (eye.material as THREE.MeshBasicMaterial).color.set(EYE_COLOR);
    }
    this.pickWanderTarget();
  }

  /** Stops him for a while (reading a fragment, hit by ají or the chaparro). */
  freeze(seconds: number) {
    this.state = "dormant";
    this.dormantTime = seconds;
  }

  /** Pushes him away from a point (chaparro / ají). */
  knockBack(from: THREE.Vector3, distance: number) {
    const away = new THREE.Vector3(this.mesh.position.x - from.x, 0, this.mesh.position.z - from.z);
    if (away.lengthSq() < 0.001) away.set(1, 0, 0);
    away.normalize().multiplyScalar(distance);
    this.mesh.position.add(away);
    this.clampToWorld();
  }

  /** Jump scare: his face right in front of the camera, eyes burning. */
  lunge(camera: THREE.Camera) {
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    this.mesh.position.copy(camera.position).addScaledVector(forward, 0.75);
    this.mesh.position.y = camera.position.y - 2.8; // his eyes just above your eye level
    this.mesh.rotation.y = Math.atan2(-forward.x, -forward.z);
    this.mouth.visible = true;
    for (const eye of this.eyes) {
      eye.scale.setScalar(1.4);
      (eye.material as THREE.MeshBasicMaterial).color.set(0xff3a1a);
    }
  }

  /** Puts him somewhere around a point (e.g. right outside a house door). */
  placeNear(point: THREE.Vector3, radius: number) {
    this.placeAround(point, radius);
  }

  /** Something (a picked-up bone) calls him to the player's position. */
  attract(player: THREE.Vector3) {
    if (this.state === "dormant") return;
    this.state = "stalk";
    this.lastKnownPlayer.copy(player);
  }

  update(delta: number, player: THREE.Vector3, ctx: SilbonContext) {
    if (this.state === "dormant") {
      this.dormantTime -= delta;
      if (this.dormantTime <= 0) this.state = "wander";
      return;
    }

    const distance = this.distanceTo(player);
    const hearing =
      ctx.noise === "run" ? HEARING_RADIUS_RUN
      : ctx.noise === "walk" ? HEARING_RADIUS_WALK
      : ctx.noise === "crouch" ? HEARING_RADIUS_CROUCH
      : 0;
    const perceived = distance < hearing || (ctx.flashlightOn && distance < FLASHLIGHT_SIGHT);
    const playerSafe = ctx.safeZones.some((z) => Math.hypot(player.x - z.x, player.z - z.z) < z.r);

    if (playerSafe) {
      if (this.state !== "wander") this.pickWanderTarget();
      this.state = "wander";
    } else if (distance < CHASE_DISTANCE) {
      this.state = "chase";
    } else if (perceived) {
      this.state = "stalk";
      this.lastKnownPlayer.copy(player);
    } else if (this.state === "chase" && distance > LOSE_DISTANCE) {
      this.state = "stalk";
      this.lastKnownPlayer.copy(player);
    }

    if (distance > REPOSITION_DISTANCE && !playerSafe) {
      // Keeps the pressure on: he "appears" again somewhere around you.
      this.placeAround(player, 45);
      this.state = "wander";
    }

    const goal =
      this.state === "chase" ? player
      : this.state === "stalk" ? this.lastKnownPlayer
      : this.target;
    const toGoal = new THREE.Vector3(goal.x - this.mesh.position.x, 0, goal.z - this.mesh.position.z);

    if (toGoal.length() < 1) {
      if (this.state === "stalk") this.state = "wander";
      if (this.state === "wander") this.pickWanderTarget();
      return;
    }

    toGoal.normalize();
    this.mesh.position.addScaledVector(toGoal, SPEED[this.state] * ctx.speedMultiplier * delta);
    this.keepOutOf(ctx.safeZones);
    this.mesh.rotation.y = Math.atan2(toGoal.x, toGoal.z);
    // Subtle floating sway, more agitated while chasing.
    const sway = this.state === "chase" ? 0.12 : 0.05;
    this.mesh.position.y = Math.sin(performance.now() / 1000 * 2.2) * sway;
  }

  distanceTo(point: THREE.Vector3) {
    return Math.hypot(point.x - this.mesh.position.x, point.z - this.mesh.position.z);
  }

  private keepOutOf(zones: Circle[]) {
    for (const z of zones) {
      const dx = this.mesh.position.x - z.x;
      const dz = this.mesh.position.z - z.z;
      const d = Math.hypot(dx, dz);
      if (d < z.r) {
        const k = d > 0.001 ? z.r / d : 1;
        this.mesh.position.x = z.x + dx * k;
        this.mesh.position.z = z.z + dz * k;
        if (this.state === "wander") this.pickWanderTarget();
      }
    }
  }

  private placeAround(center: THREE.Vector3, radius: number) {
    const angle = Math.random() * Math.PI * 2;
    this.mesh.position.set(center.x + Math.cos(angle) * radius, 0, center.z + Math.sin(angle) * radius);
    this.clampToWorld();
  }

  private clampToWorld() {
    const limit = this.worldLimit - 3;
    this.mesh.position.x = THREE.MathUtils.clamp(this.mesh.position.x, -limit, limit);
    this.mesh.position.z = THREE.MathUtils.clamp(this.mesh.position.z, -limit, limit);
  }

  private pickWanderTarget() {
    const limit = this.worldLimit - 5;
    this.target.set((Math.random() * 2 - 1) * limit, 0, (Math.random() * 2 - 1) * limit);
  }
}

const EYE_COLOR = 0xffd9a0;

/** Gaping black mouth, only shown in the jump scare. */
function createMouth(): THREE.Mesh {
  const mouth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.04, 0.02, 6),
    new THREE.MeshBasicMaterial({ color: 0x000000 }),
  );
  mouth.rotation.x = Math.PI / 2;
  mouth.scale.set(1, 1, 2.2);
  mouth.position.set(0, 2.64, 0.2);
  mouth.visible = false;
  return mouth;
}

function createSilbonMesh(eyes: THREE.Mesh[]): THREE.Group {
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
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 4, 4), new THREE.MeshBasicMaterial({ color: EYE_COLOR }));
    eye.position.set(0.07 * side, 2.78, 0.19);
    group.add(eye);
    eyes.push(eye);
  }
  return group;
}
