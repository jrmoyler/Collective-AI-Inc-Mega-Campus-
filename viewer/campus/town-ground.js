import * as T from 'three';
import survey from './new-albany.json' with {type:'json'};
import {groundFinish} from './village-ground.js';
import {setSurfaceOffset} from './geometry.js';

const W=1706,D=1554, rows=survey.terrain.length-1, cols=survey.terrain[0].length-1;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
export function heightAt(x,z){
  // Match PlaneGeometry's triangle diagonal, even over steep stream banks.
  const col=clamp((x/W+.5)*cols,0,cols),row=clamp((z/D+.5)*rows,0,rows);
  const i=Math.min(cols-1,Math.floor(col)),j=Math.min(rows-1,Math.floor(row));
  const u=col-i,v=row-j,a=survey.terrain[j],b=survey.terrain[j+1];
  return (u+v<1?a[i]*(1-u-v)+a[i+1]*u+b[i]*v:b[i+1]*(u+v-1)+a[i+1]*(1-v)+b[i]*(1-u))*.1;
}

export function mesh(group,name,geo,material,casts=true){
  const m=new T.Mesh(geo,material);
  m.name=name;m.castShadow=casts;m.receiveShadow=true;group.add(m);
  return m;
}

// The same residential frontage at both scales, from Main Street to all four lots.
const edge=[[-207,421],[-195,431],[-177,439.5],[-159,444],[-145,447.7],[-132,451.3],[-120,454],[-107,456],[-95,457.5],[-65,460.1]];
export const frontage=new T.SplineCurve(edge.map(([x,z])=>new T.Vector2(x,z)));

export function createTownGround(group,invalidate,connected=false){
  const terrain=new T.PlaneGeometry(W,D,cols,rows).rotateX(-Math.PI/2);
  for(let i=0;i<terrain.attributes.position.count;i++){
    terrain.attributes.position.setY(i,survey.terrain[Math.floor(i/(cols+1))][i%(cols+1)]*.1);
  }
  terrain.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({color:0x67864a,roughness:1});
  if(typeof document!=='undefined'){
    new T.TextureLoader().load('./new-albany/naip.jpg',map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      mat.map=map;mat.color.set(0xf1f1e4);mat.needsUpdate=true;invalidate();
    });
  }
  groundFinish(mat);
  // Recede the terrain rather than pulling all foreground road detail
  // through wheels and low planting at long range.
  const ground=mesh(group,'USGS ground surface · USDA NAIP land cover',terrain,setSurfaceOffset(mat,0,2),false);
  // Shared by both levels of detail. Preserve its single draw at regional zoom.
  if(connected)ground.userData.keepWhole=true;
  // Extend the edge elevations beneath county outlines that cross the tile
  // boundary. The second NAIP tile shares the survey centre and covers
  // four times its width and depth. The outer ring is imagery only.
  // For the shared regional scene use the same edge samples as the campus.
  // Retain the original extents for the isolated survey viewer and audits.
  const skirt=[],faces=[],regionalUV=[],scales=connected?[1,1.08,1.3]:[1,1.08,1.3,4];
  const stride=scales.length;
  for(const [a,b,n] of [
    [[-W/2,-D/2],[W/2,-D/2],cols],[[W/2,-D/2],[W/2,D/2],rows],
    [[W/2,D/2],[-W/2,D/2],cols],[[-W/2,D/2],[-W/2,-D/2],rows]
  ]){
    for(let i=0;i<=n;i++){
      const x=a[0]+(b[0]-a[0])*i/n,z=a[1]+(b[1]-a[1])*i/n,h=heightAt(x,z);
      const j=skirt.length/3;
      for(const scale of scales){
        skirt.push(x*scale,scale<1.3?h:connected?0:-23,z*scale);
        regionalUV.push(.5+x*scale/(4*W),.5-z*scale/(4*D));
      }
      if(i)for(let k=j;k<j+stride-1;k++)faces.push(k-stride,k,k-stride+1,k,k+1,k-stride+1);
    }
  }
  const rim=new T.BufferGeometry();
  rim.setAttribute('position',new T.Float32BufferAttribute(skirt,3));
  rim.setAttribute('uv',new T.Float32BufferAttribute(regionalUV,2));
  rim.setIndex(faces);rim.computeVertexNormals();
  const region=new T.MeshStandardMaterial({color:0x697b4b,roughness:1,side:T.DoubleSide});
  mesh(group,'Extrapolated terrain rim',rim,region,false);
  if(typeof document!=='undefined'){
    new T.TextureLoader().load('./new-albany/naip-region.jpg',map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      region.map=map;region.color.set(0xf1f1e4);region.needsUpdate=true;invalidate();
    });
  }
  if(connected){
    // The apron tapers to the adjacent campus grass.
    // A shader blend keeps a continuous border even after the NAIP tile loads.
    region.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        #ifdef USE_MAP
          vec2 q=(vMapUv-.5)*8.;
          vec2 dist=abs(q);
          float w=max(dist.x,dist.y);
          // Soften the rectangular crop without moving the registered imagery.
          float bend=sin(q.x*17.+q.y*11.)*.044+cos(q.y*31.-q.x*19.)*.018;
          float t=clamp((w-1.)/.3,0.,1.);
          float edge=t+(bend*10.+.8)*t*(1.-t);
          vec3 tint=vec3(.072,.13,.042);
          diffuseColor.rgb=mix(diffuseColor.rgb,tint,.22*smoothstep(.0,.4,edge));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${new T.Color(0x577138).toArray().join(',')}),
             smoothstep(.08,1.,edge));
        #endif
      `);
    };
    return;
  }
  // Terrain apron is outside the mapped sector, not part of the city survey.
  mesh(group,'Landscape beyond survey',new T.PlaneGeometry(16000,16000).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x566e3c} ),false).position.y=-24;
}

// The connecting road can query the same triangulated surface used to
// draw the west rim. Account for the diagonal within each trapezoid.
export function rimHeight(x,z){
  const sx=Math.abs(x)/(W/2),sz=Math.abs(z)/(D/2),s=Math.max(sx,sz);
  if(s<=1)return heightAt(x,z);
  if(s>=1.3)return 0;
  const vertical=sx>=sz,n=vertical?rows:cols;
  const start=s<1.08?1:1.08,end=start===1?1.08:1.3;
  const f=(s-start)/(end-start);
  // Order the sample axis clockwise, exactly like the generated skirt.
  const sign=vertical?Math.sign(x):-Math.sign(z);
  const u=(.5+sign*(vertical?z/D:x/W)/s)*n;
  const i=clamp(Math.floor(u),0,n-1);
  const at=k=>vertical?heightAt(Math.sign(x)*W/2,sign*(k/n-.5)*D):
    heightAt(sign*(k/n-.5)*W,Math.sign(z)*D/2);
  const h0=at(i),h1=at(i+1);
  const t=(u-i)*s;
  if(t<=start*(1-f))return h0*(end===1.3?1-f:1)+(h1-h0)*t/start;
  if(end===1.3)return h1*(1-f);
  return h1+(h0-h1)*(s-t)/end;
}
