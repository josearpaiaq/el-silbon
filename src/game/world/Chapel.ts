import * as THREE from "three";

/** Axis-aligned box on the ground (world x, z), used as a collider. */
export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const WALL = 0.3;
const HEIGHT = 5;
const HALF_WIDTH = 4; // nave: x ±4
const BACK_Z = -5.5; // nave: z from -5.5 (altar) ...
const FRONT_Z = 4.9; // ... to 4.9, then the bell tower (the entrance) to 7.5
const TOWER_HALF = 1.3;
const TOWER_FRONT_Z = 7.5;
const DOOR_HALF = 0.9;
const DOOR_HEIGHT = 3;
const DOOR_OPEN_ANGLE = 1.75;
const WINDOW_DARK = 0x0a0806;
const WINDOW_LIT = 0xffc060;

/**
 * The chapel at the end of the trail: a real building you can walk into through the bell tower.
 * Its door opens at dawn (the race); inside there are pews, an altar and candles.
 */
export class Chapel {
  readonly group = new THREE.Group();
  /** Colliders in world space: walls, pews and altar (the door is separate). */
  readonly boxes: Box[] = [];
  /** Point just outside the door (where the race is measured to). */
  readonly doorPoint: THREE.Vector3;
  lit = false;
  private doorPivot = new THREE.Group();
  private doorAngle = 0;
  private doorTarget = 0;
  private doorBox: Box;
  private windows = new THREE.MeshBasicMaterial({ color: WINDOW_DARK });
  private outsideLight = new THREE.PointLight(0xffd27a, 0, 30, 1.5);
  private insideLight = new THREE.PointLight(0xffb060, 0, 18, 1.4);
  private flames: THREE.Mesh[] = [];
  private litCandles = 0;

