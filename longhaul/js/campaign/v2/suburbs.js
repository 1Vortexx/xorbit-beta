import * as THREE from 'three';
import { roadX, roadY, heightAt } from '../../world/terrain.js';
import { M, box } from '../mesh.js';
import { buildTrees } from './streets.js';
import { M as worldMaterials } from '../../world/tex.js';
import { boxSurface } from '../../surfaces.js';
// The neighbourhoods round each prologue town. The downtown grid (story scenes, traffic, pedestrians) is untouched;
// around it:
//  · a U-shaped ring road that every downtown street end runs into, its two arms meeting Highway 9 at T-junctions;
//  · residential streets off the ring that curve, loop back and join the highway, and cul-de-sacs with a turning
//    circle and a planted island;
//  · houses (flat-roofed adobe and gabled ranch) along them with driveways, front paths, mailboxes and yard trees,
//    sidewalks, streetlights and street-name signs; lawns, or gravel and scrub round the adobes.
// Layouts are drawn in "design" coordinates (u east, v away from the highway's town connector) and mirrored in z for
// Drywell, whose open side is north. All static boxes go through the town batching (sites.js batchBuildings).

const HALF=4.25,RING_HALF=4.5,CORE={x:112,z:97};
const rnd=s=>{const x=Math.sin(s*91.7+13.3)*43758.5453;return x-Math.floor(x);};
const hwLocal=(s,z)=>roadX(z)+280-s.x;          // Highway 9's centreline, site-local x, at absolute z

// dense polyline (absolute) through design points: Catmull-Rom for curves, straight for two points
export function path(pts,step=6){
  if(pts.length===2){const [a,b]=pts,n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/step)),out=[];for(let i=0;i<=n;i++)out.push({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n});return out;}
  const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p.x,0,p.z)),false,'centripetal'),n=Math.max(2,Math.ceil(c.getLength()/step));
  return c.getSpacedPoints(n).map(p=>({x:p.x,z:p.z}));
}
function arc(cx,cz,r,a0,a1,n=8){const out=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;out.push([cx+Math.cos(a)*r,cz+Math.sin(a)*r]);}return out;}

