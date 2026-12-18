// Ambient townspeople follow authored sidewalk circuits and gather in small groups.
import * as THREE from 'three';
import { circleFree } from '../../core/collide.js';
import { heightAt } from '../../world/terrain.js';
import { TOWN_PLANS } from './streets.js';
import { crossingIsClear, JAYWALK_PATHS, pathsFor, SCHOOL_FRONT, SCHOOL_PATHS } from './pedestrian-paths.js';
import { updateConversation } from '../../npc/conversation.js';
import { Dog, leash } from './dogs.js';
const FIRST=['Ana','Ben','Cora','Dale','Edie','Finn','Gail','Hank','Iris','Jack','Kate','Leo','Mae','Ned','Opal','Pete','Rhea','Sid','Tess','Uri','Vera','Walt','Yara','Zeke','Bo','Cass','Dot','Gus','Hal','Lou'];
const NEAR=360,FAR=460;
const rnd=s=>{const x=Math.sin(s*78.233+21.7)*43758.5453;return x-Math.floor(x);};
// public benches (outdoor-furniture PUBLIC_BENCHES); in Westhaven the school's courtyard benches (school/grounds.js)
const BENCHES=[[-57,-37],[57,-37],[-57,21],[57,21]],SCHOOL_BENCHES=[[-44,-15],[44,-15],[-14,-31],[14,-31]];
// The front yards that have a dog behind the fence (index into HOUSES), and how far a dog notices you
const YARD_DOGS=[0,2,3],NOTICE_YARD=15,NOTICE_LEAD=5,BARK_QUICK='audio/sfx/dog_bark_quick.mp3';

