import * as THREE from 'three';
import { OUTER_WALK_X, SCHOOL_FRONT, TOWN_CROSSWALKS, TOWN_GROUPS } from './pedestrian-paths.js';
import { M as WM } from '../../world/tex.js';
import { M as flat } from '../mesh.js';
import { canopyGeometry, sprigGeometry } from '../../world/foliage.js';
import { boxSurface } from '../../surfaces.js';
// Street dressing for the prologue towns (same grid in Westhaven and Drywell, site-local metres): kerbed pavements
// along every street, street and yard trees, shrubs, streetlights, shop-front parking and house driveways.
// Boxes go through world.prop (batched with the buildings); trees are instanced, three draw calls a town.
// High streets run north–south at x = −70, 0, 70 (z −90..90); cross streets east–west at z = ±55 (x −100..100); all 9 m wide.
export const HIGH=[-70,0,70],CROSS=[-55,55],HALF=4.5;
export const SHOPS=[-92,-42,42,92];                       // the row at z −28, fronts facing the cross street
export const HOUSES=[[42,30],[92,30],[-92,78],[-42,78]];
// Where each house's driveway car stands, and the shop-front bays (all facing their building)
export const DRIVEWAYS=HOUSES.map(([x,z])=>({x:x+10.5,z:z-1,yaw:Math.PI}));
export const BAYS=[[-95,'sedan'],[-89,'pickup'],[-45,'sedan'],[-39,'sedan'],[45,'pickup'],[92,'sedan']].map(([x,type])=>({x,z:-45,yaw:0,type}));
export const BUILDINGS=[...SHOPS.map(x=>[x,-28,16,14]),[-92,30,16,14],[-42,30,16,14],...HOUSES.map(([x,z])=>[x,z,16,14]),[42,78,16,14],[92,78,16,14],[0,0,27,23]];
const CONCRETE=0xbdb4a2,KERB=0x8f897c,PAD=0xa9a294,BAY=0x45494a,PAINT=0xe8e2d2;
const rnd=s=>{const x=Math.sin(s*91.7+13.3)*43758.5453;return x-Math.floor(x);};
// Everything hard underfoot (site-local rectangles [x0,x1,z0,z1]): street pavements and kerbs, the downtown walks,
// shop-front parking and house driveways. Trees and lawns keep off these.
const PAVED=[
 ...HIGH.map(x=>[x-HALF-2.5,x+HALF+2.5,-92,92]),...CROSS.map(z=>[-102,102,z-HALF-2.5,z+HALF+2.5]),
 ...[...TOWN_GROUPS,...SCHOOL_FRONT].map(([x,z])=>[x-1.9,x+1.9,z-1.6,z+1.6]),
 ...[-OUTER_WALK_X,OUTER_WALK_X].map(x=>[x-1.2,x+1.2,16.8,51.05]),
 ...TOWN_CROSSWALKS.flatMap(z=>[[-103,-75],[-65,-5],[5,65],[75,103]].map(([a,b])=>[a,b,z-2,z+2])),
 ...SHOPS.map(x=>[x-6.5,x+6.5,-48,-42.2]),...HOUSES.map(([x,z])=>[x+8.8,x+12.2,z-10,z+4]),
];
export const paved=(x,z,r)=>PAVED.some(([a,b,c,d])=>x>a-r&&x<b+r&&z>c-r&&z<d+r);

