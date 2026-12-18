import * as THREE from 'three';
import { addOccluder } from '../../../core/targets.js';
// The construction kit for the campus. Everything static is written into per-material, per-layer, per-cell vertex
// buckets and merged into one mesh each at flush(): thousands of real pieces (mullions, locker vents, ceiling tees,
// desk legs) for a few dozen draw calls. Coordinates are site-local metres with the finished floor at y = 0.
//  · UVs are metres along the face's own axes divided by the surface's repeat size (pbr.js SIZE), so textures run
//    continuously across adjoining pieces and keep real scale.
//  · Vertex colours tint neutral maps and carry wear: `grime` darkens the bottom half metre of walls (scuffs, splash
//    back), `jitter` varies a piece's tone a little so repeats don't read as copies.
//  · Layers: 'ext' (shell: casts shadows, blocks sight), 'wall' (interior partitions: blocks sight), 'int' (fixtures
//    and furniture), 'glass', 'ground' (receives shadow only). Interior layers can be hidden by distance.
const tmp=new THREE.Color();
const rnd=s=>{const x=Math.sin(s*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
export function lin(c){if(Array.isArray(c))return c;tmp.setHex(c);return [tmp.r,tmp.g,tmp.b];}

class Atlas{
 constructor(size,glow){this.size=size;this.glow=glow;this.pages=[];this.page();}
 page(){
  const c=document.createElement('canvas');c.width=c.height=this.size;const g=c.getContext('2d');
  if(g?.fillRect){g.fillStyle='#fff';g.fillRect(0,0,this.size,this.size);}
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;map.generateMipmaps=true;
  const material=this.glow?new THREE.MeshBasicMaterial({map,vertexColors:true,toneMapped:false})
   :new THREE.MeshStandardMaterial({map,roughness:.82,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  material.userData.size=[1,1];material.name='atlas'+(this.glow?':glow':'')+this.pages.length;
  // a real 2D context only (node tests stub the canvas): otherwise the cells stay blank
  const real=typeof g?.measureText==='function'&&typeof g.measureText('a')?.width==='number';
  const p={canvas:c,g:real?g:null,map,material,x:0,y:0,row:0};this.pages.push(p);return p;
 }
 alloc(w,h){
  w=Math.min(this.size,Math.ceil(w)+2);h=Math.min(this.size,Math.ceil(h)+2);
  let p=this.pages.at(-1);
  if(p.x+w>this.size){p.x=0;p.y+=p.row;p.row=0;}
  if(p.y+h>this.size){p=this.page();}
  const r={p,x:p.x+1,y:p.y+1,w:w-2,h:h-2};p.x+=w;p.row=Math.max(p.row,h);return r;
 }
}

export class Kit{
 constructor({cell=24}={}){this.cell=cell;this.layer='ext';this.buckets=new Map();this.paper=null;this.glow=null;this.seed=1;this.parts=new Map();}
 // how many pieces of each finish went in (the building record lists them as its details)
 count(m){this.parts.set(m.name,(this.parts.get(m.name)||0)+1);}
 bucket(m,x,z){
  const key=m.uuid+'|'+this.layer+'|'+Math.floor(x/this.cell)+','+Math.floor(z/this.cell);
  let b=this.buckets.get(key);if(!b){b={m,layer:this.layer,p:[],n:[],u:[],c:[],i:[]};this.buckets.set(key,b);}return b;
 }
 // one flat polygon (convex, in order); normal given or computed; uv from the face's axes in metres
 poly(m,pts,o={}){
  let n=o.n;if(!n){n=new THREE.Vector3().subVectors(pts[1],pts[0]).cross(new THREE.Vector3().subVectors(pts[2],pts[0])).normalize();}
  else{const f=new THREE.Vector3().subVectors(pts[1],pts[0]).cross(new THREE.Vector3().subVectors(pts[2],pts[0]));if(f.dot(n)<0)pts=[...pts].reverse();}
  const cx=pts.reduce((s,p)=>s+p.x,0)/pts.length,cz=pts.reduce((s,p)=>s+p.z,0)/pts.length;
  const b=this.bucket(m,cx,cz),size=m.userData.size||[1,1],base=b.p.length/3;
  let t1,t2;
  if(o.t1){t1=o.t1;t2=o.t2;}
  else if(Math.abs(n.y)>.7){t1=V(1,0,0);t2=V(0,0,n.y>0?-1:1);}
  else{t1=V(0,1,0).cross(n).normalize();t2=V(0,1,0);if(t1.lengthSq()<.1)t1=V(1,0,0);}
  const col=lin(o.c??0xffffff),[uo,vo]=o.uvo||[0,0],grime=o.grime||0,floor=o.floor||0,j=o.tone??1;
  for(const p of pts){
   b.p.push(p.x,p.y,p.z);b.n.push(n.x,n.y,n.z);
   if(o.uv){const q=o.uv(p);b.u.push(q[0],q[1]);}else b.u.push(p.dot(t1)/size[0]+uo,p.dot(t2)/size[1]+vo);
   let k=j;if(grime&&Math.abs(n.y)<.5){const h=p.y-floor;k*=1-grime*Math.max(0,Math.min(1,1-h/.55));}
   b.c.push(col[0]*k,col[1]*k,col[2]*k);
  }
  for(let i=1;i<pts.length-1;i++)b.i.push(base,base+i,base+i+1);
 }
 // a box from its centre, size and rotation (yaw about y, then pitch about x, roll about z). Options:
 //  c colour · skip 'py ny ...' faces left out · mats {px: material} per face · grime · jitter · uvo
 obox(m,cx,cy,cz,w,h,d,o={}){
  this.count(m);
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(o.pitch||0,o.yaw||0,o.roll||0,'YXZ'));
  const ctr=V(cx,cy,cz),hw=w/2,hh=h/2,hd=d/2;
  const P=(x,y,z)=>V(x,y,z).applyQuaternion(q).add(ctr),N=(x,y,z)=>V(x,y,z).applyQuaternion(q);
  const tone=o.jitter?1+(rnd(this.seed++)-.5)*2*o.jitter:(o.tone??1);
  const faces={
   px:[N(1,0,0),[P(hw,-hh,hd),P(hw,-hh,-hd),P(hw,hh,-hd),P(hw,hh,hd)]],
   nx:[N(-1,0,0),[P(-hw,-hh,-hd),P(-hw,-hh,hd),P(-hw,hh,hd),P(-hw,hh,-hd)]],
   py:[N(0,1,0),[P(-hw,hh,hd),P(hw,hh,hd),P(hw,hh,-hd),P(-hw,hh,-hd)]],
   ny:[N(0,-1,0),[P(-hw,-hh,-hd),P(hw,-hh,-hd),P(hw,-hh,hd),P(-hw,-hh,hd)]],
   pz:[N(0,0,1),[P(-hw,-hh,hd),P(hw,-hh,hd),P(hw,hh,hd),P(-hw,hh,hd)]],
   nz:[N(0,0,-1),[P(hw,-hh,-hd),P(-hw,-hh,-hd),P(-hw,hh,-hd),P(hw,hh,-hd)]],
  };
  const skip=o.skip||'';
  for(const [k,[n,pts]] of Object.entries(faces)){
   if(skip.includes(k))continue;
   const mat=o.mats?.[k]||m,c=o.cs?.[k]??o.c;
   // the scuffed foot of a wall gets its own row of vertices so the grime fades over half a metre, not the whole wall
   const split=o.grime&&Math.abs(n.y)<.5&&!o.pitch&&!o.roll&&cy-hh<(o.floor||0)+.5&&cy+hh>(o.floor||0)+.55;
   if(split){
    const ys=(o.floor||0)+.55,[a,b,cc,dd]=pts,lerp=(lo,hi)=>lo.clone().lerp(hi,(ys-lo.y)/(hi.y-lo.y));
    const e=lerp(a,dd),f=lerp(b,cc);
    this.poly(mat,[a,b,f,e],{...o,n,c,tone});this.poly(mat,[e,f,cc,dd],{...o,n,c,tone});
   }else this.poly(mat,pts,{...o,n,c,tone});
  }
 }
 // axis-aligned box by its corners
 box(m,x0,y0,z0,x1,y1,z1,o={}){
  if(x1<x0)[x0,x1]=[x1,x0];if(y1<y0)[y0,y1]=[y1,y0];if(z1<z0)[z0,z1]=[z1,z0];
  if(x1-x0<1e-4||y1-y0<1e-4||z1-z0<1e-4)return;
  this.obox(m,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0,o);
 }
 // a cylinder or cone frustum along y (or axis 'x'/'z'), smooth sides, optional caps
 cyl(m,x,y,z,r,h,o={}){
  this.count(m);
  const seg=o.seg||12,r2=o.r2??r,col=o.c??0xffffff,axis=o.axis||'y',caps=o.caps??true;
  const q=new THREE.Quaternion();if(axis==='x')q.setFromEuler(new THREE.Euler(0,0,-Math.PI/2));else if(axis==='z')q.setFromEuler(new THREE.Euler(Math.PI/2,0,0));
  if(o.yaw||o.pitch)q.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(o.pitch||0,o.yaw||0,0,'YXZ')));
  const base=V(x,y,z),P=(px,py,pz)=>V(px,py,pz).applyQuaternion(q).add(base);
  const b=this.bucket(m,x,z),size=m.userData.size||[1,1],c=lin(col),k=o.tone??1,start=b.p.length/3;
  const slope=(r-r2)/h;
  for(let i=0;i<=seg;i++){
   const a=i/seg*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a),n=V(ca,slope,sa).normalize().applyQuaternion(q);
   for(const [rr,yy] of [[r,0],[r2,h]]){const p=P(ca*rr,yy,sa*rr);b.p.push(p.x,p.y,p.z);b.n.push(n.x,n.y,n.z);b.u.push(a*r/size[0],yy/size[1]);b.c.push(c[0]*k,c[1]*k,c[2]*k);}
  }
  for(let i=0;i<seg;i++){const a=start+i*2;b.i.push(a,a+1,a+2,a+1,a+3,a+2);}
  if(caps){
   for(const [rr,yy,dir] of [[r2,h,1],[r,0,-1]]){
    if(rr<=0)continue;
    const pts=[];for(let i=0;i<seg;i++){const a=i/seg*Math.PI*2;pts.push(P(Math.cos(a)*rr,yy,Math.sin(a)*rr));}
    if(dir<0)pts.reverse();this.poly(m,pts,{c:col,tone:k,n:V(0,dir,0).applyQuaternion(q)});
   }
  }
 }
 // a profile [[across, up], …] (closed, counter-clockwise looking along the path) swept along straight segments of
 // a path [[x,y,z], …]: coping, gutters, handrails, kerbs. Flat-shaded, mitred at the joints, capped at the ends.
 sweep(m,profile,path,o={}){
  const pts=path.map(p=>Array.isArray(p)?V(...p):p),n=pts.length,frames=[];
  for(let i=0;i<n;i++){
   const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],dir=V(b.x-a.x,b.y-a.y,b.z-a.z).normalize();
   const up0=Math.abs(dir.y)>.95?V(1,0,0):V(0,1,0),side=new THREE.Vector3().crossVectors(dir,up0).normalize(),up=new THREE.Vector3().crossVectors(side,dir).normalize();
   let scale=1;if(i>0&&i<n-1){const d0=V(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y,pts[i].z-pts[i-1].z).normalize(),d1=V(pts[i+1].x-pts[i].x,pts[i+1].y-pts[i].y,pts[i+1].z-pts[i].z).normalize();scale=1/Math.max(.35,Math.cos(d0.angleTo(d1)/2));}
   frames.push(profile.map(([s,t])=>pts[i].clone().addScaledVector(side,s*scale).addScaledVector(up,t)));
  }
  const L=profile.length;
  for(let i=0;i<n-1;i++)for(let k=0;k<L;k++){
   const k2=(k+1)%L;if(o.open&&k2===0)continue;
   this.poly(m,[frames[i][k],frames[i+1][k],frames[i+1][k2],frames[i][k2]],{c:o.c,tone:o.tone,uvo:o.uvo,
    t1:V(pts[i+1].x-pts[i].x,pts[i+1].y-pts[i].y,pts[i+1].z-pts[i].z).normalize(),t2:V(0,1,0)});
  }
  if(o.caps!==false&&!o.open){
   const tri=THREE.ShapeUtils.triangulateShape(profile.map(([s,t])=>new THREE.Vector2(s,t)),[]);
   for(const [end,flip] of [[0,true],[n-1,false]])for(const [a,b,c] of tri){const f=frames[end];this.poly(m,flip?[f[c],f[b],f[a]]:[f[a],f[b],f[c]],{c:o.c,tone:o.tone});}
  }
 }
 // a printed or painted panel: draw(ctx, w, h) onto an atlas cell, shown as a quad centred at (x,y,z).
 // facing: '+x' '-x' '+z' '-z' '+y' (the side it is read from), or a yaw. glow: unlit (exit signs, screens).
 decal(x,y,z,w,h,facing,draw,o={}){
  const ppm=o.ppm||260,pw=Math.min(1024,w*ppm),ph=Math.min(1024,h*ppm);
  const at=o.glow?(this.glow||(this.glow=new Atlas(1024,true))):(this.paper||(this.paper=new Atlas(2048,false)));
  const r=at.alloc(pw,ph),g=r.p.g;
  if(g?.save){g.save();g.beginPath();g.rect(r.x,r.y,r.w,r.h);g.clip();g.translate(r.x,r.y);draw(g,r.w,r.h);g.restore();}
  const S=at.size,u0=r.x/S,u1=(r.x+r.w)/S,v0=1-(r.y+r.h)/S,v1=1-r.y/S;
  let right,n;
  if(typeof facing==='number'){n=V(Math.sin(facing),0,Math.cos(facing));right=V(Math.cos(facing),0,-Math.sin(facing));}
  else ({'+x':()=>{n=V(1,0,0);right=V(0,0,-1);},'-x':()=>{n=V(-1,0,0);right=V(0,0,1);},'+z':()=>{n=V(0,0,1);right=V(1,0,0);},'-z':()=>{n=V(0,0,-1);right=V(-1,0,0);},
   '+y':()=>{n=V(0,1,0);right=V(1,0,0);}})[facing]();
  const up=facing==='+y'?V(0,0,-1):V(0,1,0),c=V(x,y,z).addScaledVector(n,o.lift??.004);
  const p=(su,sv)=>c.clone().addScaledVector(right,su*w/2).addScaledVector(up,sv*h/2);
  const quad=[p(-1,-1),p(1,-1),p(1,1),p(-1,1)],uv=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]];let k=0;
  const keep=this.layer;if(o.layer)this.layer=o.layer;
  this.poly(r.p.material,quad,{n,c:o.c??0xffffff,uv:()=>uv[k++]});
  this.layer=keep;
 }
 // merge every bucket into meshes under parent (one child group per layer); returns {layers, meshes}
 flush(parent){
  for(const at of [this.paper,this.glow])if(at)for(const p of at.pages)p.map.needsUpdate=true;
  const layers={},meshes=[];
  for(const b of this.buckets.values()){
   if(!b.i.length)continue;
   const g=new THREE.BufferGeometry();
   g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));
   g.setAttribute('uv',new THREE.Float32BufferAttribute(b.u,2));g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));
   g.setIndex(b.p.length/3>65535?new THREE.Uint32BufferAttribute(b.i,1):new THREE.Uint16BufferAttribute(b.i,1));
   g.computeBoundingSphere();g.computeBoundingBox();
   const mesh=new THREE.Mesh(g,b.m);mesh.name=b.layer+' / '+b.m.name;
   mesh.castShadow=b.layer==='ext'&&!b.m.transparent;mesh.receiveShadow=b.layer!=='glass';mesh.userData.layer=b.layer;
   if(!layers[b.layer]){layers[b.layer]=new THREE.Group();layers[b.layer].name='campus:'+b.layer;parent.add(layers[b.layer]);}
   layers[b.layer].add(mesh);meshes.push(mesh);
   if(b.layer==='ext'||b.layer==='wall')addOccluder(mesh);
  }
  this.buckets.clear();
  return {layers,meshes};
 }
}
