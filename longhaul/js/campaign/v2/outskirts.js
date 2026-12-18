import * as THREE from 'three';
import { roadX, heightAt, featureClear } from '../../world/terrain.js';
import { n2, smooth } from '../../world/base.js';
import { groundColor, setFarMask } from '../../world/index.js';
import { lin } from '../../world/geo.js';
import { M as WM } from '../../world/tex.js';
// The country round the prologue towns: foothills and mountain ranges either side of the highways, four gravel
// country roads leading off into them, and woods, scrub and rocks. Everything here is streamed around the camera:
//  · ground cells (800 m of z × a band of road offset, beyond the world's detailed ±640 m strip) at three levels of
//    detail, replacing the coarse far mesh wherever they are built;
//  · vegetation cells (200 m squares) only within a radius, drawn as a handful of instanced meshes.
// The relief is part of heightAt (authored.js), so wheels, feet and every mesh agree on the ground.

const STRIP=640, CELLZ=800, BANDS=[[640,1100],[1100,1900],[1900,3600]];
const VCELL=200;
const rnd=(a,b,s)=>{const x=Math.sin(a*127.1+b*311.7+s*74.7)*43758.5453;return x-Math.floor(x);};

// ── Country roads ──────────────────────────────────────
// Each runs east or west from a junction (a town street end or the main road) out past the ranges. A road is
// z = zAt(x) over [x0, x1]: it wanders gently once it is clear of its junction.
function countryRoad(name,xs,zs,dir,seed,len=3700){
 const xe=roadX(zs)+dir*len,x0=Math.min(xs,xe),x1=Math.max(xs,xe),half=3.6;
 const wander=x=>48*Math.sin(x/430+seed)+16*Math.sin(x/170+seed*2.3);
 const zAt=x=>{const t=smooth(0,180,Math.abs(x-xs));return zs+(wander(x)-wander(xs))*t;};
 return {name,xs,zs,dir,x0,x1,half,zAt,ys:null,
  // distance from the road's centreline (ends rounded); cheap enough to sit inside heightAt
  dist(x,z){
   if(Math.abs(z-zs)>700)return Infinity;
   if(x<x0)return Math.hypot(x-x0,z-zAt(x0));
   if(x>x1)return Math.hypot(x-x1,z-zAt(x1));
   return Math.abs(z-zAt(x));
  },
  yAt(x){const ys=this.ys,f=Math.max(0,Math.min(ys.length-1.001,(x-x0)/8)),i=Math.floor(f);return ys[i]+(ys[i+1]-ys[i])*(f-i);},
 };
}
export function countryRoads(sites,z0){
 const w=sites.school,d=sites.drywell;
 return [
  countryRoad('Ridge Road',w.x+132.5,w.z-55,1,1.3),
  countryRoad('Mesa Road',d.x+132.5,d.z+55,1,4.1),
  countryRoad('Quarry Road',roadX(z0+850)-4.5,z0+850,-1,2.2),
  countryRoad('Sawmill Road',roadX(z0+1950)-4.5,z0+1950,-1,5.7),
 ];
}
// Ghost features along each road: dense terrain columns where it crosses the detailed strip, scenery kept off it,
// and a gravel surface under the wheels.
export function roadFeatures(roads){
 const out=[];
 for(const r of roads)for(let x=r.x0;x<r.x1;x+=40){
  const xb=Math.min(r.x1,x+40),za=r.zAt(x),zb=r.zAt(xb),zm=r.zAt((x+xb)/2);
  const lo=Math.min(za,zb,zm),hi=Math.max(za,zb,zm);
  out.push({ghost:true,x:(x+xb)/2,z:(lo+hi)/2,hx:(xb-x)/2,hz:(hi-lo)/2+r.half+2,surface:'gravel',hit:(px,pz)=>r.dist(px,pz)<r.half+.4});
 }
 return out;
}