// Westhaven since the school rebuild (school/layout.js): the high school takes the whole central block (x ±65.5,
// z ±50.5) and the centre street stops at its front gate. The diner, the workshop and the town hall moved across the
// front cross street (turned to face it: `flip`), and Cal's house is the Reeds' at No. 13 on the north row.
// Drywell keeps the original grid. TOWN_PLANS[i] is indexed like the campaign's towns (0 Westhaven, 1 Drywell).
export const CAMPUS_BLOCK=[0,0,131,101];
function townPlan(campus){
 if(!campus)return {campus:false,shops:SHOPS.map(x=>[x,-28,false]),houses:HOUSES,driveways:DRIVEWAYS,bays:BAYS,buildings:BUILDINGS,groups:[...TOWN_GROUPS],paved};
 const shops=[[-92,-28,false],[-42,-78,true],[42,-78,true],[92,-28,false]];
 const houses=[[-42,78],[92,30],[-92,78]];
 const bays=[[-95,-45,0,'sedan'],[-89,-45,0,'pickup'],[-45,-65.5,Math.PI,'sedan'],[-39,-65.5,Math.PI,'sedan'],[45,-65.5,Math.PI,'pickup'],[92,-45,0,'sedan']].map(([x,z,yaw,type])=>({x,z,yaw,type}));
 const buildings=[[-92,-28,16,14],[-42,-78,16,14],[42,-78,16,14],[92,-28,16,14],[-92,-78,16,14],[-92,30,16,14],...houses.map(([x,z])=>[x,z,16,14]),[42,78,16,14],[92,78,16,14]];
 const groups=[[-92,-39.6,3],[-42,-64.2,4],[42,-64.2,2],[92,-39.6,3],[-92,20,2],[44,63.9,2]];
 const P=[
  ...HIGH.map(x=>x===0?null:[x-HALF-2.5,x+HALF+2.5,-92,92]).filter(Boolean),[-HALF-2.5,HALF+2.5,-92,-50.5],[-HALF-2.5,HALF+2.5,50.5,92],
  ...CROSS.map(z=>[-102,102,z-HALF-2.5,z+HALF+2.5]),...groups.map(([x,z])=>[x-1.9,x+1.9,z-1.6,z+1.6]),
  ...[-OUTER_WALK_X,OUTER_WALK_X].map(x=>[x-1.2,x+1.2,16.8,51.05]),
  ...TOWN_CROSSWALKS.flatMap(z=>[[-103,-75],[-65,-5],[5,65],[75,103]].filter(([a,b])=>!(Math.abs(z)<52&&Math.abs(a)<70)).map(([a,b])=>[a,b,z-2,z+2])),
  ...shops.map(([x,z,f])=>f?[x-6.5,x+6.5,z+9.5,z+15.5]:[x-6.5,x+6.5,z-20,z-14.2]),...houses.map(([x,z])=>[x+8.8,x+12.2,z-10,z+4]),
 ];
 return {campus:true,shops,houses,driveways:houses.map(([x,z])=>({x:x+10.5,z:z-1,yaw:Math.PI})),bays,buildings,groups,paved:(x,z,r)=>P.some(([a,b,c,d])=>x>a-r&&x<b+r&&z>c-r&&z<d+r)};
}
export const TOWN_PLANS=[townPlan(true),townPlan(false)];

