// Inverse of scripts/occupant-bundle.js. Verify before exposing the pack so
// a truncated response cannot leave a partially populated geometry cache.
export async function decodeOccupants(pack, response) {
  if (!response.ok) throw new Error('Occupant asset unavailable: ' + response.status);
  let bytes;
  if (typeof DecompressionStream === 'function') {
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  } else {
    const {gunzipSync} = await import('three/addons/libs/fflate.module.js');
    bytes = gunzipSync(new Uint8Array(await response.arrayBuffer()));
  }
  const buffers = [];
  const specs = pack.variants.flatMap(v => v.parts.flatMap(p => [p.position, p.normal, p.uv, p.index]));
  let cursor = 0;
  // Buffer IDs preserve packed order even if a bundler reorders fields.
  const ordered = [];
  for (const spec of specs) ordered[spec.buffer] = spec;
  for (const {buffer, type, length} of ordered) {
    if (cursor + length > bytes.length) throw new Error('Truncated occupant asset');
    const raw = new Uint8Array(length);
    const stride = type === 5123 ? 2 : 4;
    for (let lane = 0; lane < stride; lane++) {
      for (let i = lane; i < length; i += stride) raw[i] = bytes[cursor++];
    }
    buffers[buffer] = raw;
  }
  if (cursor !== bytes.length) throw new Error('Unexpected occupant asset size');
  for (const spec of specs) spec.data = buffers[spec.buffer];
}

export function occupantLoader(pack, url) {
  let pending;
  return () => {
    pending ??= fetch(url).then(response => decodeOccupants(pack, response)).catch(error => {
      pending = null; // Re-entry can retry a failed asset load.
      throw error;
    });
    return pending;
  };
}
