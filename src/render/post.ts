import { PostProcessing, type Node, type WebGPURenderer } from 'three/webgpu';
import { colorToDirection, directionToColor, mrt, normalView, output, pass, renderOutput, sample, vec4 } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { fxaa } from 'three/examples/jsm/tsl/display/FXAANode.js';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { denoise } from 'three/examples/jsm/tsl/display/DenoiseNode.js';
import type * as THREE from 'three';

/** Which post effects are on (also switchable one by one in the ?debug=1 overlay). */
export interface PostFlags {
  ao: boolean;
  bloom: boolean;
  aa: boolean;
}

/**
 * TSL post-processing chain (WebGPU and WebGL2 backends):
 * scene → GTAO (ambient occlusion, half resolution) → bloom → tone mapping → FXAA.
 */
export class PostPipeline {
  readonly post: PostProcessing;
  private readonly scenePass: ReturnType<typeof pass>;
  private bloomNode: ReturnType<typeof bloom> | null = null;
  flags: PostFlags = { ao: true, bloom: true, aa: true };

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
    if (this.flags.aa) {
      // FXAA works on the final (tone-mapped, sRGB) image.
      this.post.outputColorTransform = false;
      node = fxaa(renderOutput(node as typeof color));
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
