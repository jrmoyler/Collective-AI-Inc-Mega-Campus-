import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3,Box3} from 'three';
import {FACILITIES} from '../viewer/campus/data.js';
import {createFacility01to12} from '../viewer/campus/facilities-01-12.js';
import {materials} from '../viewer/campus/geometry.js';

function inspect(id,verify){
 const f=FACILITIES[id-1],root=createFacility01to12(f,{deferDetails:true});
 try{
  root.updateMatrixWorld(true);
  verify(root,f);
 }finally{root.traverse(o=>o.geometry?.dispose());}
}
const roof=(root,x,z)=>new Raycaster(new Vector3(x,150,z),new Vector3(0,-1,0)).intersectObject(root)[0]?.point.y;

test('each of the four high-bay clerestories has a solid rising deck visible from above',()=>{
 inspect(8,(root,{w,d,h})=>{
  for(let i=0;i<4;i++){
   const z=d*(-.3375+i*.225);
   const rear=roof(root,0,z-.08*d),front=roof(root,0,z+.08*d);
   assert.ok(rear>h*.83&&front>rear+h*.10,'folded roof bay '+i);
  }
 });
});

test('the warehouse exposes the rack stacks through its roof cutaway',()=>{
 inspect(10,(root,{w,d,h})=>{
  const shelf=roof(root,-w*.364,-d*.29);
  assert.ok(shelf>h*.5&&shelf<h*.65,'view ends at the top shelf');
  assert.ok(roof(root,0,d*.35)>h*.89,'front fascia has a roof');
 });
});

test('the Eden Spire planted wall leaves its arched entrance clear',()=>{
 inspect(11,(root,{w,d,h})=>{
  const leaves=root.children.filter(o=>o.material===materials.leaf);
  const planted=(x,y)=>new Raycaster(new Vector3(x,y,d),new Vector3(0,0,-1),0,d*.58).intersectObjects(leaves).length>0;
  assert.ok(planted(-w*.25,h*.50));
  assert.ok(!planted(-w*.25,2));
 });
});

test('the Vitality Center helix reaches from the pool to above the parapet',()=>{
 inspect(12,(root,{h})=>{
  const strand=root.children.find(o=>o.material===materials.cyan);
  const bounds=new Box3().setFromObject(strand);
  assert.ok(bounds.min.y<1.8&&bounds.max.y>h);
  assert.ok(bounds.max.x<3&&bounds.min.x> -3,'strand stays inside its courtyard plinth');
 });
});
