import * as THREE from "three";

/** A simple metal flashlight; the lens glows. `withHand` adds a hand holding it (first person). */
export function createFlashlightModel(withHand: boolean): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0x3a3a40, flatShading: true });
  const grip = new THREE.MeshLambertMaterial({ color: 0x1c1c20, flatShading: true });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10), grip);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.05, 10), metal);
  neck.position.y = 0.125;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.05, 12), metal);
  head.position.y = 0.175;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), new THREE.MeshBasicMaterial({ color: 0xfff4d0 }));
  lens.rotation.x = -Math.PI / 2;
  lens.position.y = 0.201;
  const button = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.03, 0.012), metal);
  button.position.set(0, 0.04, 0.032);
  g.add(body, neck, head, lens, button);
  if (withHand) {
    const skin = new THREE.MeshLambertMaterial({ color: 0x9a6b4a, flatShading: true });
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.08), skin);
    hand.position.y = -0.02;
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 8), new THREE.MeshLambertMaterial({ color: 0xcfc4a8, flatShading: true }));
    sleeve.position.set(0.02, -0.2, 0.03);
    g.add(hand, sleeve);
  }
  g.visible = false;
  return g;
}

export interface PlayerBody {
  root: THREE.Group;
  /** Torso, head, hat and arms: leans forward when running. */
  upper: THREE.Group;
  /** Pivots at the hips and shoulders (left, right), swung by the walk cycle. */
  legs: THREE.Group[];
  arms: THREE.Group[];
}

/** Llanero in liqui-liqui and sombrero, with jointed limbs. Only visible in third person. */
export function createPlayerBody(): PlayerBody {
  const root = new THREE.Group();
  const upper = new THREE.Group();
  upper.position.y = 0.9; // pivot at the hips
  root.add(upper);
  const shirt = new THREE.MeshLambertMaterial({ color: 0xcfc4a8, flatShading: true });
  const pants = new THREE.MeshLambertMaterial({ color: 0x3a3428, flatShading: true });
  const skin = new THREE.MeshLambertMaterial({ color: 0x9a6b4a, flatShading: true });
  const leather = new THREE.MeshLambertMaterial({ color: 0x3d2a1a, flatShading: true });
  const hat = new THREE.MeshLambertMaterial({ color: 0x6a5238, flatShading: true });
  const add = (parent: THREE.Object3D, mesh: THREE.Mesh, x: number, y: number, z = 0) => {
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const legs: THREE.Group[] = [];
  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(0.11 * side, 0.9, 0);
    add(leg, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.8, 6), pants), 0, -0.42);
    add(leg, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.26), leather), 0, -0.84, 0.04); // alpargatas
    root.add(leg);
    legs.push(leg);

    const arm = new THREE.Group();
    arm.position.set(0.29 * side, 0.6, 0); // shoulder, relative to the hips
    arm.rotation.z = 0.1 * side;
    add(arm, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.6, 6), shirt), 0, -0.3);
    add(arm, new THREE.Mesh(new THREE.SphereGeometry(0.05, 5, 4), skin), 0, -0.64);
    upper.add(arm);
    arms.push(arm);
  }
  add(upper, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.7, 8), shirt), 0, 0.32);
  add(upper, new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.06, 8), leather), 0, 0); // belt
  add(upper, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 6), skin), 0, 0.7);
  add(upper, new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 1), skin), 0, 0.84).scale.set(0.95, 1.1, 1);
  add(upper, new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.025, 14), hat), 0, 0.96);
  add(upper, new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.16, 10), hat), 0, 1.05);
  add(upper, new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.04, 10), leather), 0, 0.99);
  return { root, upper, legs, arms };
}
