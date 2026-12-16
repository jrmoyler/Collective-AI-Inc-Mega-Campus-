// Optional build-only compression. In a temporary directory install
// npm i @gltf-transform/{core,extensions,functions}@4.2.1 meshoptimizer@0.24.0
// Copy this script there. From repo root, run node /tmp/path/pack-smart-homes.mjs.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {meshopt} from '@gltf-transform/functions';
import {MeshoptEncoder, MeshoptDecoder} from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const path='public/models/terra-axis.glb';
const doc=await io.read(path);
await doc.transform(meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:15}));
await io.write(path,doc);
