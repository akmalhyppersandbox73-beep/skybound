// Generator kota deterministik, dipakai client dan server
(function(g){const CHUNK=240,SEED=2027;
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function gen(cx,cz,seed=SEED){const r=rng((Math.imul(cx,73856093)^Math.imul(cz,19349663)^seed)|0),o=[],ox=cx*CHUNK,oz=cz*CHUNK;
 const d=r(),kind=d<.12?'taman':d<.45?'perumahan':d<.7?'komersial':'bisnis';let i=0;
 const add=(type,x,z,w,h,dp)=>o.push({id:cx+','+cz+','+i++,type,x:ox+x,z:oz+z,w,h,d:dp,c:r()});
 for(const px of[75,165])for(const pz of[75,165]){
  if(kind=='taman'){for(let k=0;k<6;k++)add('tree',px-35+r()*70,pz-35+r()*70,14,18+r()*10,14)}
  else{const h=kind=='perumahan'?20+r()*30:kind=='komersial'?40+r()*70:90+r()*200;add('building',px,pz,48+r()*22,h,48+r()*22)}}
 for(let p=45;p<240;p+=50){add('lamp',p,27,2,22,2);add('tree',27,p,10,16,10);if(r()<.6)add('car',p,12,16,6,8)}
 return{kind,objs:o}}
const api={CHUNK,SEED,gen,HP:{building:3,tree:1,lamp:1,car:1},COIN:{building:10,tree:1,lamp:1,car:2}};
if(typeof module!='undefined')module.exports=api;else g.World=api})(this);