// The plan of one town's roads, cul-de-sacs and grading (pure: no meshes). d = +1 suburbs to +z, −1 to −z.
export function suburbLayout(s,name,d,{north=null,eastLink=false}={}){
  const L=(u,v)=>({x:s.x+u,z:s.z+v*d}),loc=(x,z)=>({x:s.x+x,z:s.z+z});   // design → absolute; site-local → absolute
  const hw=v=>hwLocal(s,s.z+v*d);
  const roads=[],culs=[];
  const add=(name,pts,{half=HALF,curve=true,kind='street'}={})=>{const dense=curve?path(pts):pts;roads.push({name,pts:dense,half,kind});return dense;};
  // ring: arms at v=±112 from the highway, round the east side. Where the town's highway connector already passes
  // just outside (`north`: its z and east end, site-local), the connector is the ring's arm on that side.
  const head=north?[[north.from-1,north.z],...arc(north.from,north.z+20,20,-Math.PI/2,0).slice(1)]:[[hw(-112)+7,-112],[100,-112],...arc(100,-84,28,-Math.PI/2,0).slice(1)];
  const ring=[...head,[128,84],...arc(100,84,28,0,Math.PI/2).slice(1),[hw(112)+7,112]];
  const ringPts=[];
  for(let i=0;i<ring.length-1;i++){const seg=path([L(...ring[i]),L(...ring[i+1])]);ringPts.push(...(i?seg.slice(1):seg));}
  roads.push({name:name+' Loop',pts:ringPts,half:RING_HALF,kind:'ring'});
  // every downtown street end runs on to the ring or the highway (site-local, not mirrored)
  const stub=(n,a,b)=>roads.push({name:n,pts:path([loc(...a),loc(...b)]),half:RING_HALF,kind:'link'});
  for(const x of [-70,70]){stub(name+' High Street',[x,90],[x,112]);stub(name+' High Street',[x,-90],[x,north?north.z:-112]);}
  stub(name+' High Street',[0,90],[0,112]);if(!north)stub(name+' High Street',[0,-90],[0,-112]);
  for(const z of [-55,55])stub(name+' Cross Street',[100,z],[128,z]);
  stub(name+' Cross Street',[-100,55],[hwLocal(s,s.z+55)+7,55]);
  if(eastLink)stub(name+' Connector',[110,0],[128,0]);
  // residential streets
  add('Cedar Avenue',[[0,112],[4,160],[-6,215],[0,250],[6,290],[0,330]].map(p=>L(...p)));
  add('Pinon Way',[[-70,112],[-72,170],[-58,225],[-30,250],[0,250]].map(p=>L(...p)));
  add('Ridgeview Drive',[[0,330],[-30,352],[-80,364],[hw(372)+7,372]].map(p=>L(...p)));
  add('Juniper Loop',[[70,112],[72,160],[110,200],[170,198],[205,150],[208,80],[185,35],[128,20]].map(p=>L(...p)));
  for(const [n,a,b] of [['Aspen Court',[2,180],[52,180]],['Sage Court',[2,300],[-60,300]],['Quail Court',[150,199],[150,147]],['Mesquite Court',[-71,175],[-27,175]]]){
    roads.push({name:n,pts:path([L(...a),L(...b)]),half:HALF,kind:'court'});
    culs.push({name:n,x:L(...b).x,z:L(...b).z,r:12,from:L(...a)});
  }
  // grading: the downtown pad grows to take the ring; the neighbourhood rises or falls to meet the highway where
  // Ridgeview Drive joins it; an east pad for Juniper Loop
  const yEnd=roadY(s.z+372*d),g=(yEnd-s.y)/260,west=Math.min(-150,hw(372)+4,hw(250)+4);
  const pads=[
    {x:s.x+(west+218)/2,z:s.z+248*d,hx:(218-west)/2,hz:136,y:s.y+g*136,grade:g*d,blend:40,suburb:true},
    {x:s.x+174,z:s.z+36*d,hx:46,hz:76,y:s.y,blend:40,suburb:true},
  ];
  // asphalt under the wheels on every street and turning circle (ghosts: they grade nothing), ahead of the pads
  const ghosts=roads.flatMap(r=>asphaltGhosts(r.pts,r.half));
  for(const c of culs)ghosts.push({ghost:true,x:c.x,z:c.z,hx:c.r,hz:c.r,surface:'asphalt',hit:(x,z)=>Math.hypot(x-c.x,z-c.z)<c.r});
  pads.unshift(...ghosts);
  return {name,d,roads,culs,pads,hw,site:s};
}

// Ghost features reporting asphalt along a dense polyline (see authored.js): surface only, no grading
export function asphaltGhosts(pts,half){
  const out=[];
  for(let i=0;i<pts.length-1;i+=4){
    const seg=pts.slice(i,i+5),xs=seg.map(p=>p.x),zs=seg.map(p=>p.z),pad=half+1;
    const near=(x,z)=>{for(let k=0;k<seg.length-1;k++){const a=seg[k],b=seg[k+1],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));if(Math.hypot(x-a.x-dx*t,z-a.z-dz*t)<half)return true;}return false;};
    out.push({ghost:true,x:(Math.min(...xs)+Math.max(...xs))/2,z:(Math.min(...zs)+Math.max(...zs))/2,hx:(Math.max(...xs)-Math.min(...xs))/2+pad,hz:(Math.max(...zs)-Math.min(...zs))/2+pad,surface:'asphalt',hit:near});
  }
  return out;
}

// ── build ──────────────────────────────────────────────
const STUCCO=[0xd9c3a0,0xcdb08a,0xe1d2b8,0xb98f6c,0xc9a98a,0xa9b3a6,0xd2c6b0,0xc7b9a3],ROOF=[0x9e5a40,0x5b5f63,0x6f5848,0x8a6a4c];
const DOOR=[0x6b4a32,0x40525a,0x7a3b2e,0x55644f],TRIM=0xeee6d6,GLASS=0x37505a,CONCRETE=0xbdb4a2;
const mat=c=>M('lh2prop'+c,c);
const discGeo=new THREE.CylinderGeometry(1,1,.055,40);

