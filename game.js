const $=s=>document.querySelector(s),T=THREE,CH=World.CHUNK,mobile=matchMedia('(pointer:coarse)').matches;
if(mobile)document.body.classList.add('mob');
const store={get(k,d){try{return JSON.parse(localStorage.getItem('sky_'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('sky_'+k,JSON.stringify(v))}catch{}}};
const cfg=Object.assign({q:mobile?'low':'medium',mus:.3,sfx:.7,sens:1,url:location.host},store.get('cfg',{}));
const SKINS=[['Adrian Vale',0x2f6fb0],['Mira Kade',0xc4442a],['Penjaga Taman',0x3c8d4f],['Jas Malam',0x23232e],['Titan Emas',0xe0ac2b]];
let me=null,prices=[],ws,playing=false,room=0,joined=false,myId,seed=World.SEED,dmg={},rooms=[],delay=1000,msg='';
// ---------- jaringan ----------
const out=o=>ws&&ws.readyState==1&&ws.send(JSON.stringify(o));
function connect(){const secure=location.protocol=='https:';let u=cfg.url.replace(/^\w+:\/\//,'').replace(/\/$/,'');
 ws=new WebSocket((secure?'wss://':'ws://')+u);
 ws.onopen=()=>{delay=1000;msg='';out({t:'auth',token:store.get('token'),nick:store.get('nick')})};
 ws.onclose=()=>{joined=false;msg='Koneksi terputus, mencoba lagi…';hud();setTimeout(connect,delay);delay=Math.min(delay*2,15000)};
 ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.t=='me'){me=m.me;prices=m.prices;store.set('token',m.token);player.userData.paint(me.skin);hud();if(['shop','char'].includes(view))show(view);
   if(room&&!joined)out({t:'join',room,x:player.position.x,z:player.position.z})}
  if(m.t=='joined'){const same=room==m.room;room=m.room;joined=true;myId=m.id;seed=m.seed;dmg=m.dmg;msg=m.name;
   player.position.set(m.x,0,m.z);if(!same)yaw=0;others.forEach(o=>scene.remove(o));others.clear();m.players.forEach(peer);
   chunks.forEach(drop);chunks.clear();playing=true;show('');lock()}
  if(m.t=='full'){room=0;show('list');alert('Room penuh.')}
  if(m.t=='p')peer(m.p);
  if(m.t=='s')for(const[id,x,z,r]of m.l){const o=others.get(id);if(o)Object.assign(o.userData.to,{x,z,r})}
  if(m.t=='left'){scene.remove(others.get(m.id));others.delete(m.id)}
  if(m.t=='fix')player.position.set(m.x,0,m.z);
  if(m.t=='dmg'){dmg[m.id]=m.v;damage(m.id,m.v)}}}
// ---------- scene ----------
const renderer=new T.WebGLRenderer({antialias:!mobile});document.body.prepend(renderer.domElement);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1,2,4000);scene.background=new T.Color();scene.fog=new T.Fog(0,300,1100);
const hemi=new T.HemisphereLight(0xcfe6ff,0x50483c,.8),sun=new T.DirectionalLight(0xfff0d0,.9);scene.add(hemi,sun,sun.target);
function quality(){renderer.setPixelRatio(Math.min(devicePixelRatio,{low:1,medium:1.5,high:2}[cfg.q]));renderer.shadowMap.enabled=cfg.q=='high';sun.castShadow=cfg.q=='high';
 Object.assign(sun.shadow.camera,{left:-400,right:400,top:400,bottom:-400,far:1500});sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);resize()}
