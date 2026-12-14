import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const WORLD_SIZE = 300;
/** Lit campfires needed to light the chapel candles. */
export const FIRES_FOR_CHAPEL = 3;
export const CAMPFIRE_SAFE_RADIUS = 6;
export const WORLD_LIMIT = WORLD_SIZE / 2 - 2;

/** Circle on the ground (x, z) — used for colliders and safe zones. */
export interface Circle {
  x: number;
  z: number;
  r: number;
}

interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class Campfire {
  lit = false;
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

  ignite() {
    this.lit = true;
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

  update(time: number) {
    if (!this.lit) return;
    const flicker = 0.85 + Math.sin(time * 13) * 0.08 + Math.sin(time * 7.3) * 0.07;
    this.light.intensity = 25 * flicker;
    this.flame.scale.set(1, flicker * 1.1, 1);
  }
}

/**
 * The llano map: fixed landmarks (chapel, houses, campfires) so players can orient,
 * random palm trees, simple colliders and place names (used later by the AI legend).
 */
export type PlaceId = "chapel" | "house" | "campfire" | "plain";

const DOG_BARK_SECONDS = 25; // how long a dog can keep barking per night
const DOG_ALERT_DISTANCE = 24; // the dog starts barking when El Silbón is this close

/** An abandoned house: a hiding place. Some have a guard dog that scares El Silbón away. */
export class House {
  /** Point in front of the door (where the player stands to hide / reappears). */
  readonly door: THREE.Vector3;
  /** Closed door; hidden while the player is inside so they can watch the doorway. */
  doorMesh: THREE.Object3D | null = null;
  dogStamina = DOG_BARK_SECONDS;
  barking = false;
  dog: THREE.Object3D | null = null;

  constructor(
    readonly position: THREE.Vector3,
    readonly hasDog: boolean,
  ) {
    this.door = position.clone().add(new THREE.Vector3(0, 0, 3.6));
  }

  get dogAwake() {
    return this.hasDog && this.dogStamina > 0;
  }
}

export class World {
  readonly campfires: Campfire[] = [];
  readonly chapelPosition = new THREE.Vector3(0, 0, -110);
  readonly houses = [
    new House(new THREE.Vector3(-70, 0, 26), true),
    new House(new THREE.Vector3(80, 0, 50), false),
    new House(new THREE.Vector3(58, 0, -42), true),
    new House(new THREE.Vector3(-55, 0, -70), false),
    new House(new THREE.Vector3(-20, 0, 100), true),
    new House(new THREE.Vector3(110, 0, -105), false),
  ];
  chapelLit = false;
  private circles: Circle[] = [];
  private boxes: Box[] = [];
  private chapelLight = new THREE.PointLight(0xffd27a, 0, 30, 1.5);
  private chapelWindows = new THREE.MeshBasicMaterial({ color: 0x0a0806 });
  private fireflies!: THREE.Points;
  private fireflyBase: Float32Array = new Float32Array();

  constructor(private scene: THREE.Scene) {
    this.buildSkyAndGround();
    this.buildChapel();
    this.houses.forEach((h, i) => this.buildHouse(h, i));
    const firePositions = [
      [14, -20], // close to the start, to learn the mechanic
      [-105, -12],
      [100, -90],
      [30, 110],
      [120, 25],
      [-110, 105],
    ];
    for (const [x, z] of firePositions) {
      const p = new THREE.Vector3(x, 0, z);
      const fire = new Campfire(p);
      this.campfires.push(fire);
      this.scene.add(fire.group);
      this.circles.push({ x: p.x, z: p.z, r: 0.9 });
    }
    this.buildPalms(220);
    this.buildGrass(14000);
    this.buildFireflies(300);
  }

  /** Called when the 3 campfires are lit: the chapel candles light up and it becomes a refuge. */
  lightChapel() {
    this.chapelLit = true;
    this.chapelLight.intensity = 30;
    this.chapelWindows.color.set(0xffc060);
  }

  /** Every night starts with all campfires and the chapel unlit. */
  resetNight() {
    this.campfires.forEach((f) => f.extinguish());
    this.chapelLit = false;
    this.chapelLight.intensity = 0;
    this.chapelWindows.color.set(0x0a0806);
    this.houses.forEach((h) => {
      if (h.doorMesh) h.doorMesh.visible = true;
      h.dogStamina = DOG_BARK_SECONDS;
      h.barking = false;
    });
  }

  /**
   * Dogs bark while El Silbón is near their house (and they are not exhausted).
   * Returns the houses whose dog just started or stopped barking (for sounds and messages).
   */
  updateDogs(delta: number, silbon: THREE.Vector3): { started: House[]; tired: House[] } {
    const started: House[] = [];
    const tired: House[] = [];
    for (const h of this.houses) {
      if (!h.hasDog) continue;
      const near = h.dogAwake && Math.hypot(silbon.x - h.position.x, silbon.z - h.position.z) < DOG_ALERT_DISTANCE;
      if (near && !h.barking) started.push(h);
      h.barking = near;
      if (h.barking) {
        h.dogStamina = Math.max(0, h.dogStamina - delta);
        if (h.dogStamina === 0) {
          h.barking = false;
          tired.push(h);
        }
      }
    }
    return { started, tired };
  }

  /** Zones El Silbón cannot enter. */
  safeZones(): Circle[] {
    const zones: Circle[] = this.campfires
      .filter((f) => f.lit)
      .map((f) => ({ x: f.position.x, z: f.position.z, r: CAMPFIRE_SAFE_RADIUS }));
    if (this.chapelLit) zones.push({ x: this.chapelPosition.x, z: this.chapelPosition.z, r: 11 });
    for (const h of this.houses) {
      if (h.barking) zones.push({ x: h.position.x, z: h.position.z, r: 16 });
    }
    return zones;
  }

  update(time: number) {
    this.campfires.forEach((f) => f.update(time));
    for (const h of this.houses) {
      if (!h.dog) continue;
      // Barking dogs jump around; tired dogs lie down.
      h.dog.position.y = h.barking ? Math.abs(Math.sin(time * 9)) * 0.15 : 0;
      h.dog.rotation.z = h.hasDog && !h.dogAwake ? Math.PI / 2.2 : 0;
    }
    if (this.chapelLit) this.chapelLight.intensity = 30 * (0.9 + Math.sin(time * 5) * 0.1);

    // Fireflies drift slowly and pulse together.
    const pos = this.fireflies.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const b = i * 3;
      pos.setXYZ(
        i,
        this.fireflyBase[b] + Math.sin(time * 0.3 + i) * 1.5,
        this.fireflyBase[b + 1] + Math.sin(time * 0.7 + i * 1.7) * 0.4,
        this.fireflyBase[b + 2] + Math.cos(time * 0.25 + i * 0.5) * 1.5,
      );
    }
    pos.needsUpdate = true;
    (this.fireflies.material as THREE.PointsMaterial).opacity = 0.55 + Math.sin(time * 1.3) * 0.35;
  }

  /** Pushes a point (player) out of solid objects. */
  resolveCollision(p: THREE.Vector3, radius: number) {
    for (const c of this.circles) {
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + radius;
      if (d < min && d > 0.0001) {
        p.x = c.x + (dx / d) * min;
        p.z = c.z + (dz / d) * min;
      }
    }
    for (const b of this.boxes) {
      const cx = THREE.MathUtils.clamp(p.x, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(p.z, b.minZ, b.maxZ);
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < radius) {
        if (d > 0.0001) {
          p.x = cx + (dx / d) * radius;
          p.z = cz + (dz / d) * radius;
        } else {
          p.x = p.x < (b.minX + b.maxX) / 2 ? b.minX - radius : b.maxX + radius;
        }
      }
    }
    p.x = THREE.MathUtils.clamp(p.x, -WORLD_LIMIT, WORLD_LIMIT);
    p.z = THREE.MathUtils.clamp(p.z, -WORLD_LIMIT, WORLD_LIMIT);
  }

  /** True if a point is free of solid objects (with some margin). */
  isFree(x: number, z: number, margin: number) {
    if (this.circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + margin)) return false;
    return !this.boxes.some(
      (b) => x > b.minX - margin && x < b.maxX + margin && z > b.minZ - margin && z < b.maxZ + margin,
    );
  }

  /** Human-readable place name, e.g. for the death legend. */
  describePlace(p: THREE.Vector3): PlaceId {
    const flat = new THREE.Vector3(p.x, 0, p.z);
    if (flat.distanceTo(this.chapelPosition) < 18) return "chapel";
    if (this.houses.some((h) => h.position.distanceTo(flat) < 12)) return "house";
    if (this.campfires.some((f) => f.position.distanceTo(flat) < 10)) return "campfire";
    return "plain";
  }

  private buildSkyAndGround() {
    const night = new THREE.Color(0x0a0d1a);
    this.scene.background = night;
    this.scene.fog = new THREE.FogExp2(night, 0.045);
    this.scene.add(new THREE.HemisphereLight(0x3a4a7a, 0x0b0b0b, 0.9));
    const moon = new THREE.DirectionalLight(0x9fb4ff, 0.8);
    moon.position.set(-30, 60, -20);
    this.scene.add(moon);

    // Sky: stars and a low moon (not affected by fog, they are "infinitely" far).
    const starPositions: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.95); // upper hemisphere
      starPositions.push(
        400 * Math.sin(phi) * Math.cos(theta),
        400 * Math.cos(phi) + 10,
        400 * Math.sin(phi) * Math.sin(theta),
      );
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
    this.scene.add(
      new THREE.Points(
        starGeometry,
        new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.4, sizeAttenuation: false, fog: false }),
      ),
    );
    const moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(7, 24),
      new THREE.MeshBasicMaterial({ color: 0xbdb9a8, fog: false }),
    );
    moonDisc.position.set(-150, 140, -230);
    moonDisc.lookAt(0, 0, 0);
    this.scene.add(moonDisc);

    // Ground with patches of dry and dark grass (vertex colors).
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 120, 120),
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    );
    ground.rotation.x = -Math.PI / 2;
    const pos = ground.geometry.attributes.position;
    const colors: number[] = [];
    const green = new THREE.Color(0x2c3a1e);
    const dry = new THREE.Color(0x4a4426);
    const dark = new THREE.Color(0x1a2412);
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, Math.random() * 0.3);
      const patch = Math.sin(pos.getX(i) * 0.07) * Math.cos(pos.getY(i) * 0.09);
      const c = green.clone().lerp(patch > 0 ? dry : dark, Math.abs(patch) * 0.8 + Math.random() * 0.15);
      colors.push(c.r, c.g, c.b);
    }
    ground.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    ground.geometry.computeVertexNormals();
    this.scene.add(ground);
  }

  /** Tall savanna grass tufts (one instanced mesh, cheap to draw). */
  private buildGrass(count: number) {
    const geometry = new THREE.ConeGeometry(0.12, 0.9, 3);
    geometry.translate(0, 0.45, 0);
    const grass = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshLambertMaterial({ color: 0x4a5a2a, flatShading: true }),
      count,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const color = new THREE.Color();
    let placed = 0;
    while (placed < count) {
      const x = (Math.random() - 0.5) * WORLD_SIZE * 0.96;
      const z = (Math.random() - 0.5) * WORLD_SIZE * 0.96;
      if (!this.isFree(x, z, 1.5)) continue;
      // Clearings around campfires (so the safe ring is visible) and the chapel.
      if (this.campfires.some((f) => Math.hypot(f.position.x - x, f.position.z - z) < CAMPFIRE_SAFE_RADIUS + 1)) continue;
      if (Math.hypot(this.chapelPosition.x - x, this.chapelPosition.z - z) < 12) continue;
      e.set((Math.random() - 0.5) * 0.5, Math.random() * Math.PI, (Math.random() - 0.5) * 0.5);
      const s = 0.6 + Math.random() * 0.9;
      m.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(e), new THREE.Vector3(s, s * (0.7 + Math.random()), s));
      grass.setMatrixAt(placed, m);
      grass.setColorAt(placed, color.setHSL(0.18 + Math.random() * 0.08, 0.35, 0.18 + Math.random() * 0.1));
      placed++;
    }
    this.scene.add(grass);
  }

  private buildFireflies(count: number) {
    this.fireflyBase = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.fireflyBase[i * 3] = (Math.random() - 0.5) * WORLD_SIZE * 0.9;
      this.fireflyBase[i * 3 + 1] = 0.5 + Math.random() * 2;
      this.fireflyBase[i * 3 + 2] = (Math.random() - 0.5) * WORLD_SIZE * 0.9;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.fireflyBase.slice(), 3));
    this.fireflies = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: 0xd8ff6a,
        size: 0.12,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.fireflies);
  }

  private buildChapel() {
    const p = this.chapelPosition;
    const chapel = new THREE.Group();
    chapel.position.copy(p);
    const wall = new THREE.MeshLambertMaterial({ color: 0xb9b2a0, flatShading: true });
    const roof = new THREE.MeshLambertMaterial({ color: 0x6b3a2a, flatShading: true });
    const dark = new THREE.MeshBasicMaterial({ color: 0x050505 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 11), wall);
    body.position.y = 2.5;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0, 6, 3, 4, 1), roof);
    top.rotation.y = Math.PI / 4;
    top.scale.set(1, 1, 1.4);
    top.position.y = 6.5;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9, 2.6), wall);
    tower.position.set(0, 4.5, 6.2);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), wall);
    crossV.position.set(0, 10, 6.2);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 0.2), wall);
    crossH.position.set(0, 10.3, 6.2);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 3), dark);
    door.position.set(0, 1.5, 7.52);
    this.chapelLight.position.set(0, 2.5, 9);
    chapel.add(body, top, tower, crossV, crossH, door, this.chapelLight);
    // Arched windows along both sides and in the bell tower (they glow when the candles are lit).
    for (const side of [-1, 1]) {
      for (const z of [-3, 0, 3]) {
        const window = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.6), this.chapelWindows);
        window.position.set(4.01 * side, 2.8, z);
        window.rotation.y = (Math.PI / 2) * side;
        chapel.add(window);
      }
    }
    const bell = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), this.chapelWindows);
    bell.position.set(0, 7.4, 7.52);
    chapel.add(bell);
    this.scene.add(chapel);
    this.boxes.push({ minX: p.x - 4, maxX: p.x + 4, minZ: p.z - 5.5, maxZ: p.z + 7.5 });
  }

  /** Bahareque house: earth walls on a wooden frame, gabled palm-thatch roof, porch and a window. */
  private buildHouse(h: House, variant: number) {
    const p = h.position;
    const house = new THREE.Group();
    house.position.copy(p);
    const wall = new THREE.MeshLambertMaterial({ color: variant % 2 ? 0x8a6e4e : 0x9a8466, flatShading: true });
    const wood = new THREE.MeshLambertMaterial({ color: 0x3d2a1a, flatShading: true });
    const thatch = new THREE.MeshLambertMaterial({ color: 0x5a4a2c, flatShading: true, side: THREE.DoubleSide });
    const dark = new THREE.MeshBasicMaterial({ color: 0x050505 });
    const add = (mesh: THREE.Mesh, x: number, y: number, z: number) => {
      mesh.position.set(x, y, z);
      house.add(mesh);
      return mesh;
    };

    // Four thin walls; the front one has a real doorway (1.1 m wide, 2 m tall).
    const T = 0.15;
    add(new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, T), wall), 0, 1.3, -2.5 + T / 2);
    for (const side of [-1, 1]) {
      add(new THREE.Mesh(new THREE.BoxGeometry(T, 2.6, 5), wall), (2.5 - T / 2) * side, 1.3, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.6, T), wall), 1.525 * side, 1.3, 2.5 - T / 2);
    }
    add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, T), wall), 0, 2.3, 2.5 - T / 2);
    add(new THREE.Mesh(new THREE.BoxGeometry(5, T, 5), wall), 0, 2.6, 0); // ceiling
    for (const [x, z] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) {
      add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 0.18), wood), x, 1.35, z); // corner posts
    }
    // Gabled roof: two sloped thatch panels with overhang, plus the triangular gables.
    for (const side of [-1, 1]) {
      const panel = add(new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.15, 7.2), thatch), 1.45 * side, 3.45, 0.9);
      panel.rotation.z = -0.6 * side;
    }
    const gable = new THREE.CylinderGeometry(0, 2.6, 1.5, 3, 1);
    gable.rotateY(Math.PI / 2);
    for (const z of [-2.5, 2.5]) {
      const g = add(new THREE.Mesh(gable, wall), 0, 3.35, z);
      g.scale.set(1, 1, 0.08);
    }
    // Porch: posts holding the roof overhang over the door.
    for (const x of [-2.2, 2.2]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.5, 5), wood), x, 1.25, 4.3);
    // Door frame (two jambs and a lintel) around a real opening in the front wall.
    for (const x of [-0.6, 0.6]) add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.15, 0.14), wood), x, 1.07, 2.5);
    add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.14), wood), 0, 2.1, 2.5);
    h.doorMesh = add(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2), dark), 0, 1, 2.56);
    // Dark interior: dirt floor and a hammock hanging across the room.
    add(new THREE.Mesh(new THREE.PlaneGeometry(4.9, 4.9), new THREE.MeshLambertMaterial({ color: 0x2a2018 })), 0, 0.31, 0)
      .rotation.x = -Math.PI / 2;
    const hammock = add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 3.2, 8, 1, true, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0x6a3a2a, side: THREE.DoubleSide })),
      -1.6,
      1.1,
      -0.2,
    );
    hammock.rotation.set(Math.PI / 2, 0, Math.PI); // hangs along the left wall
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.7), dark), 2.51, 1.5, 0).rotation.y = Math.PI / 2; // window
    add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.45), wood), 2.55, 1.5, 0.6).rotation.y = 0.5; // open shutter
    this.scene.add(house);
    if (h.hasDog) {
      h.dog = createDog();
      h.dog.position.set(p.x + 3, 0, p.z + 5.5);
      h.dog.rotation.y = 0.4;
      this.scene.add(h.dog);
    }
    this.boxes.push({ minX: p.x - 2.5, maxX: p.x + 2.5, minZ: p.z - 2.5, maxZ: p.z + 2.5 });
  }

  /**
   * Moriche palms: one detailed palm geometry (curved trunk + drooping fronds) drawn
   * many times with instancing, so 200+ palms cost only 2 draw calls.
   */
  private buildPalms(count: number) {
    const { trunk, fronds } = createPalmGeometry();
    const trunks = new THREE.InstancedMesh(
      trunk,
      new THREE.MeshLambertMaterial({ color: 0x4a3626, flatShading: true }),
      count,
    );
    const leaves = new THREE.InstancedMesh(
      fronds,
      new THREE.MeshLambertMaterial({ color: 0x24502a, flatShading: true, side: THREE.DoubleSide }),
      count,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let placed = 0;
    while (placed < count) {
      const x = (Math.random() - 0.5) * WORLD_SIZE * 0.94;
      const z = (Math.random() - 0.5) * WORLD_SIZE * 0.94;
      if (Math.hypot(x, z) < 6 || !this.isFree(x, z, 4)) continue;
      const s = 0.8 + Math.random() * 0.45;
      m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, Math.random() * Math.PI * 2), new THREE.Vector3(s, s, s));
      trunks.setMatrixAt(placed, m);
      leaves.setMatrixAt(placed, m);
      this.circles.push({ x, z, r: 0.3 });
      placed++;
    }
    this.scene.add(trunks, leaves);
  }
}

