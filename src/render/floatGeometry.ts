import * as THREE from 'three';

/**
 * Plain, non-indexed copy with every attribute as Float32 (no interleaving,
 * no quantization). Compressed GLB models store positions as normalized
 * Int16; transforming those in place would clamp them to ±1 and collapse
 * the model, so always convert before applyMatrix4 / merging.
 */
export function floatGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const base = src.index ? src.toNonIndexed() : src;
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(base.attributes)) {
    const a = attr as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
    const n = a.count;
    const size = a.itemSize;
    const data = new Float32Array(n * size);
    for (let i = 0; i < n; i++) {
      // getX/Y/Z/W denormalize normalized integer data.
      data[i * size] = a.getX(i);
      if (size > 1) data[i * size + 1] = a.getY(i);
      if (size > 2) data[i * size + 2] = a.getZ(i);
      if (size > 3) data[i * size + 3] = a.getW(i);
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  if (base !== src) base.dispose();
  return out;
}
