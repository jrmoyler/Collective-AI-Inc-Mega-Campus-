// The Prism's narrow top-floor gallery is organised along the view axis.
// Dimensions in door-local metres. The exterior comes from the campus panorama.
export function furnishObservatory(k,r){
 const half=r.w/2,end=r.d;
 // A low window shoe and recessed reveals frame a single uninterrupted pane.
 k.box('panoramic sill cap','graphite',0,.19,end-.036,r.w-.11,.032,.245,.003);
 k.box('sill brass reveal','brass',0,.166,end-.157,r.w-.13,.014,.012,.002);
 for(const side of [-1,1]){
  const x=side*(half-.1);
  k.box('panoramic jamb','graphite',x,r.height/2,end-.03,.082,r.height-.14,.21,.008);
  k.box('bronze jamb reveal','brass',x,r.height/2,end-.14,.025,r.height-.18,.012,.002);
  // Indirect light skims a short bank of fluted timber returns.
  for(let i=0;i<12;i++){
   k.box('fluted walnut return','walnut',x,r.height/2,end-.23-i*.077,.072,r.height-.16,.051,.006);
  }
  k.box('linear reveal light','warm',side*(half-.082),r.height/2,end-1.15,.02,r.height-.22,.018,.002);
  k.box('brass floor guide','brass',side*(half-.75),.058, end/2,.014,.002,end-.44,0);
 }
 // End-grain platform with independent upholstered seat pads and recessed feet.
 const benchX=half-.49;
 for(const z of [end-1.45,end-5.8]){
  k.box('recessed plinth','graphite',benchX,.196,z,.45,.278,1.72,.018);
  k.box('floating walnut bench','walnut',benchX,.376,z,.65,.082,1.96,.019);
  k.box('bench edge trim','brass',benchX-.326,.375,z,.006,.014,1.9,.001);
  for(let i=-1;i<=1;i++)k.cushion('gallery seat pad','sage',benchX,.478,z+i*.635,.605,.122,.619);
 }
 // A binocular viewer on a tapered pedestal. Twin barrels point down toward
 // the campus and leave the centre aisle and the framed horizon unobstructed.
 const x=-.855,z=end-.78;
 k.cylinder('viewer foot','graphite',x,.092,z,.234,.07,.21);
 k.cylinder('viewer collar','brass',x,.145,z,.16,.036,.145);
 k.cylinder('optic pedestal','graphite',x,.704,z,.095,1.09,.057);
 k.cylinder('azimuth bearing','brass',x,1.25,z,.109,.066);
 k.box('viewer yoke','graphite',x,1.319,z,.325,.078,.13,.018);
 k.box('binocular bridge','graphite',x,1.485,z,.21,.102,.16,.024);
 for(const sign of [-1,1]){
  const arm=x+sign*.148;
  k.bar('elevation arm','steel',[arm,1.32,z],[arm,1.483,z],.029);
  k.bar('elevation pivot','brass',[arm-sign*.05,1.483,z],[arm+sign*.04,1.483,z],.039);
  const p=t=>[x+sign*(.045+t*.073),1.495-t*.18,z+t];
  k.bar('objective barrel','graphite',p(-.081),p(.16),.058);
  k.bar('objective rim','brass',p(.16),p(.174),.062);
  k.bar('objective lens','glass',p(.174),p(.178),.053);
  k.bar('ocular collar','brass',p(-.1),p(-.081),.038);
  k.bar('eyecup','rubber',p(-.155),p(-.1),.034);
  k.bar('ocular lens','blue',p(-.157),p(-.155),.021);
  k.bar('walnut grip','walnut',[arm,1.44,z-.03],[arm,1.4,z-.18],.021);
 }
}