// avoid: absolute points the opening camera passes through low down; nothing tall is placed near them
// extra: more site-local footprints [x, z, w, d] (Westhaven's school wings) that trees and lawns keep off
export function dressTown(world,s,{avoid=[],extra=[],campus=false}={}){
 const TP=townPlan(campus),SHOPS_=TP.shops,HOUSES_=TP.houses,BAYS_=TP.bays,BUILDINGS_=TP.buildings,paved_=TP.paved;
 if(campus)extra=[...extra,CAMPUS_BLOCK];
 const inCampus=(x,z,m=0)=>campus&&Math.abs(x)<65.5+m&&Math.abs(z)<50.5+m;
 const near=(x,z,r)=>avoid.some(p=>Math.abs(p.x-s.x-x)<r&&Math.abs(p.z-s.z-z)<r&&Math.hypot(p.x-s.x-x,p.z-s.z-z)<r);
 const prop=(x,z,w,h,d,c,solid=false,y=0,finish)=>{const m=world.prop(s,x,z,w,h,d,c,solid);if(y)m.position.y+=y;if(finish)m.material=boxSurface(finish,c);return m;};
 // ── pavements: 2.5 m either side of each street, with a kerb on the road edge, broken where another street crosses
 const run=(alongZ,line,from,to,gaps)=>{
  const paving=WM.sidewalk??flat('lh2concrete',CONCRETE);
  let segs=[[from,to]];
  for(const [a,b] of gaps)segs=segs.flatMap(([u,v])=>b<=u||a>=v?[[u,v]]:[[u,a],[b,v]].filter(([p,q])=>q-p>.5));
  for(const side of [-1,1])for(const [a,b] of segs){
   const mid=(a+b)/2,len=b-a,off=line+side*(HALF+1.25),kerb=line+side*(HALF+.11);
   if(alongZ){prop(off,mid,2.5,.13,len,CONCRETE).material=paving;prop(kerb,mid,.22,.17,len,KERB,false,0,'concrete');}
   else{prop(mid,off,len,.13,2.5,CONCRETE).material=paving;prop(mid,kerb,len,.17,.22,KERB,false,0,'concrete');}
  }
 };
 const across=w=>CROSS.map(z=>[z-HALF,z+HALF]),through=HIGH.map(x=>[x-HALF,x+HALF]);
 for(const x of HIGH)run(true,x,-90,90,[...across(),...(x===0?campus?[[-59.5,59.5]]:[[-26,14]]:[])]);   // the centre street stops at the school
 for(const z of CROSS)run(false,z,-100,100,through);

 // ── shop-front parking (between the shop walkway and the cross-street pavement) and house driveways
 for(const [x,z0,flip] of SHOPS_){
  const z=flip?z0+12.5:z0-17;
  prop(x,z,13,.07,6,BAY).material=WM.townRoad??flat('lh2parking',BAY);
  for(const k of [-4.5,-1.5,1.5,4.5])prop(x+k,z,.1,.02,5,PAINT,false,.07);
  prop(x,flip?z-2.6:z+2.6,13,.12,.2,KERB);                               // wheel stop line
 }
 for(const [x,z] of HOUSES_){
  const z0=z-10,z1=z+4;prop(x+10.5,(z0+z1)/2,3.4,.08,z1-z0,PAD,false,0,'concrete');
  prop(x+10.5,z0+.1,3.4,.02,.12,KERB,false,.08);
  prop(x+8.5,(z0+z1)/2,.12,.5,z1-z0,0xa38a66);                // a low fence along the drive
  // a white picket fence round the front yard, with a gate gap for the front path (the yard dogs live behind it)
  const fz=z-9.6,PICKET=0xe9e3d3;
  for(const [a,b] of [[x-8,x-.8],[x+.8,x+8.4]]){
   prop((a+b)/2,fz,b-a,.07,.07,PICKET,false,.32,'wood');prop((a+b)/2,fz,b-a,.07,.07,PICKET,false,.72,'wood');
   for(let px=a+.1;px<b;px+=.32)prop(px,fz,.08,.95,.04,PICKET,false,0,'wood');
   world.solid(s.x+(a+b)/2,s.z+fz,b-a,.12,s.y,s.y+.95);
  }
  prop(x-8,z-8.3,.07,.07,2.6,PICKET,false,.32);prop(x-8,z-8.3,.07,.07,2.6,PICKET,false,.72);
  for(let pz=fz+.3;pz<z-7;pz+=.32)prop(x-8,pz,.04,.95,.08,PICKET);
  world.solid(s.x+x-8,s.z+z-8.3,.12,2.6,s.y,s.y+.95);
 }

 // ── streetlights: pole, arm over the road, lamp
 // every 21 m, alternating sides; world.lamps collects the lamp heads (absolute) for the glow and the dawn switch-off
 const lamps=[];
 const light=(x,z,dx,dz)=>{
  if(near(x,z,2.4)||near(x+dx*1.45,z+dz*1.45,2))return;
  prop(x,z,.16,5.6,.16,0x6e7872,true,0,'metal');
  prop(x,z,.29,.22,.29,0x9f9b8c,false,0,'concrete');
  prop(x,z,.23,.09,.23,0x6e7872,false,.22,'metal');
  prop(x+dx*.75,z+dz*.75,dx?1.5:.12,.1,dz?1.5:.12,0x6e7872,false,5.5,'metal');
  const head=prop(x+dx*1.45,z+dz*1.45,dx?.55:.3,.14,dz?.55:.3,0xe9dfc0,false,5.38);if(world.lampMat)head.material=world.lampMat;
  lamps.push({x,z});world.lamps?.push({x:s.x+x+dx*1.45,y:s.y+5.33,z:s.z+z+dz*1.45});
 };
 HIGH.forEach((x,h)=>{let k=h;for(let z=-84;z<=84;z+=21){
  if(CROSS.some(c=>Math.abs(z-c)<7)||(x===0&&z>-30&&z<16)||(x===0&&campus&&Math.abs(z)<60))continue;
  const side=k++%2?1:-1;light(x+side*6.9,z,-side,0);
 }});
 CROSS.forEach((z,c)=>{let k=c;for(let x=-94;x<=94;x+=21){
  if(HIGH.some(h=>Math.abs(x-h)<7))continue;
  const side=k++%2?1:-1;light(x,z+side*6.9,0,-side);
 }});

 // ── a few small things on the pavements: bins, hydrants, post boxes
 for(const [x,z] of [[-64.4,-30],[75.6,-26],[-64.4,40],[64.4,8],[-20,-48.6],[24,61.9]]){prop(x,z,.55,.95,.55,0x3d5148,true,0,'metal');prop(x,z,.6,.06,.6,0x2f3d37,false,.95,'metal');}
 for(const [x,z] of [[-75.6,-62],[64.4,62],[-12,-61.8],[30,48.4]]){prop(x,z,.26,.62,.26,0xa83a2c,true,0,'metal');prop(x,z,.36,.1,.14,0xa83a2c,false,.38,'metal');}
 for(const [x,z] of [[-64.4,-46],[75.6,48]]){prop(x,z,.5,1.1,.42,0x2f5a7a,true,0,'metal');prop(x,z,.52,.2,.44,0x2f5a7a,false,1.1,'metal');}

 // ── trees
 const T=[];
 const clearOf=(x,z,r)=>![...BUILDINGS_,...extra].some(([bx,bz,w,d])=>Math.abs(x-bx)<w/2+r&&Math.abs(z-bz)<d/2+r)
  &&!HIGH.some(l=>Math.abs(x-l)<HALF+.6&&Math.abs(z)<92)&&!CROSS.some(l=>Math.abs(z-l)<HALF+.6&&Math.abs(x)<102)
  &&!lamps.some(l=>Math.hypot(x-l.x,z-l.z)<2.2)&&!BAYS_.some(b=>Math.abs(x-b.x)<4&&Math.abs(z-b.z)<4.5)&&!HOUSES_.some(([hx,hz])=>Math.abs(x-hx-10.5)<2.6&&z>hz-11&&z<hz+5)&&!inCampus(x,z,1);
 const plant=(x,z,kind,seed)=>{if(clearOf(x,z,kind==='shrub'?.4:1.2)&&!paved_(x,z,kind==='shrub'?.5:.4)&&(kind==='shrub'||!near(x,z,kind==='cypress'?3:4.2)))T.push({x,z,kind,seed});};
 const crossings=TOWN_CROSSWALKS;   // (the walks themselves are in PAVED)
 for(const l of [-70,70])for(const side of [-1,1])for(let z=-84;z<=86;z+=15){
  if(CROSS.some(c=>Math.abs(z-c)<10)||crossings.some(c=>Math.abs(z-c)<4))continue;
  if(l===70&&side<0&&z<-8&&z>-50)continue;                  // keep the opening's crane over the school clear
  plant(l+side*8.6,z,'street',l*7+z+side);
 }
 for(const l of CROSS)for(const side of [-1,1])for(let x=-94;x<=94;x+=15){
  if(HIGH.some(h=>Math.abs(x-h)<10))continue;
  plant(x,l+side*8.6,'street',l*3+x+side);
 }
 for(const [x,z] of [[-105,-44],[105,-44],[-105,44],[105,44]])plant(x,z,'shade',x+z);
 BUILDINGS_.forEach(([bx,bz,w,d],i)=>{
  if(!campus&&i===BUILDINGS_.length-1)return;
  plant(bx-w/2-3,bz+d/2+2.5,i%3?'shade':'cypress',i*5);plant(bx+w/2+3,bz+d/2+3,i%2?'cypress':'shade',i*5+1);
  for(const k of [-5.5,-3.2,3.2,5.5])plant(bx+k,bz-d/2-.8,'shrub',i*11+k);
 });
 if(!campus)for(const [x,z,k] of [[-21,-17,'shade'],[21,-17,'shade'],[-21,6,'cypress'],[21,6,'cypress'],[-17,17,'shade'],[17,17,'shade'],[-30,-6,'shade'],[30,-4,'shade']])plant(x,z,k,x*z);
 for(const t of T)if(t.kind!=='shrub')world.solid(s.x+t.x,s.z+t.z,.42,.42,s.y,s.y+3);
 world.group.add(buildTrees(s,T));
 for(const o of buildLawns(world,s,extra,BUILDINGS_,paved_))world.group.add(o);
 return T;
}

