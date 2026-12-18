import * as THREE from 'three';
import { surface, plain } from './pbr.js';
import { M, FONT, draw, frame, bin, exitSign } from './props.js';
import { picnicTable, parkBench, litterBin } from '../outdoor-furniture.js';
import { C } from './shell.js';
import { M as worldMaterials } from '../../../world/tex.js';
import { MAIN, FOYER, CANOPY, CANTEEN, GYM, WALKWAY, FENCE, COURTYARD, FRONT_WALK, RAMADA, PARKING, COURTS, FIELD, SERVICE, FLAGPOLE,
 EAST_GATE, BUS_SIGN, BUS_SHELTER, MESQUITE, H, EXT } from './layout.js';
// The grounds of Westhaven High: everything between the kerbs. Surfaces lie a few millimetres over the town pad
// (polygon-offset so they never flicker against it); the planting is Sonoran: mesquite and palo verde, agave, yucca,
// prickly pear and decomposed granite, one tired lawn.
const rnd=s=>{const x=Math.sin(s*91.7+13.3)*43758.5453;return x-Math.floor(x);};
export function buildGrounds(ctx,shell){
 const {K,solid,world,site,lights}=ctx;
 const G=k=>surface(k,{polygonOffset:true,normal:.8});
 const dirt=G('dirt'),dg=G('dg'),grass=G('grass'),conc=G('concrete'),asph=G('asphalt'),tactile=G('tactile');
 const conc3=surface('concrete'),blockOut=surface('block',{normal:1.2}),metal=surface('metal',{metal:.4,rough:.75}),steel=M.steel(),chrome=M.chrome(),wood=M.wood(),pl=M.plastic(),paint=plain('line-paint',{rough:.8});
 const flat=(m,x0,z0,x1,z1,y,c,o={})=>K.poly(m,[new THREE.Vector3(x0,y,z0),new THREE.Vector3(x0,y,z1),new THREE.Vector3(x1,y,z1),new THREE.Vector3(x1,y,z0)],{n:new THREE.Vector3(0,1,0),c,...o});
 K.layer='ground';
 // ── surfaces ──
 flat(dirt,FENCE.x0,FENCE.z0,FENCE.x1,FENCE.z1,.004,0xd8b892);
 // the front: DG beds either side of the walk, two lawns
 flat(dg,-46,FENCE.z0+.5,46,COURTYARD.z0,.008,0xcfb89a);
 for(const s of [-1,1])flat(grass,s>0?5:-21,-45,s>0?21:-5,-34.5,.012,0x9aa06a);
 // the town's sidewalks stop where the centre street used to cross the block: pave the gaps at the front gate and behind
 for(const [z0,z1,kz] of [[-50.5,-47.5,-50.39],[47.5,50.5,50.39]]){flat(conc,-4.6,z0,4.6,z1,.13,0xc9c0ae);K.box(conc3,-4.6,0,kz-.11,4.6,.17,kz+.11,{c:0x8f897c});}
 // the front walk with saw-cut joints every 1.5 m, the courtyard paving on a 3 m grid with expansion joints
 flat(conc,FRONT_WALK.x0,FRONT_WALK.z0,FRONT_WALK.x1,COURTYARD.z0,.02,0xe6ddcc);
 flat(conc,COURTYARD.x0,COURTYARD.z0,COURTYARD.x1,COURTYARD.z1,.02,0xe2d9c6);
 const joint=plain('joint',{rough:1});
 for(let z=FRONT_WALK.z0+1.5;z<COURTYARD.z0;z+=1.5)K.box(joint,FRONT_WALK.x0,.02,z,FRONT_WALK.x1,.022,z+.01,{c:0x6f675c,skip:'ny'});
 for(let x=COURTYARD.x0+3;x<COURTYARD.x1;x+=3)K.box(joint,x,.02,COURTYARD.z0,x+.012,.022,COURTYARD.z1,{c:0x6f675c,skip:'ny'});
 for(let z=COURTYARD.z0+3;z<COURTYARD.z1;z+=3)K.box(joint,COURTYARD.x0,.02,z,COURTYARD.x1,.022,z+.012,{c:0x6f675c,skip:'ny'});
 // a few stains on the paving under the tables (drink rings, gum): darker patches
 for(let i=0;i<26;i++){const x=-30+rnd(i)*40,z=-29+rnd(i+9)*20,r=.2+rnd(i+3)*.5;flat(conc,x-r,z-r,x+r,z+r,.021,0xb9ae9a,{tone:.9});}
 // walks: round the ends of the block, to the gym walkway, the east lawn to the gate, a back apron
 flat(conc,MAIN.x0-3,COURTYARD.z0,MAIN.x0,MAIN.z1+2,.02,0xe2d9c6);flat(conc,MAIN.x1,COURTYARD.z1,MAIN.x1+3,MAIN.z1+2,.02,0xe2d9c6);
 flat(conc,MAIN.x0-3,MAIN.z1,CANTEEN.x0,MAIN.z1+2,.02,0xe2d9c6);
 flat(conc,COURTYARD.x1,EAST_GATE.z-1.3,FENCE.busX,EAST_GATE.z+1.3,.02,0xe2d9c6);
 flat(conc,FENCE.busX,FENCE.busZ0,FENCE.x1+.7,FENCE.busZ1,.02,0xe2d9c6);
 for(const [x0,z0,x1,z1] of [[-1.6,MAIN.z1,1.6,WALKWAY[1][1]+1.6],[GYM.x1,WALKWAY[1][1]-1.6,0,WALKWAY[1][1]+1.6]])flat(conc,x0,z0,x1,z1,.02,0xe2d9c6);
 // staff parking: asphalt, stall stripes, wheel stops, the drive out to the west street, a planted island
 flat(asph,PARKING.x0,PARKING.z0,PARKING.x1,PARKING.z1,.016,0x8f8c86);flat(asph,FENCE.x0-3,-24,PARKING.x0,-18,.016,0x8f8c86);
 for(let z=PARKING.z0+.5;z<PARKING.z1-.5;z+=2.7){
  if(z>-25&&z<-17)continue;
  for(const [a,b] of [[PARKING.x0,PARKING.x0+5.2],[PARKING.x1-5.2,PARKING.x1]])K.box(paint,a,.016,z,b,.019,z+.1,{c:0xf2efe6,skip:'ny'});
  for(const x of [PARKING.x0+.6,PARKING.x1-1.4])K.box(conc3,x,0,z+.55,x+.8,.12,z+2.15,{c:0xcfc8b8});
 }
 flat(dg,-56.1,PARKING.z0+2,-52.9,PARKING.z1-2,.02,0xcfb89a);for(const z of [-36,-12,4])tree(-54.5,z,'paloverde',z);
 K.decal(-55.5,.021,-21,2.2,1.2,'+y',draw.plate('SLOW',{bg:'#8f8c86',fg:'#f2efe6',size:.8}),{ppm:120,layer:'ground'});
 // service drive and yard, courts, field
 flat(asph,34,SERVICE.z1,40,FENCE.z1+3,.016,0x8f8c86);flat(conc,SERVICE.x0,SERVICE.z0,SERVICE.x1,SERVICE.z1,.02,0xd5ccba);
 flat(asph,COURTS.x0,COURTS.z0,COURTS.x1,COURTS.z1,.016,0x6f8a7a);
 for(const cx of [10.5,23.5]){const lines=[[cx-6,COURTS.z0+1,cx+6,COURTS.z0+1.06],[cx-6,COURTS.z1-1.06,cx+6,COURTS.z1-1],[cx-6,COURTS.z0+1,cx-5.94,COURTS.z1-1],[cx+5.94,COURTS.z0+1,cx+6,COURTS.z1-1],[cx-6,38-.03,cx+6,38+.03]];
  for(const [a,b,c,d] of lines)K.box(paint,a,.016,b,c,.019,d,{c:0xf2efe6,skip:'ny'});
  for(const s of [-1,1]){const z=s<0?COURTS.z0+1.2:COURTS.z1-1.2;K.cyl(steel,cx,0,z,.06,3.05,{c:0x2f3a3a,seg:10});K.box(plain('backboard',{rough:.3}),cx-.9,2.75,z-s*.15-.02,cx+.9,3.8,z-s*.15+.02,{c:0xf4f4f0});K.cyl(plain('rim',{rough:.4,metal:.6}),cx,3.05,z-s*.5,.23,.02,{c:0xd8582a,seg:16,caps:false});}}
 flat(grass,FIELD.x0,FIELD.z0,FIELD.x1,FIELD.z1,.012,0xc2c68a);
 for(const z of [FIELD.z0+1.5,FIELD.z1-1.5]){for(const dx of [-2,2])K.cyl(steel,(FIELD.x0+FIELD.x1)/2+dx,0,z,.05,2.1,{c:0xf2f2ee,seg:8});K.cyl(steel,(FIELD.x0+FIELD.x1)/2-2,2.1,z,.05,4,{axis:'x',c:0xf2f2ee,seg:8});}

 // ── fences ──
 K.layer='ext';
 const link=surface('chainlink',{alpha:true,metal:.6,rough:.5}),galv=plain('galv',{rough:.45,metal:.75});
 const chain=(x0,z0,x1,z1,h=1.8)=>{
  const len=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.round(len/3)),ax=(x1-x0)/len,az=(z1-z0)/len;
  K.poly(link,[new THREE.Vector3(x0,.05,z0),new THREE.Vector3(x1,.05,z1),new THREE.Vector3(x1,h,z1),new THREE.Vector3(x0,h,z0)],{c:0xc8cbc6});
  for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n,z=z0+(z1-z0)*i/n;K.cyl(galv,x,0,z,i===0||i===n?.045:.032,h+.05,{c:0xaeb2ad,seg:8});}
  const P=t=>[x0+(x1-x0)*t,0,z0+(z1-z0)*t];
  K.sweep(galv,[[-.02,-.02],[.02,-.02],[.02,.02],[-.02,.02]],[[x0,h,z0],[x1,h,z1]],{c:0xaeb2ad});
  K.sweep(galv,[[-.006,-.006],[.006,-.006],[.006,.006],[-.006,.006]],[[x0,.1,z0],[x1,.1,z1]],{c:0x8f938e});
  solid(Math.min(x0,x1)-.04,Math.min(z0,z1)-.04,Math.max(x0,x1)+.04,Math.max(z0,z1)+.04,0,h);
 };
 const picket=(x0,x1,z)=>{
  // ornamental steel: rails, pickets at 125 mm, block pilasters with caps every ~6 m
  const n=Math.max(1,Math.round((x1-x0)/6));
  for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n;K.box(blockOut,x-.25,0,z-.25,x+.25,1.65,z+.25,{c:C.tan,grime:.2});K.box(conc3,x-.3,1.65,z-.3,x+.3,1.75,z+.3,{c:0xcfc6b0});}
  for(const y of [.12,1.4])K.box(steel,x0,y,z-.02,x1,y+.04,z+.02,{c:0x2a2f2e});
  for(let x=x0+.06;x<x1;x+=.125)K.box(steel,x-.009,.05,z-.009,x+.009,1.5,z+.009,{c:0x2a2f2e});
  solid(x0,z-.25,x1,z+.25,0,1.6);
 };
 picket(FENCE.x0,-3,FENCE.z0);picket(3,FENCE.x1,FENCE.z0);
 chain(FENCE.x0,FENCE.z0,FENCE.x0,-24);chain(FENCE.x0,-18,FENCE.x0,FENCE.z1);
 chain(FENCE.x0,FENCE.z1,34,FENCE.z1);chain(40,FENCE.z1,FENCE.x1,FENCE.z1);
 chain(FENCE.x1,FENCE.z1,FENCE.x1,FENCE.busZ1);chain(FENCE.x1,FENCE.busZ1,FENCE.busX,FENCE.busZ1);chain(FENCE.busX,FENCE.busZ1,FENCE.busX,EAST_GATE.z+EAST_GATE.w/2);
 chain(FENCE.busX,EAST_GATE.z-EAST_GATE.w/2,FENCE.busX,FENCE.busZ0);chain(FENCE.busX,FENCE.busZ0,FENCE.x1,FENCE.busZ0);chain(FENCE.x1,FENCE.busZ0,FENCE.x1,FENCE.z0);
 // the front gates folded open, the east gate leaf open against the fence
 for(const s of [-1,1]){const x=s*3;K.box(steel,x-.04,0,FENCE.z0-.04,x+.04,1.8,FENCE.z0+.04,{c:0x2a2f2e});
  for(let k=0;k<12;k++)K.box(steel,x+s*.02-.009,.05,FENCE.z0+.1+k*.12,x+s*.02+.009,1.5,FENCE.z0+.12+k*.12,{c:0x2a2f2e});K.box(steel,x+s*.02-.015,1.4,FENCE.z0+.1,x+s*.02+.015,1.45,FENCE.z0+1.5,{c:0x2a2f2e});}
 { const x=FENCE.busX,z=EAST_GATE.z-EAST_GATE.w/2;K.poly(link,[new THREE.Vector3(x,.05,z),new THREE.Vector3(x-EAST_GATE.w*.9,.05,z-.4),new THREE.Vector3(x-EAST_GATE.w*.9,1.8,z-.4),new THREE.Vector3(x,1.8,z)],{c:0xc8cbc6});}
 // sliding gate for the parking drive, pushed open; the service gate likewise
 chain(FENCE.x0-.15,-30.5,FENCE.x0-.15,-24.2,1.8);

 // ── planting ──
 // the building's front bed, brick-edged, shrubs and agave between the windows
 { const brick=surface('brick');for(const [a,b] of [[MAIN.x0,FOYER.x0-.3],[FOYER.x1+.3,37.5],[39.7,MAIN.x1]]){
   K.box(brick,a,0,MAIN.z0-1.5,b,.25,MAIN.z0-1.38,{c:0xe0d0c0});flat(dg,a,MAIN.z0-1.38,b,MAIN.z0,.25,0x9a8064,{});
   solid(a,MAIN.z0-1.5,b,MAIN.z0,0,.25);
   for(let x=a+1;x<b-.8;x+=2.2+rnd(x)*1.2)if(Math.abs(x-38.6)>1.3)agave(x,MAIN.z0-.7,.25,x);
 }}
 // raised planters in the courtyard, trees in grates, the tired lawn, benches and bins round the edges
 for(const [x0,z0,x1,z1] of [[-20,-9.5,-10,-7],[10,-9.5,20,-7],[-44,-30.5,-41,-21],[41,-30.5,44,-21],[26,-30,34,-27.5]]){
  K.box(blockOut,x0,0,z0,x1,.5,z1,{c:C.tanDark,grime:.15});K.box(conc3,x0-.05,.5,z0-.05,x1+.05,.56,z1+.05,{c:0xd8d0c0});flat(dg,x0+.12,z0+.12,x1-.12,z1-.12,.48,0x8a7058);
  solid(x0,z0,x1,z1,0,.56);for(let x=x0+.8;x<x1-.5;x+=1.6)(rnd(x*z0)>.5?agave:yucca)(x,(z0+z1)/2+(rnd(x)-.5)*.6,.48,x+z0);
 }
 flat(grass,6,-30,18,-19,.024,0x9aa06a);
 for(const [x,z,k] of [[MESQUITE.x,MESQUITE.z,'mesquite'],[-6.5,-23,'paloverde'],[6.5,-23,'paloverde'],[24,-20,'mesquite'],[38,-26.5,'paloverde'],[-28,-28,'paloverde'],
  [-12,-41,'mesquite'],[12,-41,'mesquite'],[-32,-41,'paloverde'],[32,-41,'paloverde'],[50,-40,'mesquite'],[-50,-30,'paloverde'],[52,-28,'mesquite'],
  [-56,30,'mesquite'],[-47,42,'paloverde'],[50,46,'paloverde'],[-28,47,'mesquite'],[56,-46,'paloverde'],[-8,40,'mesquite'],[44,20,'paloverde']]){
  tree(x,z,k,x*z+3);if(z>COURTYARD.z0&&z<COURTYARD.z1){K.box(steel,x-.75,.02,z-.75,x+.75,.035,z+.75,{c:0x3a3a36});}
 }
 for(let i=0;i<60;i++){const x=-46+rnd(i*3)*92,z=-46+rnd(i*7)*12;if(Math.abs(x)<4||(Math.abs(x)>4&&Math.abs(x)<22&&z>-45&&z<-34.5))continue;[agave,yucca,pear,barrel][i%4](x,z,.008,i);}
 for(let i=0;i<40;i++){const x=FIELD.x0-1+rnd(i)*-40,z=18+rnd(i+5)*28;if(x>COURTS.x0-1&&z>COURTS.z0-1)continue;if(x<GYM.x1+1&&x>GYM.x0-1&&z>GYM.z0-1)continue;[agave,pear,barrel][i%3](x,z,.006,i+90);}
 for(const [x,z,f] of [[-44,-15,'+x'],[44,-15,'-x'],[-14,-31,'+z'],[14,-31,'+z']]){const face={'+x':Math.PI/2,'-x':-Math.PI/2,'+z':0}[f];parkBench(world,site,x,z,2.2);}
 for(const [x,z] of [[-3.6,-14],[3.6,-14],[-26,-15],[-44,-24],[44,-24],[59,-17]])litterBin(world,site,x,z);

 K.layer='ext';
 // ── the entrance canopy: four square columns, a deep fascia with the school's name, downlights ──
 { const c=CANOPY,y=3.4;for(const x of [c.x0+.2,c.x1-.2])for(const z of [c.z0+.2])K.box(steel,x-.1,0,z-.1,x+.1,y,z+.1,{c:0x3a4a4b});
   K.box(metal,c.x0,y,c.z0,c.x1,y+.55,c.z1,{c:C.fascia});K.box(plain('soffit',{rough:.8}),c.x0+.05,y-.02,c.z0+.05,c.x1-.05,y,c.z1,{c:0xe8e2d4,skip:'py'});
   for(const x of [-4,0,4])for(const z of [-10.3,-8.5]){K.cyl(plain('downlight',{rough:.4,emissive:0xfff0d8,emissiveIntensity:.8}),x,y-.025,z,.09,.01,{c:0xffffff,seg:12});}
   K.decal(0,y+.28,c.z0-.003,10,.42,'-z',(g,w,h)=>{g.fillStyle='#4f4034';g.fillRect(0,0,w,h);g.fillStyle='#e9dcc0';g.font=`700 ${h*.62}px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.fillText('W E S T H A V E N   H I G H   S C H O O L',w/2,h*.55);},{ppm:180});
   solid(c.x0+.1,c.z0+.1,c.x0+.3,c.z0+.3,0,y);solid(c.x1-.3,c.z0+.1,c.x1-.1,c.z0+.3,0,y);
   // the crest on the clerestory over the entrance
   K.decal(0,4.85,MAIN.z0-.01,1.3,1.3,'-z',(g,w,h)=>{g.fillStyle='#2f6f73';g.beginPath();g.arc(w/2,h/2,w*.48,0,7);g.fill();g.strokeStyle='#d9a441';g.lineWidth=w*.04;g.beginPath();g.arc(w/2,h/2,w*.42,0,7);g.stroke();g.fillStyle='#f6efdd';g.font=`800 ${h*.28}px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.fillText('WHS',w/2,h/2);},{ppm:200}); }
 // covered walkway to the gym
 { const y=3,steelC=0x3a4a4b;for(let i=0;i<WALKWAY.length-1;i++){const [ax,az]=WALKWAY[i],[bx,bz]=WALKWAY[i+1],len=Math.hypot(bx-ax,bz-az),n=Math.ceil(len/3.6);
   const x0=Math.min(ax,bx)-1.5,x1=Math.max(ax,bx)+1.5,z0=Math.min(az,bz)-1.5,z1=Math.max(az,bz)+1.5;
   K.box(metal,x0,y,z0,x1,y+.22,z1,{c:0xb5b2a8});K.box(metal,x0,y+.22,z0,x1,y+.3,z1,{c:C.fascia,skip:'ny'});
   for(let k=0;k<=n;k++){const x=ax+(bx-ax)*k/n,z=az+(bz-az)*k/n;if(i===0&&k===0)continue;for(const s of [-1,1]){const px=ax===bx?x+s*1.3:x,pz=ax===bx?z:z+s*1.3;K.box(steel,px-.06,0,pz-.06,px+.06,y,pz+.06,{c:steelC});solid(px-.06,pz-.06,px+.06,pz+.06,0,y);}}}}
 // the shade ramada over the lunch tables: posts, beams, a louvred roof
 { const r=RAMADA,y=3.2;for(const x of [r.x0+.3,(r.x0+r.x1)/2,r.x1-.3])for(const z of [r.z0+.3,r.z1-.3]){K.box(steel,x-.08,0,z-.08,x+.08,y,z+.08,{c:0x3a4a4b});solid(x-.08,z-.08,x+.08,z+.08,0,y);}
   for(const z of [r.z0+.3,r.z1-.3])K.box(steel,r.x0,y,z-.1,r.x1,y+.3,z+.1,{c:0x3a4a4b});
   for(let x=r.x0+.1;x<r.x1;x+=.32)K.box(metal,x,y+.3,r.z0-.2,x+.14,y+.4,r.z1+.2,{c:0xc9c2b2});
   for(const [x,z] of [[-20.5,-20.9],[-16,-20.9],[-11.5,-20.9]]){const g=new THREE.Group();g.position.set(site.x+x,site.y,site.z+z);world.group.add(g);picnicTable(world,g);} }
 // flagpole, its plinth and plaque, the flag, the halyard
 { const {x,z}=FLAGPOLE;K.cyl(conc3,x,0,z,1.2,.35,{c:0xd8d0c0,seg:24});K.cyl(plain('pole',{rough:.25,metal:.85}),x,.35,z,.08,9.2,{r2:.045,c:0xd9dcd8,seg:14});
   K.cyl(plain('gold',{rough:.25,metal:.95}),x,9.55,z,.09,.12,{c:0xd4af37,seg:10});K.cyl(plain('rope',{rough:.9}),x+.06,.9,z,.006,8.6,{c:0xe9e4d6,seg:4});
   K.decal(x+.75,8.5,z,1.5,.95,'-z',(g,w,h)=>{g.fillStyle='#2f6f73';g.fillRect(0,0,w,h);g.fillStyle='#d9a441';g.beginPath();g.arc(w*.5,h*.62,h*.22,Math.PI,0);g.fill();for(let i=0;i<7;i++){g.fillRect(w*.5-1.5+Math.cos(Math.PI+i*Math.PI/6)*h*.3,h*.62+Math.sin(Math.PI+i*Math.PI/6)*h*.3,3,3);}g.fillRect(0,h*.78,w,h*.08);},{ppm:140,lift:0});
   K.decal(x+.75,8.5,z,1.5,.95,'+z',(g,w,h)=>{g.fillStyle='#2f6f73';g.fillRect(0,0,w,h);g.fillStyle='#d9a441';g.beginPath();g.arc(w*.5,h*.62,h*.22,Math.PI,0);g.fill();g.fillRect(0,h*.78,w,h*.08);},{ppm:140,lift:0});
   solid(x-1.2,z-1.2,x+1.2,z+1.2,0,.35); }
 // the e-ink marquee on its block base, read from the street
 { const x=-11,z=FENCE.z0+1.5;K.box(blockOut,x-2.4,0,z-.35,x+2.4,.9,z+.35,{c:C.tan,grime:.2});K.box(conc3,x-2.5,.9,z-.4,x+2.5,.98,z+.4,{c:0xcfc6b0});
   K.box(metal,x-2.2,.98,z-.18,x+2.2,2.6,z+.18,{c:C.fascia});
   for(const f of ['-z','+z'])K.decal(x,1.82,f==='-z'?z-.181:z+.181,4.0,1.4,f,(g,w,h)=>{g.fillStyle='#dcd9cd';g.fillRect(0,0,w,h);g.fillStyle='#1d2424';g.textAlign='center';g.font=`800 ${h*.16}px ${FONT}`;g.fillText('WESTHAVEN HIGH SCHOOL',w/2,h*.2);g.font=`600 ${h*.11}px ${FONT}`;g.fillText('HOME OF THE ROADRUNNERS',w/2,h*.36);g.font=`400 ${h*.1}px ${FONT}`;['WELCOME BACK · FIRST DAY MON 4 SEPT','BUSES: EAST GATE · ROUTE 14 · 14:50','VISITORS REPORT TO THE MAIN OFFICE'].forEach((t,i)=>g.fillText(t,w/2,h*(.56+i*.15)));},{glow:true,ppm:220});
   solid(x-2.5,z-.4,x+2.5,z+.4,0,2.6); }
 // the visitors' sign at the gate, bike racks
 { const F=frame(K,4.2,FENCE.z0+.6,'-z');F.B(steel,-.03,0,0,.03,1.9,.06,{c:0x3a4a4b});K.decal(4.2,1.55,FENCE.z0+.53,.9,.55,'-z',draw.plate(['ALL VISITORS','REPORT TO THE MAIN OFFICE'],{bg:'#f3ead6',fg:'#2f6f73',border:'#2f6f73',size:.5}),{ppm:300});
   for(let i=0;i<6;i++){const x=8+i*.9,z=FENCE.z0+2.2;K.sweep(galv,[[-.025,-.025],[.025,-.025],[.025,.025],[-.025,.025]],[[x,0,z-.35],[x,.8,z-.35],[x,.85,z-.3],[x,.85,z+.3],[x,.8,z+.35],[x,0,z+.35]],{c:0xaeb2ad});solid(x-.05,z-.38,x+.05,z+.38,0,.85);} }

 // ── the bus stop at the east gate ──
 { const s=BUS_SHELTER,y=2.45;for(const x of [s.x0,s.x1])for(const z of [s.z0,s.z1]){K.box(steel,x-.05,0,z-.05,x+.05,y,z+.05,{c:0x2f5a5d});}
   K.box(metal,s.x0-.15,y,s.z0-.15,s.x1+.15,y+.12,s.z1+.15,{c:0x2f5a5d});K.box(plain('caseglass2',{rough:.1,transparent:true,opacity:.3}),s.x0,.25,s.z0+.02,s.x0+.02,2.2,s.z1-.02,{c:0xffffff});
   K.box(wood,s.x0+.15,.45,s.z0+.3,s.x0+.55,.5,s.z1-.3,{c:0x9c7a55});solid(s.x0-.05,s.z0,s.x0+.55,s.z1,0,y);
   K.decal(s.x0+.03,1.3,s.z0+.9,1.1,1.5,'+x',draw.poster(510,'RIDE ROUTE 14',['Westhaven · Juniper Loop · Ridgeview','Students ride free with a bus card.'],{bg:'#2f5a5d',fg:'#f3ead6',accent:'#d9a441'}),{ppm:220});
   // the sign: post, route plate (read from both sides), the timetable
   const {x,z}=BUS_SIGN;K.cyl(galv,x,0,z,.04,2.9,{c:0xaeb2ad,seg:8});
   for(const f of ['-x','+x']){const fx=f==='-x'?x-.045:x+.045;K.decal(fx,2.55,z,.6,.55,f,(g,w,h)=>{g.fillStyle='#2f5a5d';g.fillRect(0,0,w,h);g.fillStyle='#f3ead6';g.textAlign='center';g.font=`800 ${h*.32}px ${FONT}`;g.fillText('BUS',w/2,h*.36);g.font=`700 ${h*.17}px ${FONT}`;g.fillText('ROUTE 14',w/2,h*.6);g.font=`600 ${h*.13}px ${FONT}`;g.fillText('OUT OF TOWN',w/2,h*.85);},{ppm:400,lift:.002});
    K.decal(fx,1.85,z,.42,.6,f,(g,w,h)=>{g.fillStyle='#f3ead6';g.fillRect(0,0,w,h);g.fillStyle='#1d2424';g.font=`700 ${h*.1}px ${FONT}`;g.fillText('SCHOOL DAYS',w*.08,h*.13);g.font=`400 ${h*.085}px ${FONT}`;['07:35','08:05','12:10','14:35','15:30'].forEach((t,i)=>g.fillText(t,w*.08,h*(.27+i*.11)));g.fillStyle='#a32a20';g.font=`800 ${h*.15}px ${FONT}`;g.fillText('14:50',w*.08,h*.9);g.font=`400 ${h*.07}px ${FONT}`;g.fillText('east gate',w*.55,h*.9);},{ppm:500,lift:.002});}
   const anchor=new THREE.Object3D();anchor.position.set(site.x+x,site.y+2.55,site.z+z);world.group.add(anchor);world.busSign=anchor;
   // the other side of the street: into town
   const ox=75.4,oz=-14;K.cyl(galv,ox,0,oz,.04,2.9,{c:0xaeb2ad,seg:8});K.decal(ox-.045,2.55,oz,.6,.55,'-x',draw.plate(['BUS','ROUTE 14','INTO TOWN'],{bg:'#2f5a5d',size:.55}),{ppm:400});
   K.decal(67.6,.085,-20,2.6,5.5,'+y',(g,w,h)=>{g.fillStyle='#4a4d4c';g.fillRect(0,0,w,h);g.fillStyle='#e8d48a';g.font=`800 ${w*.3}px ${FONT}`;g.textAlign='center';g.save();g.translate(w/2,h/2);g.rotate(Math.PI/2);g.fillText('BUS',0,w*.1);g.restore();},{ppm:60,layer:'ground'}); }

 // ── service yard: screen wall, dumpsters, grease bin, condensers, the transformer ──
 { const s=SERVICE;K.box(blockOut,s.x0,0,s.z1-.2,34,1.9,s.z1,{c:C.tan,grime:.2});K.box(blockOut,40,0,s.z1-.2,s.x1,1.9,s.z1,{c:C.tan,grime:.2});K.box(blockOut,s.x0,0,s.z0+.2,s.x0+.2,1.9,s.z1,{c:C.tan,grime:.2});
   solid(s.x0,s.z1-.2,34,s.z1,0,1.9);solid(40,s.z1-.2,s.x1,s.z1,0,1.9);solid(s.x0,s.z0+.2,s.x0+.2,s.z1,0,1.9);
   for(const [x,c] of [[32,0x2f5a3d],[34.6,0x2f4a6b]]){K.box(steel,x-1,0,21.6,x+1,1.3,23.3,{c});K.obox(pl,x,1.38,22.45,2.04,.06,1.75,{pitch:.08,c:0x1f2421});solid(x-1,21.6,x+1,23.3,0,1.4);}
   K.box(steel,37.6,0,22.6,38.6,1,23.4,{c:0x6a5a3a});solid(37.6,22.6,38.6,23.4,0,1);
   for(const x of [32.2,35.4,38.6]){K.box(steel,x-.5,0,MAIN.z1+.4,x+.5,.9,MAIN.z1+1.3,{c:0xb9b8ae});K.cyl(chrome,x,.9,MAIN.z1+.85,.35,.02,{c:0x3a3a36,seg:16});solid(x-.5,MAIN.z1+.4,x+.5,MAIN.z1+1.3,0,.9);}
   K.box(steel,24,0,MAIN.z1+12.5,26,1.6,MAIN.z1+14,{c:0x4f6b45});solid(24,MAIN.z1+12.5,26,MAIN.z1+14,0,1.6);K.box(conc3,23.8,0,MAIN.z1+12.3,26.2,.1,MAIN.z1+14.2,{c:0xcfc6b0}); }
 // parking and courtyard lights: poles with heads (lit at dusk with the town's lamps)
 for(const [x,z] of [[-54.5,-30],[-54.5,-6],[-54.5,10],[-30,-31],[30,-31],[0,-31],[50,-21],[61,-24]]){K.cyl(steel,x,0,z,.07,6.5,{c:0x3a4a4b,seg:8});K.box(steel,x-.35,6.45,z-.2,x+.35,6.6,z+.2,{c:0x3a4a4b});world.lamps?.push({x:site.x+x,y:site.y+6.4,z:site.z+z});solid(x-.08,z-.08,x+.08,z+.08,0,6.5);}
 // wall packs over the outside doors
 for(const [x,z,f] of [[38.6,MAIN.z0-.02,'-z'],[MAIN.x1+.02,6,'+x'],[0,MAIN.z1+.02,'+z'],[39.5,MAIN.z1+.02,'+z']]){const F=frame(K,x,z,f);F.B(metal,-.15,2.75,0,.15,3.0,.15,{c:0x3a3a36});}

 // ── the gym: block base, ribbed metal above, a band of high windows, a flat roof; inside a sprung floor ──
 const g=GYM,gh=H.gym,corr=surface('roofmetal',{metal:.45,rough:.7}),GB=[{to:.1,m:plain('rubber',{rough:.85}),c:0x2e3433},{to:3.2,m:blockOut,c:C.tan,grime:.2},{to:99,m:corr,c:0xbcb7aa}];
 const GI=[{to:.1,m:plain('rubber',{rough:.85}),c:0x2e3433},{to:2.4,m:surface('block'),c:0x2f6f73},{to:99,m:surface('block'),c:0xe9e3d1}];
 const gholes=(a,b)=>{const out=[];for(let u=a+2.5;u<b-2;u+=4.2)out.push({at:u,w:2.6,bottom:5.2,top:6.6});return out;};
 shell.wall('x',g.z0+EXT/2,g.x0,g.x1,{t:EXT,y1:gh+.5,sides:[GB,GI],layer:'ext',holes:gholes(g.x0,g.x1),reveal:'ext'});
 shell.wall('x',g.z1-EXT/2,g.x0,g.x1,{t:EXT,y1:gh+.5,sides:[GI,GB],layer:'ext',holes:gholes(g.x0,g.x1),reveal:'ext'});
 shell.wall('z',g.x0+EXT/2,g.z0,g.z1,{t:EXT,y1:gh+.5,sides:[GB,GI],layer:'ext',holes:[],reveal:'ext'});
 shell.wall('z',g.x1-EXT/2,g.z0,g.z1,{t:EXT,y1:gh+.5,sides:[GI,GB],layer:'ext',holes:[{at:30,w:2.1,bottom:0,top:2.4}],reveal:'ext'});
 for(const z of [g.z0+EXT/2,g.z1-EXT/2])for(const h of gholes(g.x0,g.x1))shell.storefront('x',z,h.at,h.w,h.bottom,h.top,{mullions:2});
 K.layer='ext';K.box(surface('rubber',{rough:1}),g.x0,gh-.25,g.z0,g.x1,gh,g.z1,{c:C.roof});
 K.sweep(metal,[[-EXT/2-.06,-.04],[EXT/2+.06,-.04],[EXT/2+.06,0],[0,.05],[-EXT/2-.06,0]],[[g.x0+.15,gh+.5,g.z0+.15],[g.x1-.15,gh+.5,g.z0+.15],[g.x1-.15,gh+.5,g.z1-.15],[g.x0+.15,gh+.5,g.z1-.15],[g.x0+.15,gh+.5,g.z0+.15]],{c:C.coping});
 K.decal(g.x1+.01,5.5,34,9,1.4,'+x',(gg,w,h)=>{gg.fillStyle='#2f6f73';gg.fillRect(0,0,w,h);gg.fillStyle='#f6efdd';gg.font=`800 ${h*.55}px ${FONT}`;gg.textAlign='center';gg.fillText('ROADRUNNER GYM',w/2,h*.7);},{ppm:120});
 K.layer='int';
 // the floor: maple with court lines, the centre circle, a keyed lane at each end
 K.decal((g.x0+g.x1)/2,.017,(g.z0+g.z1)/2,24,18,'+y',(gg,w,h)=>{gg.clearRect?.(0,0,w,h);gg.fillStyle='rgba(0,0,0,0)';
  gg.globalAlpha=1;gg.fillStyle='#c9a26a';gg.fillRect(0,0,w,h);for(let i=0;i<w;i+=w/120){gg.fillStyle=`rgba(90,60,30,${.05+rnd(i)*.06})`;gg.fillRect(i,0,1,h);}
  gg.strokeStyle='#f6f1e6';gg.lineWidth=w*.004;gg.strokeRect(w*.03,h*.04,w*.94,h*.92);gg.beginPath();gg.moveTo(w/2,h*.04);gg.lineTo(w/2,h*.96);gg.stroke();gg.beginPath();gg.arc(w/2,h/2,h*.1,0,7);gg.stroke();
  gg.fillStyle='rgba(47,111,115,.85)';gg.beginPath();gg.arc(w/2,h/2,h*.1,0,7);gg.fill();
  for(const s of [0,1]){const x=s?w*.97:w*.03,dir=s?-1:1;gg.fillStyle='rgba(47,111,115,.85)';gg.fillRect(s?x-w*.19:x,h*.4,w*.19,h*.2);gg.strokeRect(s?x-w*.19:x,h*.4,w*.19,h*.2);gg.beginPath();gg.arc(x,h/2,h*.4,-Math.PI/2*dir,Math.PI/2*dir,s?true:false);gg.stroke();}
  gg.fillStyle='#d9a441';gg.font=`800 ${h*.06}px ${FONT}`;gg.textAlign='center';gg.fillText('ROADRUNNERS',w/2,h*.92);
 },{ppm:45,lift:.002});
 // bleachers along the north wall, hoops at each end with wall pads, banners, the scoreboard, exposed joists, lights
 for(let r=0;r<5;r++){const z=g.z1-EXT-.6-r*.65;K.box(wood,g.x0+3,r*.42+.4,z-.3,g.x1-3,r*.42+.45,z+.3,{c:0xb5895a});K.box(steel,g.x0+3,0,z-.3,g.x1-3,r*.42+.4,z-.28,{c:0x5a5f5c});}
 solid(g.x0+3,g.z1-EXT-3.6,g.x1-3,g.z1-EXT,0,2.1);
 for(const x of [g.x0+EXT+1.2,g.x1-EXT-1.2]){const dir=x<0&&x<(g.x0+g.x1)/2?1:-1;K.box(steel,x-.05,2.9,33.3,x+.05,3.2,34.7,{c:0x2f3a3a});K.box(plain('backboard',{rough:.3}),x+dir*.1,2.75,33.1,x+dir*.13,3.8,34.9,{c:0xf4f4f0});K.cyl(plain('rim',{rough:.4,metal:.6}),x+dir*.55,3.05,34,.23,.02,{c:0xd8582a,seg:16,caps:false});
  K.box(plain('pad',{rough:.9}),dir>0?g.x0+EXT:g.x1-EXT-.08,.2,30,dir>0?g.x0+EXT+.08:g.x1-EXT,2.0,38,{c:0x2f6f73});}
 for(let i=0;i<5;i++)K.decal(g.x0+5+i*4,5.9,g.z0+EXT+.01,1.6,1.1,'+z',draw.plate(['STATE','2079','DISTRICT','2081','2084'][i],{bg:i%2?'#d9a441':'#2f6f73',fg:i%2?'#1d2424':'#f6efdd',size:.5}),{ppm:120});
 K.box(pl,(g.x0+g.x1)/2-1.6,4.2,g.z0+EXT,(g.x0+g.x1)/2+1.6,5.4,g.z0+EXT+.25,{c:0x1d2222});K.decal((g.x0+g.x1)/2,4.8,g.z0+EXT+.251,3,1.05,'+z',(gg,w,h)=>{gg.fillStyle='#0d1010';gg.fillRect(0,0,w,h);gg.fillStyle='#f04a2a';gg.font=`700 ${h*.35}px ${FONT}`;gg.textAlign='center';gg.fillText('HOME 00   VISITOR 00',w/2,h*.45);gg.fillStyle='#e8d48a';gg.font=`700 ${h*.22}px ${FONT}`;gg.fillText('PERIOD 1 · 12:00',w/2,h*.8);},{glow:true,ppm:160});
 for(let x=g.x0+2;x<g.x1;x+=3){K.box(steel,x-.06,gh-.85,g.z0,x+.06,gh-.79,g.z1,{c:0x5a5f5c});K.box(steel,x-.06,gh-.32,g.z0,x+.06,gh-.26,g.z1,{c:0x5a5f5c});for(let z=g.z0+.5;z<g.z1;z+=1)K.obox(steel,x,gh-.55,z,.03,.6,.03,{roll:(Math.round(z)%2?.6:-.6),c:0x5a5f5c});}
 const hb=plain('troffer',{rough:.4,emissive:0xfff3e2,emissiveIntensity:1.15});
 for(let x=g.x0+4.5;x<g.x1-2;x+=5.5)for(let z=g.z0+4;z<g.z1-2;z+=6){K.cyl(steel,x,gh-1.25,z,.012,.95,{c:0x333,seg:4});K.cyl(metal,x,gh-1.55,z,.32,.3,{r2:.1,c:0x8a8e8a,seg:14});K.cyl(hb,x,gh-1.56,z,.28,.01,{c:0xffffff,seg:14});lights.push({x,y:gh-2,z});}
 exitSign(K,g.x1-EXT-.01,2.7,30,'-x');

 // ── trees and desert plants ──
 function tree(x,z,kind,seed){ctx.trees.push({x,z,kind,seed});solid(x-.2,z-.2,x+.2,z+.2,0,3);}
 function agave(x,z,y,seed){K.layer='ground';const n=11;for(let i=0;i<n;i++){const a=i/n*Math.PI*2+rnd(seed+i),l=.45+rnd(seed*3+i)*.35;K.obox(plain('agave',{rough:.7}),x+Math.cos(a)*l*.38,y+l*.3,z+Math.sin(a)*l*.38,.12,.02,l,{yaw:-a+Math.PI/2,pitch:-.75-rnd(i)*.3,c:[0x7f9a86,0x8aa592,0x748f7c][i%3]});}K.layer='ground';}
 function yucca(x,z,y,seed){K.layer='ground';K.cyl(wood,x,y,z,.06,.5+rnd(seed)*.4,{c:0x6b5a44,seg:6});const top=y+.5+rnd(seed)*.4;for(let i=0;i<14;i++){const a=i*2.4+seed,l=.5+rnd(seed+i)*.2;K.obox(plain('yucca',{rough:.7}),x+Math.cos(a)*l*.3,top+l*.3,z+Math.sin(a)*l*.3,.035,.01,l,{yaw:-a+Math.PI/2,pitch:-1.0+rnd(i)*.5,c:0x6d8550});}}
 function pear(x,z,y,seed){K.layer='ground';const pads=[[0,.25,0,0],[.18,.55,.05,.5],[-.15,.6,-.05,-.4],[.05,.85,.02,.2]];for(const [dx,dy,dz,r] of pads)K.obox(plain('pear',{rough:.6}),x+dx,y+dy,z+dz,.32,.38,.06,{yaw:seed+r,roll:r*.6,c:0x6f8a4a,jitter:.06});}
 function barrel(x,z,y,seed){K.layer='ground';K.cyl(plain('barrel',{rough:.6}),x,y,z,.22,.35+rnd(seed)*.2,{r2:.17,c:0x5f7a45,seg:14});K.cyl(plain('bloom',{rough:.6}),x,y+.35+rnd(seed)*.2,z,.12,.04,{c:0xd99a2a,seg:8});}
}

