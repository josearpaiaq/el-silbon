import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/** Vignette + animated film grain: the "old horror tape" look. */
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float vignette = smoothstep(0.85, 0.25, distance(vUv, vec2(0.5)));
      color.rgb *= mix(0.55, 1.0, vignette);
      color.rgb += (rand(vUv + fract(time)) - 0.5) * 0.025;
      gl_FragColor = color;
    }`,
};

/** Post-processing chain: render → bloom (eyes, fire, moon, fireflies) → film look → output. */
export class PostFx {
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private film = new ShaderPass(FilmShader);

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    // Only bright things glow (threshold): the night itself stays dark.
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.4, 0.4));
    this.composer.addPass(this.film);
    this.composer.addPass(new OutputPass());
  }

  render(camera: THREE.Camera, time: number) {
    this.renderPass.camera = camera;
    this.film.uniforms.time.value = time;
    this.composer.render();
  }

  setSize(width: number, height: number) {
    this.composer.setSize(width, height);
  }

  dispose() {
    this.composer.dispose();
  }
}
