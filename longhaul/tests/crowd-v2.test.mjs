import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
globalThis.Audio??=class{play(){return Promise.resolve();}pause(){}load(){}removeAttribute(){}};
import { Npcs } from '../js/npc/index.js';
import { circleFree } from '../js/core/collide.js';
import { heightAt, setSeed } from '../js/world/terrain.js';
import { PrologueWorld } from '../js/campaign/v2/sites.js';
import { crossingIsClear, JAYWALK_PATHS, pathsFor, SCHOOL_PATHS } from '../js/campaign/v2/pedestrian-paths.js';
import { CROSS, HALF, HIGH } from '../js/campaign/v2/streets.js';
import { Crowd } from '../js/campaign/v2/crowd.js';
const canvas=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={createElement:()=>({getContext:()=>canvas})};
setSeed(19112112);
const root=new Group(),me={pos:new Vector3()},barks=[];
const npcs=new Npcs({root,getColliders:(x,z,r)=>{
 const colliders=[];world.colliders(x,z,r,colliders);npcs.colliders(x,z,r,colliders);
 return colliders;
}});
npcs.setCrowdDetail(true);
const world=new PrologueWorld({root,npcs,player:()=>me});world.bind();world.build();
const {school,drywell}=world.sites;
me.pos.set(school.x,school.y,school.z-30);
const crowd=new Crowd({npcs,root,player:()=>me,listener:()=>me.pos,opening:()=>false,clip:(src,o)=>{barks.push({src,...o});return {setVolume(){},stop(){}};}},[school,drywell]);
// Westhaven's centre street stops at the school's front gate and starts again behind it (school/layout.js)
const roadIn=campus=>(x,z)=>HIGH.some(h=>Math.abs(x-h)<HALF-.12&&Math.abs(z)<=90&&!(campus&&h===0&&Math.abs(z)<55-HALF+.12))||CROSS.some(c=>Math.abs(z-c)<HALF-.12&&Math.abs(x)<=100);
const inRoad=roadIn(true);
for(const site of [school,drywell]){
 const routes=[...pathsFor(site===school?0:1),...JAYWALK_PATHS,...(site===school?SCHOOL_PATHS:[])],inRoad=roadIn(site===school);
 for(const route of routes)for(const [i,a]of route.points.entries()){
  const b=route.points[(i+1)%route.points.length],samples=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*5);
  for(let j=0;j<=samples;j++){
   const lx=a.x+(b.x-a.x)*j/samples,lz=a.z+(b.z-a.z)*j/samples;
   const x=site.x+lx,z=site.z+lz,y=heightAt(x,z);
   assert(circleFree(x,z,.29,world.solids,y+.12,y+1.6),route.id+' has static clearance at '+lx+','+lz);
   assert(a.crossing||!inRoad(lx,lz),route.id+' enters a road outside a designated crossing at '+lx+','+lz);
  }
 }
}
const fromCurb={x:-76,z:-20},toCurb={x:-65,z:-20};
assert(!crossingIsClear(fromCurb,toCurb,[{pos:{x:-72,z:-39},vel:{z:5}}]));
assert(crossingIsClear(fromCurb,toCurb,[{pos:{x:-72,z:-39},vel:{z:-5}}]));
crowd.update(1/30,{school:true});
const town=crowd.towns[0];
assert(town.on&&!crowd.towns[1].on,'only the nearby town fills');
assert(npcs.list.length>=45&&npcs.list.length<=80,'a busy town: '+npcs.list.length+' people');
const walkers=town.people.filter(e=>e.path);
const crowdMesh=walkers[0].n.rig.crowdMesh;
assert(crowdMesh?.isSkinnedMesh&&crowdMesh.geometry.attributes.position.count<2300,'nearby crowd uses a compact skinned mesh');
assert(new Set(npcs.list.map(n=>n.rig.colors.shirt)).size>=5,'wardrobe varies across the crowd');
let released=false;crowdMesh.geometry.addEventListener('dispose',()=>{released=true;});
const travel=new Map(walkers.map(e=>[e,{last:e.n.pos.clone(),distance:0}]));
assert.equal(walkers.filter(e=>e.kind==='jaywalk').length,2);
const speakers=town.people.find(e=>e.kind==='group').g.members;
const poses=new Set(),gazes=new Set(),gestures=new Set(),jaywalked=new Set();
assert(town.dogs.some(d=>d.owner)&&town.dogs.some(d=>d.yard),'dogs on leads and in the front yards');
for(let i=0;i<30*150;i++){
 crowd.update(1/30,{school:true});npcs.update(1/30,{playerPos:me.pos,viewPos:me.pos});
 for(const walker of walkers){
  assert(!walker.n.order?.run,'ambient pedestrians walk');
  const progress=travel.get(walker);
  progress.distance+=progress.last.distanceTo(walker.n.pos);
  progress.last.copy(walker.n.pos);
  const x=walker.n.pos.x-school.x,z=walker.n.pos.z-school.z;
  const edge=walker.path.points[(walker.cursor+walker.path.points.length-1)%walker.path.points.length];
  assert(!inRoad(x,z)||edge.crossing,'pedestrian never cuts through a road');
  if(inRoad(x,z)&&edge.crossing==='jaywalk')jaywalked.add(walker.n);
 }
 const speaker=speakers.find(n=>n.talkUntil>n.animT);
 if(speaker){poses.add(speaker.rig.elbows[0].rotation.x.toFixed(2));gestures.add(speaker.talkGesture);}
 for(const n of speakers)if(n.attention?.person===speaker&&n!==speaker)gazes.add(n.rig.head.rotation.y.toFixed(2));
}
assert(walkers.filter(e=>travel.get(e).distance>30).length>=walkers.length*.85,'pedestrians cover their assigned routes with real collision');
assert.equal(jaywalked.size,2,'only the two assigned jaywalkers use unmarked crossings');
assert(poses.size>15&&gestures.size===3&&gazes.size>8,'conversations animate varied arm gestures and listener gaze');
const waiting=town.people.filter(e=>e.kind==='waiting').flatMap(e=>e.g.members);
assert(waiting.every(n=>Math.abs(n.pos.x-school.x)>6&&n.pos.z-school.z<-22),'waiting students leave the school entrance clear');
// a yard dog barks at you when you walk up to its fence (in bursts, with pauses), louder the closer you are
const yard=town.dogs.find(d=>d.yard);me.pos.set(yard.house.x,0,yard.house.z-14);barks.length=0;
for(let i=0;i<30*4;i++)crowd.update(1/30,{school:true});const far=barks.length?Math.max(...barks.map(b=>b.volume)):0;
me.pos.set(yard.house.x,0,yard.house.z-10.6);barks.length=0;for(let i=0;i<30*8;i++)crowd.update(1/30,{school:true});const near=Math.max(...barks.map(b=>b.volume));
assert(barks.length>=2&&barks.every(b=>/dog_bark_quick/.test(b.src)),'quick barks at you');assert(near>far,'louder up close ('+far.toFixed(2)+' -> '+near.toFixed(2)+')');
assert(town.people.filter(e=>e.kind==='sit').every(e=>e.n.perch),'bench sitters stay seated');
me.pos.set(school.x,school.y,school.z-1000);crowd.update(1/30);assert.equal(npcs.list.length,0,'leaving town clears the crowd');assert.equal(root.children.filter(c=>c.name==='Dog'||c.isLine).length,0,'and its dogs');
assert(released,'streaming out a crowd model frees its geometry');
world.dispose();
console.log('crowd v2: both towns have clear dedicated routes, only assigned jaywalkers use unmarked crossings, and conversations animate speakers and listeners');
