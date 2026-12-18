import * as THREE from 'three';
import { surface, plain, glass } from './pbr.js';
import { RECEPTION, MAIN, CORR, FOYER, VEST, CANOPY, CANTEEN, KITCHEN, GYM, WALKWAY, ROOMS, DOORS, OPENINGS, WINDOWS, H, EXT, INT } from './layout.js';
// The school's construction: exterior walls (brick base course, painted slump block, a steel fascia and coping on the
// parapet), interior partitions (two-tone painted block, rubber cove base, corner guards), every opening cut through
// wall and collision with reveals, steel door frames, aluminium storefront and classroom windows with sills and
// half-drawn blinds, floors, suspended ceilings with recessed light panels and diffusers, the foyer's clerestory, the
// canteen hall, the gym, and the roofs with their units, solar array, scuppers and downpipes.
export const C={
 tan:0xd2b38a,tanDark:0xbd9c74,fascia:0x4f4034,coping:0x8d8f88,brick:0xf2e6dc,
 cream:0xe9e3d1,band:0x5f8c87,stripe:0xc99a3c,base:0x2e3433,frame:0x3a4a4b,alu:0xa9aca6,sill:0xcfc6b0,
 ceiling:0xf4f1ea,tee:0xf2f0ea,roof:0xc9c7c0,blind:0xe6e0cf,teal:0x2f6f73,gold:0xd9a441,
};
const FL=0,FT=.014;                          // finished floor (its surface sits 14 mm proud of the site's dirt layer)
export function buildShell(ctx){
 const {K,solid,lights,doorSpecs}=ctx,ch=H.canteen;
 const brick=surface('brick',{normal:1.1}),block=surface('block',{normal:.8}),blockOut=surface('block',{normal:1.2,rough:1}),
  stuccoM=surface('stucco'),metal=surface('metal',{metal:.35,rough:.8}),roofM=surface('concrete',{rough:1,normal:.4}),ceil=surface('ceiling',{normal:.6}),
  rubber=plain('rubber',{rough:.85}),paint=plain('paint-satin',{rough:.45}),alu=plain('aluminium',{rough:.35,metal:.7}),
  troffer=plain('troffer',{rough:.4,emissive:0xfff3e2,emissiveIntensity:1.15}),gl=glass(),
  corrugated=surface('roofmetal',{metal:.5,rough:.7});

 // ── walls ────────────────────────────────────────────────────────────────────────────────────────────────────
 // A straight wall along 'x' (at z = line) or 'z' (at x = line), from a to b, centred on the line unless `offset`.
 // sides: [minus side, plus side] finishes: {kind:'ext'|'int'|'plain', …}. holes: [{at, w, bottom, top}].
 const holesFor=(wall,line,a,b)=>{
  const out=[];
  for(const d of doorSpecs)if(d.wall===wall&&Math.abs((wall==='x'?d.z:d.x)-line)<.01){const u=wall==='x'?d.x:d.z;if(u>a&&u<b)out.push({at:u,w:d.w+.1,bottom:0,top:d.style==='storefront'?2.4:2.18,door:d});}
  for(const o of OPENINGS)if(o.wall===wall&&Math.abs((wall==='x'?o.z:o.x)-line)<.01){const u=wall==='x'?o.x:o.z;if(u>a&&u<b)out.push({at:u,w:o.w,bottom:0,top:2.4,open:true});}
  for(const w of WINDOWS)if(w.wall===wall&&Math.abs((wall==='x'?w.z:w.x)-line)<.01){const u=wall==='x'?w.x:w.z;if(u>a&&u<b)out.push({at:u,w:w.w,bottom:w.sill,top:w.head,win:w});}
  return out.sort((p,q)=>p.at-q.at);
 };
 // one face of a wall slab, in horizontal bands of finish
 const face=(axis,plane,u0,u1,y0,y1,n,bands,o={})=>{
  if(u1-u0<.005||y1-y0<.005)return;
  let y=y0;
  for(const band of bands){
   const top=Math.min(y1,band.to);if(top<=y){continue;}
   const lo=y,hi=top;
   const P=(u,yy)=>axis==='x'?new THREE.Vector3(u,yy,plane):new THREE.Vector3(plane,yy,u);
   const nv=axis==='x'?new THREE.Vector3(0,0,n):new THREE.Vector3(n,0,0);
   // the scuffed foot: a vertex row at 0.55 m so the grime fades over half a metre
   const cuts=band.grime&&lo<.55&&hi>.6?[lo,.55,hi]:[lo,hi];
   for(let i=0;i<cuts.length-1;i++)K.poly(band.m,[P(u0,cuts[i]),P(u1,cuts[i]),P(u1,cuts[i+1]),P(u0,cuts[i+1])],{n:nv,c:band.c,grime:band.grime,uvo:band.uvo});
   y=top;if(y>=y1)break;
  }
 };
 const EXT_BANDS=[{to:.92,m:brick,c:C.brick,grime:.25},{to:3.86,m:blockOut,c:C.tan,grime:0},{to:99,m:metal,c:C.fascia}];
 const INT_BANDS=[{to:.1,m:rubber,c:C.base},{to:1.12,m:block,c:C.band,grime:.12},{to:1.2,m:paint,c:C.stripe},{to:99,m:block,c:C.cream}];
 const PLAIN_BANDS=[{to:.1,m:rubber,c:C.base},{to:99,m:block,c:C.cream,grime:.1}];
 const bandsFor=k=>k==='ext'?EXT_BANDS:k==='int'?INT_BANDS:k==='plain'?PLAIN_BANDS:k;
 const wall=(axis,line,a,b,{t=INT,y0=FL,y1=H.ceil+.05,sides=['int','int'],layer='wall',holes=null,top=false,reveal='int'}={})=>{
  const hs=(holes||holesFor(axis,line,a,b)).slice().sort((p,q)=>p.at-q.at),zA=line-t/2,zB=line+t/2,keep=K.layer;K.layer=layer;
  // the slabs between holes and above/below them
  const slabs=[];let cur=a;
  for(const h of hs){const h0=h.at-h.w/2,h1=h.at+h.w/2;slabs.push([cur,h0,y0,y1]);if(h.bottom>y0)slabs.push([h0,h1,y0,h.bottom]);if(h.top<y1)slabs.push([h0,h1,h.top,y1]);cur=h1;}
  slabs.push([cur,b,y0,y1]);
  const [A,B]=sides.map(bandsFor);
  for(const [u0,u1,lo,hi] of slabs){
   if(u1-u0<.005||hi-lo<.005)continue;
   face(axis,zA,u0,u1,lo,hi,-1,A);face(axis,zB,u0,u1,lo,hi,1,B);
   if(axis==='x')solid(u0,zA,u1,zB,lo,hi);else solid(zA,u0,zB,u1,lo,hi);
  }
  // reveals inside each opening and the wall ends: painted (int) or block (ext)
  const rm=reveal==='ext'?blockOut:paint,rc=reveal==='ext'?C.tan:C.cream;
  const cap=(u,lo,hi,n)=>{const P=(z,yy)=>axis==='x'?new THREE.Vector3(u,yy,z):new THREE.Vector3(z,yy,u);
   K.poly(rm,[P(zA,lo),P(zB,lo),P(zB,hi),P(zA,hi)],{n:axis==='x'?new THREE.Vector3(n,0,0):new THREE.Vector3(0,0,n),c:rc});};
  const flat=(u0,u1,yy,n)=>{const P=(u,z)=>axis==='x'?new THREE.Vector3(u,yy,z):new THREE.Vector3(z,yy,u);K.poly(rm,[P(u0,zA),P(u1,zA),P(u1,zB),P(u0,zB)],{n:new THREE.Vector3(0,n,0),c:rc});};
  for(const h of hs){const h0=h.at-h.w/2,h1=h.at+h.w/2;cap(h0,h.bottom,h.top,1);cap(h1,h.bottom,h.top,-1);if(h.top<y1)flat(h0,h1,h.top,-1);if(h.bottom>y0)flat(h0,h1,h.bottom,1);}
  if(top)flat(a,b,y1,1);
  K.layer=keep;return hs;
 };

 // ── the main block's exterior walls (outer face on the footprint line), parapet to 4.45 ──
 const ext=(axis,outer,a,b,dir,o={})=>{const line=outer+dir*EXT/2;
  const hs=holesFor(axis,outer,a,b);
  wall(axis,line,a,b,{t:EXT,y1:o.y1??H.parapet,sides:dir>0?['ext',o.inside||'plain']:[o.inside||'plain','ext'],layer:'ext',holes:hs,reveal:'ext'});
  // the parapet's metal coping
  const cp=[[-EXT/2-.06,-.04],[EXT/2+.06,-.04],[EXT/2+.06,0],[0,.05],[-EXT/2-.06,0]];
  const y=(o.y1??H.parapet);
  K.sweep(metal,cp,axis==='x'?[[a,y,line],[b,y,line]]:[[line,y,a],[line,y,b]],{c:C.coping});
  return hs;
 };
 // south (courtyard) wall in three pieces round the foyer, north wall round the canteen and foyer, the ends
 ext('x',MAIN.z0,MAIN.x0,FOYER.x0,1);ext('x',MAIN.z0,FOYER.x1,MAIN.x1,1);
 ext('x',MAIN.z1,MAIN.x0,FOYER.x0,-1);ext('x',MAIN.z1,CANTEEN.x1,MAIN.x1,-1);
 ext('z',MAIN.x0,MAIN.z0,MAIN.z1,1);ext('z',MAIN.x1,MAIN.z0,MAIN.z1,-1);
 // the foyer rises above the roofs with a clerestory: its own walls to 5.7
 const clerestory=(axis,outer,a,b,dir,centred=false)=>{
  const line=centred?outer:outer+dir*EXT/2,lo=H.wall,hi=H.foyerRoof;
  const hs=[];for(let u=a+1.2;u<b-1;u+=2.2)hs.push({at:u+.9,w:1.6,bottom:4.25,top:5.0});
  wall(axis,line,a,b,{t:EXT,y0:lo-.2,y1:hi,sides:dir>0?['ext','plain']:['plain','ext'],layer:'ext',holes:hs,reveal:'ext'});
  for(const h of hs)storefront(axis,line,h.at,h.w,h.bottom,h.top,{mullions:1,t:centred?EXT:EXT});
  K.sweep(metal,[[-EXT/2-.06,-.04],[EXT/2+.06,-.04],[EXT/2+.06,0],[0,.05],[-EXT/2-.06,0]],axis==='x'?[[a,hi,line],[b,hi,line]]:[[line,hi,a],[line,hi,b]],{c:C.coping});
 };
 // foyer side walls (interior below the main roof, clerestory above)
 for(const x of [FOYER.x0,FOYER.x1]){
  // partitions to the office/lounge (south of the corridor mouth) and restrooms/canteen (north of it), up to the foyer ceiling
  // (the west one has the reception window: counter at 1.0, glazed to 2.2)
  const recep=x<0?[{at:(RECEPTION.z0+RECEPTION.z1)/2,w:RECEPTION.z1-RECEPTION.z0,bottom:1.02,top:2.2,win:true}]:[];
  wall('z',x,MAIN.z0+EXT,CORR.z0-.1,{t:INT,y1:H.wall-.2,sides:x<0?['plain','int']:['int','plain'],holes:[...holesFor('z',x,MAIN.z0,CORR.z0),...recep].sort((p,q)=>p.at-q.at)});
  wall('z',x,CORR.z1+.1,MAIN.z1-EXT,{t:INT,y1:H.wall-.2,sides:x<0?['plain','int']:['int','plain']});
  // above the corridor mouth
  wall('z',x,CORR.z0-.1,CORR.z1+.1,{t:INT,y0:H.corr,y1:H.wall-.2,sides:['int','int'],holes:[]});
  clerestory('z',x,MAIN.z0,MAIN.z1,x<0?1:-1,true);
 }
 clerestory('x',MAIN.z0,FOYER.x0,FOYER.x1,1);clerestory('x',MAIN.z1,FOYER.x0,FOYER.x1,-1);
 // the foyer's own front and back walls below the clerestory (storefront windows each side of the vestibule)
 ext('x',FOYER.z0,FOYER.x0,FOYER.x1,1,{y1:H.wall,inside:'plain'});
 ext('x',MAIN.z1,FOYER.x0,FOYER.x1,-1,{y1:H.wall,inside:'plain'});

 // ── corridor walls and room partitions ──
 for(const z of [CORR.z0,CORR.z1]){
  for(const [a,b] of [[MAIN.x0+EXT,FOYER.x0-INT/2],[FOYER.x1+INT/2,MAIN.x1-EXT]]){
   // the canteen's corridor wall is the hall's, so it stops at the openings (handled by holes)
   // the canteen's side of the north corridor wall rises to its taller ceiling
   if(z===CORR.z1&&a>0){wall('x',z,a,CANTEEN.x1,{y1:ch+.1});wall('x',z,CANTEEN.x1,b,{});}
   else wall('x',z,a,b,{});
  }
 }
 // partitions between rooms (south row, north row), plain on the room side
 for(const x of [-30.5,-19,14,22])wall('z',x,MAIN.z0+EXT,CORR.z0-INT/2,{sides:['plain','plain']});
 for(const x of [-30.5,-19,-15,-11])wall('z',x,CORR.z1+INT/2,MAIN.z1-EXT,{sides:['plain','plain']});
 wall('z',30,CORR.z1+INT/2,MAIN.z1-EXT,{sides:['plain','plain'],y1:ch+.1});
 // the principal's office inside the Main Office
 wall('x',.3,-19+INT/2,-14,{sides:['plain','plain']});wall('z',-14,MAIN.z0+EXT,.3,{sides:['plain','plain'],holes:[]});
 // vestibule: glazed walls, its own little roof
 for(const x of [VEST.x0,VEST.x1]){wall('z',x,VEST.z0,VEST.z1,{t:.12,y1:3.1,sides:['plain','plain'],holes:[{at:(VEST.z0+VEST.z1)/2,w:2.6,bottom:.15,top:2.6}],layer:'ext'});storefront('z',x,(VEST.z0+VEST.z1)/2,2.6,.15,2.6,{mullions:1,t:.12});}
 // the vestibule front: frame round the doors and sidelights
 wall('x',VEST.z0,VEST.x0,VEST.x1,{t:.15,y1:3.1,sides:['ext','plain'],layer:'ext',holes:[{at:0,w:2.5,bottom:0,top:2.4},{at:-2.6,w:2.3,bottom:.15,top:2.6},{at:2.6,w:2.3,bottom:.15,top:2.6}]});
 for(const x of [-2.6,2.6])storefront('x',VEST.z0,x,2.3,.15,2.6,{mullions:1,t:.15});
 K.layer='ext';
 K.box(roofM,VEST.x0-.15,3.1,VEST.z0-.15,VEST.x1+.15,3.25,VEST.z1,{c:C.roof});
 K.box(metal,VEST.x0-.2,2.95,VEST.z0-.2,VEST.x1+.2,3.3,VEST.z0-.1,{c:C.fascia});

 // ── the canteen hall (north of the east corridor), taller, with its own parapet ──
 ext('x',CANTEEN.z1,CANTEEN.x0,CANTEEN.x1,-1,{y1:ch+.5});
 ext('z',CANTEEN.x0,MAIN.z1,CANTEEN.z1,1,{y1:ch+.5});ext('z',CANTEEN.x1,MAIN.z1,CANTEEN.z1,-1,{y1:ch+.5});

 // ── floors ──
 K.layer='int';
 for(const r of ROOMS){
  // floors sit on the town pad itself: polygon offset keeps them in front of the ground they lie on
  const fm=surface(r.floor,{normal:r.floor==='carpet'?.6:.5,rough:r.floor==='terrazzo'?.55:r.floor==='gymfloor'?.6:1,polygonOffset:true});
  const inset=r.id==='gym'?.15:.0;
  K.box(fm,r.x0+inset,-.06,r.z0+inset,r.x1-inset,FT,r.z1-inset,{c:r.tint,skip:'ny px nx pz nz'});
 }
 // corridor borders: a teal VCT band each side, gold at the foyer mouths
 const vct=surface('vct',{normal:.5,polygonOffset:true});
 for(const [a,b] of [[MAIN.x0+EXT,FOYER.x0],[FOYER.x1,MAIN.x1-EXT]])for(const z of [CORR.z0+.1,CORR.z1-.4])K.box(vct,a,0,z,b,FT+.002,z+.3,{c:0x4f7d79,skip:'ny px nx pz nz'});
 // door thresholds: brushed aluminium saddles
 for(const d of doorSpecs){
  const along=d.wall==='x';const w=d.w+.05;
  if(along)K.box(alu,d.x-w/2,0,d.z-.12,d.x+w/2,.024,d.z+.12,{c:C.alu});else K.box(alu,d.x-.12,0,d.z-w/2,d.x+.12,.024,d.z+w/2,{c:C.alu});
 }

 // ── ceilings: tile + recessed troffers + diffusers + smoke detectors; lights registered for the light pool ──
 const ceiling=(x0,x1,z0,z1,y,o={})=>{
  K.layer='int';
  K.poly(ceil,[new THREE.Vector3(x0,y,z0),new THREE.Vector3(x1,y,z0),new THREE.Vector3(x1,y,z1),new THREE.Vector3(x0,y,z1)],{n:new THREE.Vector3(0,-1,0),c:C.ceiling,uvo:[-x0/3.6,z0/3.6]});
  // wall angle round the edge
  for(const [a,b,c,d] of [[x0,x1,z0,z0+.02],[x0,x1,z1-.02,z1],[x0,x0+.02,z0,z1],[x1-.02,x1,z0,z1]])K.box(paint,a,y-.025,c,b,y,d,{c:C.tee,skip:'py'});
  const sp=o.spacing||2.4,nx=Math.max(1,Math.floor((x1-x0)/sp)),nz=Math.max(1,Math.floor((z1-z0)/sp));
  if(o.lights!==false)for(let i=0;i<nx;i++)for(let k=0;k<nz;k++){
   const cx=x0+(i+.5)*(x1-x0)/nx,cz=z0+(k+.5)*(z1-z0)/nz,[lw,ld]=o.long==='x'?[1.2,.6]:[.6,1.2];
   K.box(paint,cx-lw/2-.02,y-.012,cz-ld/2-.02,cx+lw/2+.02,y,cz+ld/2+.02,{c:0xdedbd2,skip:'py'});
   K.box(troffer,cx-lw/2+.03,y-.016,cz-ld/2+.03,cx+lw/2-.03,y-.008,cz+ld/2-.03,{c:0xffffff,skip:'py'});
   for(const f of [-.5,0,.5])K.box(paint,o.long==='x'?cx+f*lw:cx-lw/2,y-.02,o.long==='x'?cz-ld/2:cz+f*ld,o.long==='x'?cx+f*lw+.012:cx+lw/2,y-.016,o.long==='x'?cz+ld/2:cz+f*ld+.012,{c:0xe8e6e0,skip:'py'});
   lights.push({x:cx,y:y-.3,z:cz});
  }
  // a supply diffuser and a smoke detector per room
  if(o.diffuser!==false){
   const dx=x0+(x1-x0)*.5+((nx%2)?1.2:0),dz=z0+(z1-z0)*.5+((nz%2)?1.2:0);
   for(let r=0;r<4;r++){const s=.29-r*.06;K.box(paint,dx-s,y-.02-r*.008,dz-s,dx+s,y-.012-r*.008,dz+s,{c:r%2?0xd9d7cf:0xeeece6,skip:'py'});}
   K.cyl(plain('detector',{rough:.5}),x0+(x1-x0)*.3,y-.04,z0+(z1-z0)*.35,.06,.04,{c:0xf4f2ec,seg:12});
  }
 };
 const inner=r=>({x0:r.x0+(r.x0<=MAIN.x0+.01?EXT:INT/2),x1:r.x1-(r.x1>=MAIN.x1-.01?EXT:INT/2),z0:r.z0+(r.z0<=MAIN.z0+.01?EXT:INT/2),z1:r.z1-(r.z1>=MAIN.z1-.01?EXT:INT/2)});
 for(const r of ROOMS){
  if(['foyer','vestibule','gym','canteen'].includes(r.id))continue;
  const i=inner(r);
  if(r.id.startsWith('corr'))ceiling(i.x0,i.x1,i.z0,i.z1,H.corr,{spacing:3.6,long:'x',diffuser:false});
  else ceiling(i.x0,i.x1,i.z0,i.z1,H.ceil,{spacing:r.id==='girls'||r.id==='boys'||r.id==='custodian'?3:2.6});
 }
 ceiling(FOYER.x0+INT/2,FOYER.x1-INT/2,MAIN.z0+EXT,MAIN.z1-EXT,5.0,{spacing:3.4});
 ceiling(VEST.x0+.06,VEST.x1-.06,VEST.z0+.08,VEST.z1,2.75,{spacing:4,diffuser:false});
 ceiling(CANTEEN.x0+INT/2,CANTEEN.x1-EXT,CORR.z1+INT/2,CANTEEN.z1-EXT,ch-.6,{spacing:3});

 // ── roofs: a pale membrane over the block at 3.95, with its units, the solar array, scuppers, drains ──
 K.layer='ext';
 const deck=(x0,x1,z0,z1,y)=>{K.box(roofM,x0,y-.25,z0,x1,y,z1,{c:C.roof,skip:''});};
 deck(MAIN.x0+.02,FOYER.x0,MAIN.z0+.02,MAIN.z1-.02,H.wall);
 deck(FOYER.x1,MAIN.x1-.02,MAIN.z0+.02,CORR.z1,H.wall);deck(CANTEEN.x1,MAIN.x1-.02,CORR.z1,MAIN.z1-.02,H.wall);
 deck(FOYER.x0,FOYER.x1,MAIN.z0+.02,MAIN.z1-.02,H.foyerRoof-.3);
 deck(CANTEEN.x0+.02,CANTEEN.x1-.02,CORR.z1,CANTEEN.z1-.02,ch);
 // rooftop units: casing, louvres, a fan grille, the duct down through a curb
 const unit=(x,z,w=2.4,d=1.6,y=H.wall)=>{
  K.box(metal,x-w/2-.1,y,z-d/2-.1,x+w/2+.1,y+.25,z+d/2+.1,{c:0x8d8a80});
  K.box(metal,x-w/2,y+.25,z-d/2,x+w/2,y+1.25,z+d/2,{c:0xb9b8ae,jitter:.04});
  for(let k=0;k<10;k++)K.box(metal,x-w/2+.15+k*(w-.3)/10,y+.4,z-d/2-.012,x-w/2+.15+k*(w-.3)/10+.08,y+1.1,z-d/2,{c:0x8f8e86});
  K.cyl(metal,x+w*.25,y+1.25,z,.42,.05,{c:0x55554f,seg:16});
  K.box(metal,x-w/2+.2,y+1.25,z-d/2+.2,x-.1,y+1.3,z+d/2-.2,{c:0xa5a49a});
 };
 for(const [x,z] of [[-36,10],[-24.5,10],[-12,1],[17,1],[33,1],[38,12]])unit(x,z);
 unit(18,20,3.2,2,ch);
 // the solar array over the west classrooms: tilted panels on racks
 const panelM=plain('solar',{rough:.25,metal:.4});
 for(let row=0;row<3;row++)for(let i=0;i<8;i++){
  const x=-40+i*2.05,z=-2.4+row*2.2,y=H.wall+.55;
  K.obox(panelM,x+1,y,z,1.95,.04,1.1,{pitch:-.32,c:0x2a3a52});
  K.obox(alu,x+1,y-.025,z,2.0,.03,1.15,{pitch:-.32,c:C.alu,skip:'py'});
  for(const dx of [.2,1.8])K.box(alu,x+dx-.02,H.wall,z+.35,x+dx+.02,y-.1,z+.39,{c:C.alu});
 }
 // scuppers and downpipes on the north side, conductor heads
 for(const x of [-38,-26,-14,34]){
  K.box(metal,x-.18,H.wall-.05,MAIN.z1,x+.18,H.wall+.15,MAIN.z1+.25,{c:C.fascia});
  K.box(metal,x-.22,H.wall-.5,MAIN.z1+.2,x+.22,H.wall-.05,MAIN.z1+.42,{c:C.fascia});
  K.cyl(metal,x,.15,MAIN.z1+.31,.07,H.wall-.65,{c:C.fascia,seg:10});
  K.box(metal,x-.12,0,MAIN.z1+.25,x+.12,.18,MAIN.z1+.55,{c:C.fascia});
  K.box(surface('concrete'),x-.25,0,MAIN.z1+.5,x+.25,.04,MAIN.z1+1.1,{c:0xcfc6b5});
 }
 return {wall,ceiling,storefront,inner};

 // ── storefront / classroom window: frame members, mullions, glass, sills, blinds ──
 function storefront(axis,line,u,w,bottom,top,o={}){
  const t=o.t??EXT,depth=.1,P=(uu,yy,dd)=>axis==='x'?[uu,yy,line+dd]:[line+dd,yy,uu];
  const keep=K.layer;K.layer='ext';
  const bar=(u0,u1,y0,y1,dd=0)=>{const [ax,ay,az]=P(u0,y0,dd-depth/2),[bx,by,bz]=P(u1,y1,dd+depth/2);K.box(alu,ax,ay,az,bx,by,bz,{c:C.alu});};
  const fw=.05;
  bar(u-w/2,u-w/2+fw,bottom,top);bar(u+w/2-fw,u+w/2,bottom,top);bar(u-w/2,u+w/2,bottom,bottom+fw);bar(u-w/2,u+w/2,top-fw,top);
  const n=o.mullions??Math.max(1,Math.round(w/1.2));
  for(let i=1;i<n;i++){const m=u-w/2+i*w/n;bar(m-.025,m+.025,bottom,top);}
  if(o.transom)bar(u-w/2,u+w/2,o.transom-.025,o.transom+.025);
  K.layer='glass';const [gx0,gy0,gz0]=P(u-w/2+fw,bottom+fw,-.004),[gx1,gy1,gz1]=P(u+w/2-fw,top-fw,.004);K.box(gl,gx0,gy0,gz0,gx1,gy1,gz1,{c:0xffffff,skip:axis==='x'?'px nx py ny':'pz nz py ny'});
  K.layer=keep;
 }
}