// ── lawns: the house and civic lots behind the walks and the school grounds, mown grass with tufts in it
// Site-local rectangles [x0,x1,z0,z1] less the building footprints (grass never shows through a floor).
const LOT_X=[[-109,-77.5],[-62.5,-7.5],[7.5,62.5],[77.5,109]];
export const LAWNS=[...LOT_X.map(([a,b])=>[a,b,20.4,47.6]),...LOT_X.map(([a,b])=>[a,b,68.4,91]),[-33,33,-19.5,13.8]];
function minus(r,[a,b,c,d]){
 const [x0,x1,z0,z1]=r;if(a>=x1||b<=x0||c>=z1||d<=z0)return [r];
 return [[x0,x1,z0,c],[x0,x1,d,z1],[x0,a,Math.max(z0,c),Math.min(z1,d)],[b,x1,Math.max(z0,c),Math.min(z1,d)]].filter(([p,q,u,v])=>q-p>.3&&v-u>.3);
}
export function lawnRects(extra=[],buildings=BUILDINGS){
 let rects=LAWNS;
 for(const [bx,bz,w,d] of [...buildings,...extra])rects=rects.flatMap(r=>minus(r,[bx-w/2-.2,bx+w/2+.2,bz-d/2-.2,bz+d/2+.2]));
 return rects;
}
const GRASS=[0x5f7a3a,0x6a8440,0x58733a,0x738a47];
function buildLawns(world,s,extra,buildings=BUILDINGS,isPaved=paved){
 const P=[],C=[],U=[],I=[],c=new THREE.Color(),y=s.y+.03;
 const tufts=[];
 for(const [x0,x1,z0,z1] of lawnRects(extra,buildings)){
  const nx=Math.max(1,Math.round((x1-x0)/3)),nz=Math.max(1,Math.round((z1-z0)/3)),base=P.length/3;
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
   const x=x0+(x1-x0)*i/nx,z=z0+(z1-z0)*j/nz,v=rnd(Math.round(s.x+x)*7.1+Math.round(s.z+z)*3.3);
   c.setHex(GRASS[Math.floor(v*GRASS.length)]).multiplyScalar(.9+.2*rnd(x*1.3+z*.7));
   P.push(s.x+x,y,s.z+z);C.push(c.r,c.g,c.b);U.push(x*.5,z*.5);
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=base+j*(nx+1)+i,b=a+1,d=a+nx+1,e=d+1;I.push(a,d,b,b,d,e);}
  // tufts, roughly one a square metre, kept off fences, paths and footings by the paved list and a small inset
  for(let k=0,n=Math.floor((x1-x0)*(z1-z0)*.8);k<n;k++){
   const tx=x0+.4+(x1-x0-.8)*rnd(k*1.7+x0*3.1+z0),tz=z0+.4+(z1-z0-.8)*rnd(k*2.3+z1*1.7+x1);
   if(!isPaved(tx,tz,.3))tufts.push([s.x+tx,s.z+tz,rnd(k+tx)]);
  }
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));
 geo.setIndex(I);geo.computeVertexNormals();
 const mat=new THREE.MeshStandardMaterial({map:WM.terrain?.map||null,vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 mat.userData.shared=true;world.ownedMaterials.push(mat);   // the map is the world's: only the material is ours
 const lawn=new THREE.Mesh(geo,mat);lawn.receiveShadow=true;lawn.name='Lawn';const out=[lawn];
 if(tufts.length&&WM.grass){
  // two crossed cards with the world's grass texture
  const card=new THREE.PlaneGeometry(.7,.42).translate(0,.2,0),other=card.clone().rotateY(Math.PI/2),tg=new THREE.BufferGeometry();
  const pa=[...card.attributes.position.array,...other.attributes.position.array],ua=[...card.attributes.uv.array,...other.attributes.uv.array];
  const ia=[...card.index.array,...[...other.index.array].map(i=>i+4)];
  tg.setAttribute('position',new THREE.Float32BufferAttribute(pa,3));tg.setAttribute('uv',new THREE.Float32BufferAttribute(ua,2));
  tg.setAttribute('normal',new THREE.Float32BufferAttribute(new Array(8).fill([0,1,0]).flat(),3));tg.setIndex(ia);
  card.dispose();other.dispose();
  const tm=new THREE.MeshStandardMaterial({map:WM.grass.map,alphaTest:.4,side:THREE.DoubleSide,roughness:1,color:0x7f9a4c});tm.userData.shared=true;world.ownedMaterials.push(tm);
  const mesh=new THREE.InstancedMesh(tg,tm,tufts.length),m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),k=new THREE.Vector3();
  tufts.forEach(([x,z,r],i)=>{e.set(0,r*6.28,0);q.setFromEuler(e);const sc=.7+r*.7;mesh.setMatrixAt(i,m.compose(v.set(x,s.y,z),q,k.set(sc,sc*(.8+r*.5),sc)));});
  mesh.computeBoundingSphere();mesh.name='Lawn tufts';mesh.userData.cullRange=260;out.push(mesh);
 }
 return out;
}

