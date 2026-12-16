import * as T from 'three';

// A land-cover signal rather than a photograph painted beneath the models.
// Work in local metres to retain fine detail even after the scene translation.
export function groundFinish(mat){
  let seed=19373;
  const bytes=new Uint8Array(256*256);
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    bytes[i]=seed>>>24;
  }
  const grain=new T.DataTexture(bytes,256,256,T.RedFormat);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.generateMipmaps=true;grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipMapLinearFilter;
  grain.needsUpdate=true;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:grain};
    shader.fragmentShader='uniform sampler2D grain;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #ifdef USE_MAP
        vec2 site=(vMapUv-.5)*vec2(1706.,1554.);
        vec3 rgb=texture2D(map,vMapUv,1.).rgb;
        float lawn=smoothstep(-.055,.06,(rgb.g-rgb.b)*2.0+rgb.g-rgb.r);
        float mottle=texture2D(grain,site*.0012).r;
        float silt=texture2D(grain,site*.014).r;
        float blade=texture2D(grain,site*.174).r;
        float stripe=sin(dot(site,vec2(1.28,.93)));
        vec3 meadow=mix(vec3(.057,.101,.027),vec3(.174,.235,.069),.63*mottle+.37*silt);
        meadow*=1.+.037*stripe*(1.-smoothstep(50.,145.,length(vViewPosition)));
        vec3 paving=mix(vec3(.075,.078,.081),vec3(.235,.22,.192),smoothstep(.095,.57,rgb.g));
        vec3 cover=mix(paving,meadow,lawn);
        cover*=.82+.36*blade;
        // Let the distant field boundaries meet the regional ortho at the rim.
        float edge=smoothstep(.415,.5,max(abs(vMapUv.x-.5),abs(vMapUv.y-.5)));
        // At regional scale, mips blend whole roads into the lawn signal.
        // Bring the surveyed street grid back before the close meshes retire.
        float aerial=.67*smoothstep(440.,1550.,length(vViewPosition));
        diffuseColor.rgb*=mix(cover,texture2D(map,vMapUv).rgb,.08+.92*max(edge,aerial));
      #endif`);
  };
  mat.addEventListener('dispose',()=>grain.dispose());
}

export const streamAxis=[[-492,21],[-451,24],[-421,35],[-399,40],[-379,36],[-350,27],[-313,31],[-289,34],[-260,49],[-222,54],[-204,72],[-185,83],[-167,94]];

