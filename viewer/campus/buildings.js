import {createFacility01to12} from './facilities-01-12.js';
import {createFacility13to24} from './facilities-13-24.js';
import {createFacility25to35} from './facilities-25-35.js';
import {createReferenceFidelityDetail} from './reference-fidelity.js';
import {Box3,Group} from 'three';
import {sign} from './geometry.js';
import {nameplate} from './nameplates.js';
import {orderTransparentDetail,SHELL_GLASS_ORDER} from './facility-details.js';
import {addRoofscape} from './arch-roofscape.js';

// Every record has an individually reconstructed envelope. Unknown IDs fail
// explicitly instead of quietly receiving a generic family building.
export function createFacility(f,options={}){
 const root=createFacility01to12(f,options)||createFacility13to24(f,options)||createFacility25to35(f,options);
 if(!root)throw new Error('Missing reference architecture for '+f.key);
 const height=new Box3().setFromObject(root).max.y;
 root.userData.envelopeHeight=height;
 // Roof plant on the free deck area planned against the full envelope; merged
 // into existing finish meshes, so it adds triangles but no draw calls.
 if(!options.skipPlant)addRoofscape(root,f);
 root.name=f.key;root.position.set(f.x,0,f.z);
 root.userData.referenceSource='CF-'+String(f.id).padStart(2,'0')+'_Facility_Infographic.png';
 root.userData.referenceInterpretation='Observed facade reconstruction; hidden elevations and dimensions inferred';
 // Facility names already appear in the directory and selection UI. The old
 // campus-wide billboard floated beyond each different facade and contradicted
 // the atlas. Add signage only where the authored shell supplies a real anchor.
 const anchor=root.userData.signAnchor;
 if(anchor){const plate=nameplate(f,anchor);const label=sign(plate.text,plate.width,plate.height,plate.color,{architectural:true,sub:plate.sub});label.name='anchored architectural nameplate';label.position.fromArray(anchor.position);label.rotation.y=anchor.yaw||0;root.add(label);}

 // PR14 continuation: the full-campus view keeps only primary architecture.
 // Reference-specific micro-architecture is composed with the existing occupied
 // detail factory only at approach distance, so exacting facade work does not
 // make all 35 high-detail assemblies resident simultaneously.
 if(options.deferDetails){
  const prior=root.userData.createNearDetail;
  root.userData.createNearDetail=()=>{
   const group=new Group();group.name=f.key+'-approach-fidelity';group.userData.nearDetail=true;
   if(prior)group.add(prior());
   group.add(createReferenceFidelityDetail(f));
   return group;
  };
 }else root.add(createReferenceFidelityDetail(f));

 root.traverse(o=>{o.userData.facility=f.id;});
 // Stable transparent order: shell glazing after any fine interior glass.
 const nearDetails=[];root.traverse(o=>{if(o.userData.nearDetail===true)nearDetails.push(o);});
 root.traverse(o=>{if(o.isMesh&&[].concat(o.material).some(m=>m?.transparent))o.renderOrder=SHELL_GLASS_ORDER;});
 nearDetails.forEach(orderTransparentDetail);
 root.userData.sculptRuntime={parts:root.children.map(c=>c.name),clickable:true};
 return root;
}