export function buildSuburb(world,s,lay){
  const segs=[];
  lay.roads.forEach((r,ri)=>{for(let i=0;i<r.pts.length-1;i++)segs.push({a:r.pts[i],b:r.pts[i+1],half:r.half,ri});});
  const segDist=(x,z,sg)=>{const {a,b}=sg,dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a.x-dx*t,z-a.z-dz*t);};
  const clearOfRoads=(x,z,m,skip=-1)=>segs.every(sg=>sg.ri===skip||segDist(x,z,sg)>sg.half+m)&&lay.culs.every(c=>Math.hypot(x-c.x,z-c.z)>c.r+m);
  const local=(x,z)=>({u:x-s.x,v:z-s.z});
  const inCore=(x,z,m=0)=>Math.abs(x-s.x)<CORE.x+m&&Math.abs(z-s.z)<CORE.z+m;
  const pastHighway=(x,z,m)=>x-s.x<hwLocal(s,z)+m;
  const inPads=(x,z,m)=>lay.pads.some(p=>p.suburb&&Math.abs(x-p.x)<p.hx-m&&Math.abs(z-p.z)<p.hz-m);
  const group=new THREE.Group();group.name=lay.name+' neighbourhood';world.group.add(group);
  const slab=(a,b,w,h,color,lift=.05,finish='concrete')=>{   // a flat box from a to b following the ground's slope
    const len=Math.hypot(b.x-a.x,b.z-a.z),ya=heightAt(a.x,a.z),yb=heightAt(b.x,b.z),g=new THREE.Group();
    g.position.set((a.x+b.x)/2,Math.max((ya+yb)/2,heightAt((a.x+b.x)/2,(a.z+b.z)/2))+lift,(a.z+b.z)/2);g.rotation.set(-Math.atan2(yb-ya,len),Math.atan2(b.x-a.x,b.z-a.z),0,'YXZ');
    box(g,w,h,len,boxSurface(finish,color),0,0,0);group.add(g);return g;
  };
  const post=(x,z,w,h,d,color,y0=0,finish='metal')=>{const g=new THREE.Group();g.position.set(x,heightAt(x,z)+y0,z);box(g,w,h,d,boxSurface(finish,color),0,h/2,0);group.add(g);return g;};

  // roads, turning circles with a planted island
  for(const r of lay.roads)for(let i=0;i<r.pts.length-1;i++)world.road(r.pts[i],r.pts[i+1],r.half*2,r.name,false);
  const T=[];
  for(const c of lay.culs){
    const y=heightAt(c.x,c.z)+.045,gx=(heightAt(c.x+4,c.z)-heightAt(c.x-4,c.z))/8,gz=(heightAt(c.x,c.z+4)-heightAt(c.x,c.z-4))/8;
    // a true disc (eight in all, so their own draw calls are cheap), tilted to the ground's slope
    const disc=new THREE.Mesh(discGeo.clone(),worldMaterials.townRoad??M('lh2asphalt',0x383c3b));disc.position.set(c.x,y,c.z);disc.rotation.set(-Math.atan(gz),0,Math.atan(gx));disc.scale.set(c.r,1,c.r);disc.receiveShadow=true;group.add(disc);
    for(let k=0;k<3;k++){const g=new THREE.Group();g.position.set(c.x,y+.08,c.z);g.rotation.y=k*Math.PI/6;box(g,4.4,.16,4.4,mat(0x6d7f45),0,0,0);box(g,4.7,.12,4.7,mat(0x8f897c),0,-.03,0);group.add(g);}
    T.push({x:c.x-s.x,z:c.z-s.z,y:y+.16,kind:'shade',seed:c.x*.7+c.z});
    world.solid(c.x,c.z,4.4,4.4,y,y+.3);
  }

  // houses: along both sides of each residential street and round each turning circle, facing the road
  const houses=[],spots=[];
  for(const r of lay.roads){
    if(r.kind==='link')continue;
    let acc=0;const P=r.pts;
    for(let i=1;i<P.length;i++){
      acc+=Math.hypot(P[i].x-P[i-1].x,P[i].z-P[i-1].z);
      const total=r.kind==='court'?Math.hypot(P.at(-1).x-P[0].x,P.at(-1).z-P[0].z):Infinity;
      if(acc<15||acc>total-14)continue;
      if(Math.floor(acc/21)===Math.floor((acc-Math.hypot(P[i].x-P[i-1].x,P[i].z-P[i-1].z))/21))continue;
      const tx=P[i].x-P[i-1].x,tz=P[i].z-P[i-1].z,l=Math.hypot(tx,tz),nx=tz/l,nz=-tx/l;
      for(const side of [-1,1])spots.push({x:P[i].x,z:P[i].z,nx:nx*side,nz:nz*side,half:r.half,road:r});
    }
  }
  for(const c of lay.culs){
    const entry=Math.atan2(c.from.z-c.z,c.from.x-c.x);
    for(let k=0;k<7;k++){const a=entry+.85+k*(Math.PI*2-1.7)/6;spots.push({x:c.x+Math.cos(a)*c.r,z:c.z+Math.sin(a)*c.r,nx:Math.cos(a),nz:Math.sin(a),half:0,cul:c});}
  }
  spots.forEach((sp,i)=>{
    const seed=Math.round(sp.x*3.1+sp.z*1.7),w=11+rnd(seed)*4,d=9+rnd(seed+1)*2,set=sp.half+1+1.6+6+d/2;
    const cx=sp.x+sp.nx*set,cz=sp.z+sp.nz*set,yaw=Math.atan2(sp.nx,sp.nz);   // local −z (the front) faces the road
    const c=Math.cos(yaw),sn=Math.sin(yaw),corner=(lx,lz)=>({x:cx+lx*c+lz*sn,z:cz-lx*sn+lz*c});
    const pts=[corner(-w/2-1,-d/2-1),corner(w/2+1,-d/2-1),corner(-w/2-1,d/2+1),corner(w/2+1,d/2+1),{x:cx,z:cz}];
    if(pts.some(p=>inCore(p.x,p.z,3)||pastHighway(p.x,p.z,16)||!inPads(p.x,p.z,4)||!clearOfRoads(p.x,p.z,2.5)))return;
    const R=Math.hypot(w,d)/2+2;if(houses.some(h=>Math.hypot(h.x-cx,h.z-cz)<(R+h.R)*.92))return;
    houses.push({x:cx,z:cz,R,w,d,yaw,seed,sp});
  });
  for(const h of houses)house(world,group,h,{slab,post,T,s});

  // sidewalks either side of every street (cut where another road or a turning circle crosses), round the circles
  const P=[],I=[];
  const ribbon=(pts,off,skip)=>{
    let prev=null;
    for(let i=0;i<pts.length;i++){
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],tx=b.x-a.x,tz=b.z-a.z,l=Math.hypot(tx,tz)||1,nx=tz/l,nz=-tx/l;
      const ok=k=>{const x=pts[i].x+nx*(off+k),z=pts[i].z+nz*(off+k);return !inCore(x,z,-2)&&!pastHighway(x,z,8)&&clearOfRoads(x,z,.6,skip);};
      const cur=ok(-.8)&&ok(.8)?P.length/3:null;
      if(cur!==null)for(const k of [-.8,.8]){const x=pts[i].x+nx*(off+k),z=pts[i].z+nz*(off+k);P.push(x,heightAt(x,z)+.1,z);}
      if(cur!==null&&prev!==null)I.push(prev,cur,prev+1,prev+1,cur,cur+1);
      prev=cur;
    }
  };
  lay.roads.forEach((r,ri)=>{for(const side of [-1,1])ribbon(r.pts,side*(r.half+1.9),ri);});
  for(const c of lay.culs){const ring=[];for(let k=0;k<=36;k++){const a=k/36*Math.PI*2;ring.push({x:c.x+Math.cos(a)*(c.r),z:c.z+Math.sin(a)*(c.r)});}
    ribbon(ring,1.9,-1);}
  if(I.length){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();
    // ribbons run either way round, so draw both faces
    const m=new THREE.MeshStandardMaterial({color:CONCRETE,roughness:.95,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});world.ownedMaterials.push(m);
    const mesh=new THREE.Mesh(g,m);mesh.receiveShadow=true;mesh.name=lay.name+' sidewalks';world.group.add(mesh);
  }

  // streetlights on the verge behind the sidewalk, and a name sign where each street begins
  for(const r of lay.roads){
    if(r.kind==='link')continue;let acc=0,k=0;
    for(let i=1;i<r.pts.length;i++){
      const a=r.pts[i-1],b=r.pts[i];acc+=Math.hypot(b.x-a.x,b.z-a.z);if(acc<44*(k+1))continue;k++;
      const l=Math.hypot(b.x-a.x,b.z-a.z),side=k%2?1:-1,nx=(b.z-a.z)/l*side,nz=-(b.x-a.x)/l*side,off=r.half+3.4,x=b.x+nx*off,z=b.z+nz*off;
      if(inCore(x,z,-2)||!clearOfRoads(x,z,2)||houses.some(h=>Math.hypot(h.x-x,h.z-z)<h.R))continue;
      post(x,z,.14,5,.14,0x4f5753);const head=post(x,z,.46,.15,.46,0xe9dfc0,5);if(world.lampMat)head.children[0].material=world.lampMat;
      world.lamps?.push({x,y:heightAt(x,z)+5,z});world.solid(x,z,.16,.16,heightAt(x,z),heightAt(x,z)+5);
    }
    if(r.kind==='ring')continue;
    const [a,b]=r.pts,l=Math.hypot(b.x-a.x,b.z-a.z),nx=(b.z-a.z)/l,nz=-(b.x-a.x)/l,x=a.x+nx*(r.half+2.6)+(b.x-a.x)/l*3,z=a.z+nz*(r.half+2.6)+(b.z-a.z)/l*3;
    if(!clearOfRoads(x,z,1))continue;
    post(x,z,.08,2.6,.08,0x576c61);const sign=world.sign(x,heightAt(x,z)+2.7,z,r.name.toUpperCase());sign.scale.set(.42,.75,1);sign.rotation.y=Math.atan2(nx,nz)+Math.PI/2;
  }

  for(const t of T)if(t.kind!=='shrub')world.solid(s.x+t.x,s.z+t.z,.42,.42,t.y??s.y,(t.y??s.y)+3);
  world.group.add(buildTrees(s,T));
  return {houses:houses.length};
}

