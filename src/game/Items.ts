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
  respawn(spawn: THREE.Vector3) {
    this.group.clear();
    this.pickups = [];
    const used: THREE.Vector3[] = [spawn];

    for (const kind of Object.keys(SPAWN_COUNT) as ItemKind[]) {
      for (let i = 0; i < SPAWN_COUNT[kind]; i++) {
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

function glow(color: number) {
  return new THREE.MeshBasicMaterial({ color });
}

function createItemMesh(kind: ItemKind): THREE.Object3D {
  const g = new THREE.Group();
  switch (kind) {
    case "matches":
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.2), glow(0xd9b44a)));
      break;
    case "kerosene": {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 6), glow(0xa83a2a));
      g.add(can);
      break;
    }
    case "aji": {
      const pepper = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.35, 5), glow(0xe02a1a));
      pepper.rotation.z = Math.PI / 2.5;
      g.add(pepper);
      break;
    }
    case "chaparro": {
      const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1, 4), glow(0x8a6a3a));
      whip.rotation.z = Math.PI / 3;
      g.add(whip);
      break;
    }
    case "battery":
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 6), glow(0x5ac8e0)));
      break;
    case "bone": {
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 4), glow(0xe8e2d0));
      bone.rotation.z = Math.PI / 2;
      g.add(bone);
      break;
    }
    case "fragment": {
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.45), glow(0xf3e6b8));
      paper.material.side = THREE.DoubleSide;
      g.add(paper);
      break;
    }
  }
  return g;
}