// ── Relief ─────────────────────────────────────────────
// Rolling foothills from 600 m off the main road, ridged ranges from about 1 km, valleys opened along the country
// roads, and the roads' own graded bed. Round each town the ground settles into a broad shallow basin at the town's
// level, so a town looks out over open country rather than at a bank. The towns and highways are graded on top of
// this by their features.
export function makeRelief(roads,towns=[]){
 let grading=false;
 const fn=(x,z,h)=>{
  for(const t of towns){
   const d=Math.max(Math.abs(x-t.x)-110,Math.abs(z-t.z)-95,0);
   if(d<420){const k=.2+.8*smooth(0,420,d);h=t.y+(h-t.y)*k;}
  }
  const a=Math.abs(x-roadX(z));
  let rd=Infinity,rr=null;
  for(const r of roads){const d=r.dist(x,z);if(d<rd){rd=d;rr=r;}}
  if(a>560){
   const valley=smooth(40,460,rd),foot=smooth(560,1300,a),mount=smooth(950,2700,a);
   const r1=1-Math.abs(n2(x/1150,z/1150,301)),r2=1-Math.abs(n2(x/430+3.1,z/430-1.7,302));
   h+=foot*(24*(.5+.5*n2(x/390,z/390,304))+5*n2(x/120,z/120,303))*(.4+.6*valley)
    +mount*(440*r1*r1*r1*(.6+.4*r2)+70*r2*r2)*valley;
  }
  if(grading&&rr&&rd<rr.half+18){const w=1-smooth(rr.half+1.2,rr.half+18,rd);h+=(rr.yAt(Math.max(rr.x0,Math.min(rr.x1,x)))-h)*w;}
  return h;
 };
 // Each road's bed: the valley floor sampled every 8 m, smoothed, held under a 9 % grade, pinned at the junction.
 fn.grade=()=>{
  grading=false;
  for(const r of roads){
   const n=Math.ceil((r.x1-r.x0)/8)+1,raw=[];
   for(let i=0;i<n;i++){const x=Math.min(r.x1,r.x0+i*8);raw.push(heightAt(x,r.zAt(x)));}
   let ys=raw.map((_,i)=>{let s=0,c=0;for(let k=-6;k<=6;k++){const j=i+k;if(j>=0&&j<n){s+=raw[j];c++;}}return s/c;});
   const pin=r.dir>0?0:n-1;ys[pin]=raw[pin];
   const step=r.dir>0?1:-1;
   for(let i=pin+step;i>=0&&i<n;i+=step)ys[i]=Math.max(ys[i-step]-8*.09,Math.min(ys[i-step]+8*.09,ys[i]));
   for(let i=0;i<n;i++){const t=Math.min(1,Math.abs(i-pin)*8/60);ys[i]=raw[pin]+(ys[i]-raw[pin])*(t*t*(3-2*t));}
   r.ys=ys;
  }
  grading=true;
 };
 return fn;
}

// ── Streamed ground and vegetation ─────────────────────
const FOREST=lin(0x47512f),FOREST2=lin(0x5d5f35),PEAK=lin(0xb9a58c);
const unitCone=new THREE.ConeGeometry(1,1,7).translate(0,.5,0),unitTrunk=new THREE.CylinderGeometry(.6,1,1,5).translate(0,.5,0);
const unitBlob=new THREE.IcosahedronGeometry(1,0),unitRock=new THREE.DodecahedronGeometry(1,0);
const PINE=[0x3f5530,0x4a5e35,0x36492b,0x52643a],SCRUB=[0x6b7044,0x77784a,0x5d6a3e,0x837c52],ROCK=[0x8d7b68,0x9c8873,0x7b6a5a];

