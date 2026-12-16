import * as T from 'three';
import {FACILITIES, SPIRES, LAKES} from './data.js';

// A second draw of the full campus (including interiors and ten thousand trees)
// would overwhelm street views. Mirror just the silhouettes in one unlit batch.
// Positions come from the same metre coordinates as the visible scene.
function bankGeometry(trees, overlooks) {
  const points=[], colors=[], indices=[];
  const tint=new T.Color();
  function solid(x,z,y,h,rx,rz,color,n=4,taper=1,yaw=0) {
    const base=points.length/3;
    tint.set(color);
    for(let i=0;i<n;i++){
      const angle=(i+.5)*2*Math.PI/n, scale=n===4?Math.SQRT2:1;
      const u=rx*Math.cos(angle)*scale, v=rz*Math.sin(angle)*scale;
      const dx=u*Math.cos(yaw)+v*Math.sin(yaw), dz=v*Math.cos(yaw)-u*Math.sin(yaw);
      points.push(x+dx,y,z+dz,x+dx*taper,y+h,z+dz*taper);
      colors.push(tint.r*.45,tint.g*.45,tint.b*.45,tint.r,tint.g,tint.b);
      const a=base+2*i,b=base+2*((i+1)%n);
      indices.push(a,b,a+1,b,b+1,a+1);
      if(i>0&&i<n-1)indices.push(base,a,b);
    }
  }
  for(const {x,z,w,d,h,form} of FACILITIES){
    const round=['ring','round','dome','spire','stadium'].includes(form);
    const taper=({prism:.28,dome:.5,spire:.2})[form]??1;
    solid(x,z,0,h,w/2,d/2,0x6893a6,round?10:4,taper);
    solid(x,z,0,Math.min(h*.28,5),w*.51,d*.51,0xb39d7e,round?10:4);
  }
  for(const [x,z] of SPIRES){
    solid(x,z,0,72,1.7,1.7,0x6ca7b5,4,.17);
    solid(x,z,47,1,7,7,0xbca5ed,8);
  }
  for(const {x,z,height,r,pink} of trees){
    if(!LAKES.some(([cx,cz,rx,rz])=>Math.abs(x-cx)<rx+100&&Math.abs(z-cz)<rz+100))continue;
    solid(x,z,height*.25,height*.73,r*.86,r*.86,pink?0xd98eab:0x53763d,5,.48);
  }
  for(const site of overlooks){
    if(!site)continue;
    const {x,z,yaw,width,depth}=site;
    const reach=4.7+depth*.5, dx=x+Math.sin(yaw)*reach,dz=z+Math.cos(yaw)*reach;
    solid(dx,dz,.48,.31,width*.5,depth*.5,0x966448,4,1,yaw);
    solid(dx,dz,3.4,.4,width*.47,depth*.34,0xa98162,4,1,yaw);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return geometry;
}

export function createWaterReflections(trees,overlooks,level,uniforms,waterMaterial){
  const target=new T.WebGLRenderTarget(384,256,{depthBuffer:true});
  const scene=new T.Scene(),material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const banks=new T.Mesh(bankGeometry(trees,overlooks),material);
  banks.scale.y=-1;
  banks.position.y=2*level;
  scene.add(banks);
  const clear=new T.Color(), view=new T.Matrix4(),projection=new T.Matrix4();
  let valid=false,canvas=null;
  // Context restoration re-uploads the geometry but clears the target.
  const invalidate=()=>{valid=false;};
  const dispose=()=>{
    canvas?.removeEventListener('webglcontextrestored',invalidate);
    target.dispose();
    banks.geometry.dispose();
    material.dispose();
    waterMaterial.removeEventListener('dispose',dispose);
  };
  waterMaterial.addEventListener('dispose',dispose);
  uniforms.uBanks={value:target.texture};
  uniforms.uBankMix={value:0};
  return (renderer,camera)=>{
    uniforms.uBankMix.value=0;
    if(!renderer?.isWebGLRenderer||!camera?.isPerspectiveCamera||camera.position.y>90)return;
    if(!valid||!view.equals(camera.matrixWorldInverse)||!projection.equals(camera.projectionMatrix)){
      const previous=renderer.getRenderTarget(), face=renderer.getActiveCubeFace(), mip=renderer.getActiveMipmapLevel();
      const alpha=renderer.getClearAlpha(), autoClear=renderer.autoClear;
      renderer.getClearColor(clear);
      if(!valid){
        canvas=renderer.domElement;
        canvas.addEventListener('webglcontextrestored',invalidate,{once:true});
      }
      try{
        renderer.setRenderTarget(target);
        renderer.setClearColor(0,0);
        renderer.autoClear=true;
        renderer.render(scene,camera);
        view.copy(camera.matrixWorldInverse);
        projection.copy(camera.projectionMatrix);
        valid=true;
      }finally{
        renderer.autoClear=autoClear;
        renderer.setClearColor(clear,alpha);
        renderer.setRenderTarget(previous,face,mip);
      }
    }
    uniforms.uBankMix.value=1-T.MathUtils.smoothstep(camera.position.y,32,90);
  };
}
