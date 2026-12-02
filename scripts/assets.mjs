// Asset pipeline: optimises raw models from assets/models/ into public/models/
// and regenerates public/models/manifest.json.
//
//   npm run assets
//
// - geometry: dedup, prune, weld, Meshopt compression (EXT_meshopt_compression)
// - textures: resized to ≤ 1024 px and converted to WebP (EXT_texture_webp)
// - KTX2/Basis: optional; if the `toktx` tool (KTX-Software) is installed,
//   run `gltf-transform uastc` yourself – the game's loader already supports KTX2.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const SRC = 'assets/models';
const OUT = 'public/models';

function walk(dir) {
  let out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out = out.concat(walk(p));
    else if (/\.(glb|gltf)$/i.test(f)) out.push(p);
  }
  return out;
}

await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const files = [];
let before = 0;
let after = 0;
for (const src of walk(SRC)) {
  const rel = relative(SRC, src).replace(/\\/g, '/').replace(/\.gltf$/i, '.glb');
  const doc = await io.read(src);
  await doc.transform(
    dedup(),
    prune(),
    weld(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024] }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const out = join(OUT, rel);
  mkdirSync(dirname(out), { recursive: true });
  const bin = await io.writeBinary(doc);
  writeFileSync(out, bin);
  const size = statSync(src).size;
  before += size;
  after += bin.byteLength;
  files.push(rel);
  console.log(`${rel}: ${(size / 1024).toFixed(1)} kB → ${(bin.byteLength / 1024).toFixed(1)} kB`);
}

writeFileSync(
  join(OUT, 'manifest.json'),
  JSON.stringify(
    {
      comment:
        'Automatisch erzeugt von `npm run assets` aus assets/models/. Nur gelistete Modelle werden geladen, sonst nutzt das Spiel die prozedurale Grundform.',
      files: files.sort(),
    },
    null,
    2,
  ) + '\n',
);
console.log(`${files.length} Modelle, ${(before / 1024).toFixed(1)} kB → ${(after / 1024).toFixed(1)} kB`);
