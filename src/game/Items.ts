import * as THREE from "three";
import type { World } from "./World";
import { WORLD_LIMIT } from "./World";

export type ItemKind = "matches" | "kerosene" | "aji" | "chaparro" | "battery" | "bone" | "fragment";

/** How many of each item spawn per night. */
const SPAWN_COUNT: Record<ItemKind, number> = {
  matches: 0, // the player starts with matches
  kerosene: 7, // 3 light the chapel; the rest are extra shelters
  aji: 3,
  chaparro: 2,
  battery: 5,
  bone: 8,
  fragment: 7,
};

export interface Pickup {
  kind: ItemKind;
  mesh: THREE.Object3D;
  fragmentIndex?: number;
}

/**
 * Collectible items scattered randomly each night. They glow faintly
 * and bob up and down so they can be found in the dark.
 */
export class Items {
  private pickups: Pickup[] = [];
  private group = new THREE.Group();

  constructor(
    scene: THREE.Scene,
    private world: World,
  ) {
    scene.add(this.group);
  }

  /** Removes all items and spawns a fresh random set, away from the player spawn. */
  respawn(spawn: THREE.Vector3, counts: Partial<Record<ItemKind, number>> = {}) {
    this.group.clear();
    this.pickups = [];
    const used: THREE.Vector3[] = [spawn];

    for (const kind of Object.keys(SPAWN_COUNT) as ItemKind[]) {
      for (let i = 0; i < (counts[kind] ?? SPAWN_COUNT[kind]); i++) {
        const position = this.freeSpot(used);
        used.push(position);
        const mesh = createItemMesh(kind);
        mesh.position.copy(position);
        this.group.add(mesh);
        this.pickups.push({ kind, mesh, fragmentIndex: kind === "fragment" ? i : undefined });
      }
    }
  }

  /** The closest item within reach, if any. */
  nearest(p: THREE.Vector3, reach: number, filter: (item: Pickup) => boolean = () => true): Pickup | null {
    let best: Pickup | null = null;
    let bestDistance = reach;
    for (const item of this.pickups) {
      if (!filter(item)) continue;
      const d = Math.hypot(item.mesh.position.x - p.x, item.mesh.position.z - p.z);
      if (d < bestDistance) {
        best = item;
        bestDistance = d;
      }
    }
    return best;
  }

  /** Items still on the ground (for the minimap). */
  all(): readonly Pickup[] {
    return this.pickups;
  }

  take(item: Pickup) {
    this.group.remove(item.mesh);
    this.pickups = this.pickups.filter((i) => i !== item);
  }

  update(time: number) {
    for (const item of this.pickups) {
      item.mesh.position.y = 0.5 + Math.sin(time * 2 + item.mesh.position.x) * 0.12;
      item.mesh.rotation.y = time * 0.8;
    }
  }

  private freeSpot(used: THREE.Vector3[]): THREE.Vector3 {
    for (let attempt = 0; attempt < 200; attempt++) {
      const x = (Math.random() * 2 - 1) * (WORLD_LIMIT - 6);
      const z = (Math.random() * 2 - 1) * (WORLD_LIMIT - 6);
      const candidate = new THREE.Vector3(x, 0.5, z);
      const farFromOthers = used.every((u) => Math.hypot(u.x - x, u.z - z) > 12);
      if (farFromOthers && this.world.isFree(x, z, 2)) return candidate;
    }
    // Crowded map: accept any free point.
    return new THREE.Vector3((Math.random() * 2 - 1) * WORLD_LIMIT * 0.8, 0.5, (Math.random() * 2 - 1) * WORLD_LIMIT * 0.8);
  }
}

/** Lit material that also glows a little, so items read as 3D under the flashlight but are never invisible. */
function mat(color: number, glow = 0.35, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.6, ...extra });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
}

/** A pepper: lathe profile (shoulders → pointy tip) bent into a curve, green cap and stem. */
function createAji() {
  const g = new THREE.Group();
  const profile = [
    [0, 0.2], [0.045, 0.2], [0.065, 0.17], [0.068, 0.12], [0.06, 0.04], [0.045, -0.05], [0.028, -0.13], [0.012, -0.19], [0, -0.21],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(profile, 14);
  const pos = body.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const bend = (0.2 - y) ** 2 * 0.9; // the tip curls sideways
    pos.setX(i, pos.getX(i) + bend);
  }
  body.computeVertexNormals();
  g.add(mesh(body, mat(0xd8241a, 0.4, { roughness: 0.25 })));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.035, 10), mat(0x3f7a24, 0.3), 0, 0.215));
  const stem = mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.09, 6), mat(0x4f8a2c, 0.3), -0.015, 0.27);
  stem.rotation.z = 0.4;
  g.add(stem);
  g.scale.setScalar(1.5);
  g.rotation.z = -0.5;
  return g;
}