export class Crowd {
 constructor(ctx,sites){this.ctx=ctx;this.towns=sites.map((s,i)=>({s,i,on:false,people:[],dogs:[]}));this.serial=0;}
 update(dt,{paused=false,school=false}={}){
  const p=this.ctx.player().pos;
  for(const t of this.towns){
   const d=Math.hypot(p.x-t.s.x,p.z-t.s.z);
   if(!t.on&&d<NEAR)this.fill(t,school&&t.i===0);else if(t.on&&d>FAR)this.empty(t);
   if(t.on&&!paused)for(const e of [...t.people])this.think(t,e,dt);
   if(t.on)this.dogs(t,dt);
  }
 }
 spawn(t,x,z,age,role='local'){
  const i=this.serial++,seed=1200+t.i*400+i;
  return this.ctx.npcs.spawn({id:`lh2:crowd:${t.i}:${i}`,name:FIRST[seed%FIRST.length],role,seed,x:t.s.x+x,z:t.s.z+z,age});
 }
 fill(t,school){
  t.on=true;const lite=!!this.ctx.npcs.lite,k=lite?.5:1,s=t.s;
  const walkers=Math.round((t.i===0?20:12)*k);
  for(let j=0;j<walkers;j++){
   const jaywalk=j<(t.i===0&&!lite?2:1);
   const routes=pathsFor(t.i),path=jaywalk?JAYWALK_PATHS[j]:routes[(j+t.i*3)%routes.length];
   const e=this.addWalker(t,path,j,18+Math.floor(rnd(j+1)*60),jaywalk?'jaywalk':'walk');
   if(e&&!jaywalk&&j%5===2&&this.ctx.root){
    e.dog=new Dog(this.ctx.root,{breed:j+t.i*3,x:e.n.pos.x+.4,z:e.n.pos.z});
    e.lead=leash(this.ctx.root);t.dogs.push({dog:e.dog,owner:e,quiet:0});
   }
  }
  // groups talking
  const GROUPS=TOWN_PLANS[t.i].groups;
  for(const [gx,gz,count] of GROUPS.slice(0,Math.ceil(GROUPS.length*k))){
   const g={members:[],t:rnd(gx)*2,speaker:-1};
   for(let m=0;m<count;m++){
    const a=m/count*Math.PI*2+rnd(gz+m),n=this.spawn(t,gx+Math.sin(a)*.8,gz+Math.cos(a)*.8,22+Math.floor(rnd(gx+m)*45));
    n.lookAt?.({x:s.x+gx,z:s.z+gz});g.members.push(n);
   }
   t.people.push({kind:'group',g});
  }
  // benches: one or two sitting, chatting or watching the street
  (t.i===0?SCHOOL_BENCHES:BENCHES).forEach(([bx,bz],b)=>{
   const g={members:[],t:2+b,speaker:-1};
   for(const side of b%2?[-.55]:[-.55,.55]){
    const n=this.spawn(t,bx+side,bz-.7,35+Math.floor(rnd(b+side)*40));
    n.sitOn?.({x:s.x+bx+side,y:s.y+.6,z:s.z+bz+.05,yaw:Math.PI,out:{x:s.x+bx+side,z:s.z+bz-.8}},b%2?'lean':'chat',side<0?-.8:.8);
    g.members.push(n);t.people.push({n,kind:'sit'});
   }
   if(g.members.length>1)t.people.push({kind:'seated-group',g});
  });
  // dogs behind the front-yard fences
  if(this.ctx.root)for(const h of YARD_DOGS){
   const H=TOWN_PLANS[t.i].houses;if(!H[h])continue;
   const [hx,hz]=H[h],yard={x0:hx-7,x1:hx+6.5,z0:hz-9.2,z1:hz-7.6};
   const dog=new Dog(this.ctx.root,{breed:h*2+1+t.i,x:s.x+hx,z:s.z+(yard.z0+yard.z1)/2,yaw:Math.PI});
   t.dogs.push({dog,yard,house:{x:s.x+hx,z:s.z+hz},next:0,target:null,quiet:0,burst:0});
  }
  if(school){
   for(let j=0;j<Math.round(6*k);j++)this.addWalker(t,SCHOOL_PATHS[j%2],j,14+j%4,'student');
   for(const [spot,[fx,fz]]of SCHOOL_FRONT.entries()){
    const g={members:[],t:1+spot,speaker:-1};
    for(const side of [-1,1]){
     const n=this.spawn(t,fx+side*.55,fz,15,'walker');
     n.lookAt?.({x:s.x+fx,z:s.z+fz});g.members.push(n);
    }
    t.people.push({kind:'waiting',g});
   }
  }
 }
 empty(t){
  for(const e of t.people){
   if(e.g&&e.kind!=='seated-group')for(const n of e.g.members)this.ctx.npcs.remove(n);
   if(e.n)this.ctx.npcs.remove(e.n);
   e.lead?.line.removeFromParent();
  }
  for(const d of t.dogs)d.dog.dispose();
  t.people=[];t.dogs=[];t.on=false;
 }
 addWalker(t,path,j,age,kind){
  // Never spawn in the road. Stagger people sharing a route over its sidewalk edges.
  const edges=path.points.map((p,i)=>i).filter(i=>!path.points[i].crossing);
  const pick=Math.floor(rnd(j*5+t.i*11)*edges.length);
  for(let attempt=0;attempt<edges.length*4;attempt++){
   const i=edges[(pick+attempt)%edges.length];
   const a=path.points[i],b=path.points[(i+1)%path.points.length];
   const u=.16+rnd(j+24+attempt*31)*.68;
   const x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u;
   const worldX=t.s.x+x,worldZ=t.s.z+z,y=heightAt(worldX,worldZ);
   const nearby=this.ctx.npcs.getColliders?.(worldX,worldZ,2)||[];
   if(!circleFree(worldX,worldZ,.62,nearby,y+.12,y+1.6))continue;
   const n=this.spawn(t,x,z,age);
   n.lookAt?.({x:t.s.x+b.x,z:t.s.z+b.z});n.sync?.();
   const entry={n,kind,path,cursor:(i+1)%path.points.length,wait:rnd(j+3)*1.5};
   t.people.push(entry);return entry;
  }
  return null;
 }
 listener(){return this.ctx.listener?.()||this.ctx.player().pos;}
 // Dogs: walked dogs keep to their walker's side; yard dogs patrol the fence and rush it when someone comes near.
 // Out of the opening a dog that notices you barks at you, louder the closer you are; the opening stays quiet.
 dogs(t,dt){
  const L=this.listener(),opening=!!this.ctx.opening?.(),hand=new THREE.Vector3(),collar=new THREE.Vector3();
  for(const d of t.dogs){
   const dog=d.dog,dl=Math.hypot(L.x-dog.pos.x,L.z-dog.pos.z);
   if(d.owner){
    const n=d.owner.n,c=Math.cos(n.yaw),sn=Math.sin(n.yaw);
    // ahead and to the walker's right, sniffing about when they stop
    const tx=n.pos.x-c*.9+sn*.7,tz=n.pos.z+sn*.9+c*.7;
    dog.moveTowards(tx,tz,dt,n.arrived?.6:2.4,n.arrived?.6:.25);
    if(dog.speed<.1&&n.arrived)dog.face(n.pos.x+Math.sin(n.yaw)*3,n.pos.z+Math.cos(n.yaw)*3,dt*.3);
    hand.set(n.pos.x-c*.24,n.pos.y+.82,n.pos.z+sn*.24);d.owner.lead.update(hand,dog.collar(collar));
   }else{
    const y=d.yard,lx=L.x-t.s.x;
    if(dl<NOTICE_YARD){
     // to the fence, level with whoever it is, and bark
     const fx=Math.max(y.x0,Math.min(y.x1,lx)),k=t.s;dog.moveTowards(k.x+fx,k.z+y.z0,dt,3.2,.2);
     if(dog.speed<.4)dog.face(L.x,L.z,dt);
     dog.excite=Math.min(1,dog.excite+dt);
    }else if((d.next-=dt)<=0||!d.target){
     d.next=3+Math.random()*6;d.target={x:t.s.x+y.x0+Math.random()*(y.x1-y.x0),z:t.s.z+y.z0+Math.random()*(y.z1-y.z0)};
    }else dog.moveTowards(d.target.x,d.target.z,dt,1.1,.3);
   }
   // barking
   const notice=d.owner?NOTICE_LEAD:NOTICE_YARD;
   if((d.quiet-=dt)<=0){
    if(!opening&&dl<notice){
     dog.bark();
     const v=.7*Math.pow(Math.max(0,1-dl/(notice*1.6)),1.4);
     if(v>.02)this.ctx.clip?.(BARK_QUICK,{volume:v});
     // in bursts: two to four barks, then a breath
     d.burst=(d.burst||0)+1;d.quiet=d.burst<2+Math.floor(Math.random()*3)?.45+Math.random()*.35:(d.burst=0,1.8+Math.random()*2.5);
    }else d.quiet=.5;
   }
   dog.update(dt);
  }
 }
 think(t,e,dt){
  if(e.g){updateConversation(e.g,dt,{reposition:e.kind!=='seated-group'});return;}
  if(e.kind==='sit'||e.n.fly||e.n.state==='down')return;
  const n=e.n, points=e.path.points, toWorld=p=>({x:t.s.x+p.x,z:t.s.z+p.z});
  const target=toWorld(points[e.cursor]);
  if(n.order)return;
  if(e.walking){
   if(Math.hypot(target.x-n.pos.x,target.z-n.pos.z)>.25){
    n.walkTo?.(target.x,target.z,{arrive:.09,keepPath:true});return;
   }
   const arrived=points[e.cursor];
   e.cursor=(e.cursor+1)%points.length;
   e.walking=false;
   e.wait=arrived.crossing?.8+Math.random()*.8:.12+Math.random()*.3;
  }
  const from=points[(e.cursor+points.length-1)%points.length];
  if((e.wait-=dt)>0)return;
  const next=toWorld(points[e.cursor]);
  if(from.crossing){
   const start=toWorld(from);
   if(!crossingIsClear(start,next,this.ctx.vehicles?.list||[])){
    const acrossX=start.x!==next.x;
    e.lookSide=-(e.lookSide??1);
    n.lookAt?.({x:start.x+(acrossX?0:e.lookSide),z:start.z+(acrossX?e.lookSide:0)});
    e.wait=.55;return;
   }
  }
  n.walkTo?.(next.x,next.z,{arrive:.09,keepPath:true});
  e.walking=true;
 }
 dispose(){for(const t of this.towns)if(t.on)this.empty(t);}
}