  constructor(readonly position: THREE.Vector3) {
    this.group.position.copy(position);
    this.doorPoint = position.clone().add(new THREE.Vector3(0, 0, TOWER_FRONT_Z + 1.5));
    const wall = new THREE.MeshLambertMaterial({ color: 0xb9b2a0, flatShading: true });
    const roof = new THREE.MeshLambertMaterial({ color: 0x6b3a2a, flatShading: true, side: THREE.DoubleSide });
    const wood = new THREE.MeshLambertMaterial({ color: 0x4a3020, flatShading: true });

    // Walls as solid blocks (visible and collidable), local coordinates.
    const block = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, material = wall, collide = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
      mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      this.group.add(mesh);
      if (collide) this.boxes.push({ minX: position.x + x0, maxX: position.x + x1, minZ: position.z + z0, maxZ: position.z + z1 });
      return mesh;
    };
    block(-HALF_WIDTH, -HALF_WIDTH + WALL, BACK_Z, FRONT_Z, 0, HEIGHT); // left
    block(HALF_WIDTH - WALL, HALF_WIDTH, BACK_Z, FRONT_Z, 0, HEIGHT); // right
    block(-HALF_WIDTH, HALF_WIDTH, BACK_Z, BACK_Z + WALL, 0, HEIGHT); // back
    block(-HALF_WIDTH, -TOWER_HALF, FRONT_Z - WALL, FRONT_Z, 0, HEIGHT); // facade, left of the tower
    block(TOWER_HALF, HALF_WIDTH, FRONT_Z - WALL, FRONT_Z, 0, HEIGHT); // facade, right of the tower
    // Bell tower: two pillars around the passage, solid above the door.
    block(-TOWER_HALF, -DOOR_HALF, FRONT_Z, TOWER_FRONT_Z, 0, DOOR_HEIGHT + 0.2);
    block(DOOR_HALF, TOWER_HALF, FRONT_Z, TOWER_FRONT_Z, 0, DOOR_HEIGHT + 0.2);
    block(-TOWER_HALF, TOWER_HALF, FRONT_Z - WALL, TOWER_FRONT_Z, DOOR_HEIGHT + 0.2, 9, wall, false);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(0, 6, 3, 4, 1), roof);
    top.rotation.y = Math.PI / 4;
    top.scale.set(1, 1, 1.4);
    top.position.set(0, HEIGHT + 1.5, -0.3);
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF_WIDTH, FRONT_Z - BACK_Z), wood);
    ceiling.rotation.x = Math.PI / 2; // facing down
    ceiling.position.set(0, HEIGHT - 0.01, (BACK_Z + FRONT_Z) / 2);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(2 * HALF_WIDTH, TOWER_FRONT_Z - BACK_Z),
      new THREE.MeshLambertMaterial({ color: 0x5a4636 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.03, (BACK_Z + TOWER_FRONT_Z) / 2);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), wall);
    crossV.position.set(0, 10, 6.2);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 0.2), wall);
    crossH.position.set(0, 10.3, 6.2);
    this.group.add(top, ceiling, floor, crossV, crossH);

    // Heavy wooden door, hinged on its left side; it swings outward.
    const door = new THREE.Mesh(new THREE.BoxGeometry(2 * DOOR_HALF, DOOR_HEIGHT, 0.1), wood);
    door.position.set(DOOR_HALF, DOOR_HEIGHT / 2, 0);
    this.doorPivot.position.set(-DOOR_HALF, 0, TOWER_FRONT_Z - 0.05);
    this.doorPivot.add(door);
    this.group.add(this.doorPivot);
    this.doorBox = {
      minX: position.x - DOOR_HALF,
      maxX: position.x + DOOR_HALF,
      minZ: position.z + TOWER_FRONT_Z - 0.2,
      maxZ: position.z + TOWER_FRONT_Z,
    };

    // Arched windows on both sides (outside and inside faces) and in the bell tower.
    for (const side of [-1, 1]) {
      for (const z of [-3, 0, 3]) {
        for (const x of [HALF_WIDTH + 0.01, HALF_WIDTH - WALL - 0.01]) {
          const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.6), this.windows);
          w.position.set(x * side, 2.8, z);
          w.rotation.y = (Math.PI / 2) * side * (x > HALF_WIDTH ? 1 : -1);
          this.group.add(w);
        }
      }
    }
    const bell = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), this.windows);
    bell.position.set(0, 7.4, TOWER_FRONT_Z + 0.02);
    this.group.add(bell);

    // Pews on both sides of the aisle.
    for (const z of [-2.6, -1.2, 0.2, 1.6, 3.0]) {
      for (const side of [-1, 1]) {
        const x = side * 2.1;
        block(x - 1.2, x + 1.2, z - 0.25, z + 0.25, 0, 0.45, wood);
        block(x - 1.2, x + 1.2, z + 0.2, z + 0.3, 0.45, 1, wood, false);
      }
    }
    // Altar with a white cloth, and a cross on the back wall.
    block(-1, 1, BACK_Z + 0.6, BACK_Z + 1.4, 0, 1, wood);
    block(-1.05, 1.05, BACK_Z + 0.55, BACK_Z + 1.45, 1, 1.04, new THREE.MeshLambertMaterial({ color: 0xe8e0cc }), false);
    block(-0.08, 0.08, BACK_Z + WALL, BACK_Z + WALL + 0.1, 2.2, 4, wood, false);
    block(-0.5, 0.5, BACK_Z + WALL, BACK_Z + WALL + 0.1, 3.3, 3.45, wood, false);

    // Candles: four on the altar, then tall stands along the walls.
    const wax = new THREE.MeshLambertMaterial({ color: 0xeee6d0 });
    const flame = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const candle = (x: number, z: number, base: number) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 6), wax);
      c.position.set(x, base + 0.15, z);
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 5), flame);
      f.position.set(x, base + 0.36, z);
      f.visible = false;
      this.flames.push(f);
      this.group.add(c, f);
    };
    for (const x of [-0.75, -0.25, 0.25, 0.75]) candle(x, BACK_Z + 1, 1.04);
    for (const z of [-3.8, -0.5, 2.4]) {
      for (const side of [-1, 1]) {
        const x = side * (HALF_WIDTH - 0.7);
        block(x - 0.05, x + 0.05, z - 0.05, z + 0.05, 0, 1.2, wood, false);
        candle(x, z, 1.2);
      }
    }

    this.outsideLight.position.set(0, 2.5, TOWER_FRONT_Z + 1.5);
    this.insideLight.position.set(0, 3.2, -1);
    this.group.add(this.outsideLight, this.insideLight);
  }

  get candleCount() {
    return this.flames.length;
  }

  /** Lights the candles up to `count` (one by one in the dawn finale). */
  lightCandles(count: number) {
    this.litCandles = Math.min(count, this.flames.length);
    this.flames.forEach((f, i) => (f.visible = i < this.litCandles));
    this.windows.color.set(this.litCandles > 0 ? WINDOW_LIT : WINDOW_DARK);
  }

  /** The 3 campfires are lit: the altar candles burn and it glows from afar. */
  light() {
    this.lit = true;
    this.outsideLight.intensity = 30;
    this.lightCandles(Math.max(this.litCandles, 4));
  }

  openDoor() {
    this.doorTarget = DOOR_OPEN_ANGLE;
  }

  closeDoor() {
    this.doorTarget = 0;
  }

  reset() {
    this.lit = false;
    this.outsideLight.intensity = 0;
    this.lightCandles(0);
    this.doorTarget = this.doorAngle = 0;
    this.doorPivot.rotation.y = 0;
  }

  /** Inside the nave (past the bell tower). */
  contains(p: THREE.Vector3) {
    const x = p.x - this.position.x;
    const z = p.z - this.position.z;
    return Math.abs(x) < HALF_WIDTH - WALL && z > BACK_Z + WALL && z < FRONT_Z - WALL;
  }

  /** The closed door blocks the way; an open one doesn't. */
  get colliders(): Box[] {
    return this.doorAngle < 1 ? [...this.boxes, this.doorBox] : this.boxes;
  }

  update(time: number, delta: number) {
    this.doorAngle = THREE.MathUtils.damp(this.doorAngle, this.doorTarget, 2.5, delta);
    this.doorPivot.rotation.y = -this.doorAngle; // swings outward
    const flicker = 0.9 + Math.sin(time * 9) * 0.06 + Math.sin(time * 5.3) * 0.04;
    this.insideLight.intensity = (this.litCandles / this.flames.length) * 22 * flicker;
    if (this.lit) this.outsideLight.intensity = 30 * (0.9 + Math.sin(time * 5) * 0.1);
    for (const f of this.flames) f.scale.y = flicker + Math.sin(time * 13 + f.position.x * 7) * 0.1;
  }
}