/** A moriche palm ~7 m tall: slightly curved, ringed trunk and 9 drooping fronds. */
function createPalmGeometry() {
  const height = 7;
  const segments = 6;
  const trunkParts: THREE.BufferGeometry[] = [];
  let top = new THREE.Vector3();
  for (let i = 0; i < segments; i++) {
    const h = height / segments;
    const lean = (i / segments) ** 2 * 0.9; // the trunk bends as it grows
    const part = new THREE.CylinderGeometry(0.2 - i * 0.012, 0.24 - i * 0.012, h * 1.02, 7);
    part.translate(lean, h * i + h / 2, 0);
    trunkParts.push(part);
    top = new THREE.Vector3(lean, h * (i + 1), 0);
  }
  const crown = new THREE.SphereGeometry(0.35, 6, 4);
  crown.translate(top.x, top.y, top.z);
  trunkParts.push(crown);

  const frondParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    // Each frond: a long, thin leaf bent downward in 3 segments.
    const angle = (i / 9) * Math.PI * 2 + Math.random() * 0.3;
    const pieces = [
      { length: 1.4, droop: -0.25 },
      { length: 1.3, droop: 0.25 },
      { length: 1.1, droop: 0.8 },
    ];
    let cursor = top.clone();
    let pitch = -0.35 - Math.random() * 0.2; // start slightly upward
    for (const [index, piece] of pieces.entries()) {
      pitch += piece.droop;
      const width = 0.55 - index * 0.15;
      const leaf = new THREE.PlaneGeometry(piece.length, width, 1, 1);
      leaf.translate(piece.length / 2, 0, 0);
      leaf.rotateX(Math.PI / 2);
      leaf.rotateZ(-pitch);
      leaf.rotateY(angle);
      leaf.translate(cursor.x, cursor.y, cursor.z);
      frondParts.push(leaf);
      const dir = new THREE.Vector3(Math.cos(-pitch), Math.sin(-pitch), 0).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        angle,
      );
      cursor = cursor.clone().addScaledVector(dir, piece.length);
    }
  }
  return { trunk: mergeGeometries(trunkParts), fronds: mergeGeometries(frondParts) };
}

function createDog(): THREE.Group {
  const dog = new THREE.Group();
  const fur = new THREE.MeshLambertMaterial({ color: 0x5a4632, flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.8), fur);
  body.position.y = 0.45;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.32), fur);
  head.position.set(0, 0.68, 0.5);
  dog.add(body, head);
  for (const [x, z] of [[-0.12, 0.3], [0.12, 0.3], [-0.12, -0.3], [0.12, -0.3]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), fur);
    leg.position.set(x, 0.15, z);
    dog.add(leg);
  }
  return dog;
}
