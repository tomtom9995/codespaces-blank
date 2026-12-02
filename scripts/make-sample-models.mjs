// Generates small sample GLB models from three.js primitives (no external assets),
// to exercise the model pipeline. Usage: node scripts/make-sample-models.mjs
import { Document, NodeIO } from '@gltf-transform/core';
import * as THREE from 'three';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

function addMesh(doc, scene, buffer, geometry, color, position = [0, 0, 0]) {
  const g = geometry.toNonIndexed();
  g.computeVertexNormals();
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.position.array)).setBuffer(buffer);
  const nor = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.normal.array)).setBuffer(buffer);
  const c = new THREE.Color(color);
  const material = doc.createMaterial().setBaseColorFactor([c.r, c.g, c.b, 1]).setRoughnessFactor(0.8).setMetallicFactor(0);
  const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setMaterial(material);
  const mesh = doc.createMesh().addPrimitive(prim);
  scene.addChild(doc.createNode().setMesh(mesh).setTranslation(position));
}

const models = {
  'decor/plant.glb': (doc, scene, buf) => {
    addMesh(doc, scene, buf, new THREE.CylinderGeometry(0.19, 0.14, 0.34, 16), 0xc97b55, [0, 0.17, 0]);
    addMesh(doc, scene, buf, new THREE.TorusGeometry(0.19, 0.025, 8, 24).rotateX(Math.PI / 2), 0xb3684a, [0, 0.34, 0]);
    addMesh(doc, scene, buf, new THREE.SphereGeometry(0.28, 16, 12), 0x6fae6a, [0, 0.62, 0]);
    addMesh(doc, scene, buf, new THREE.SphereGeometry(0.2, 14, 10), 0x5c9a63, [0.13, 0.82, 0.05]);
    addMesh(doc, scene, buf, new THREE.SphereGeometry(0.17, 14, 10), 0x86c07e, [-0.11, 0.88, -0.07]);
  },
};

const manifestPath = 'public/models/manifest.json';
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const io = new NodeIO();
for (const [file, build] of Object.entries(models)) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  build(doc, scene, buffer);
  const out = `public/models/${file}`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await io.writeBinary(doc));
  if (!manifest.files.includes(file)) manifest.files.push(file);
  console.log('wrote', out);
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