// One house: stucco body, garage, door, windows, then a flat adobe roof with parapet and vigas or a gabled ranch roof
// with a porch and chimney; its driveway, front path, mailbox, shrubs and maybe a yard tree.
function house(world,group,h,{slab,post,T,s}){
  const {x,z,w,d,yaw,seed}=h,r=i=>rnd(seed*1.7+i),y=heightAt(x,z),adobe=r(1)<.45;
  const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=yaw;group.add(g);
  const wall=boxSurface('stucco',STUCCO[Math.floor(r(2)*STUCCO.length)]),trim=boxSurface('metal',TRIM),glass=mat(GLASS),H=3;
  box(g,w,H+.6,d,wall,0,(H-.6)/2,0);
  const front=-d/2,gx=w/2-3.1;
  box(g,4.6,2.4,.08,boxSurface('roofmetal',0xe4ddcf),gx,1.2,front-.04);box(g,4.9,.14,.1,trim,gx,2.47,front-.05);   // garage door
  box(g,1,2.15,.08,boxSurface('wood',DOOR[Math.floor(r(3)*DOOR.length)]),gx-4.3,1.07,front-.04);box(g,1.25,.12,.1,trim,gx-4.3,2.2,front-.05);
  const win=(lx,lz,face)=>{if(face){box(g,.08,1.15,1.4,glass,lx,1.65,lz);box(g,.06,1.35,1.6,trim,lx-Math.sign(lx)*.01,1.65,lz);}else{box(g,1.4,1.15,.08,glass,lx,1.65,lz);box(g,1.6,1.35,.06,trim,lx,1.65,lz-Math.sign(lz)*.01);}};
  for(let wx=-w/2+1.8;wx<gx-5.3;wx+=2.6)win(wx,front-.05,false);
  for(const wx of [-w/4,w/4])win(wx,d/2+.05,false);
  for(const sx of [-1,1])win(sx*(w/2+.05),0,true);
  if(adobe){
    box(g,w-.5,.12,d-.5,boxSurface('concrete',0x8b7b69),0,H+.02,0);
    for(const sz of [-1,1])box(g,w+.1,.55,.3,wall,0,H+.27,sz*(d/2-.1));
    for(const sx of [-1,1])box(g,.3,.55,d,wall,sx*(w/2-.1),H+.27,0);
    for(let k=0;k<5;k++)box(g,.18,.18,.55,boxSurface('wood',0x9e8064),-w/2+1+k*(w-2)/4,H-.25,front-.25);
  }else{
    const roof=boxSurface('roofmetal',ROOF[Math.floor(r(4)*ROOF.length)]),rg=new THREE.Group(),a=(d+.9)/Math.SQRT2;
    rg.position.y=H;rg.scale.y=.55;g.add(rg);const ridge=box(rg,w-.02,a,a,roof,0,0,0);ridge.rotation.x=Math.PI/4;
    box(g,.9,1.9,.9,boxSurface('brick',0xbaa08e),-w/2+1.8,H+1.2,d*.18);
    box(g,3.2,.12,1.9,roof,gx-4.3,2.75,front-.95);for(const px of [-1.4,1.4])box(g,.14,2.7,.14,trim,gx-4.3+px,1.35,front-1.75);
  }
  world.solids.push({kind:'box',x,z,hx:w/2,hz:d/2,yaw,y0:y-.6,y1:y+H+1});
  // ground: the yard (lawn, or gravel and scrub round an adobe), driveway to the kerb, path to the sidewalk,
  // mailbox, shrubs, tree
  const c=Math.cos(yaw),sn=Math.sin(yaw),at=(lx,lz)=>({x:x+lx*c+lz*sn,z:z-lx*sn+lz*c}),reach=-d/2-8.7;
  slab(at(0,-d/2-5.8),at(0,d/2+6),w+5,.06,adobe?0xb0a184:0xb2c38a,0,adobe?'gravel':'grass');
  slab(at(gx,front),at(gx,reach-.4),3.4,.08,CONCRETE);
  slab(at(gx-4.3,front),at(gx-4.3,reach+1.8),1.2,.07,0xcfc6b2);
  const mb=at(gx-2.1,reach+.6);post(mb.x,mb.z,.08,1,.08,0x887765,0,'wood');const box2=post(mb.x,mb.z,.46,.28,.26,[0x2f4a5e,0x444444,0x7a3b2e][Math.floor(r(5)*3)],1);box2.rotation.y=yaw;
  for(const lx of [-1.9,-.9,-6.5])if(lx>-w/2){const p=at(gx-4.3+lx,front-.9);T.push({x:p.x-s.x,z:p.z-s.z,y:heightAt(p.x,p.z),kind:'shrub',seed:seed+lx});}
  if(r(6)<.7){const p=at(-w/2+1.6,front-5);T.push({x:p.x-s.x,z:p.z-s.z,y:heightAt(p.x,p.z),kind:r(7)<.3?'cypress':'shade',seed:seed*.3});}
  if(r(8)<.5){const p=at(w/2-1,d/2+4);T.push({x:p.x-s.x,z:p.z-s.z,y:heightAt(p.x,p.z),kind:'shade',seed:seed*.7});}
}
