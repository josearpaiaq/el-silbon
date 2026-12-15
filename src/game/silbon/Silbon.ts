import * as THREE from "three";
import type { Circle } from "../world/World";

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
const FAR_DISTANCE = 70; // too far away: he glides back toward the player (never teleports)
const FAR_SPEED = 9; // faster than running, so he always comes back
const WANDER_AROUND_PLAYER = 40; // wanders near where he last sensed the player
export const CATCH_DISTANCE = 1.4;
const RETREAT_SECONDS = 2.2; // backing away after ají / chaparro
const ESCAPE_SPEED = 10; // drifting out of a safe zone that appeared around him (faster than any chase)

export type PlayerNoise = "crouch" | "walk" | "run" | "still";

export interface SilbonContext {
  noise: PlayerNoise;
  flashlightOn: boolean;
  speedMultiplier: number; // grows as the night advances
  perception: number; // night difficulty: scales hearing and flashlight sight
  safeZones: Circle[]; // lit campfires / chapel: he cannot enter
  hunting?: boolean; // the dawn race: he comes straight for you
  maxSpeed?: number; // ...but never faster than this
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
  private lastPlayer = new THREE.Vector3();
  private dormantTime = 0;
  /** Backing away after being repelled: eases from `from` to `to` while still facing you. */
  private retreat: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;

  constructor(private worldLimit: number) {
    this.mesh.add(createSilbonMesh(this.eyes), this.mouth);
  }

  /** Places him far from the player and keeps him dormant for a few seconds. */
  reset(player: THREE.Vector3, dormantSeconds = 10) {
    this.lastPlayer.copy(player);
    this.placeAround(player, 55);
    this.freeze(dormantSeconds);
    this.retreat = null;
    this.mesh.rotation.x = 0;
    this.mesh.visible = true;
    this.mouth.visible = false;
    for (const eye of this.eyes) {
      eye.scale.setScalar(1);
      (eye.material as THREE.MeshBasicMaterial).color.set(EYE_COLOR);
    }
    this.pickWanderTarget();
  }

  /** The dawn race: he wakes up and comes for you, starting from `from`. */
  hunt(from: THREE.Vector3) {
    this.mesh.position.set(from.x, 0, from.z);
    this.clampToWorld();
    this.dormantTime = 0;
    this.state = "chase";
  }

  /** Stops him for a while (reading a fragment, hit by ají or the chaparro). */
  freeze(seconds: number) {
    this.state = "dormant";
    this.dormantTime = seconds;
  }

  /** Repels him from a point (chaparro / ají): he recoils and backs away over a couple of seconds. */
  knockBack(from: THREE.Vector3, distance: number) {
    const away = new THREE.Vector3(this.mesh.position.x - from.x, 0, this.mesh.position.z - from.z);
    if (away.lengthSq() < 0.001) away.set(1, 0, 0);
    const to = this.mesh.position.clone().setY(0).addScaledVector(away.normalize(), distance);
    const limit = this.worldLimit - 3;
    to.x = THREE.MathUtils.clamp(to.x, -limit, limit);
    to.z = THREE.MathUtils.clamp(to.z, -limit, limit);
    this.retreat = { from: this.mesh.position.clone().setY(0), to, t: 0 };
  }

  /** True while he is backing away after being repelled (he can't catch you meanwhile). */
  get retreating() {
    return this.retreat !== null;
  }

