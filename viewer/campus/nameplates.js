// The atlas uses a large identifier and a smaller inscription on its broad
// graphite piers. Keep these separate from the register's directory names.
const inscriptions={
  5:'PRODUCTION COMPLEX',7:'MANUFACTURING FOUNDRY',8:'TITAN WORKS',
  10:'MATERIALS + INVENTORY WAREHOUSE',25:'GAIA SYNTHESIS BIO-ENERGY CENTER',
  26:'THE ORBITAL FOUNDRY',27:'THE MATTER WORKS',28:'THE WATER OBSERVATORY',
  29:'THE LIVING PROVISION',32:'THE EXCHANGE PAVILION',33:'THE HUMAN SYSTEMS INSTITUTE',
  34:'THE ENERGY COMMONS',35:'THE CARE VILLAGE',
};

export function nameplate(f,anchor){
 const sub=inscriptions[f.id];
 const title=f.id===4?'ROYAL LIBRARY & HYBRID LIVING ACADEMY':anchor.text;
 const gold=[10,25,28,29,33,34,35].includes(f.id);
 return {...anchor,text:title,sub,color:gold?'#f3c569':'#f0efdf',
  height:sub?anchor.height*1.65:anchor.height};
}

// Size glyphs in world units. A fixed 1024 × 192 map stretched every line to
// the shape of its panel, making short IDs wide and long names unreadable.
export function paintNameplate(canvas,{text,sub,width,height,color}){
 canvas.width=1024;
 canvas.height=Math.max(32,Math.round(1024*height/width));
 const c=canvas.getContext('2d');
 c.textAlign='center';c.textBaseline='middle';
 function line(label,y,size,ink,weight){
  c.font=weight+' 100px sans-serif';
  const scale=Math.min(size*canvas.height,97500/Math.max(1,c.measureText(label).width));
  c.font=weight+' '+scale+'px sans-serif';c.fillStyle=ink;
  c.fillText(label,512,y*canvas.height);
 }
 line(text,sub?.326:.5,sub?.62:.87,color,600);
 if(sub)line(sub,.806,.27,'#f6ebd8',500);
}