const unitTrunk=new THREE.CylinderGeometry(.54,1,1,9).translate(0,.5,0);
const trunkUv=unitTrunk.attributes.uv;
for(let i=0;i<trunkUv.count;i++)trunkUv.setY(i,trunkUv.getY(i)*2.5);
const unitBlob=new THREE.IcosahedronGeometry(1,1),unitCone=new THREE.ConeGeometry(1,1,9).translate(0,.5,0);
const canopy=canopyGeometry(),sprigs=sprigGeometry();
const GREENS=[0x677a35,0x758845,0x596d3d,0x7c8841,0x66764c,0x798248];
export function buildTrees(s,T){
 const trunks=[],blobs=[],cones=[];
 const m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),k=new THREE.Vector3();
 const put=(list,x,y,z,sx,sy,sz,yaw=0,tilt=0,color)=>{e.set(tilt,yaw,0);q.setFromEuler(e);m.compose(v.set(x,y,z),q,k.set(sx,sy,sz));list.push({m:m.clone(),color});};
 for(const t of T){
  const r=i=>rnd(t.seed*1.31+i),x=s.x+t.x,z=s.z+t.z,y=t.y??s.y,green=i=>GREENS[Math.floor(r(i)*GREENS.length)];
  if(t.kind==='shrub'){put(blobs,x,y+.42,z,.75+r(1)*.3,.5+r(2)*.2,.7+r(3)*.3,r(4)*6,0,green(5));continue;}
  if(t.kind==='cypress'){
   const h=6+r(1)*2.5;put(trunks,x,y,z,.16,1.2,.16,0,0,0x5b4532);
   put(cones,x,y+.8,z,1.15+r(2)*.25,h*.62,1.15+r(2)*.25,r(3)*6,0,green(4));
   put(cones,x,y+h*.38,z,.85,h*.55,.85,r(5)*6,0,green(6));
   continue;
  }
  const big=t.kind==='shade',h=(big?3.1:2.5)+r(1)*1.1,R=(big?2.2:1.65)+r(2)*.6,lean=(r(3)-.5)*.12;
  put(trunks,x,y,z,big?.28:.21,h+.55,big?.28:.21,r(4)*6,lean,0xb39b80);
  // The trunk forks below the canopy and the finer branches continue into separate leaf clusters.
  for(const a of [0,2.05,4.25]){
   put(trunks,x,y+h*.66,z,.115,R*.92,.115,r(5)*6+a,.56,0xa98e71);
   put(trunks,x,y+h*.89,z,.067,R*.78,.067,r(5)*6+a+.32,.9,0x9b8469);
  }
  const n=big?6:5;
  for(let i=0;i<n;i++){
   const a=i/n*Math.PI*2+r(10+i),d=i===0?0:R*.55,yy=y+h+R*.45+(i===0?R*.35:(r(20+i)-.3)*R*.5);
   const sc=R*(i===0?.85:.62+r(30+i)*.2);
   put(blobs,x+Math.sin(a)*d,yy,z+Math.cos(a)*d,sc,sc*(.68+r(38+i)*.26),sc,r(40+i)*6,(r(i+6)-.5)*.42,green(50+i));
  }
 }
 const g=new THREE.Group();g.name='Town trees';
 const make=(geo,list,mat,shadow=true)=>{
  if(!list.length)return null;const mesh=new THREE.InstancedMesh(geo,mat,list.length),c=new THREE.Color();
  list.forEach((o,i)=>{mesh.setMatrixAt(i,o.m);mesh.setColorAt(i,c.setHex(o.color));});
  mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.computeBoundingSphere();g.add(mesh);return mesh;
 };
 const leaves=WM.canopy??flat('lh2canopy',0xffffff);
 make(unitTrunk,trunks,WM.bark??flat('lh2trunk',0x8b7766));
 const near=make(canopy,blobs,leaves),far=make(unitBlob,blobs,leaves);
 const details=WM.leafSprig?make(sprigs,blobs,WM.leafSprig,false):null;
 if(near)g.userData.foliage={near,far,details};
 make(unitCone,cones,leaves);
 return g;
}