  /** Jump scare: his face right in front of the camera, eyes burning. */
  lunge(camera: THREE.Camera) {
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    this.retreat = null;
    this.mesh.rotation.x = 0;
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
    if (this.retreat) this.updateRetreat(delta, player);
    if (this.state === "dormant") {
      this.dormantTime -= delta;
      if (this.dormantTime <= 0) this.state = "wander";
      return;
    }

    const distance = this.distanceTo(player);
    const hearing =
      ctx.perception *
      (ctx.noise === "run" ? HEARING_RADIUS_RUN
      : ctx.noise === "walk" ? HEARING_RADIUS_WALK
      : ctx.noise === "crouch" ? HEARING_RADIUS_CROUCH
      : 0);
    const perceived = distance < hearing || (ctx.flashlightOn && distance < FLASHLIGHT_SIGHT * ctx.perception);
    const playerSafe = ctx.safeZones.some((z) => Math.hypot(player.x - z.x, player.z - z.z) < z.r);

    if (playerSafe) {
      if (this.state !== "wander") this.pickWanderTarget();
      this.state = "wander";
    } else if (ctx.hunting || distance < CHASE_DISTANCE) {
      this.state = "chase";
    } else if (perceived) {
      this.state = "stalk";
      this.lastKnownPlayer.copy(player);
    } else if (this.state === "chase" && distance > LOSE_DISTANCE) {
      this.state = "stalk";
      this.lastKnownPlayer.copy(player);
    }

    this.lastPlayer.copy(player);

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
    // Far away he glides back quickly, but always walking: he never pops up out of nowhere.
    const base = distance > FAR_DISTANCE && !playerSafe ? FAR_SPEED : SPEED[this.state];
    const speed = Math.min(base * ctx.speedMultiplier, ctx.maxSpeed ?? Infinity);
    this.mesh.position.addScaledVector(toGoal, speed * delta);
    this.keepOutOf(ctx.safeZones, delta);
    this.mesh.rotation.y = Math.atan2(toGoal.x, toGoal.z);
    // Subtle floating sway, more agitated while chasing.
    const sway = this.state === "chase" ? 0.12 : 0.05;
    this.mesh.position.y = Math.sin(performance.now() / 1000 * 2.2) * sway;
  }

  distanceTo(point: THREE.Vector3) {
    return Math.hypot(point.x - this.mesh.position.x, point.z - this.mesh.position.z);
  }

  /** Fast recoil that slows into a drift, facing you and leaning back as if burned. */
  private updateRetreat(delta: number, player: THREE.Vector3) {
    const r = this.retreat!;
    r.t = Math.min(1, r.t + delta / RETREAT_SECONDS);
    const eased = 1 - (1 - r.t) ** 3;
    this.mesh.position.lerpVectors(r.from, r.to, eased);
    this.mesh.rotation.y = Math.atan2(player.x - this.mesh.position.x, player.z - this.mesh.position.z);
    this.mesh.rotation.x = -0.3 * Math.sin(Math.PI * r.t);
    if (r.t >= 1) {
      this.retreat = null;
      this.mesh.rotation.x = 0;
    }
  }

  /** He can't stand inside fire or barking: if a zone appears around him, he drifts out of it. */
  private keepOutOf(zones: Circle[], delta: number) {
    for (const z of zones) {
      const dx = this.mesh.position.x - z.x;
      const dz = this.mesh.position.z - z.z;
      const d = Math.hypot(dx, dz);
      if (d < z.r) {
        const push = Math.min(z.r - d, ESCAPE_SPEED * delta);
        const [ux, uz] = d > 0.001 ? [dx / d, dz / d] : [1, 0];
        this.mesh.position.x += ux * push;
        this.mesh.position.z += uz * push;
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

  /** Wanders around the area where the player is, not across the whole map. */
  private pickWanderTarget() {
    const limit = this.worldLimit - 5;
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * WANDER_AROUND_PLAYER;
    this.target.set(
      THREE.MathUtils.clamp(this.lastPlayer.x + Math.cos(angle) * r, -limit, limit),
      0,
      THREE.MathUtils.clamp(this.lastPlayer.z + Math.sin(angle) * r, -limit, limit),
    );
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

export function createSilbonMesh(eyes: THREE.Mesh[]): THREE.Group {
  const group = new THREE.Group();
  const cloth = new THREE.MeshLambertMaterial({ color: 0x0d0d0f, flatShading: true, side: THREE.DoubleSide });
  const rag = new THREE.MeshLambertMaterial({ color: 0x1c1814, flatShading: true, side: THREE.DoubleSide });
  const skin = new THREE.MeshLambertMaterial({ color: 0x3a342a, flatShading: true });
  const bone = new THREE.MeshLambertMaterial({ color: 0xb8ae96, flatShading: true });
  const sackMaterial = new THREE.MeshLambertMaterial({ color: 0x3b3022, flatShading: true });
  const add = (mesh: THREE.Mesh, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // Long, thin legs (~1.3 m) with ragged trousers.
  for (const side of [-1, 1]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.35, 5), cloth), 0.12 * side, 0.68, 0);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.28), cloth), 0.12 * side, 0.04, 0.06); // bare feet
  }