/** Red kerosene can: body, label band, rims, cap, spout and handle. */
function createKerosene() {
  const g = new THREE.Group();
  const red = mat(0xa8301f, 0.3, { metalness: 0.4, roughness: 0.45 });
  const dark = mat(0x3a2a20, 0.2, { metalness: 0.5, roughness: 0.4 });
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.38, 16), red));
  g.add(mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.12, 16), mat(0xe8d9a8, 0.3)));
  for (const y of [-0.19, 0.19]) {
    const rim = mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 20), dark, 0, y);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10), dark, 0.07, 0.21));
  const spout = mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.14, 8), dark, -0.08, 0.24);
  spout.rotation.z = 0.6;
  g.add(spout);
  const handle = mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 14, Math.PI), dark, 0, 0.19);
  g.add(handle);
  return g;
}

/** A pair of AA-style batteries: black body, copper top, silver terminal. */
function createBattery() {
  const g = new THREE.Group();
  for (const x of [-0.065, 0.065]) {
    const cell = new THREE.Group();
    cell.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 14), mat(0x1c1c1c, 0.25, { roughness: 0.4 }), 0, -0.035));
    cell.add(mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.08, 14), mat(0xc87a2a, 0.45, { metalness: 0.6, roughness: 0.3 }), 0, 0.085));
    cell.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), mat(0xd8d8d8, 0.4, { metalness: 0.9, roughness: 0.2 }), 0, 0.135));
    cell.position.x = x;
    g.add(cell);
  }
  return g;
}

/** Chaparro: a knotted switch with a leather-wrapped grip and a wrist loop. */
function createChaparro() {
  const g = new THREE.Group();
  const wood = mat(0x6a4828, 0.12, { roughness: 0.85 });
  g.add(mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.95, 7), wood));
  for (const y of [-0.15, 0.08, 0.28]) g.add(mesh(new THREE.SphereGeometry(0.026, 6, 5), wood, 0, y));
  const leather = mat(0x3b2414, 0.25);
  g.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.18, 8), leather, 0, -0.38));
  const loop = mesh(new THREE.TorusGeometry(0.05, 0.008, 5, 12), leather, 0, -0.5);
  g.add(loop);
  g.rotation.z = Math.PI / 3;
  return g;
}

/** A long bone: shaft with two knobs at each end. */
function createBone() {
  const g = new THREE.Group();
  const ivory = mat(0xd8cfb4, 0.15, { roughness: 0.75 });
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.42, 8), ivory));
  for (const y of [-0.22, 0.22]) {
    for (const x of [-0.035, 0.035]) g.add(mesh(new THREE.SphereGeometry(0.052, 10, 8), ivory, x, y));
  }
  g.rotation.z = Math.PI / 2;
  return g;
}

/** A matchbox with its drawer half open and a few matches. */
function createMatches() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.07, 0.2), mat(0xd9b44a, 0.35)));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.072, 0.05), mat(0xb03020, 0.35), 0, 0, -0.04));
  g.add(mesh(new THREE.BoxGeometry(0.26, 0.05, 0.18), mat(0x8a6a40, 0.3), 0.12, 0.01));
  for (let i = 0; i < 3; i++) {
    const z = -0.05 + i * 0.05;
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.012, 0.012), mat(0xe8d0a0, 0.3), 0.13, 0.045, z));
    g.add(mesh(new THREE.SphereGeometry(0.016, 6, 5), mat(0xc0281c, 0.5), 0.24, 0.045, z));
  }
  return g;
}

/** Soft additive halo so the legend fragments can be spotted from afar. */
let haloTexture: THREE.Texture | null = null;
function halo(color: number, size: number) {
  if (!haloTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d")!;
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,0.9)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    haloTexture = new THREE.CanvasTexture(c);
  }
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: haloTexture, color, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 }),
  );
  sprite.scale.setScalar(size);
  return sprite;
}

/** A rolled piece of the legend: parchment scroll, rolled ends, red ribbon and wax seal. */
function createFragment() {
  const g = new THREE.Group();
  const parchment = mat(0xf0deb0, 0.55, { roughness: 0.9, side: THREE.DoubleSide });
  g.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 14), parchment));
  for (const y of [-0.215, 0.215]) g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 14), mat(0xc9ac72, 0.4), 0, y));
  // Loose sheet hanging from the roll.
  const sheet = mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.36, 12, 1, true, 0, Math.PI * 0.9),
    parchment,
    0.02,
    -0.01,
    0.015,
  );
  g.add(sheet);
  const ribbon = mesh(new THREE.TorusGeometry(0.058, 0.01, 6, 18), mat(0x9a1a14, 0.4), 0, 0.02);
  ribbon.rotation.x = Math.PI / 2;
  g.add(ribbon);
  const seal = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 12), mat(0xb3261e, 0.5, { roughness: 0.4 }), 0, 0.02, 0.064);
  seal.rotation.x = Math.PI / 2;
  g.add(seal);
  g.add(halo(0xffe0a0, 0.8));
  g.rotation.z = 0.35;
  return g;
}

function createItemMesh(kind: ItemKind): THREE.Object3D {
  const create: Record<ItemKind, () => THREE.Object3D> = {
    matches: createMatches,
    kerosene: createKerosene,
    aji: createAji,
    chaparro: createChaparro,
    battery: createBattery,
    bone: createBone,
    fragment: createFragment,
  };
  const g = new THREE.Group();
  g.add(create[kind]());
  return g;
}
