import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {BoxGeometry,Group,Mesh} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FACILITIES} from './data.js';
import {materials,setDepthRank} from './geometry.js';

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
      // Terra Axis laminates stand only 5 mm above their metal trays.
      // Preserve the racking at eye level, bias the cells at aerial ranges.
      if(mat.name==='PV laminate')setDepthRank(mat,-1);
      if(mat.map)mat.map.anisotropy=4;
      home.add(mesh);
    }
    return home;
  });
}

// Five exhibition bays. Match the centre Court to the household meter in
// the yard view. Local offsets centre the asymmetrical entrance / meter wings.
// Copy only the shell, furnishings and compact planted terrace, never the
// residential lot, carport or feeder. The gallery shares GPU data across sites.
export function placePrototype(scene,homes){
  const yard=scene.getObjectByName('CF-17');
  const proxy=yard?.getObjectByName('CF-17-court-placeholder');
  if(!proxy||yard.getObjectByName('CF-17-village'))return null;
  const {w,d}=FACILITIES[16];
  const village=new Group();
  village.name='CF-17-village';
  const designs=[[1,1],[2,1],[0,.2],[3,1.26],[0,.2]];
  for(const [id] of designs){
    if(!homes?.[id]?.children.some(mesh=>mesh.isMesh&&mesh.userData.landscape===false))return null;
  }
  const path=new BoxGeometry(1.73,.10,5);
  for(const [i,[id,offset]] of designs.entries()){
    const prototype=new Group();
    prototype.name='CF-17-'+homes[id].name+(i===4?'-east':'');
    prototype.position.set(w*(-.44+.105*i)+offset,.025,.34*d);
    for(const mesh of homes[id].children){
      if(mesh.isMesh&&mesh.userData.landscape===false)prototype.add(mesh.clone());
    }
    const walk=new Mesh(path,materials.stone);
    walk.name='Exhibit approach';
    walk.position.set(3.31,.018,7.53);
    walk.receiveShadow=true;
    prototype.add(walk);
    village.add(prototype);
  }
  village.traverse(item=>{item.userData.facility=17;});
  yard.add(village);
  proxy.visible=false;
  return village.children[2];
}
