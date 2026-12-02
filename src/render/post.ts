import { PostProcessing, type Node, type WebGPURenderer } from 'three/webgpu';
import {
  abs,
  colorToDirection,
  directionToColor,
  float,
  length,
  mix,
  mrt,
  normalView,
  output,
  pass,
  renderOutput,
  sample,
  saturation,
  screenUV,
  smoothstep,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import { gaussianBlur } from 'three/examples/jsm/tsl/display/GaussianBlurNode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { fxaa } from 'three/examples/jsm/tsl/display/FXAANode.js';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { denoise } from 'three/examples/jsm/tsl/display/DenoiseNode.js';
import type * as THREE from 'three';

/** Which post effects are on (also switchable one by one in the ?debug=1 overlay). */
export interface PostFlags {
  ao: boolean;
  bloom: boolean;
  /** Miniature look: blur above and below a sharp band, stronger when zoomed out. */
  tiltShift: boolean;
  /** Warm colour grading (slightly warmer, a touch more saturation). */
  grade: boolean;
  vignette: boolean;
  aa: boolean;
}

export const POST_ALL: PostFlags = { ao: true, bloom: true, tiltShift: true, grade: true, vignette: true, aa: true };

/**
 * TSL post-processing chain (WebGPU and WebGL2 backends):
 * scene → GTAO (ambient occlusion, half resolution) → bloom → tone mapping → FXAA.
 */
export class PostPipeline {
  readonly post: PostProcessing;
  private readonly scenePass: ReturnType<typeof pass>;
  private bloomNode: ReturnType<typeof bloom> | null = null;
  flags: PostFlags = { ...POST_ALL };
  /** 0 = no tilt-shift (close-up) … 1 = full miniature blur (overview). */
  private readonly tilt = uniform(0.6);

  constructor(renderer: WebGPURenderer, scene: THREE.Scene, private readonly camera: THREE.Camera) {
    this.post = new PostProcessing(renderer);
    this.scenePass = pass(scene, camera);
    // Normals for GTAO, packed into an 8-bit target to save bandwidth.
    this.scenePass.setMRT(mrt({ output, normal: directionToColor(normalView) }));
    this.build();
  }

  set(flags: Partial<PostFlags>): void {
    this.flags = { ...this.flags, ...flags };
    this.build();
  }

  /** Tilt-shift strength from the zoom level. */
  setTiltShift(strength: number): void {
    this.tilt.value = Math.max(0, Math.min(1, strength));
  }

  /** Bloom strength (follows the time of day); no-op when bloom is off. */
  setBloomStrength(v: number): void {
    if (this.bloomNode) this.bloomNode.strength.value = v;
  }

  private build(): void {
    const sp = this.scenePass;
    const color = sp.getTextureNode('output');
    // Typed loosely: each stage returns a different node class.
    let node: Node = color;
    if (this.flags.ao) {
      const normalTex = sp.getTextureNode('normal');
      const normals = sample((uv) => colorToDirection(normalTex.sample(uv)));
      const aoNode = ao(sp.getTextureNode('depth'), normals, this.camera);
      aoNode.resolutionScale = 0.5;
      aoNode.radius.value = 0.55;
      aoNode.thickness.value = 0.8;
      aoNode.scale.value = 1.3;
      // GTAO is noisy at half resolution: a depth/normal-aware denoise smooths it.
      const smooth = denoise(aoNode.getTextureNode(), sp.getTextureNode('depth'), normals, this.camera);
      const occlusion = smooth.r;
      node = vec4(color.rgb.mul(occlusion), color.a);
    }
    if (this.flags.bloom) {
      this.bloomNode = bloom(color, 0.35, 0.5, 0.93);
      node = (node as typeof color).add(this.bloomNode);
    } else {
      this.bloomNode = null;
    }
    if (this.flags.tiltShift) {
      // Sharp horizontal band in the middle; blur grows towards top and bottom.
      const blurred = gaussianBlur(node as typeof color, null, 3.5);
      blurred.resolutionScale = 0.5;
      // Only the outer edges blur: the middle 60 % of the screen (the restaurant) stays sharp.
      const band = smoothstep(float(0.3), float(0.5), abs(screenUV.y.sub(0.5)));
      node = mix(node as typeof color, blurred, band.mul(this.tilt));
    }
    const display = this.flags.grade || this.flags.vignette || this.flags.aa;
    if (display) {
      // From here on we work on the tone-mapped sRGB image.
      this.post.outputColorTransform = false;
      let out = renderOutput(node as typeof color) as unknown as typeof color;
      if (this.flags.grade) {
        const warm = (out as typeof color).rgb.mul(vec3(1.04, 1.0, 0.93));
        out = vec4(saturation(warm, float(1.08)), 1) as unknown as typeof color;
      }
      if (this.flags.vignette) {
        const d = length(screenUV.sub(0.5));
        const v = float(1).sub(smoothstep(float(0.42), float(0.85), d).mul(0.32));
        out = vec4(out.rgb.mul(v), 1) as unknown as typeof color;
      }
      node = this.flags.aa ? fxaa(out) : out;
    } else {
      this.post.outputColorTransform = true;
    }
    this.post.outputNode = node as typeof color;
    this.post.needsUpdate = true;
  }

  render(): void {
    this.post.render();
  }
}