function resize(){renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}addEventListener('resize',resize);
const tex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#d8d4cc';x.fillRect(0,0,128,128);
 for(let i=0;i<8;i++)for(let j=0;j<8;j++){x.fillStyle=Math.random()<.2?'#ffe9a8':'#48687f';x.fillRect(i*16+3,j*16+3,10,11)}
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1,2);return t})();
const box=new T.BoxGeometry(1,1,1).translate(0,.5,0),lam=o=>new T.MeshLambertMaterial(o);
const GEO={building:box,car:box,lamp:box,tree:new T.ConeGeometry(.5,1,7).translate(0,.5,0)};
const MAT={building:new T.MeshStandardMaterial({map:tex,roughness:.5,metalness:.25}),car:lam(),lamp:lam(),tree:lam()};
const PAL={building:[0xffffff,0xb8cfe0,0xe3c3a6,0x9fb3a8],car:[0xc4442a,0xffd23f,0x2f6fb0,0xeeeeee],lamp:[0x444a50],tree:[0x2f7a43,0x4c9150]};
const roadMat=lam({color:0x33383e}),landMat=lam({color:0x9b978d}),parkMat=lam({color:0x5d8a4a}),lineMat=lam({color:0xe8d98a});
function plane(g,mat,x,z,w,d,y){const p=new T.Mesh(new T.PlaneGeometry(w,d),mat);p.rotation.x=-Math.PI/2;p.position.set(x,y,z);p.receiveShadow=true;g.add(p)}
const chunks=new Map(),objs=new Map(),anim=new Map(),dummy=new T.Object3D(),col=new T.Color();
function place(e,h){const o=e.o,v=dmg[o.id]||0,dead=v>=World.HP[o.type];dummy.position.set(o.x,0,o.z);
 dummy.rotation.set(0,0,dead&&o.type!='building'?1.45:v*.03);dummy.scale.set(o.w,h,o.d);dummy.updateMatrix();e.mesh.setMatrixAt(e.i,dummy.matrix);e.mesh.instanceMatrix.needsUpdate=true;
 const P=PAL[o.type];col.setHex(P[o.c*P.length|0]).multiplyScalar(1-v*.2);e.mesh.setColorAt(e.i,col);e.mesh.instanceColor.needsUpdate=true}
const height=o=>{const v=dmg[o.id]||0;return o.type=='building'?o.h*[1,.95,.6,.09][v]:o.h};
function make(cx,cz,far){const g=new T.Group(),data=World.gen(cx,cz,seed),ox=cx*CH,oz=cz*CH,ids=[];
 plane(g,roadMat,ox+CH/2,oz+CH/2,CH,CH,0);plane(g,data.kind=='taman'?parkMat:landMat,ox+135,oz+135,200,200,.4);
 if(!far)for(let p=50;p<CH;p+=30){plane(g,lineMat,ox+p,oz,14,1.5,.5);plane(g,lineMat,ox,oz+p,1.5,14,.5)}
 for(const type in GEO){const l=data.objs.filter(o=>o.type==type&&(!far||type=='building'));if(!l.length)continue;
  const m=new T.InstancedMesh(GEO[type],MAT[type],l.length);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;
  l.forEach((o,i)=>{const e={o,mesh:m,i};objs.set(o.id,e);ids.push(o.id);place(e,height(o))});g.add(m)}
 scene.add(g);return{g,far,ids}}
function drop(c){scene.remove(c.g);c.ids.forEach(i=>{objs.delete(i);anim.delete(i)});c.g.children.forEach(m=>m.isInstancedMesh?m.dispose():m.geometry.dispose())}
function stream(){const R={low:2,medium:3,high:4}[cfg.q],px=Math.floor(player.position.x/CH),pz=Math.floor(player.position.z/CH);
 chunks.forEach((c,k)=>{const[x,z]=k.split(',').map(Number);if(Math.max(Math.abs(x-px),Math.abs(z-pz))>R){drop(c);chunks.delete(k)}});
 let budget=3;for(let r=0;r<=R;r++)for(let x=px-r;x<=px+r;x++)for(let z=pz-r;z<=pz+r;z++){const k=x+','+z,far=r>1,c=chunks.get(k);
  if((!c||(c.far&&!far))&&budget>0){if(c)drop(c);chunks.set(k,make(x,z,far));budget--}}
 scene.fog.near=R*CH*.5;scene.fog.far=R*CH*1.2}
