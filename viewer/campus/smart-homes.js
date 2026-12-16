import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {Group} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FACILITIES} from './data.js';

// One request shares materials and maps between all four targets. The homes
// retain independent transforms, with a separate garden for the CF-17 exhibit.
export async function loadHomes(buffer){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene}=buffer?await loader.parseAsync(buffer,'')
    :await loader.loadAsync(import.meta.env.BASE_URL+'models/terra-axis.glb');
  const designs=scene.children.slice().sort((a,b)=>a.userData.panelCount-b.userData.panelCount);
  return designs.map(source=>{
    const home=new Group();
    home.name=source.name;
    Object.assign(home.userData,source.userData);
    for(const mesh of [...source.children]){
      mesh.receiveShadow=true;
      const mat=mesh.material;
      mesh.castShadow=!mat.transparent;
      if(mat.transparent)mat.depthWrite=false;
      if(mat.map)mat.map.anisotropy=4;
      home.add(mesh);
    }
    return home;
  });
}

// Keep the batch-built house in the campus if the GLB isn't available. Share
// geometry and materials with the city. Never clone the residential parcel.
export function placePrototype(scene,homes){
  const yard=scene.getObjectByName('CF-17');
  const proxy=yard?.getObjectByName('CF-17-court-placeholder');
  if(!proxy||!homes?.[0])return null;
  const {w,d}=FACILITIES[16];
  const prototype=new Group();
  prototype.name='CF-17-Court';
  prototype.position.set(-.23*w,.025,.34*d);
  for(const mesh of homes[0].children){
    if(mesh.isMesh&&mesh.userData.landscape===false)prototype.add(mesh.clone());
  }
  if(!prototype.children.length)return null;
  prototype.traverse(item=>{item.userData.facility=17;});
  yard.add(prototype);
  proxy.removeFromParent();
  proxy.traverse(item=>item.geometry?.dispose());
  return prototype;
}
