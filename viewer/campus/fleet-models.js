import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const models={
 vehicles:'campus-vehicles.glb',
 drones:'campus-drones.glb',
 android:'animus-prime.glb'
};

// Each GLB is self-contained. Keep a failed class independent of the rest.
async function fetchScene(path,signal){
 const response=await fetch(import.meta.env.BASE_URL+'models/'+path,{signal});
 if(!response.ok)throw new Error('HTTP '+response.status);
 const gltf=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'');
 return gltf.scene;
}

export async function preloadFleetModels(load=fetchScene,signal){
 return Object.fromEntries(await Promise.all(Object.entries(models).map(async ([name,path])=>{
  try{return [name,await load(path,signal)];}
  catch(error){
   console.warn('Fleet detail unavailable for '+name,error);
   return [name,null];
  }
 })));
}

// Start requests immediately. Only time spent waiting *after* constructing
// terrain and facilities counts against the additional startup budget.
export function beginFleetPreload(load=fetchScene){
 const controller=new AbortController();
 const result=preloadFleetModels(load,controller.signal);
 return async function finish(timeout=6000){
  const timer=setTimeout(()=>controller.abort(),timeout);
  try{return await result;}
  finally{clearTimeout(timer);}
 };
}