// ---------- puing (pool) ----------
const N=240,debris=new T.InstancedMesh(box,lam({color:0xb0a594,transparent:true,opacity:.9}),N),bits=[];let bi=0;debris.frustumCulled=false;scene.add(debris);
dummy.scale.set(0,0,0);dummy.updateMatrix();for(let i=0;i<N;i++){debris.setMatrixAt(i,dummy.matrix);bits.push({life:0,p:new T.Vector3(),v:new T.Vector3(),s:1})}
function burst(o,n){for(let k=0;k<n;k++){const b=bits[bi++%N];b.life=2.5;b.s=2+Math.random()*6;b.p.set(o.x+(Math.random()-.5)*o.w,Math.random()*o.h*.6,o.z+(Math.random()-.5)*o.d);b.v.set((Math.random()-.5)*40,Math.random()*25,(Math.random()-.5)*40)}}
function damage(id,v){const e=objs.get(id);if(!e)return;const d=Math.hypot(e.o.x-player.position.x,e.o.z-player.position.z);
 anim.set(id,{e,t:0,from:e.o.h*(e.o.type=='building'?[1,.95,.6,.09][v-1]:1),to:height(e.o)});
 if(d<600){burst(e.o,e.o.type=='building'?v*18:6);noise(.3+v*.25,500,Math.max(0,1-d/600));panic(e.o.x,e.o.z)}}
// ---------- raksasa ----------
function giant(){const g=new T.Group(),cloth=lam(),dark=lam({color:0x27303d}),skin=lam({color:0xd9a27e});
 const part=(geo,m,x,y,z,parent=g)=>{const s=new T.Mesh(geo,m);s.position.set(x,y,z);s.castShadow=true;parent.add(s);return s};
 const limb=(x,y,len,r,m,end)=>{const j=new T.Group();j.position.set(x,y,0);part(new T.CylinderGeometry(r,r*.75,len,10),m,0,-len/2,0,j);part(new T.SphereGeometry(r*1.05,10,8),m,0,0,0,j);part(new T.SphereGeometry(r*.9,8,6),end,0,-len,end===dark?2:0,j);g.add(j);return j};
 part(new T.CylinderGeometry(13,9,38,12),cloth,0,77,0).scale.z=.6;part(new T.CylinderGeometry(9,9.5,10,12),dark,0,55,0).scale.z=.65;
 part(new T.CylinderGeometry(3.5,4,7,10),skin,0,99,0);part(new T.SphereGeometry(10,18,14),skin,0,110,0);part(new T.SphereGeometry(10.5,18,10,0,7,0,1.4),dark,0,111,-1);
 const limbs=[limb(-6,54,52,5.5,dark,dark),limb(6,54,52,5.5,dark,dark),limb(-16,93,42,4,cloth,skin),limb(16,93,42,4,cloth,skin)];
 g.userData={limbs,phase:0,paint:s=>cloth.color.setHex(SKINS[s][1]),walk(dt,moving){const u=g.userData,before=Math.sin(u.phase);if(moving)u.phase+=dt*4;else u.phase*=.85;
  const a=Math.sin(u.phase)*.5;limbs[0].rotation.x=a;limbs[1].rotation.x=-a;limbs[2].rotation.x=-a*.7;limbs[3].rotation.x=a*.7;return moving&&before*Math.sin(u.phase)<0}};
 g.userData.paint(0);return g}
const player=giant();scene.add(player);const others=new Map();
function label(t){const c=document.createElement('canvas');c.width=256;c.height=48;const x=c.getContext('2d');x.font='bold 28px sans-serif';x.textAlign='center';x.fillStyle='#fff';x.strokeStyle='#000';x.lineWidth=5;x.strokeText(t,128,34);x.fillText(t,128,34);
 const s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c)}));s.scale.set(80,15,1);s.position.y=135;return s}