// The rest of the classroom/office windows, the big corridor window and the canteen band: frames, interior sills,
// exterior brick sills, blinds. dir: −1 = the outside is at −z / −x of the wall line.
export function dressWindows(ctx,shell){
 const {K}=ctx,alu=plain('aluminium',{rough:.35,metal:.7}),sill=plain('laminate',{rough:.5}),brick=surface('brick'),blinds=plain('blind',{rough:.6});
 for(const w of WINDOWS){
  const outside=w.wall==='x'?(w.z<=MAIN.z0+.01||w.z===FOYER.z0?-1:1):(w.x<=MAIN.x0+.01?-1:1);
  const line=w.wall==='x'?w.z+(-outside)*EXT/2:w.x+(-outside)*EXT/2;
  shell.storefront(w.wall,line,w.wall==='x'?w.x:w.z,w.w,w.sill,w.head,{mullions:w.big?3:Math.max(2,Math.round(w.w/1.4)),transom:w.big?2.1:null});
  if(w.sill<=0)continue;
  const u=w.wall==='x'?w.x:w.z,half=w.w/2;
  const P=(uu,yy,dd)=>w.wall==='x'?[uu,yy,line+dd]:[line+dd,yy,uu];
  // exterior rowlock brick sill sloping out, interior laminate sill
  K.layer='ext';
  { const [a,b,c]=P(u-half-.08,w.sill-.09,outside*(EXT/2+.05)),[d,e,f]=P(u+half+.08,w.sill,outside*(EXT/2-.02)-outside*.0);K.box(brick,a,b,c,d,e,f,{c:0xe2d2c2});}
  K.layer='int';
  { const [a,b,c]=P(u-half-.05,w.sill-.03,-outside*(EXT/2-.02)),[d,e,f]=P(u+half+.05,w.sill,-outside*(EXT/2+.06));K.box(sill,a,b,c,d,e,f,{c:0xd8cdb4});}
  // mini blinds on classroom windows: a head rail and slats down to a random height, a little tilt
  if(w.sill>.5&&w.head-w.sill>1){
   const drop=w.head-.08-(.25+((Math.abs(u*7.31)%1))*.75);
   const [a,b,c]=P(u-half+.04,w.head-.08,-outside*(EXT/2+.02)),[d,e,f]=P(u+half-.04,w.head-.02,-outside*(EXT/2+.07));K.box(alu,a,b,c,d,e,f,{c:0xe8e4d8});
   for(let y=w.head-.11;y>drop;y-=.028){
    const [cx,cy,cz]=P(u,y,-outside*(EXT/2+.045));
    K.obox(blinds,cx,cy,cz,w.wall==='x'?w.w-.1:.045,.003,w.wall==='x'?.045:w.w-.1,{c:0xe6e0cf,pitch:w.wall==='x'?.5:0,roll:w.wall==='z'?.5:0,skip:'ny'});
   }
   const [bx,by,bz]=P(u,drop,-outside*(EXT/2+.045));K.obox(alu,bx,by-.01,bz,w.wall==='x'?w.w-.1:.05,.02,w.wall==='x'?.05:w.w-.1,{c:0xe8e4d8});
  }
 }
}