// Mesquite and palo verde built from branching limbs and a cloud of small leaf clusters: two instanced meshes for
// every tree on campus. Returns a Group.
export function buildCampusTrees(site,trees){
 const limbs=[],leaves=[],m=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),v=new THREE.Vector3(),s=new THREE.Vector3();
 const limb=(a,b,r,color)=>{const d=new THREE.Vector3().subVectors(b,a),l=d.length();q.setFromUnitVectors(up,d.normalize());m.compose(v.copy(a).add(b).multiplyScalar(.5),q,s.set(r,l,r));limbs.push({m:m.clone(),color});};
 const leaf=(p,sz,color)=>{q.setFromEuler(new THREE.Euler(rnd(p.x)*3,rnd(p.z)*3,0));m.compose(p,q,s.set(sz,sz*.55,sz));leaves.push({m:m.clone(),color});};
 for(const t of trees){
  const R=k=>rnd(t.seed*1.7+k),base=new THREE.Vector3(site.x+t.x,site.y,site.z+t.z),pv=t.kind==='paloverde';
  const bark=pv?0xa3aa69:0x9c8065,greens=pv?[0x9db06a,0xa9b872,0x8fa45f]:[0x63773f,0x6a7f48,0x57683a,0x788a4e];
  const trunks=pv?2:3,H=pv?2.2:2.6+R(1);
  const tips=[];
  for(let i=0;i<trunks;i++){
   const a=i/trunks*Math.PI*2+R(i),lean=.25+R(i+5)*.3,top=base.clone().add(new THREE.Vector3(Math.cos(a)*lean*H,H*(.85+R(i+7)*.3),Math.sin(a)*lean*H));
   limb(base,top,pv?.11:.16,bark);
   for(let k=0;k<3;k++){const b2=a+(R(i*5+k)-.5)*1.8,l=1.2+R(i*7+k)*1.4,tip=top.clone().add(new THREE.Vector3(Math.cos(b2)*l,.4+R(i+k*3)*.9,Math.sin(b2)*l));limb(top,tip,pv?.05:.07,bark);tips.push(tip);}
  }
  // twigs off each limb tip, and the foliage as many small clusters (mesquite: dense and dark; palo verde: sparse,
  // yellow-green, the green bark showing through)
  for(const tip of tips){
   for(let k=0;k<3;k++){const tw=tip.clone().add(new THREE.Vector3((R(k*11+tip.x)-.5)*1.6,.2+R(k*13+tip.z)*.6,(R(k*17+tip.y)-.5)*1.6));limb(tip,tw,pv?.025:.035,bark);}
   const n=pv?13:18;
   for(let k=0;k<n;k++){
    const p=tip.clone().add(new THREE.Vector3((R(k*3+tip.x)-.5)*2.8,(R(k*5+tip.z)-.25)*1.1,(R(k*7+tip.y)-.5)*2.8));
    leaf(p,(pv?.30:.39)+R(k)*.25,greens[k%greens.length]);
   }
  }
 }
 const g=new THREE.Group();g.name='Campus trees';
 const make=(geo,list,mat)=>{if(!list.length)return;const mesh=new THREE.InstancedMesh(geo,mat,list.length),c=new THREE.Color();list.forEach((o,i)=>{mesh.setMatrixAt(i,o.m);mesh.setColorAt(i,c.setHex(o.color));});mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();g.add(mesh);};
 make(new THREE.CylinderGeometry(.63,1,1,8),limbs,worldMaterials.bark??plain('campus-trunks',{rough:.95}));
 make(new THREE.IcosahedronGeometry(1,1),leaves,worldMaterials.canopy??plain('campus-leaves',{rough:.88}));
 return g;
}
