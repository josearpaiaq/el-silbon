import * as THREE from "three";

export const DOG_BARK_SECONDS = 25; // how long a dog can keep barking per night
export const DOG_ALERT_DISTANCE = 24; // the dog starts barking when El Silbón is this close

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

/** Low-poly guard dog that sits by a house door. */
export function createDog(): THREE.Group {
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