function peer(p){if(p.id==myId)return;let o=others.get(p.id);if(!o){o=giant();o.position.set(p.x,0,p.z);o.add(label(p.nick));others.set(p.id,o);scene.add(o)}o.userData.paint(p.skin);o.userData.to=p}
// ---------- warga dan lalu lintas (lokal, hanya visual) ----------
function crowd(n,w,h,d,color){const m=new T.InstancedMesh(box,lam({color}),n);m.frustumCulled=false;scene.add(m);return{m,w,h,d,l:Array.from({length:n},()=>({x:1e9,z:0,a:0,run:0}))}}
const people=crowd(70,2,5,2,0xffd23f),traffic=crowd(24,8,6,16,0xc4442a);
function panic(x,z){people.l.forEach(p=>{if(Math.hypot(p.x-x,p.z-z)<160){p.a=Math.atan2(p.x-x,p.z-z);p.run=4}})}
function move(c,speed,dt,car){const P=player.position;c.l.forEach((p,i)=>{
 if(Math.hypot(p.x-P.x,p.z-P.z)>450){const a=Math.random()<.5,along=(Math.random()-.5)*700,line=Math.round(((a?P.z:P.x)+(Math.random()-.5)*500)/CH)*CH+(car?8:27);
  p.x=a?P.x+along:line;p.z=a?line:P.z+along;p.a=(a?Math.PI/2:0)+(!car&&Math.random()<.5?Math.PI:0)}
 if(!car&&Math.hypot(p.x-P.x,p.z-P.z)<60){p.a=Math.atan2(p.x-P.x,p.z-P.z);p.run=3}
 p.run=Math.max(0,p.run-dt);const s=speed*(p.run?3:1)*(car&&Math.hypot(p.x-P.x,p.z-P.z)<40?0:1);p.x+=Math.sin(p.a)*s*dt;p.z+=Math.cos(p.a)*s*dt;
 dummy.position.set(p.x,.5,p.z);dummy.rotation.set(0,p.a,0);dummy.scale.set(c.w,c.h,c.d);dummy.updateMatrix();c.m.setMatrixAt(i,dummy.matrix)});c.m.instanceMatrix.needsUpdate=true}
// ---------- audio sintetis ----------
let ac,mg,sg,buf;
function audio(){if(ac)return ac.resume();ac=new(window.AudioContext||window.webkitAudioContext)();mg=ac.createGain();sg=ac.createGain();mg.connect(ac.destination);sg.connect(ac.destination);vol();
 buf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 noise(0,250,.06,true);let n=0;setInterval(()=>{if(playing)return;const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.value=[220,277,330,440,330,277][n++%6];g.gain.setValueAtTime(.15,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.5);o.connect(g).connect(mg);o.start();o.stop(ac.currentTime+.5)},400)}
function vol(){if(ac){mg.gain.value=cfg.mus;sg.gain.value=cfg.sfx}}
function noise(len,freq,gain,loop){if(!ac||gain<=0)return;const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=buf;s.loop=!!loop;f.type='lowpass';f.frequency.value=freq;g.gain.value=gain;
 if(!loop)g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+len);s.connect(f).connect(g).connect(sg);s.start();if(!loop)s.stop(ac.currentTime+len)}
// ---------- kontrol ----------
let yaw=0,pitch=.35,keys={},joy={x:0,y:0},view='main';
const lock=()=>{if(!mobile&&playing)renderer.domElement.requestPointerLock()?.catch?.(()=>{})};
const look=(x,y)=>{yaw-=x*.003*cfg.sens;pitch=Math.max(.05,Math.min(1.2,pitch+y*.003*cfg.sens))};
function hit(){if(!playing||view)return;let best,bd=1e9;const P=player.position,fx=-Math.sin(yaw),fz=-Math.cos(yaw);
 objs.forEach(({o})=>{const dx=o.x-P.x,dz=o.z-P.z,d=Math.hypot(dx,dz);if(d<100&&(dmg[o.id]||0)<World.HP[o.type]&&(dx*fx+dz*fz)/d>.5){const s=d-(o.type=='building'?40:0);if(s<bd){bd=s;best=o}}});
 if(best){player.userData.limbs[3].rotation.x=-2;out({t:'hit',id:best.id})}}
addEventListener('keydown',e=>{keys[e.code]=1;if(e.code=='Space'&&!e.repeat)hit();if(e.code=='Escape'&&playing&&!view)show('pause')});addEventListener('keyup',e=>keys[e.code]=0);
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&playing&&!view)show('pause')});
addEventListener('mousemove',e=>{if(document.pointerLockElement)look(e.movementX,e.movementY)});
renderer.domElement.addEventListener('mousedown',()=>{if(mobile)return;document.pointerLockElement?hit():lock()});
let lid=null,lx,ly,jid=null;const cv=renderer.domElement,jy=$('#joy');
cv.addEventListener('pointerdown',e=>{if(mobile&&lid===null){lid=e.pointerId;lx=e.clientX;ly=e.clientY}});
jy.addEventListener('pointerdown',e=>{jid=e.pointerId;jy.setPointerCapture(jid)});
addEventListener('pointermove',e=>{if(e.pointerId===lid){look(e.clientX-lx,e.clientY-ly);lx=e.clientX;ly=e.clientY}
 if(e.pointerId===jid){const r=jy.getBoundingClientRect();let x=(e.clientX-r.x-60)/45,y=(e.clientY-r.y-60)/45,l=Math.max(1,Math.hypot(x,y));joy={x:x/l,y:y/l};$('#knob').style.transform=`translate(${joy.x*40}px,${joy.y*40}px)`}});
