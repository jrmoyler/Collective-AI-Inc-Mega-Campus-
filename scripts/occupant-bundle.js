import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {normalizePath} from 'vite';
import {gzipSync} from 'node:zlib';

// Keep the authored source intact for Node tools and generate the browser
// payload only during a production build. Repeated accessories share buffers.
export function bundleOccupants(source) {
  const buffers = [];
  const indices = new Map();
  const manifest = JSON.stringify(source, (_, value) => {
    if (typeof value?.data !== 'string') return value;
    const {type, data} = value;
    if (![5123, 5125, 5126].includes(type)) throw new Error('Unknown occupant component type');
    const stride = type === 5123 ? 2 : 4;
    const key = type + ':' + data;
    if (!indices.has(key)) {
      const raw = Buffer.from(data, 'base64');
      if (raw.length % stride) throw new Error('Truncated occupant buffer');
      // Adjacent high bytes of positions/normals and indices compress well.
      // Group byte planes without quantizing any component.
      const planes = Buffer.alloc(raw.length);
      let cursor = 0;
      for (let lane = 0; lane < stride; lane++) {
        for (let i = lane; i < raw.length; i += stride) planes[cursor++] = raw[i];
      }
      indices.set(key, {type, buffer: buffers.length, length: raw.length});
      buffers.push(planes);
    }
    return indices.get(key);
  });
  return {manifest, binary: gzipSync(Buffer.concat(buffers), {level: 9})};
}

export function occupantBundlePlugin() {
  const modulePath = normalizePath(fileURLToPath(new URL('../viewer/campus/occupant-source.js', import.meta.url)));
  const sourcePath = fileURLToPath(new URL('../viewer/campus/occupant-meshes.json', import.meta.url));
  return {
    name: 'campus-occupant-bundle',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (id !== modulePath) return;
      this.addWatchFile(sourcePath);
      const {manifest, binary} = bundleOccupants(JSON.parse(readFileSync(sourcePath, 'utf8')));
      const ref = this.emitFile({type: 'asset', name: 'occupants.bin', source: binary});
      return `import {occupantLoader} from './occupant-loader.js';
        const pack = ${manifest};
        export const loadOccupants = occupantLoader(pack, import.meta.ROLLUP_FILE_URL_${ref});
        export default pack;`;
    }
  };
}
