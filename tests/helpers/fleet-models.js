import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

export async function loadFleetModel(path){
 const bytes=await readFile(new URL('../../public/models/'+path,import.meta.url));
 const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 return (await new GLTFLoader().parseAsync(data,'')).scene;
}
