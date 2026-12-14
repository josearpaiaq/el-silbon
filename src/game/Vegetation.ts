import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Geometry for the llano's vegetation and details. Each one is drawn hundreds or thousands
 * of times with instancing (one draw call per kind), so they can be a bit detailed.
 */

/** A tuft of savanna grass: thin curved blades, dark at the base and bright at the tip. */
export function createGrassTuft(blades = 9) {
  const positions: number[] = [];
  const shade: number[] = [];
  const indices: number[] = [];
  for (let b = 0; b < blades; b++) {
    const angle = Math.random() * Math.PI * 2;
    const height = 0.55 + Math.random() * 0.75;
    const lean = 0.15 + Math.random() * 0.35; // how far the tip bends out
    const width = 0.04 + Math.random() * 0.03;
    const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const root = dir.clone().multiplyScalar(Math.random() * 0.3);
    // 3 rows: base (2 verts), middle (2 verts), tip (1 vert). The blade curves outward.
    const rows = [
      { y: 0, out: 0, w: width, s: 0.35 },
      { y: height * 0.55, out: lean * 0.3, w: width * 0.7, s: 0.7 },
    ];
    const start = positions.length / 3;
    for (const r of rows) {
      const c = root.clone().addScaledVector(dir, r.out).setY(r.y);
      positions.push(...c.clone().addScaledVector(side, -r.w).toArray(), ...c.clone().addScaledVector(side, r.w).toArray());
      shade.push(r.s, r.s, r.s, r.s, r.s, r.s);
    }
    const tip = root.clone().addScaledVector(dir, lean).setY(height);
    positions.push(...tip.toArray());
    shade.push(1, 1, 1);
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(shade, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Makes an instanced material sway with the wind: vertices move more the higher they are,
 * and each instance gets its own phase from its position. `time` is updated every frame.
 */
export function addWind(material: THREE.Material, time: { value: number }, strength: number) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWindTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec2 windAt = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        float gust = sin(uWindTime * 0.6 + windAt.x * 0.02) * 0.5 + 0.5;
        float sway = sin(uWindTime * 1.7 + windAt.x * 0.21 + windAt.y * 0.13) * (0.6 + gust)
                   + sin(uWindTime * 3.3 + windAt.y * 0.47) * 0.25;
        float bend = position.y * position.y * ${strength.toFixed(3)};
        transformed.x += sway * bend;
        transformed.z += sway * bend * 0.5;`,
      );
  };
}

/** Samán: short thick trunk, a few spreading branches and a wide, flat "umbrella" canopy. */
export function createSamanGeometry() {
  const wood: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.4, 0.6, 3.2, 8);
  trunk.translate(0, 1.6, 0);
  wood.push(trunk);
  const canopy: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + Math.random() * 0.4;
    const reach = 3 + Math.random() * 1.5;
    const branch = new THREE.CylinderGeometry(0.12, 0.25, reach, 6);
    branch.translate(0, reach / 2, 0);
    branch.rotateZ(-1.0); // spreads outward and up
    branch.rotateY(angle);
    branch.translate(0, 2.9, 0);
    wood.push(branch);
    const tipX = Math.cos(-angle) * reach * 0.84;
    const tipZ = Math.sin(-angle) * reach * 0.84;
    const blob = new THREE.IcosahedronGeometry(1, 1);
    blob.scale(2.6 + Math.random(), 0.9 + Math.random() * 0.3, 2.6 + Math.random());
    blob.translate(tipX, 2.9 + reach * 0.55 + 0.4, tipZ);
    canopy.push(blob);
  }
  const top = new THREE.IcosahedronGeometry(1, 1);
  top.scale(3.8, 1.1, 3.8);
  top.translate(0, 5.6, 0);
  canopy.push(top);
  return { wood: mergeGeometries(wood), canopy: jitter(mergeGeometries(canopy), 0.25) };
}

/** Chaparro tree (Curatella): small, crooked trunk and a few lumpy blobs of leaves. */
export function createChaparroTreeGeometry() {
  const wood: THREE.BufferGeometry[] = [];
  let x = 0;
  let z = 0;
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.CylinderGeometry(0.1 - i * 0.02, 0.14 - i * 0.02, 0.8, 5);
    const nx = x + (Math.random() - 0.5) * 0.35;
    const nz = z + (Math.random() - 0.5) * 0.35;
    seg.translate(0, 0.4, 0);
    seg.rotateZ((nx - x) * -1.2);
    seg.rotateX((nz - z) * 1.2);
    seg.translate(x, i * 0.75, z);
    wood.push(seg);
    x = nx;
    z = nz;
  }
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const blob = new THREE.IcosahedronGeometry(0.7 + Math.random() * 0.4, 0);
    blob.scale(1.2, 0.75, 1.2);
    blob.translate(x + (Math.random() - 0.5) * 1.4, 2.4 + Math.random() * 0.6, z + (Math.random() - 0.5) * 1.4);
    leaves.push(blob);
  }
  return { wood: mergeGeometries(wood), leaves: jitter(mergeGeometries(leaves), 0.12) };
}

/** Termite mound: a lumpy, pointed hill of red earth, 1–2 m tall. */
export function createTermiteMoundGeometry() {
  const profile = [
    [0.9, 0], [0.85, 0.2], [0.65, 0.5], [0.5, 0.9], [0.32, 1.3], [0.15, 1.6], [0, 1.7],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return jitter(new THREE.LatheGeometry(profile, 9), 0.08);
}

/** Random dents so shapes don't look machine-made (shared vertices stay together). */
function jitter(g: THREE.BufferGeometry, amount: number) {
  const pos = g.attributes.position;
  const offsets = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let o = offsets.get(key);
    if (!o) {
      o = new THREE.Vector3((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
      offsets.set(key, o);
    }
    pos.setXYZ(i, pos.getX(i) + o.x, pos.getY(i) + o.y, pos.getZ(i) + o.z);
  }
  g.computeVertexNormals();
  return g;
}