// Warm halos round the lit lamp heads, one draw call for a town's worth. Each lamp has its own photocell: they go
// out one by one as it gets light (and come back on at dusk). hour() is the time of day in hours.
export function lampGlow(lamps,hour){
 const P=[],C=[],K=[],I=[];let k=0;
 lamps.forEach((l,i)=>{const off=rnd(i*3.7+1);for(const [cx,cy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){P.push(l.x,l.y,l.z);C.push(cx,cy);K.push(off);}I.push(k,k+1,k+2,k,k+2,k+3);k+=4;});
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('corner',new THREE.Float32BufferAttribute(C,2));geo.setAttribute('cell',new THREE.Float32BufferAttribute(K,1));geo.setIndex(I);
 const mat=new THREE.ShaderMaterial({uniforms:{uHour:{value:12}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec2 corner;attribute float cell;uniform float uHour;varying vec2 vC;varying float vOn;
   void main(){
    float off=6.25+cell*.5,on=19.1+cell*.4;
    vOn=(1.-smoothstep(off-.06,off+.06,uHour))+smoothstep(on-.06,on+.06,uHour);
    vec4 mv=modelViewMatrix*vec4(position,1.);mv.xy+=corner*1.6;vC=corner;gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`varying vec2 vC;varying float vOn;void main(){float d=length(vC);float a=pow(max(0.,1.-d),2.2)*vOn;if(a<.003)discard;gl_FragColor=vec4(vec3(1.,.78,.5)*a*.9,a);}`});
 const mesh=new THREE.Mesh(geo,mat);mesh.frustumCulled=false;mesh.name='Lamp glow';
 return {mesh,update(){const h=hour();mat.uniforms.uHour.value=h;
  // the lamp heads themselves: lit while most of the cells are still on
  const lit=Math.max(1-smoothstep(6.25,6.75,h),smoothstep(19.1,19.5,h));
  if(lampMatRef.m){lampMatRef.m.emissiveIntensity=2.2*lit;}
 }};
}
const smoothstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const lampMatRef={m:null};