  // Narrow torso and a torn poncho hanging from the shoulders.
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 1.0, 6), cloth), 0, 1.85, 0);
  const poncho = new THREE.ConeGeometry(0.62, 1.35, 12, 2, true);
  const pos = poncho.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < -0.6) pos.setY(i, pos.getY(i) - Math.random() * 0.35); // ragged hem
  }
  poncho.computeVertexNormals();
  add(new THREE.Mesh(poncho, rag), 0, 1.9, 0);

  // Arms that hang down to his knees, ending in bony hands with long fingers.
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.3 * side, 2.4, 0);
    arm.rotation.z = 0.1 * side;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.75, 5), cloth);
    upper.position.y = -0.38;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.75, 5), skin);
    fore.position.set(0, -1.1, 0.06);
    fore.rotation.x = -0.15;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.05), skin);
    hand.position.set(0, -1.52, 0.12);
    arm.add(upper, fore, hand);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.22, 3), bone);
      finger.position.set(-0.03 + f * 0.02, -1.68, 0.14);
      finger.rotation.x = -0.25;
      arm.add(finger);
    }
    group.add(arm);
  }

  // Gaunt, skull-like head with sunken eye sockets and a jaw.
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), skin);
  head.scale.set(0.9, 1.2, 0.95);
  add(head, 0, 2.75, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.16), skin), 0, 2.56, 0.05); // jaw
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 5), skin), 0, 2.48, 0); // neck
  for (const side of [-1, 1]) {
    add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: 0x000000 })), 0.07 * side, 2.78, 0.15);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), new THREE.MeshBasicMaterial({ color: EYE_COLOR }));
    add(eye, 0.07 * side, 2.78, 0.19);
    eyes.push(eye);
  }

  // Wide llanero hat with a drooping brim and a band.
  const brim = new THREE.CylinderGeometry(0.68, 0.68, 0.03, 16, 1);
  const brimPos = brim.attributes.position;
  for (let i = 0; i < brimPos.count; i++) {
    const r = Math.hypot(brimPos.getX(i), brimPos.getZ(i));
    brimPos.setY(i, brimPos.getY(i) - Math.max(0, r - 0.35) * 0.25); // droops at the edge
  }
  brim.computeVertexNormals();
  add(new THREE.Mesh(brim, cloth), 0, 2.93, 0);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.28, 10), cloth), 0, 3.07, 0);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.05, 10), sackMaterial), 0, 2.97, 0);

  // The sack with his father's bones, tied across his chest; bones stick out of it.
  const sackGeometry = new THREE.DodecahedronGeometry(0.45, 1);
  const sackPos = sackGeometry.attributes.position;
  for (let i = 0; i < sackPos.count; i++) sackPos.setXYZ(i, sackPos.getX(i) * (0.9 + Math.random() * 0.2), sackPos.getY(i), sackPos.getZ(i));
  sackGeometry.computeVertexNormals();
  const sack = add(new THREE.Mesh(sackGeometry, sackMaterial), 0, 1.95, -0.5);
  sack.scale.set(1, 1.3, 0.8);
  const strap = add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 4, 12), sackMaterial), 0, 2.15, -0.1);
  strap.rotation.set(Math.PI / 2.4, 0, Math.PI / 4);
  for (const [x, y, rz] of [
    [-0.15, 2.55, 0.4],
    [0.12, 2.5, -0.3],
    [0.02, 2.6, 0.05],
  ]) {
    const b = add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 4), bone), x, y, -0.55);
    b.rotation.z = rz;
    add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 4, 3), bone), x - Math.sin(rz) * 0.2, y + Math.cos(rz) * 0.2, -0.55);
  }
  return group;
}
