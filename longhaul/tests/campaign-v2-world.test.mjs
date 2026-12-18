import assert from 'node:assert/strict';
import {readFileSync}from'node:fs';
import * as THREE from 'three';
const c2=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={body:{append(){}},createElement:()=>({width:0,height:0,getContext:()=>c2,setAttribute(){},append(){},remove(){},hidden:false,style:{},dataset:{}})};
const {setSeed,heightAt,surfaceAt}=await import('../js/world/terrain.js');
const {PrologueCampaign}=await import('../js/campaign/v2/index.js');
const {trafficControl}=await import('../js/campaign/v2/traffic.js');
const {circleFree}=await import('../js/core/collide.js');
const {Cinematics}=await import('../js/campaign/v2/cinematics.js');
setSeed(19112112);
const root=new THREE.Group(),camera=new THREE.PerspectiveCamera(70),p={pos:new THREE.Vector3(),speed:0,onFoot:true},people=[];
let time=.4,dialogue=null;
const ctx={root,camera,npcs:{spawn:s=>{const n={...s,mesh:new THREE.Group(),pos:new THREE.Vector3(s.x,heightAt(s.x,s.z),s.z),talkFor(){},enterVehicle(){}};people.push(n);return n;},remove:n=>people.splice(people.indexOf(n),1)},vehicles:{list:[]},truck:()=>null,player:()=>p,teleport:(x,z)=>p.pos.set(x,heightAt(x,z),z),move:(x,z)=>p.pos.set(x,heightAt(x,z),z),setTime:t=>time=t,time:()=>time,yaw:()=>0,reducedMotion:()=>false,releaseInput(){},snapCamera(){},notify(){},sfx(){},stopVoice(){},speaking:()=>false,say(){},wound(){},sleepAtHome:wake=>{wake();return true;},dialogue:s=>{dialogue=s;}};
const camp=new PrologueCampaign(ctx,JSON.parse(readFileSync(new URL('../story/campaign-v2/campaign_data.json',import.meta.url))));
camp.bindPlaces();camp.begin(null,{fresh:true});
assert(camp.opening,'fresh campaign opens in the town, not a classroom scene');
camp.finishOpening(true);for(let i=0;i<12;i++){camp.applyCamera(.1);camp.update(.1);}
assert(!camp.opening&&camp.st.openingSeen);
assert.equal(camp.film.title.textContent,'Prologue');
assert(camp.inputLocked&&camp.st.prologueTitlePending,'Prologue title plays before P01 accepts input');
const titleSave=camp.serialize();
camp.end();camp.bindPlaces();camp.begin(titleSave,{fresh:false});
camp.traffic.update=()=>{}; // Vehicle/NPC integration is exercised in traffic-v2.test.mjs.
assert.equal(camp.film.title.textContent,'Prologue','reloading during the title completes the title before giving control');
assert(camp.inputLocked&&!camp.opening);
for(let i=0;i<33;i++){camp.applyCamera(.1);camp.update(.1);}
assert(!camp.inputLocked&&!camp.st.prologueTitlePending&&camp.film.root.hidden);
assert(!camp.scene,'opening hands control to the guided school visit');
assert(camp.schoolTour.active);assert(!camp.enterQueuedScene('seat'),'guide owns P01 entry rather than an inspect button');
assert.equal(camp.world.objects.get('P01:friends').mesh.userData.target.actions().length,0);
const {x:picnicX,y:picnicY,z:picnicZ}=camp.world.objects.get('P01:friends').pos;
const clearAt=(x,z,y,r=.06)=>circleFree(picnicX+x,picnicZ+z,r,camp.world.solids,picnicY+y,picnicY+y+.02);
assert(clearAt(0,-.7,-.6),'the space below the picnic table stays clear of invisible collision');
assert(!clearAt(0,-.7,.02),'the picnic tabletop has collision at its actual height');
for(const side of [-1,1])assert(!clearAt(side*1.73,-1.24,-.67),'each table trestle has collision near its footing');
for(const seat of Object.values(camp.world.benchSeats)){
 assert(!circleFree(seat.x,seat.z,.06,camp.world.solids,seat.y-.03,seat.y),'each authored seat sits on a bench');
 assert(circleFree(seat.out.x,seat.out.z,.3,camp.world.solids,seat.y-.45,seat.y+1),'actors can step away from their bench');
}
// Full real-NPC P01 traversal and save/intro timing live in school-tour-v2.test.mjs.
// This fixture continues to exercise every later prologue inspection against real geometry.
camp.end();camp.bindPlaces();camp.begin({schema:2,mission:'P02',done:{P01:true},openingSeen:true},{fresh:false});camp.grace=0;
camp.traffic.update=()=>{};
assert.equal(camp.world.objects.size,27); // all interactables are real registered meshes
const s=camp.places.school;assert.equal(surfaceAt(s.x,s.z),'concrete');
assert(camp.world.plan.routes.some(r=>r.name==='Highway 9'));
assert(camp.world.solids.length>130,'two towns have actual enterable buildings and walls');
// Simulate a restored save that finished P01, before travelling to P02.
camp.st.intermission={phase:'home',drove:false};
assert.equal(camp.currentObject().label,'Cal’s bed');
assert(!camp.intermission.sleep(),'cannot sleep from outside the house');
camp.startScene('P02.A');assert(!camp.scene,'cannot enter the mission early');
const bed=camp.intermission.bed;
p.pos.set(bed.pos.x,bed.pos.y-.65,bed.pos.z-1.5);
bed.mesh.userData.target.actions()[0].run();
assert.equal(camp.st.intermission.phase,'travel','actual bed action wakes the player into the travel objective');
assert(camp.mapPins().some(pin=>pin.current&&pin.name==='Service Depot parking'));
const parking=camp.intermission.depotParking.pos;
p.pos.copy(parking);
camp.update(.1);
assert(camp.st.intermission,'walking to the depot does not count');
p.vehicle={};p.onFoot=false;p.speed=3;
p.pos.set(parking.x-60,parking.y,parking.z);
camp.update(.1);assert(camp.st.intermission.drove,'must drive from outside the parking area');
p.pos.copy(parking);
camp.update(.1);assert(camp.st.intermission,'must slow down at the depot');
p.speed=0;camp.update(.1);
assert.equal(camp.st.intermission,null,'parking at the depot unlocks P02');
assert(p.pos.distanceTo(parking)<.001,'arrival does not teleport the player');
p.vehicle=null;p.onFoot=true;
let actions=0;
for(let guard=0;guard<100&&!camp.st.ended;guard++){
 if(camp.st.intermission){
  assert.equal(camp.st.mission,'P03','the emergency in P04 follows directly');
  assert.equal(camp.st.intermission.phase,'home');
  p.pos.set(bed.pos.x,bed.pos.y-.65,bed.pos.z-1.5);
  assert(camp.intermission.sleep());
  p.pos.copy(camp.intermission.schoolEntrance.pos);
  for(let i=0;i<20&&camp.st.intermission;i++)camp.update(.1);
  assert.equal(camp.st.intermission,null,'P03 begins on return to school after sleep');
 }
 if(camp.transition){for(let i=0;i<35;i++)camp.update(.1);}
 if(camp.st.queue.length){
  const id=camp.st.queue[0];camp.startScene(id);camp.update(.25);camp.applyCamera(.25);assert(camp.cinema.active);camp.finishScene(true);for(let i=0;i<12;i++){camp.applyCamera(.1);camp.update(.1);}assert.equal(camera.fov,70);continue;
 }
 const id=camp.st.required.find(id=>!camp.st.facts[camp.st.mission+':'+id]);assert(id);
 const o=camp.world.objects.get(camp.st.mission+':'+id);
 if(o.requiresMapDoor)camp.world.mapDoor.setOpen(true,true,false);
 let found=false;
 for(const [dx,dz]of [[0,-1.3],[1.3,0],[0,1.3],[-1.3,0],[.9,.9],[-.9,-.9]]){
  p.pos.set(o.pos.x+dx,heightAt(o.pos.x+dx,o.pos.z+dz),o.pos.z+dz);
  if(camp.visible(o)&&circleFree(p.pos.x,p.pos.z,.32,camp.world.solids,p.pos.y+.05,p.pos.y+1.7)){found=true;break;}
 }
 assert(found,'reachable inspection position for '+id);
 camp.inspect(id);assert(dialogue,'inspection has a readable interaction '+id);dialogue.onChoose(id==='sources'?'names':'continue');dialogue=null;actions++;
}
assert(camp.st.ended,'later prologue missions complete using their real inspection callbacks');assert.equal(actions,20); // P01's six story facts are experienced with NPCs in school-tour-v2.test.mjs.
const saved=camp.serialize();camp.end();assert.equal(root.children.length,0);assert.equal(people.length,0);
const moving=new THREE.Vector3(0,heightAt(0,0),0),cin=new Cinematics(camera);cin.begin(()=>moving);cin.update(.1);const old=camera.position.clone();moving.z+=1;cin.update(.1);assert(camera.position.distanceTo(old)>0,'camera follows actual moving subject');cin.end();assert.equal(camera.fov,70);
assert(trafficControl({pos:{x:0,z:0},yaw:0,speed:10},{x:0,z:30},[{pos:{x:0,z:9}}]).throttle<0,'traffic brakes for a road user');
assert(trafficControl({pos:{x:0,z:0},yaw:0,speed:0},{x:0,z:30},[]).throttle>0);
console.log('campaign v2 world: guided school gate plus 20 later prologue interactions, town collision/road ground, moving camera/restore, cleanup and traffic braking pass');
