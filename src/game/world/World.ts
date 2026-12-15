import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  addWind,
  createChaparroTreeGeometry,
  createGrassTuft,
  createSamanGeometry,
  createTermiteMoundGeometry,
} from "./Vegetation";
import { CAMPFIRE_SAFE_RADIUS, Campfire } from "./Campfire";
import { type Box, Chapel } from "./Chapel";
import { DOG_ALERT_DISTANCE, DOG_BARK_SECONDS, House, createDog } from "./House";

export const WORLD_SIZE = 300;
const RIPPLE_SECONDS = 1.6;
const RIPPLE_GEOMETRY = new THREE.RingGeometry(0.85, 1, 32);
const RIPPLE_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xb8c8e8, transparent: true, opacity: 0.35, depthWrite: false });

/**
 * Still water that isn't flat: small waves bend the surface normal, so the moon's glints
 * slide and shimmer across the esteros.
 */
function addRipples(material: THREE.MeshPhongMaterial, time: { value: number }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vWaterXZ;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWaterXZ = (modelMatrix * vec4(transformed, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vWaterXZ;\nuniform float waterTime;")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        vec2 w = vWaterXZ;
        float t = waterTime;
        vec2 slope = vec2(
          cos(w.x * 1.3 + t * 1.1) * 1.3 + cos((w.x + w.y) * 2.1 + t * 1.7) * 0.9,
          cos(w.y * 1.7 - t * 0.9) * 1.7 + cos((w.x + w.y) * 2.1 + t * 1.7) * 0.9
        ) * 0.05;
        normal = normalize(normal + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);`,
      );
  };
}
const MOON_COLOR = 0xbdb9a8;
const MOON_LIGHT = 0x9fb4ff;
const SKY_LIGHT = 0x5a6c9c;
const BLOOD_MOON_COLOR = 0xd8452c;
const BLOOD_MOON_LIGHT = 0xff7a60;
const BLOOD_SKY_LIGHT = 0x7a4a58;
/** Lit campfires needed to light the chapel candles. */
export const FIRES_FOR_CHAPEL = 3;
export const WORLD_LIMIT = WORLD_SIZE / 2 - 2;

/** Circle on the ground (x, z) — used for colliders and safe zones. */
export interface Circle {
  x: number;
  z: number;
  r: number;
}

/** Esteros: shallow lagoons (walkable, but nothing grows or spawns in them). */
const WATERS: Circle[] = [
  { x: -42, z: -28, r: 11 },
  { x: 72, z: 92, r: 14 },
  { x: -95, z: 60, r: 8 },
];
/** Dirt road from the start to the chapel, plus a branch to the first campfire (x, z waypoints). */
const TRAIL: [number, number][] = [
  [0, 8], [2, -20], [-3, -45], [4, -70], [0, -98],
];
const TRAIL_BRANCH: [number, number][] = [[2, -20], [14, -20]];
/** Old barbed-wire fences (start, end). */
const FENCES: [number, number, number, number][] = [
  [-140, -50, -60, -40],
  [30, 60, 130, 70],
  [-20, 130, -130, 120],
  [90, -20, 95, -130],
];


/**
 * The llano map: fixed landmarks (chapel, houses, campfires) so players can orient,
 * random palm trees, simple colliders and place names (used later by the AI legend).
 */
export type PlaceId = "chapel" | "house" | "campfire" | "plain";

export class World {
  readonly campfires: Campfire[] = [];
  readonly chapel = new Chapel(new THREE.Vector3(0, 0, -110));
  readonly chapelPosition = this.chapel.position;
  readonly houses = [
    new House(new THREE.Vector3(-70, 0, 26), true),
    new House(new THREE.Vector3(80, 0, 50), false),
    new House(new THREE.Vector3(58, 0, -42), true),
    new House(new THREE.Vector3(-55, 0, -70), false),
    new House(new THREE.Vector3(-20, 0, 100), true),
    new House(new THREE.Vector3(110, 0, -105), false),
  ];
  private circles: Circle[] = [];
  private boxes: Box[] = [];
  private skyLight!: THREE.HemisphereLight;
  private moonLight!: THREE.DirectionalLight;
  private moonDisc!: THREE.Mesh;
  /** Rings spreading on the water where the player wades. */
  private ripples: { mesh: THREE.Mesh; age: number }[] = [];
  private lastTime = 0;
  private fireflies!: THREE.Points;
  private fireflyBase: Float32Array = new Float32Array();
  /** Shared clock for the wind shaders (grass, reeds, leaves). */
  private windTime = { value: 0 };

  get chapelLit() {
    return this.chapel.lit;
  }

  /** How deep in an estero the point is: 0 on dry land, 1 in the middle. */
  waterDepthAt(x: number, z: number) {
    return waterDepth(x, z);
  }

  /** A ring spreading on the water (wading). */
  ripple(x: number, z: number) {
    const mesh = new THREE.Mesh(RIPPLE_GEOMETRY, RIPPLE_MATERIAL.clone());
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.05, z);
    this.scene.add(mesh);
    this.ripples.push({ mesh, age: 0 });
  }

  private updateRipples(delta: number) {
    for (const r of this.ripples) {
      r.age += delta;
      r.mesh.scale.setScalar(0.4 + r.age * 1.6);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.35 * Math.max(0, 1 - r.age / RIPPLE_SECONDS);
    }
    for (const r of this.ripples.filter((r) => r.age >= RIPPLE_SECONDS)) {
      this.scene.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.ripples = this.ripples.filter((r) => r.age < RIPPLE_SECONDS);
  }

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
    this.buildWaters();
    this.buildSavannaTrees(14, 90);
    this.buildTermiteMounds(45);
    this.buildFences();
    this.buildPalms(170);
    this.buildGrass(18000);
    this.buildFireflies(300);
  }

  /** Called when the 3 campfires are lit: the chapel candles light up and it becomes a refuge. */
  lightChapel() {
    this.chapel.light();
  }

  /** Every night starts with all campfires and the chapel unlit. */
  /** The final night: a big red moon, a reddish glow over the llano and no fireflies. */
  setBloodMoon(on: boolean) {
    (this.moonDisc.material as THREE.MeshBasicMaterial).color.set(on ? BLOOD_MOON_COLOR : MOON_COLOR);
    this.moonDisc.scale.setScalar(on ? 1.35 : 1);
    this.moonLight.color.set(on ? BLOOD_MOON_LIGHT : MOON_LIGHT);
    this.skyLight.color.set(on ? BLOOD_SKY_LIGHT : SKY_LIGHT);
    this.fireflies.visible = !on;
  }

  resetNight() {
    this.campfires.forEach((f) => f.extinguish());
    this.chapel.reset();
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
    this.windTime.value = time;
    for (const h of this.houses) {
      if (!h.dog) continue;
      // Barking dogs jump around; tired dogs lie down.
      h.dog.position.y = h.barking ? Math.abs(Math.sin(time * 9)) * 0.15 : 0;
      h.dog.rotation.z = h.hasDog && !h.dogAwake ? Math.PI / 2.2 : 0;
    }
    const delta = Math.min(time - this.lastTime, 0.1);
    this.lastTime = time;
    this.chapel.update(time, delta);
    this.updateRipples(delta);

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
    for (const b of [...this.boxes, ...this.chapel.colliders]) {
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
    if (WATERS.some((w) => Math.hypot(x - w.x, z - w.z) < w.r + margin)) return false;
    return ![...this.boxes, ...this.chapel.boxes].some(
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
    const night = new THREE.Color(0x121a30);
    this.scene.background = night;
    this.scene.fog = new THREE.FogExp2(night, 0.035);
    this.skyLight = new THREE.HemisphereLight(SKY_LIGHT, 0x141414, 1.5);
    this.moonLight = new THREE.DirectionalLight(MOON_LIGHT, 1.3);
    this.moonLight.position.set(-30, 60, -20);
    this.scene.add(this.skyLight, this.moonLight);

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
    this.moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(7, 24),
      new THREE.MeshBasicMaterial({ color: MOON_COLOR, fog: false }),
    );
    this.moonDisc.position.set(-150, 140, -230);
    this.moonDisc.lookAt(0, 0, 0);
    this.scene.add(this.moonDisc);

    // Ground: patches of green, dry and dark grass, a dirt road, and flat beds for the esteros.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 200, 200),
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );
    ground.rotation.x = -Math.PI / 2;
    const pos = ground.geometry.attributes.position;
    const colors: number[] = [];
    const green = new THREE.Color(0x2c3a1e);
    const dry = new THREE.Color(0x55492a);
    const dark = new THREE.Color(0x18220f);
    const dirt = new THREE.Color(0x4a3b2a);
    const mud = new THREE.Color(0x1c1a14);
    for (let i = 0; i < pos.count; i++) {
      // Plane is rotated: its local y is the world -z.
      const x = pos.getX(i);
      const z = -pos.getY(i);
      const water = waterDepth(x, z);
      const underChapel = Math.abs(x - this.chapel.position.x) < 5 && Math.abs(z - this.chapel.position.z) < 9;
      const height = Math.random() * 0.25 + Math.sin(x * 0.05) * Math.cos(z * 0.04) * 0.15;
      pos.setZ(i, water > 0 ? -0.15 * water : underChapel ? -0.05 : height); // the chapel floor stays clean
      const patch = Math.sin(x * 0.07) * Math.cos(z * 0.09) + Math.sin(x * 0.023 + z * 0.031) * 0.6;
      const c = green.clone().lerp(patch > 0 ? dry : dark, Math.min(1, Math.abs(patch) * 0.6) + Math.random() * 0.12);
      const road = trailDistance(x, z);
      if (road < 2.2) c.lerp(dirt, (1 - road / 2.2) * 0.85);
      if (water > 0 || waterDepth(x, z, 2) > 0) c.lerp(mud, 0.8);
      colors.push(c.r, c.g, c.b);
    }
    ground.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    ground.geometry.computeVertexNormals();
    this.scene.add(ground);
  }

  /** Savanna grass: tufts of curved blades from green to golden straw, swaying with the wind. */
  private buildGrass(count: number) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    addWind(material, this.windTime, 0.18);
    const grass = new THREE.InstancedMesh(createGrassTuft(), material, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color();
    const green = new THREE.Color(0x5d7a32);
    const straw = new THREE.Color(0xb09a52);
    let placed = 0;
    while (placed < count) {
      const x = (Math.random() - 0.5) * WORLD_SIZE * 0.96;
      const z = (Math.random() - 0.5) * WORLD_SIZE * 0.96;
      // Denser and taller where the "patch" noise is high: the llano grows in waves of straw.
      const patch = Math.sin(x * 0.07) * Math.cos(z * 0.09) + Math.sin(x * 0.023 + z * 0.031) * 0.6;
      if (Math.random() > 0.45 + patch * 0.35) continue;
      if (!this.isFree(x, z, 1.2) || trailDistance(x, z) < 1.6) continue;
      // Clearings around campfires (so the safe ring is visible) and the chapel.
      if (this.campfires.some((f) => Math.hypot(f.position.x - x, f.position.z - z) < CAMPFIRE_SAFE_RADIUS + 1)) continue;
      if (Math.hypot(this.chapelPosition.x - x, this.chapelPosition.z - z) < 12) continue;
      const s = 0.9 + Math.random() * 0.7 + Math.max(0, patch) * 0.6;
      m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, Math.random() * Math.PI * 2), new THREE.Vector3(s, s * (0.8 + Math.random() * 0.5), s));
      grass.setMatrixAt(placed, m);
      const dryness = THREE.MathUtils.clamp(0.35 + patch * 0.4 + (Math.random() - 0.5) * 0.4, 0, 1);
      grass.setColorAt(placed, color.copy(green).lerp(straw, dryness).multiplyScalar(0.55 + Math.random() * 0.25));
      placed++;
    }
    this.scene.add(grass);
  }

  /** Esteros: dark still water that catches the moon, ringed by reeds. */
  private buildWaters() {
    // Glossy and a touch bluer than the ground, so the esteros read as water under the moon.
    const water = new THREE.MeshPhongMaterial({
      color: 0x0a121c,
      emissive: 0x0e1a28,
      specular: 0xc8d4ff,
      shininess: 120,
      transparent: true,
      opacity: 0.92,
    });
    addRipples(water, this.windTime);
    const reedMaterial = new THREE.MeshLambertMaterial({ color: 0x2f4a22 });
    addWind(reedMaterial, this.windTime, 0.06);
    const reedGeometry = new THREE.CylinderGeometry(0.015, 0.03, 1.8, 4);
    reedGeometry.translate(0, 0.9, 0);
    const reedsPer = 140;
    const reeds = new THREE.InstancedMesh(reedGeometry, reedMaterial, WATERS.length * reedsPer);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let n = 0;
    for (const w of WATERS) {
      const shape = new THREE.CircleGeometry(w.r, 28);
      const p = shape.attributes.position;
      for (let i = 1; i < p.count; i++) {
        const k = 1 + Math.sin(i * 1.7 + w.x) * 0.08;
        p.setXY(i, p.getX(i) * k, p.getY(i) * k);
      }
      const mesh = new THREE.Mesh(shape, water);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(w.x, 0.02, w.z);
      this.scene.add(mesh);
      for (let i = 0; i < reedsPer; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = w.r * (0.85 + Math.random() * 0.3);
        e.set((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3);
        const s = 0.6 + Math.random() * 0.7;
        m.compose(new THREE.Vector3(w.x + Math.cos(a) * d, 0, w.z + Math.sin(a) * d), q.setFromEuler(e), new THREE.Vector3(1, s, 1));
        reeds.setMatrixAt(n++, m);
      }
    }
    this.scene.add(reeds);
  }

  /** A few huge samanes (landmarks you can see from afar) and many small crooked chaparros. */
  private buildSavannaTrees(samanes: number, chaparros: number) {
    const place = (count: number, margin: number, collider: number, add: (m: THREE.Matrix4, i: number) => void) => {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      let placed = 0;
      while (placed < count) {
        const x = (Math.random() - 0.5) * WORLD_SIZE * 0.92;
        const z = (Math.random() - 0.5) * WORLD_SIZE * 0.92;
        if (Math.hypot(x, z) < 10 || !this.isFree(x, z, margin) || trailDistance(x, z) < margin) continue;
        if (this.campfires.some((f) => Math.hypot(f.position.x - x, f.position.z - z) < CAMPFIRE_SAFE_RADIUS + margin)) continue;
        const s = 0.8 + Math.random() * 0.5;
        m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, Math.random() * Math.PI * 2), new THREE.Vector3(s, s, s));
        add(m, placed);
        this.circles.push({ x, z, r: collider * s });
        placed++;
      }
    };
    const leafMaterial = (color: number) => {
      const material = new THREE.MeshLambertMaterial({ color, flatShading: true });
      addWind(material, this.windTime, 0.004);
      return material;
    };
    const bark = new THREE.MeshLambertMaterial({ color: 0x3b2c20, flatShading: true });

    const saman = createSamanGeometry();
    const samanWood = new THREE.InstancedMesh(saman.wood, bark, samanes);
    const samanLeaves = new THREE.InstancedMesh(saman.canopy, leafMaterial(0x1f3a1c), samanes);
    place(samanes, 9, 0.7, (m, i) => {
      samanWood.setMatrixAt(i, m);
      samanLeaves.setMatrixAt(i, m);
    });

    const chaparro = createChaparroTreeGeometry();
    const chaparroWood = new THREE.InstancedMesh(chaparro.wood, bark, chaparros);
    const chaparroLeaves = new THREE.InstancedMesh(chaparro.leaves, leafMaterial(0x3d4a26), chaparros);
    place(chaparros, 3, 0.2, (m, i) => {
      chaparroWood.setMatrixAt(i, m);
      chaparroLeaves.setMatrixAt(i, m);
    });
    this.scene.add(samanWood, samanLeaves, chaparroWood, chaparroLeaves);
  }

  /** Red-earth termite mounds scattered over the savanna. */
  private buildTermiteMounds(count: number) {
    const mounds = new THREE.InstancedMesh(
      createTermiteMoundGeometry(),
      new THREE.MeshLambertMaterial({ color: 0x6a4630, flatShading: true }),
      count,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let placed = 0;
    while (placed < count) {
      const x = (Math.random() - 0.5) * WORLD_SIZE * 0.94;
      const z = (Math.random() - 0.5) * WORLD_SIZE * 0.94;
      if (Math.hypot(x, z) < 8 || !this.isFree(x, z, 3) || trailDistance(x, z) < 3) continue;
      const s = 0.6 + Math.random() * 0.7;
      m.compose(new THREE.Vector3(x, -0.1, z), q.setFromAxisAngle(up, Math.random() * 6), new THREE.Vector3(s, s * (0.8 + Math.random() * 0.6), s));
      mounds.setMatrixAt(placed, m);
      this.circles.push({ x, z, r: 0.7 * s });
      placed++;
    }
    this.scene.add(mounds);
  }

  /** Old barbed-wire fences: leaning wooden posts and three sagging wires. */
  private buildFences() {
    const posts: THREE.Matrix4[] = [];
    const wires: number[] = [];
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (const [x1, z1, x2, z2] of FENCES) {
      const length = Math.hypot(x2 - x1, z2 - z1);
      const count = Math.floor(length / 3.5);
      let prev: THREE.Vector3 | null = null;
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const p = new THREE.Vector3(x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t);
        if (Math.random() < 0.06 || !this.isFree(p.x, p.z, 0.5)) {
          prev = null; // a gap: missing post, broken wire
          continue;
        }
        e.set((Math.random() - 0.5) * 0.12, Math.random() * Math.PI, (Math.random() - 0.5) * 0.12);
        posts.push(new THREE.Matrix4().compose(p, q.setFromEuler(e), new THREE.Vector3(1, 0.85 + Math.random() * 0.3, 1)));
        if (prev) {
          for (const h of [0.45, 0.8, 1.15]) {
            // Each span sags a little in the middle.
            const mid = prev.clone().lerp(p, 0.5);
            wires.push(prev.x, h, prev.z, mid.x, h - 0.05, mid.z, mid.x, h - 0.05, mid.z, p.x, h, p.z);
          }
        }
        prev = p;
      }
    }
    const postGeometry = new THREE.BoxGeometry(0.12, 1.4, 0.12);
    postGeometry.translate(0, 0.7, 0);
    const postMesh = new THREE.InstancedMesh(
      postGeometry,
      new THREE.MeshLambertMaterial({ color: 0x4a3a2a, flatShading: true }),
      posts.length,
    );
    posts.forEach((m, i) => postMesh.setMatrixAt(i, m));
    const wireGeometry = new THREE.BufferGeometry();
    wireGeometry.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3));
    const wireMesh = new THREE.LineSegments(wireGeometry, new THREE.LineBasicMaterial({ color: 0x55585a }));
    this.scene.add(postMesh, wireMesh);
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
    this.scene.add(this.chapel.group);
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

/** How deep inside an estero a point is (0 = outside, 1 = center); `margin` widens the shore. */
function waterDepth(x: number, z: number, margin = 0) {
  let depth = 0;
  for (const w of WATERS) {
    const d = Math.hypot(x - w.x, z - w.z);
    if (d < w.r + margin) depth = Math.max(depth, 1 - d / (w.r + margin));
  }
  return depth;
}

/** Distance from a point to the dirt road. */
function trailDistance(x: number, z: number) {
  let best = Infinity;
  for (const path of [TRAIL, TRAIL_BRANCH]) {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      const abx = bx - ax;
      const abz = bz - az;
      const t = THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz), 0, 1);
      best = Math.min(best, Math.hypot(x - (ax + abx * t), z - (az + abz * t)));
    }
  }
  return best;
}
