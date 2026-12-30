const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{WebSocketServer}=require('ws'),W=require('./world.js');
const PORT=process.env.PORT||process.env.SERVER_PORT||3000,DIR=process.env.DATA_DIR||path.join(__dirname,'data'),SEED=+process.env.WORLD_SEED||W.SEED;
const FILE=path.join(DIR,'db.json'),CLIENT=__dirname,PUBLIC=['index.html','game.js','world.js','three.min.js'],PRICES=[0,50,150,300,600];
fs.mkdirSync(DIR,{recursive:true});
let db={players:{},world:{}};
if(fs.existsSync(FILE))db=JSON.parse(fs.readFileSync(FILE)); // file rusak: sengaja gagal agar data tidak tertimpa
let dirty=false;
function save(){if(!dirty)return;fs.writeFileSync(FILE+'.tmp',JSON.stringify(db));fs.renameSync(FILE+'.tmp',FILE);dirty=false}
setInterval(save,3000);
for(const s of['SIGINT','SIGTERM'])process.on(s,()=>{save();process.exit()});
const rooms=Array.from({length:1},(_,i)=>({name:'Novara-'+String(i+1).padStart(2,'0'),clients:new Set(),dmg:db.world[i+1]||(db.world[i+1]={})}));
const list=()=>rooms.map((r,i)=>({id:i+1,name:r.name,n:r.clients.size,max:100}));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'};
const server=http.createServer((q,res)=>{const u=q.url.split('?')[0];
 const json=o=>{res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});res.end(JSON.stringify(o))};
 if(u=='/health')return json({ok:true,uptime:process.uptime(),players:rooms.reduce((a,r)=>a+r.clients.size,0),rss:process.memoryUsage().rss});
 if(u=='/rooms')return json(list());
 const f=path.join(CLIENT,u=='/'?'index.html':path.normalize(u));
 if(!PUBLIC.includes(path.relative(CLIENT,f))){res.writeHead(403);return res.end()}
 fs.readFile(f,(e,b)=>{if(e){res.writeHead(404);return res.end('404')}res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(b)})});
const wss=new WebSocketServer({server,maxPayload:512,maxConnections:130});
const send=(ws,o)=>ws.readyState==1&&ws.send(JSON.stringify(o));
const cast=(r,o,not)=>{for(const c of r.clients)if(c!==not)send(c,o)};
const info=c=>({id:c.id,nick:c.p.nick,skin:c.p.skin,x:c.x,z:c.z,r:c.r});
function leave(ws){const r=ws.room;if(!r)return;r.clients.delete(ws);ws.room=null;cast(r,{t:'left',id:ws.id})}
let nextId=1;
wss.on('connection',ws=>{ws.id=nextId++;ws.alive=true;ws.n=0;ws.x=ws.z=ws.r=0;ws.lastHit=0;ws.lastPos=Date.now();
 ws.on('pong',()=>ws.alive=true);ws.on('error',()=>{});ws.on('close',()=>leave(ws));
 ws.on('message',raw=>{if(++ws.n>40)return;let m;try{m=JSON.parse(raw)}catch{return}if(!m||typeof m!='object')return;
  if(m.t=='auth'){let token=typeof m.token=='string'&&/^[a-f0-9]{48}$/.test(m.token)&&db.players[m.token]?m.token:null;
   if(!token){if(Object.keys(db.players).length>=20000)return ws.close();token=crypto.randomBytes(24).toString('hex');db.players[token]={nick:'SkyWalker_01',coins:0,owned:[0],skin:0}}
   ws.token=token;ws.p=db.players[token];
   const nick=String(m.nick||'').replace(/[^\w \-]/g,'').trim().slice(0,16);if(nick.length>=3)ws.p.nick=nick;
   dirty=true;return send(ws,{t:'me',token,me:ws.p,prices:PRICES})}
  if(!ws.p)return;
  if(m.t=='join'){let i=m.room===0?rooms.findIndex(r=>r.clients.size<100):Number(m.room)-1;const r=rooms[i];
   if(!r||r===ws.room)return r?0:send(ws,{t:'full'});if(r.clients.size>=100)return send(ws,{t:'full'});
   leave(ws);ws.room=r;
   // posisi lama hanya dipakai saat reconnect
   ws.x=Number.isFinite(m.x)?m.x:0;ws.z=Number.isFinite(m.z)?m.z:0;ws.lastPos=Date.now();
   send(ws,{t:'joined',room:i+1,name:r.name,id:ws.id,x:ws.x,z:ws.z,seed:SEED,dmg:r.dmg,players:[...r.clients].map(info)});
   r.clients.add(ws);return cast(r,{t:'p',p:info(ws)},ws)}
  if(m.t=='buy'||m.t=='skin'){const s=m.skin,p=ws.p;if(!Number.isInteger(s)||s<0||s>=PRICES.length)return;
   if(m.t=='buy'&&!p.owned.includes(s)&&p.coins>=PRICES[s]){p.coins-=PRICES[s];p.owned.push(s)}
   if(p.owned.includes(s))p.skin=s;dirty=true;send(ws,{t:'me',token:ws.token,me:p,prices:PRICES});if(ws.room)cast(ws.room,{t:'p',p:info(ws)},ws);return}
  const r=ws.room;if(!r)return;
  if(m.t=='pos'){if(![m.x,m.z,m.r].every(Number.isFinite))return;const now=Date.now(),max=110*Math.min((now-ws.lastPos)/1000,1)+15;
   if(Math.hypot(m.x-ws.x,m.z-ws.z)>max)return send(ws,{t:'fix',x:ws.x,z:ws.z});
   ws.x=m.x;ws.z=m.z;ws.r=m.r;ws.lastPos=now;ws.moved=true;return}
  if(m.t=='hit'){const k=/^(-?\d{1,5}),(-?\d{1,5}),(\d{1,2})$/.exec(m.id),now=Date.now();if(!k||now-ws.lastHit<450)return;
   const o=W.gen(+k[1],+k[2],SEED).objs[+k[3]];if(!o||o.id!==m.id||Math.hypot(o.x-ws.x,o.z-ws.z)>110)return;
   const v=r.dmg[o.id]||0;if(v>=W.HP[o.type]||(!v&&Object.keys(r.dmg).length>=20000))return;
   ws.lastHit=now;r.dmg[o.id]=v+1;cast(r,{t:'dmg',id:o.id,v:v+1});
   if(v+1==W.HP[o.type]){ws.p.coins+=W.COIN[o.type];send(ws,{t:'me',token:ws.token,me:ws.p,prices:PRICES})}dirty=true}
 })});
setInterval(()=>wss.clients.forEach(c=>c.n=0),1000);
setInterval(()=>{for(const r of rooms){const l=[];for(const c of r.clients)if(c.moved){c.moved=false;l.push([c.id,Math.round(c.x),Math.round(c.z),+c.r.toFixed(2)])}
 if(!l.length)continue;const s=JSON.stringify({t:'s',l});for(const c of r.clients)if(c.readyState==1&&c.bufferedAmount<65536)c.send(s)}},100);
setInterval(()=>wss.clients.forEach(c=>{if(!c.alive)return c.terminate();c.alive=false;c.ping()}),20000);
server.listen(PORT,process.env.IP||'0.0.0.0',()=>console.log('Skybound berjalan di port '+PORT));
