import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Box3, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

test('synergy node preserves the spire anchor and fits four PBR draws', async () => {
  const bytes = fs.readFileSync('public/models/synergy-node.glb');
  assert.ok(bytes.length < 400 * 1024);
  const {scene} = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), ''
  );
  const bounds = new Box3().setFromObject(scene, true);
  assert.ok(bounds.min.distanceTo(new Vector3(-3.6, 0, -3.6)) < 1e-4);
  assert.ok(bounds.max.distanceTo(new Vector3(3.6, 6.565, 3.6)) < 1e-4);
  const meshes = [];
  scene.traverse(object => { if (object.isMesh) meshes.push(object); });
  assert.equal(meshes.length, 4);
  assert.equal(meshes.filter(m => m.material.emissive.getHex() !== 0).length, 1);
  let triangles = 0;
  for (const {geometry, material} of meshes) {
    assert.ok(material.isMeshStandardMaterial && !material.transparent);
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
    assert.ok(geometry.index.array.every(i => i < geometry.attributes.position.count));
    triangles += geometry.index.count / 3;
  }
  assert.ok(triangles < 8000, 'mesh is repeated at all ten spires');
});