export function waterfront(group,heightAt){
  // The county traces stop short of the park. Follow the low ground of
  // the DEM between the western marsh and the switchback under the deck.
  const path=new T.SplineCurve(streamAxis.map(p=>new T.Vector2(...p)));
  const bands=[-4.2,-3.1,-2.3,-1.3,0,1.3,2.3,3.1,4.2];
  const p=[],uv=[],ix=[],bank=[],bc=[],bi=[],rocks=[];
  const n=290;
  const addFace=(arr,i,w)=>arr.push(i-w-1,i-1,i,i-w-1,i,i-w);
  for(let i=0;i<=n;i++){
    const u=i/n,a=path.getPointAt(u),d=path.getTangentAt(u);
    const scale=(1+.17*Math.sin(u*38)+.11*Math.sin(u*79))*Math.min(1,.08+Math.min(u,1-u)*24);
    const base=heightAt(a.x,a.y)+.31;
    for(let j=0;j<bands.length;j++){
      const r=bands[j]*scale,x=a.x-d.y*r,z=a.y+d.x*r;
      const h=heightAt(x,z),level=Math.max(h+.07,base);
      if(j>=2&&j<=6){
        p.push(x,level,z);uv.push(u*315,r);
        if(i&&j>2)addFace(ix,p.length/3-1,5);
      }
      bank.push(x,j===0||j===8?h-.015:j===1||j===7?Math.max(h+.095,base+.14):level-.065,z);
      const s=.065+.024*Math.sin(i+j*28);bc.push(s*1.18,s,.69*s);
      if(i&&j)addFace(bi,bank.length/3-1,9);
      if((j===1||j===7)&&i%3!==1)rocks.push([x,Math.max(h,base),z]);
    }
  }
  function surface(name,positions,indices,attr,size,values,material){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute(attr,new T.Float32BufferAttribute(values,size));geo.setIndex(indices);geo.computeVertexNormals();
    const model=new T.Mesh(geo,material);model.receiveShadow=true;model.name=name;group.add(model);
  }
  surface('Rose Run · gravel bed',bank,bi,'color',3,bc,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}));
  const clock={value:0};
  const water=new T.MeshStandardMaterial({color:0x306361,roughness:.18,metalness:.25,side:T.DoubleSide});
  water.onBeforeCompile=s=>{
    s.uniforms.streamTime=clock;
    s.vertexShader='varying vec2 flowUV;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nflowUV=uv;');
    s.fragmentShader='varying vec2 flowUV; uniform float streamTime;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float travel=flowUV.x+streamTime*.68;
      float riffle=sin(6.4*travel+2.8*flowUV.y)+.55*sin(13.1*travel-6.3*flowUV.y+streamTime);
      normal=normalize(normal+mat3(viewMatrix)*vec3(.072*riffle,0.,.09*cos(4.1*travel+8.1*flowUV.y)));
      diffuseColor.rgb*=.94+.1*riffle;
    `);
  };
  surface('Rose Run · flowing channel',p,ix,'uv',2,uv,water);
  const stones=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({flatShading:true}),rocks.length);
  const o=new T.Object3D();
  rocks.forEach(([x,y,z],i)=>{
    o.position.set(x,y,z);o.rotation.set(.38*Math.sin(i),i*2.4,.23);
    o.scale.set(.4+.18*Math.sin(i*7),.13+.08*Math.cos(i),.45+.18*Math.sin(i));o.updateMatrix();
    stones.setMatrixAt(i,o.matrix);stones.setColorAt(i,new T.Color([0x736855,0x635b52,0x847d6c][i%3]));
  });
  stones.castShadow=stones.receiveShadow=true;stones.name='Rose Run · bank stones';group.add(stones);
  return clock;
}

// Ground patches share the DEM's height function, including pavement below
// each painted divider. Local frames follow the diagonal blocks at Market.
export function publicRealm(group,heightAt,blocks,occupied,plantingAxes){
  const b=blocks(group),parking=[],p=[],c=[],ix=[],lamps=[];
  let seed=9842;
  function rand(){seed=Math.imul(seed,16807)>>>0;return seed/4294967296}
  function frame(x,z,angle){
    const co=Math.cos(angle),si=Math.sin(angle);
    const point=(u,v)=>[x+u*co-v*si,z+u*si+v*co];
    function pave(u,v,w,d,tone,lift=.05){
      const m=Math.ceil(w/1.7),n=Math.ceil(d/1.7),color=new T.Color(tone);
      for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
        const [a,h]=point(u+w*(i/m-.5),v+d*(j/n-.5));
        const k=p.length/3;
        p.push(a,heightAt(a,h)+lift,h);c.push(color.r,color.g,color.b);
        if(i&&j)ix.push(k-n-2,k-n-1,k,k,k-1,k-n-2);
      }
    }
    function post(u,v){
      const [x,z]=point(u,v),y=heightAt(x,z);
      for(const [w,h,off] of [[.37,.31,.22],[.2,.54,.46],[.11,3.2,1.91],[.39,.1,3.46],[.54,.09,4.1],[.31,.17,4.22]])
        b.add(x,y+off,z,w,h,w,0x293033,-angle);
      lamps.push([x,y+3.77,z]);
    }
    function bench(u,v){
      const [x,z]=point(u,v),y=heightAt(x,z);
      for(let i=0;i<7;i++){
        const [a,h]=point(u,v+(i<5?i*.087-.17:-.2));
        b.add(a,y+(i<5?.57:.82+.12*(i-5)),h,1.94,i<5?.05:.099,.073,0xa25b33,-angle);
      }
      for(const end of [-.78,.78]){
        const [a,h]=point(u+end,v);
        b.add(a,y+.31,h,.085,.5,.39,0x292c2a,-angle);
        b.add(a+.2*si,y+.69,h-.2*co,.075,.59,.062,0x292c2a,-angle);
      }
    }
    function row(u,v,count){
      const w=2.82;
      for(let i=0;i<=count;i++){
        const a=u+i*w;
        pave(a,v,.095,5.03,0xdcd7bd,.104);
        if(i===count||rand()>.62)continue;
        const [x,z]=point(a+w*.5,v+rand()*.35-.18);
        const yaw=-angle+Math.PI*(rand()>.5?.5:-.5)+.044*(rand()-.5);
        const dx=Math.cos(yaw),dz=-Math.sin(yaw);
        if([-1.9,0,1.9].some(k=>occupied(x+k*dx,z+k*dz)))continue;
        if(parking.some(([a,,b])=>(a-x)**2+(b-z)**2<2.72**2))continue;
        const front=heightAt(x+1.36*dx,z+1.36*dz),rear=heightAt(x-1.36*dx,z-1.36*dz);
        const bank=heightAt(x+dz,z-dx)-heightAt(x-dz,z+dx);
        parking.push([x,(front+rear)/2+.077,z,yaw,Math.atan2(front-rear,2.72),Math.atan2(bank,2)]);
      }
    }
    return {pave,post,bench,row};
  }
  // Two banks east of the library. Stagger short rows by the curved curb.
  for(const [x,z,w,n] of [[-318,78,21,3],[-351,144,28,3],[-374,178,26,3],[-495,100,9,3],[-204,-85,24,2]]){
    const {pave,row,post}=frame(x,z,x===-204?0:.602);
    for(let i=0;i<n;i++){
      const start=x===-318?i*1.5:0,count=x===-204?w:w-i;
      const v=i*12;
      pave(start+count*1.41,v,count*2.82+2.2,12,0x48494a,.072);
      row(start,v,count);
    }
    post(-1.52,-3.3);post(-1.52,12*(n-1));
  }
  // Cast iron lamps and hanging flower boxes along the retail walks.
  for(const {points,radius} of plantingAxes.slice(0,9)){
    for(let i=11;i<points.length-9;i+=16){
      const [x,z]=points[i],[xx,zz]=points[i+1];
      const angle=Math.atan2(zz-z,xx-x);
      for(const side of [-1,1]){
        const u=x-side*Math.sin(angle)*(radius+.64),v=z+side*Math.cos(angle)*(radius+.64);
        if(occupied(u,v))continue;
        const ctx=frame(u,v,angle);
        ctx.post(0,0);
        const level=heightAt(u,v);
        for(const sign of [-1,1]){
          const x=u+sign*.395*Math.cos(angle),z=v+sign*.395*Math.sin(angle);
          b.add(x,level+3.07,z,.8,.05,.05,0x393634,-angle);
          b.add(x,level+2.92,z,.034,.29,.034,0x393634,-angle);
          b.add(x,level+2.72,z,.36,.21,.31,0x864632,-angle);
          b.add(x,level+2.82,z,.5,.15,.48,0x415b25,-angle);
          for(let j=0;j<5;j++){
            const a=j*2.4;
            b.add(x+Math.cos(a)*.21,level+2.85+.07*Math.cos(a),z+Math.sin(a)*.21,.16,.13,.15,
              j%2?0xed9e99:0xbb4062,a,.34);
          }
        }
      }
    }
  }
  const plaza=frame(-435.4,131.5,.644);
  plaza.pave(-1,3,55,12,0xa07156,.087);
  for(let i=-6;i<=5;i++)plaza.pave(i*4.25,3,.135,11.95,0xd3c1a1,.116);
  for(const z of [1.5,6.9,8.75])plaza.pave(-1,z,55,.18,0xd3c1a1,.113);
  for(const x of [-23,-13,-5,5,14,23]){
    plaza.post(x,6.55);plaza.bench(x,3.25);
  }
  // Central footway and amphitheater lawn.
  const axis=frame(-355,26,.035);
  axis.pave(0,34,4.4,42,0xb9ab91,.083);
  for(let i=0;i<4;i++)axis.post(-2.67,1+15*i);
  // Low flowering island, leaving drivers a clear view through the circle.
  const garden=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({flatShading:true}),356);
  const o=new T.Object3D();
  for(let i=0;i<garden.count;i++){
    const a=i*2.39996,r=6.32*Math.sqrt(i/garden.count);
    const x=-327.1+r*Math.cos(a),z=337.7+r*Math.sin(a);
    const h=.7-.07*r+.13*rand();
    o.position.set(x,heightAt(x,z)+.08+h*.4,z);o.rotation.y=a;o.scale.set(.53,h,.52);o.updateMatrix();
    garden.setMatrixAt(i,o.matrix);
    garden.setColorAt(i,new T.Color(i%6===0?0xe8d9b9:r>4&&r<5?0xb34e5f:i%3?0x638035:0x354e20));
  }
  garden.name='Market Square · island garden';garden.castShadow=garden.receiveShadow=true;group.add(garden);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3));geo.setIndex(ix);geo.computeVertexNormals();
  const site=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.94}));
  site.name='Market Square · parking courts and library plaza';site.receiveShadow=true;group.add(site);
  b.draw('Market Square · benches and lantern posts');
  const fixtures=new T.InstancedMesh(new T.BoxGeometry(.32,.56,.32),new T.MeshStandardMaterial({color:0xffefc9,emissive:0xffb460}),lamps.length);
  fixtures.name='Market Square · lanterns';
  lamps.forEach((p,i)=>fixtures.setMatrixAt(i,new T.Matrix4().makeTranslation(...p)));group.add(fixtures);
  return {parking,fixtures};
}