for(const ev of['pointerup','pointercancel'])addEventListener(ev,e=>{if(e.pointerId===lid)lid=null;if(e.pointerId===jid){jid=null;joy={x:0,y:0};$('#knob').style.transform=''}});
$('#act').onpointerdown=hit;$('#pz').onclick=()=>show('pause');
$('#fs').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
// ---------- menu ----------
const ui=$('#ui');let back='main';
const btn=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>{audio();f()};ui.append(b);return b};
const el=(tag,t,p={})=>{const e=Object.assign(document.createElement(tag),p);if(t)e.textContent=t;ui.append(e);return e};
function join(n){if(!me)return alert('Belum terhubung ke server.');room=n;joined=false;out({t:'join',room:n})}
function hud(){$('#hud').textContent=playing?`${me?.nick} | ${me?.coins} koin | ${msg} | ${others.size+1}/100`:msg}
async function loadRooms(){try{const u=cfg.url.replace(/^\w+:\/\//,'').replace(/\/$/,'');rooms=await(await fetch(location.protocol.replace('file:','http:')+'//'+u+'/rooms')).json()}catch{rooms=[]}if(view=='list')show('list',true)}
function show(v,quiet){view=v;ui.className='panel'+(v?' on':'');ui.innerHTML='';document.body.classList.toggle('play',!v);keys={};if(v&&document.pointerLockElement)document.exitPointerLock();if(!v)return hud();
 if(v=='main'||v=='pause')back=v;
 el('h1',v=='main'?'SKYBOUND: TITAN CITY':{list:'Daftar server',char:'Karakter',shop:'Toko',set:'Pengaturan',cred:'Credits',pause:'Jeda'}[v]);
 if(v=='main'){btn('Play',()=>join(0));btn('Server List',()=>show('list'));btn('Character',()=>show('char'));btn('Shop',()=>show('shop'));btn('Settings',()=>show('set'));btn('Credits',()=>show('cred'))}
 else if(v=='pause'){btn('Resume',()=>{show('');lock()});btn('Settings',()=>show('set'));btn('Kembali ke Main Menu',()=>location.reload())}
 else{if(v=='list'){btn('Quick Join',()=>join(0));rooms.forEach(r=>btn(`${r.name}  ${r.n}/${r.max}  ${r.n<r.max?'Join':'Penuh'}`,()=>join(r.id)));if(!quiet)loadRooms()}
  if(v=='char'){const i=el('input','',{value:me?.nick||'SkyWalker_01',maxLength:16,ariaLabel:'Nickname'});btn('Simpan nickname',()=>{store.set('nick',i.value);out({t:'auth',token:store.get('token'),nick:i.value})});
   me?.owned.forEach(s=>btn(SKINS[s][0]+(me.skin==s?' (dipakai)':''),()=>out({t:'skin',skin:s})))}
  if(v=='shop'){el('p',`Koin: ${me?.coins??0}. Koin didapat dengan menghancurkan objek.`);SKINS.forEach(([n],s)=>{if(me&&!me.owned.includes(s))btn(`${n}: ${prices[s]} koin`,()=>out({t:'buy',skin:s}))})}
  if(v=='set'){const field=(name,k,props)=>{el('label',name);const i=el(props.options?'select':'input','',{ariaLabel:name});if(props.options)props.options.forEach(o=>i.add(new Option(o)));else Object.assign(i,props);i.value=cfg[k];i.onchange=()=>{cfg[k]=i.type=='range'?+i.value:i.value;store.set('cfg',cfg);vol();quality();if(k=='url')ws.close()}};
   field('Grafik','q',{options:['low','medium','high']});field('Volume musik','mus',{type:'range',min:0,max:1,step:.1});field('Volume efek','sfx',{type:'range',min:0,max:1,step:.1});field('Sensitivitas kamera','sens',{type:'range',min:.3,max:2.5,step:.1});field('Alamat server','url',{type:'text'});
   el('p','Kontrol PC: WASD gerak, Shift lari, mouse kamera, klik atau Spasi menghancurkan, Esc jeda.')}
  if(v=='cred')el('p','Skybound: Titan City. Dibuat dengan Three.js (lisensi MIT) dan ws.');
  btn('Kembali',()=>show(back))}
 hud()}
// ---------- loop ----------
const clock=new T.Clock();let acc=0,day=0;
function blocked(x,z){for(const{o}of objs.values())if(o.type=='building'&&(dmg[o.id]||0)<3&&Math.abs(x-o.x)<o.w/2+10&&Math.abs(z-o.z)<o.d/2+10)return true}
function frame(){requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.05),P=player.position;
 let f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-joy.y,s=(keys.KeyD?1:0)-(keys.KeyA?1:0)+joy.x;const moving=playing&&!view&&Math.hypot(f,s)>.1;
 if(moving){const l=Math.max(1,Math.hypot(f,s)),sp=(keys.ShiftLeft?90:45)*dt/l,dx=(-Math.sin(yaw)*f+Math.cos(yaw)*s)*sp,dz=(-Math.cos(yaw)*f-Math.sin(yaw)*s)*sp,stuck=blocked(P.x,P.z);
  if(stuck||!blocked(P.x+dx,P.z))P.x+=dx;if(stuck||!blocked(P.x,P.z+dz))P.z+=dz;player.rotation.y=Math.atan2(dx,dz)}
 if(player.userData.walk(dt,moving))noise(.45,120,.9);
 const near=new Set([...others.values()].sort((a,b)=>a.position.distanceToSquared(P)-b.position.distanceToSquared(P)).slice(0,{low:8,medium:16,high:30}[cfg.q]));
 others.forEach(o=>{o.visible=near.has(o);const t=o.userData.to,far=Math.hypot(t.x-o.position.x,t.z-o.position.z)>1;o.position.lerp(dummy.position.set(t.x,0,t.z),Math.min(1,dt*10));o.rotation.y=t.r;o.userData.walk(dt,far)});
 if((acc+=dt)>.1){acc=0;if(joined)out({t:'pos',x:P.x,z:P.z,r:player.rotation.y});if(playing)hud()}
 stream();move(people,6,dt,false);move(traffic,30,dt,true);
 anim.forEach((a,id)=>{a.t=Math.min(1,a.t+dt/1.4);place(a.e,a.from+(a.to-a.from)*a.t*a.t);if(a.t==1)anim.delete(id)});
 bits.forEach((b,i)=>{if(b.life<=0)return;b.life-=dt;b.v.y-=30*dt;b.p.addScaledVector(b.v,dt);if(b.p.y<0){b.p.y=0;b.v.set(0,0,0)}dummy.position.copy(b.p);dummy.rotation.set(b.life,b.life*2,0);dummy.scale.setScalar(b.life>0?b.s*Math.min(1,b.life):0);dummy.updateMatrix();debris.setMatrixAt(i,dummy.matrix)});debris.instanceMatrix.needsUpdate=true;
 day=(Date.now()/600000)%1;const light=Math.max(.15,Math.min(1,Math.sin(day*Math.PI*2)+.6));scene.background.setHex(0x14233f).lerp(col.setHex(0x9fc9e8),light);scene.fog.color.copy(scene.background);sun.intensity=light*.9;hemi.intensity=.35+light*.5;
 sun.position.set(P.x+300,500,P.z+200);sun.target.position.copy(P);
 const a=playing?yaw:Date.now()/20000;cam.position.set(P.x+Math.sin(a)*230*Math.cos(pitch),90+230*Math.sin(pitch),P.z+Math.cos(a)*230*Math.cos(pitch));cam.lookAt(P.x,85,P.z);renderer.render(scene,cam)}
quality();connect();show('main');frame();