export class Outskirts {
 constructor({root,roads,lite=()=>false}){
  this.root=new THREE.Group();this.root.name='The Way Back / outskirts';root.add(this.root);
  this.roads=roads;this.lite=lite;this.cells=new Map();this.veg=new Map();this.vegKey='';this.vegWait=0;this.complete=new Set();
  this.ownMat=WM.terrain?null:new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});   // textures not loaded (tests)
  this.mat=WM.terrain||this.ownMat;      // the shared world material is never disposed here
  this.vegMats=[new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,flatShading:true}),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,flatShading:true})];
  this.meshes={cone:this.instanced(unitCone,this.vegMats[0],9000),trunk:this.instanced(unitTrunk,this.vegMats[1],5000),blob:this.instanced(unitBlob,this.vegMats[0],9000),rock:this.instanced(unitRock,this.vegMats[1],5000)};
  this.roadMat=new THREE.MeshStandardMaterial({map:WM.patch?.gravel?.map||null,color:0xb7a88d,vertexColors:true,roughness:.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  for(const r of roads)this.root.add(this.ribbon(r));
  setFarMask(z=>this.complete.has(Math.floor(z/CELLZ)));
 }
 instanced(geo,mat,cap){const m=new THREE.InstancedMesh(geo,mat,cap);m.count=0;m.frustumCulled=false;m.receiveShadow=true;m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(cap*3),3);this.root.add(m);return m;}

 // A gravel ribbon draped on the graded bed, darker at the verges
 ribbon(r){
  const P=[],C=[],U=[],I=[],ox=(r.x0+r.x1)/2,oz=r.zs,across=[-r.half-1.3,-r.half,0,r.half,r.half+1.3],shade=[.62,.92,1,.92,.62];
  const n=Math.ceil((r.x1-r.x0)/6)+1;
  for(let i=0;i<n;i++){
   const x=Math.min(r.x1,r.x0+i*6),z=r.zAt(x),dz=(r.zAt(x+1)-r.zAt(x-1))/2,l=Math.hypot(1,dz),nx=-dz/l,nz=1/l;
   across.forEach((o,k)=>{const px=x+nx*o,pz=z+nz*o;P.push(px-ox,heightAt(px,pz)+.06-(k%4===0?.05:0),pz-oz);C.push(shade[k],shade[k],shade[k]);U.push(k/4*1.6,x/7);});
   if(i)for(let k=0;k<4;k++){const a=(i-1)*5+k,b=a+1,c=a+5,d=c+1;I.push(a,b,c,b,d,c);}   // facing up
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();
  const m=new THREE.Mesh(g,this.roadMat);m.position.set(ox,0,oz);m.receiveShadow=true;m.name=r.name;return m;
 }

 // ground cell (side ±1, band index, z cell) at grid step `step`
 // The rows of one column of a ground cell. Where a country road crosses the cell, seven rows follow the road
 // (verges, edges, centre) in every column so the graded bed is in the mesh; `below`/`above` are fixed per cell so
 // every column has the same number of rows.
 cellRows(r,zA,zB,step,off,below,above){
  const rows=[];
  if(r){
   const x=Math.max(r.x0,Math.min(r.x1,roadX((zA+zB)/2)+off)),zr=Math.max(zA+30,Math.min(zB-30,r.zAt(x))),h=r.half;
   const keys=[-h-18,-h-6,-h-.6,0,h+.6,h+6,h+18].map(k=>zr+k);
   for(let i=0;i<below;i++)rows.push(zA+(keys[0]-zA)*i/below);
   rows.push(...keys);
   for(let i=1;i<=above;i++)rows.push(keys[6]+(zB-keys[6])*i/above);
   return rows;
  }
  const n=Math.max(1,Math.round((zB-zA)/step));for(let i=0;i<=n;i++)rows.push(zA+(zB-zA)*i/n);return rows;
 }
 buildCell(side,band,kz,step){
  const [o0,o1]=BANDS[band],zA=kz*CELLZ,zB=zA+CELLZ,nc=Math.max(2,Math.round((o1-o0)/step))+1;
  const offs=[];for(let i=0;i<nc;i++)offs.push(side*(o0+(o1-o0)*i/(nc-1)));if(side<0)offs.reverse();
  // the country road (at most one) crossing this cell
  const road=this.roads.find(r=>r.zs>zA-200&&r.zs<zB+200&&Math.sign(r.dir)===side&&Math.min(r.x1,roadX(r.zs)+side*o1)>Math.max(r.x0,roadX(r.zs)+side*o0)-1&&r.zs>zA+90&&r.zs<zB-90);
  const zm=road?Math.max(zA+30,Math.min(zB-30,road.zs)):0,edge=road?road.half+18:0;
  const below=road?Math.max(1,Math.round((zm-edge-zA)/step)):0,above=road?Math.max(1,Math.round((zB-zm-edge)/step)):0;
  const cols=offs.map(o=>this.cellRows(road,zA,zB,step,o,below,above)),nr=cols[0].length;
  const ox=roadX(zA+CELLZ/2)+side*(o0+o1)/2,oz=zA+CELLZ/2;
  const nv=nr*nc,skirtN=2*(nr+nc),pos=new Float32Array((nv+skirtN)*3),col=new Float32Array((nv+skirtN)*3),uv=new Float32Array((nv+skirtN)*2);
  for(let c=0;c<nc;c++)for(let r=0;r<nr;r++){
   const z=cols[c][r],x=roadX(z)+offs[c],i=r*nc+c;
   pos[i*3]=x-ox;pos[i*3+1]=heightAt(x,z);pos[i*3+2]=z-oz;uv[i*2]=x*.25;uv[i*2+1]=z*.25;
  }
  const idx=[];
  for(let r=0;r<nr-1;r++)for(let c=0;c<nc-1;c++){const a=r*nc+c,b=a+1,d=a+nc,e=d+1;idx.push(a,d,b,b,d,e);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  const nrm=g.attributes.normal.array;
  for(let i=0;i<nv;i++){
   const x=pos[i*3]+ox,y=pos[i*3+1],z=pos[i*3+2]+oz,ny=nrm[i*3+1],slope=Math.sqrt(Math.max(0,1-ny*ny));
   groundColor(x,z,y,slope,col,i*3);
   const wild=smooth(650,1000,Math.abs(x-roadX(z)));
   if(wild>0){
    // woods on the lower and middle slopes, bare rock and pale scree towards the peaks
    const rise=y-heightAt(roadX(z),z),f=wild*smooth(.05,.38,n2(x/260,z/260,305))*(1-smooth(.5,.85,slope))*(1-smooth(260,420,rise));
    const fc=n2(x/90,z/90,306)>0?FOREST:FOREST2,p=wild*smooth(240,460,rise)*.55;
    for(let k=0;k<3;k++){col[i*3+k]+=(fc[k]-col[i*3+k])*f*.85;col[i*3+k]+=(PEAK[k]-col[i*3+k])*p;}
   }
  }
  // skirts drop 10 m under every edge so neighbours at another level of detail never show a crack
  let v=nv;
  const skirt=list=>{
   const start=v;
   for(const a of list){for(let q=0;q<3;q++){pos[v*3+q]=pos[a*3+q];col[v*3+q]=col[a*3+q];nrm[v*3+q]=nrm[a*3+q];}pos[v*3+1]-=10;uv[v*2]=uv[a*2];uv[v*2+1]=uv[a*2+1];v++;}
   for(let i=0;i<list.length-1;i++){const a=list[i],b=list[i+1],c=start+i,d=c+1;idx.push(a,b,c,b,d,c,a,c,b,b,c,d);}
  };
  skirt(Array.from({length:nc},(_,c)=>c));skirt(Array.from({length:nc},(_,c)=>(nr-1)*nc+c));
  skirt(Array.from({length:nr},(_,r)=>r*nc));skirt(Array.from({length:nr},(_,r)=>r*nc+nc-1));
  g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.setIndex(nv+skirtN>65535?new THREE.Uint32BufferAttribute(idx,1):new THREE.Uint16BufferAttribute(idx,1));g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,this.mat);mesh.position.set(ox,0,oz);mesh.receiveShadow=true;mesh.name='Outskirts '+side+':'+band+':'+kz;
  return mesh;
 }
 lodFor(cam,side,band,kz){
  const [o0,o1]=BANDS[band],zA=kz*CELLZ,zB=zA+CELLZ,zc=Math.max(zA,Math.min(zB,cam.z));
  const ca=roadX(zc)+side*o0,cb=roadX(zc)+side*o1,xc=Math.max(Math.min(ca,cb),Math.min(Math.max(ca,cb),cam.x));
  const d=Math.hypot(xc-cam.x,zc-cam.z),lite=this.lite();
  const steps=lite?[24,60,140]:[12,30,70],lvl=d<(lite?350:500)?0:d<1400?1:2;
  return Math.max(steps[lvl],(o1-o0)/(lvl===2?14:60));
 }
 // Build / refine / drop ground cells around the camera; `force` does everything now (journey start)
 update(cam,force=false){
  const k0=Math.floor((cam.z-2000)/CELLZ),k1=Math.floor((cam.z+3800)/CELLZ);
  let dirty=false;
  for(const [key,c]of this.cells)if(c.kz<k0||c.kz>k1){this.drop(c);this.cells.delete(key);if(this.complete.delete(c.kz))dirty=true;}
  const jobs=[];
  for(let kz=k0;kz<=k1;kz++)for(const side of [-1,1])for(let band=0;band<BANDS.length;band++){
   const key=side+':'+band+':'+kz,step=this.lodFor(cam,side,band,kz),c=this.cells.get(key);
   if(c&&c.step===step)continue;
   jobs.push({key,side,band,kz,step,pri:(c?1e6:0)+Math.abs(kz*CELLZ+CELLZ/2-cam.z)+band*300});
  }
  jobs.sort((a,b)=>a.pri-b.pri);
  for(const j of force?jobs:jobs.slice(0,1)){
   const old=this.cells.get(j.key),mesh=this.buildCell(j.side,j.band,j.kz,j.step);
   if(old)this.drop(old);
   this.root.add(mesh);this.cells.set(j.key,{mesh,step:j.step,kz:j.kz});
  }
  for(let kz=k0;kz<=k1;kz++)if(!this.complete.has(kz)){
   let all=true;for(const side of [-1,1])for(let band=0;band<BANDS.length;band++)if(!this.cells.has(side+':'+band+':'+kz))all=false;
   if(all){this.complete.add(kz);dirty=true;}
  }
  if(dirty)setFarMask(z=>this.complete.has(Math.floor(z/CELLZ)));
  this.updateVegetation(cam,force);
 }
 drop(c){c.mesh.removeFromParent();c.mesh.geometry.dispose();}

 // ── vegetation ──
 vegCell(i,j){
  const out=[],x0=i*VCELL,z0=j*VCELL,g=13;
  for(let gx=0;gx<VCELL;gx+=g)for(let gz=0;gz<VCELL;gz+=g){
   const s=rnd(i*31+gx,j*17+gz,1),x=x0+gx+rnd(gx,gz,i+j*7)*g,z=z0+gz+rnd(gz,gx,i*3-j)*g;
   const a=Math.abs(x-roadX(z));if(a<16)continue;
   let near=Infinity;for(const r of this.roads)near=Math.min(near,r.dist(x,z));if(near<9)continue;
   const forest=smooth(.05,.38,n2(x/260,z/260,305)),wild=smooth(500,1000,a);
   const dens=.025+.05*forest+.42*forest*wild;
   const pick=rnd(x,z,3);if(pick>dens+.09)continue;
   if(!featureClear(x,z,5))continue;
   const y=heightAt(x,z),sl=Math.hypot(heightAt(x+3,z)-y,heightAt(x,z+3)-y)/3;
   const rise=y-heightAt(roadX(z),z);
   if(sl>.85||rise>430){if(pick<.05)out.push({k:'rock',x,y,z,s:1.4+s*3,c:ROCK[Math.floor(s*3)]});continue;}
   if(pick<dens)out.push({k:wild>.5||s<.5?'pine':'juniper',x,y,z,s:.75+s*.7,c:(wild>.5||s<.5?PINE:SCRUB)[Math.floor(s*4)]});
   else if(pick<dens+.06)out.push({k:'shrub',x,y,z,s:.6+s*.8,c:SCRUB[Math.floor(s*4)]});
   else out.push({k:'rock',x,y,z,s:.4+s*1.2,c:ROCK[Math.floor(s*3)]});
  }
  return out;
 }
 updateVegetation(cam,force){
  this.vegWait-=1;if(this.vegWait>0&&!force)return;this.vegWait=10;
  const R=this.lite()?800:1500,ci=Math.floor(cam.x/VCELL),cj=Math.floor(cam.z/VCELL),n=Math.ceil(R/VCELL);
  const want=new Set();let built=0;
  for(let i=ci-n;i<=ci+n;i++)for(let j=cj-n;j<=cj+n;j++){
   const dx=Math.max(0,Math.abs((i+.5)*VCELL-cam.x)-VCELL/2),dz=Math.max(0,Math.abs((j+.5)*VCELL-cam.z)-VCELL/2);
   if(dx*dx+dz*dz>R*R)continue;
   const key=i+':'+j;
   if(!this.veg.has(key)){if(!force&&built>=3)continue;this.veg.set(key,this.vegCell(i,j));built++;}
   want.add(key);
  }
  for(const key of this.veg.keys())if(!want.has(key))this.veg.delete(key);
  const sig=[...want].join('|');if(sig===this.vegKey)return;this.vegKey=sig;
  if(built)this.vegWait=2;      // still filling in: come back soon
  const M=this.meshes,count={cone:0,trunk:0,blob:0,rock:0},m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),p=new THREE.Vector3(),sc=new THREE.Vector3(),c=new THREE.Color();
  const put=(name,x,y,z,sx,sy,sz,yaw,hex)=>{const mesh=M[name];if(count[name]>=mesh.instanceMatrix.count)return;e.set(0,yaw,0);q.setFromEuler(e);m.compose(p.set(x,y,z),q,sc.set(sx,sy,sz));mesh.setMatrixAt(count[name],m);mesh.setColorAt(count[name],c.setHex(hex));count[name]++;};
  for(const key of want)for(const t of this.veg.get(key)){
   const yaw=(t.x*7.3+t.z*3.1)%6.28;
   if(t.k==='pine'){const h=7*t.s+3;put('trunk',t.x,t.y-.2,t.z,.22*t.s,h*.35,.22*t.s,0,0x5a4431);put('cone',t.x,t.y+h*.22,t.z,1.9*t.s,h*.55,1.9*t.s,yaw,t.c);put('cone',t.x,t.y+h*.5,t.z,1.35*t.s,h*.5,1.35*t.s,yaw+1,t.c);}
   else if(t.k==='juniper'){put('trunk',t.x,t.y-.2,t.z,.2*t.s,1.6*t.s,.2*t.s,0,0x5f4a36);put('blob',t.x,t.y+2.2*t.s,t.z,2*t.s,1.6*t.s,2*t.s,yaw,t.c);}
   else if(t.k==='shrub')put('blob',t.x,t.y+.35*t.s,t.z,.9*t.s,.6*t.s,.9*t.s,yaw,t.c);
   else put('rock',t.x,t.y+.1*t.s,t.z,t.s*1.1,t.s*.7,t.s,yaw,t.c);
  }
  for(const [name,mesh]of Object.entries(M)){mesh.count=count[name];mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 }
 dispose(){
  setFarMask(null);
  for(const c of this.cells.values())this.drop(c);this.cells.clear();this.veg.clear();this.complete.clear();
  this.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.isMesh)o.geometry.dispose();});
  for(const m of this.vegMats)m.dispose();this.roadMat.dispose();this.ownMat?.dispose();
  this.root.removeFromParent();
 }
}
