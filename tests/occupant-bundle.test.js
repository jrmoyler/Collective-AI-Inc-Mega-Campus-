import test from 'node:test';
import assert from 'node:assert/strict';
import pack from '../viewer/campus/occupant-source.js';
import {bundleOccupants} from '../scripts/occupant-bundle.js';
import {decodeOccupants, occupantLoader} from '../viewer/campus/occupant-loader.js';

const {manifest, binary} = bundleOccupants(pack);
const fields = ['position', 'normal', 'uv', 'index'];

test('production occupant package preserves every accessory, material and buffer byte', async () => {
  assert.ok(binary.length < 1_650_000);
  assert.ok(manifest.length < 24_000);
  const copy = JSON.parse(manifest);
  await decodeOccupants(copy, new Response(binary));
  for (const variant of copy.variants) {
    for (const part of variant.parts) {
      for (const key of fields) {
        const {data, type} = part[key];
        part[key] = {type, data: Buffer.from(data).toString('base64')};
      }
    }
  }
  assert.deepEqual(copy, pack);
});

test('failed asset fetch can be retried, concurrent and repeat entries reuse the pack', async t => {
  let calls = 0;
  const copy = JSON.parse(manifest);
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return calls === 1 ? new Response(null, {status: 503}) : new Response(binary);
  });
  const load = occupantLoader(copy, '/occupants.bin');
  await assert.rejects(load(), /503/);
  assert.equal(copy.variants[0].parts[0].normal.data, undefined);
  await Promise.all([load(), load()]);
  await load();
  assert.equal(calls, 2);
  assert.ok(copy.variants[0].parts[0].normal.data instanceof Uint8Array);
});

test('legacy browsers decode the compressed mesh asset without DecompressionStream', async t => {
  const copy = JSON.parse(manifest);
  const original = globalThis.DecompressionStream;
  t.after(() => { globalThis.DecompressionStream = original; });
  globalThis.DecompressionStream = undefined;
  await decodeOccupants(copy, new Response(binary));
  assert.equal(Buffer.from(copy.variants[0].parts[0].position.data).toString('base64'),
    pack.variants[0].parts[0].position.data);
});
