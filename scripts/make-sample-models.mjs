// Generates small sample GLB models from three.js primitives (no external assets),
// to exercise the model pipeline. Writes raw files to assets/models/ – then run `npm run assets`.
// Usage: node scripts/make-sample-models.mjs
import { Document, NodeIO } from '@gltf-transform/core';
import * as THREE from 'three';
import { mkdirSync, writeFileSync } from 'node:fs';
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

function addPart(doc, parent, buffer, geometry, material, position = [0, 0, 0]) {
  const g = geometry.toNonIndexed();
  g.computeVertexNormals();
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.position.array)).setBuffer(buffer);
  const nor = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.normal.array)).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setMaterial(material);
  const node = doc.createNode().setMesh(doc.createMesh().addPrimitive(prim)).setTranslation(position);
  parent.addChild(node);
  return node;
}

function mat(doc, name, color) {
  const c = new THREE.Color(color);
  return doc.createMaterial(name).setBaseColorFactor([c.r, c.g, c.b, 1]).setRoughnessFactor(0.8).setMetallicFactor(0);
}

/** Rotation keyframes (around x) → quaternion accessor. */
function rotX(doc, buffer, angles) {
  const q = new THREE.Quaternion();
  const out = [];
  for (const a of angles) {
    q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
    out.push(q.x, q.y, q.z, q.w);
  }
  return doc.createAccessor().setType('VEC4').setArray(new Float32Array(out)).setBuffer(buffer);
}

/**
 * Low-poly person with limb pivots and four clips (Idle, Walk, Sit, Eat).
 * Materials are named Shirt / Skin / Trousers so the game can tint them.
 */
function person(doc, scene, buffer) {
  const shirt = mat(doc, 'Shirt', 0x8fb8de);
  const skin = mat(doc, 'Skin', 0xf2c9a5);
  const trousers = mat(doc, 'Trousers', 0x4a4f63);
  const eyes = mat(doc, 'Eyes', 0x2a2224);
  const root = doc.createNode('Root');
  scene.addChild(root);
  const hips = doc.createNode('Hips').setTranslation([0, 0.33, 0]);
  root.addChild(hips);
  addPart(doc, hips, buffer, new THREE.CapsuleGeometry(0.17, 0.24, 6, 14), shirt, [0, 0.2, 0]);
  const head = doc.createNode('Head').setTranslation([0, 0.58, 0]);
  hips.addChild(head);
  addPart(doc, head, buffer, new THREE.SphereGeometry(0.15, 16, 12), skin);
  addPart(doc, head, buffer, new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), mat(doc, 'Hair', 0x5b3d2e), [0, 0.02, -0.01]);
  for (const x of [-0.055, 0.055]) addPart(doc, head, buffer, new THREE.SphereGeometry(0.022, 8, 6), eyes, [x, 0.03, 0.135]);
  const limbs = {};
  for (const [name, x, y, geo, m] of [
    ['LegL', -0.08, 0, new THREE.CapsuleGeometry(0.06, 0.22, 4, 8), trousers],
    ['LegR', 0.08, 0, new THREE.CapsuleGeometry(0.06, 0.22, 4, 8), trousers],
    ['ArmL', -0.21, 0.35, new THREE.CapsuleGeometry(0.05, 0.2, 4, 8), shirt],
    ['ArmR', 0.21, 0.35, new THREE.CapsuleGeometry(0.05, 0.2, 4, 8), shirt],
  ]) {
    const pivot = doc.createNode(name).setTranslation([x, y, 0]);
    hips.addChild(pivot);
    addPart(doc, pivot, buffer, geo, m, [0, name.startsWith('Leg') ? -0.14 : -0.12, 0]);
    limbs[name] = pivot;
  }
  const clip = (name, duration, tracks) => {
    const anim = doc.createAnimation(name);
    for (const [limb, angles] of tracks) {
      const times = angles.map((_, i) => (i / (angles.length - 1)) * duration);
      const sampler = doc
        .createAnimationSampler()
        .setInput(doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buffer))
        .setOutput(rotX(doc, buffer, angles))
        .setInterpolation('LINEAR');
      anim.addSampler(sampler);
      anim.addChannel(doc.createAnimationChannel().setTargetNode(limbs[limb] ?? head).setTargetPath('rotation').setSampler(sampler));
    }
  };
  clip('Idle', 2, [
    ['ArmL', [0.05, -0.05, 0.05]],
    ['ArmR', [-0.05, 0.05, -0.05]],
    ['Head', [0, 0.06, 0]],
  ]);
  clip('Walk', 0.8, [
    ['LegL', [0.6, -0.6, 0.6]],
    ['LegR', [-0.6, 0.6, -0.6]],
    ['ArmL', [-0.5, 0.5, -0.5]],
    ['ArmR', [0.5, -0.5, 0.5]],
  ]);
  clip('Sit', 2, [
    ['LegL', [-1.45, -1.45]],
    ['LegR', [-1.45, -1.45]],
    ['ArmL', [-0.7, -0.75, -0.7]],
    ['ArmR', [-0.7, -0.65, -0.7]],
  ]);
  clip('Eat', 1.4, [
    ['LegL', [-1.45, -1.45]],
    ['LegR', [-1.45, -1.45]],
    ['ArmL', [-0.9, -0.9]],
    ['ArmR', [-1.0, -1.9, -1.0]],
    ['Head', [0.1, 0.25, 0.1]],
  ]);
}

const models = {
  'people/person.glb': person,
  'decor/plant.glb': (doc, scene, buf) => {
    addMesh(doc, scene, buf, new THREE.CylinderGeometry(0.19, 0.14, 0.34, 16), 0xc97b55, [0, 0.17, 0]);
    addMesh(doc, scene, buf, new THREE.TorusGeometry(0.19, 0.025, 8, 24).rotateX(Math.PI / 2), 0xb3684a, [0, 0.34, 0]);
    addMesh(doc, scene, buf, new THREE.SphereGeometry(0.28, 16, 12), 0x6fae6a, [0, 0.62, 0]);
    addMesh(doc, scene, buf, new THREE.SphereGeometry(0.2, 14, 10), 0x5c9a63, [0.13, 0.82, 0.05]);
    addMesh(doc, scene, buf, new THREE.SphereGeometry(0.17, 14, 10), 0x86c07e, [-0.11, 0.88, -0.07]);
  },
};

const io = new NodeIO();
for (const [file, build] of Object.entries(models)) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  build(doc, scene, buffer);
  const out = `assets/models/${file}`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await io.writeBinary(doc));
  console.log('wrote', out);
}
