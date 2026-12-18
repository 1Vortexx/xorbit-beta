import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {PrologueCampaign} from '../js/campaign/v2/index.js';
import {PrologueState} from '../js/campaign/v2/state.js';
import {Npcs} from '../js/npc/index.js';
import {heightAt,setSeed} from '../js/world/terrain.js';
import {resolveCircle} from '../js/core/collide.js';
import {readingSeconds,speakerName,finishSpokenLine} from '../js/campaign/v2/conversation.js';
import {OFFICE} from '../js/campaign/v2/school-wings.js';
import {STOPS} from '../js/campaign/v2/school/layout.js';
const canvas=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={body:{append(){}},createElement:()=>({width:0,height:0,getContext:()=>canvas,setAttribute(){},append(){},remove(){},style:{},dataset:{}})};
setSeed(19112112);
const data=JSON.parse(readFileSync(new URL('../story/campaign-v2/campaign_data.json',import.meta.url)));
const bench=data.missions[0].scenes.find(s=>s.id==='P01.B'),duration=bench.lines.reduce((n,l)=>n+readingSeconds(l),0);
assert(duration>=150&&duration<=215,'bench has a meaningful authored 2.5–3.5 minute conversation');assert(bench.lines.length>=35);
let state=new PrologueState();assert.equal(speakerName(state,'TAY',{}),'Tayla');
const intro=bench.lines.find(l=>l.introduces==='TAY');finishSpokenLine(state,intro);assert.equal(speakerName(state,'TAY',{TAY:'Tay'}),'Tay');assert.equal(speakerName(state,'TAYJ',{}),'TayJay');
state=new PrologueState(state.serialize());assert(state.introductions.TAY&&!state.introductions.TAYJ);
let camp,npcs,p,spoken=[],trace=[],paSounds=[],time=.4;
function setup(rec,pos){
 const root=new THREE.Group(),camera=new THREE.PerspectiveCamera(70);p={pos:pos?.clone()||new THREE.Vector3(),onFoot:true,speed:0};
 npcs=new Npcs({root,getColliders:(x,z,r)=>{const out=[];camp?.world.colliders(x,z,r,out);npcs.colliders(x,z,r,out);return out;}});
 const ctx={root,camera,npcs,vehicles:{list:[]},truck:()=>null,player:()=>p,time:()=>time,setTime:t=>time=t,reducedMotion:()=>false,
  teleport:(x,z)=>p.pos.set(x,heightAt(x,z),z),stagePlayer:(x,z)=>p.pos.set(x,heightAt(x,z),z),move:(x,z)=>p.pos.set(x,heightAt(x,z),z),
  notify(){},sfx:name=>{if(name.startsWith('school_pa'))paSounds.push(name);},releaseInput(){},snapCamera(){},stopVoice(){},speaking:()=>false,
  say:(name,text)=>{const r=camp.office?.receptionist;spoken.push({name,text,desk:r?.pos.clone(),atMic:r?.atMic,lamp:camp.world.schoolBuilding.receptionMicLamp.emissiveIntensity});},dialogue(){},wound(){}};
 camp=new PrologueCampaign(ctx,data);camp.bindPlaces();camp.begin(rec,{fresh:!rec});
 camp.traffic.update=camp.townLife.update=camp.crowd.update=()=>{};
 if(camp.opening){camp.finishOpening(true);for(let i=0;i<45;i++){camp.applyCamera(.1);camp.update(.1);}}
 camp.grace=0;camp.handoff=0;
 return camp;
}
setup();const school=camp.places.school;
let crumbs=[],lastPhase=null,reloadedBench=false,libraryVisited=false,busVisited=false;
let checkedIn=false,summoned=false,metInOffice=false,waited=false,reloaded=false,pointed=false,fullTay=false,shortTay=false,fullJay=false,shortJay=false,passedBoard=false,walked=0,pausedAt=null;
let walkedToMic=false,returnedFromMic=false,reloadedAfterPage=false,atDoor=false,reloadedAtDoor=false;
const dt=.1;
for(let tick=0;tick<6000&&camp.st.mission==='P01';tick++){
 const tour=camp.schoolTour,n=tour.guide,phase=tour.rec.phase;
 // P01 opens at the Main Office: the counter does nothing from across the room, then checks Cal in
 if(phase==='office'){
  assert(!tour.checkIn(),'reception only checks in a visitor at the counter');
  const v={x:school.x+OFFICE.visitor[0],z:school.z+OFFICE.visitor[1]};p.pos.set(v.x,heightAt(v.x,v.z),v.z);
  assert(camp.office.receptionist.mesh.userData.target.actions().some(a=>a.label==='Check in at reception'));
  assert(tour.checkIn(),'reception checks Cal in');checkedIn=true;
  assert(n.perch,'Grevyn remains seated until the PA summons her');
 }
 if(phase==='summon')summoned=true;
 if(phase==='greeting'&&!metInOffice){metInOffice=Math.hypot(n.pos.x-school.x-STOPS.greeting[0],n.pos.z-school.z-STOPS.greeting[1])<1.2;assert(metInOffice,'Grevyn comes to reception to meet Cal');}
 if(phase==='walk_board'&&!waited){
  const at=n.pos.clone();for(let i=0;i<200;i++){camp.update(dt);npcs.update(dt,{playerPos:p.pos,lite:true});camp.applyCamera(dt);}
  assert(tour.waiting,'guide waits when Cal falls behind '+JSON.stringify({phase:tour.rec.phase,cursor:tour.rec.cursor,n:[n.pos.x-school.x,n.pos.z-school.z],p:[p.pos.x-school.x,p.pos.z-school.z],order:n.order}));pausedAt=n.pos.clone();
  for(let i=0;i<30;i++){camp.update(dt,{skip:true});npcs.update(dt,{playerPos:p.pos,lite:true});}
  assert(n.pos.distanceTo(pausedAt)<.03,'waiting guide does not run off');assert(!camp.st.facts['P01:timetable']);waited=true;
  assert.equal(tour.rec.phase,'walk_board','advancing dialogue cannot skip an unvisited walk');
 }
 // Follow her actual footprints around bends instead of cutting through a wall after she turns.
 if(phase!==lastPhase){crumbs=[];lastPhase=phase;}
 if(phase.startsWith('walk_')&&(!crumbs.length||crumbs.at(-1).distanceTo(n.pos)>.65))crumbs.push(n.pos.clone());
 if(!camp.inputLocked&&!['office','checkin'].includes(phase)){   // Cal stays at the counter while he checks in
  while(crumbs.length>1&&Math.hypot(crumbs[0].x-p.pos.x,crumbs[0].z-p.pos.z)<.5)crumbs.shift();
  const target=crumbs[0]||n.pos,dx=target.x-p.pos.x,dz=target.z-p.pos.z,d=Math.hypot(dx,dz),gap=Math.hypot(n.pos.x-p.pos.x,n.pos.z-p.pos.z);
  if(d>.12&&gap>1.55){const step=Math.min(d,dt*2.4),next={x:p.pos.x+dx/d*step,z:p.pos.z+dz/d*step};resolveCircle(next,.32,camp.world.solids,p.pos.y+.08,p.pos.y+1.7);walked+=Math.hypot(next.x-p.pos.x,next.z-p.pos.z);p.pos.set(next.x,heightAt(next.x,next.z),next.z);}
 }
 if(camp.scene){
  if(camp.scene.id==='P01.B'&&camp.line>=0){const line=camp.scene.lines[camp.line];
   if(line?.speaker==='TAY'){fullTay||=camp.caption.textContent.startsWith('Tayla:');shortTay||=camp.caption.textContent.startsWith('Tay:');}
   if(line?.speaker==='TAYJ'){fullJay||=camp.caption.textContent.startsWith('TayJay:');shortJay||=camp.caption.textContent.startsWith('TayJ:');}
  }
  // Presentation can be advanced without completing any unvisited guide route.
  if(camp.sceneAge>3)camp.lineSkip=true;
 }
 camp.update(dt);npcs.update(dt,{playerPos:p.pos,viewPos:p.pos,lite:true});camp.applyCamera(dt);
 if(phase==='checkin'){
  const desk=camp.office.receptionist;
  walkedToMic||=desk.order?.x===school.x+OFFICE.announce[0];
  returnedFromMic||=desk.order?.x===school.x+OFFICE.receptionist[0];
  if(returnedFromMic&&!reloadedAfterPage){
   const save=camp.serialize(),pos=p.pos.clone();
   camp.end();setup(save,pos);reloadedAfterPage=true;
  }
 }
 pointed||=!!n.pointing;
 if(phase==='board')passedBoard=true;
 if(phase==='library'){libraryVisited=true;assert(camp.people.some(n=>n.code==='TAYJ'));}
 if(phase==='bus')busVisited=true;
 // P01.A opens standing inside Room 9: Cal asks, Mr. Bell answers, then the seated lesson picks up at A-004
 if(phase==='door'){atDoor=true;assert(!camp.scene,'the door exchange is gameplay speech, not a seated scene');
  if(tour.rec.line===1&&!reloadedAtDoor){const save=camp.serialize(),pos=p.pos.clone();camp.end();setup(save,pos);assert.equal(camp.schoolTour.rec.phase,'door');assert.equal(camp.schoolTour.rec.line,1);reloadedAtDoor=true;}}
 if(phase==='walk_class'&&!reloaded&&tour.rec.cursor>0){
  const save=camp.serialize(),pos=p.pos.clone(),cursor=tour.rec.cursor;camp.end();setup(save,pos);assert.equal(camp.schoolTour.rec.cursor,cursor);assert.equal(camp.st.year,2085);reloaded=true;
 }
 if(camp.scene?.id==='P01.B'&&camp.line===10&&!reloadedBench){const save=camp.serialize(),pos=p.pos.clone();assert(save.introductions.TAY&&!save.introductions.TAYJ);camp.end();setup(save,pos);assert.equal(camp.st.conversation.line,10);reloadedBench=true;}
 if(tick%100===0)trace.push({tick,phase:camp.schoolTour.rec.phase,cursor:camp.schoolTour.rec.cursor,n:n.pos.toArray(),p:p.pos.toArray(),scene:camp.scene?.id});
 if(tick===5999)console.log(JSON.stringify(trace.slice(-8),null,2));
}
assert.equal(camp.st.mission,'P02','guided visit reaches the next mission without a single inspect or scene-entry click');
assert(checkedIn&&summoned&&metInOffice,'office check-in, intercom call and meeting in the office');
assert(walkedToMic&&returnedFromMic&&reloadedAfterPage,'Ms. Ortega walks both directions and a return can resume on load');
const pages=spoken.filter(l=>l.text.startsWith('Grevyn, to the main office'));
assert.equal(pages.length,1,'the PA announcement never repeats after finishing it and reloading');
assert(Math.abs(pages[0].desk.x-school.x-OFFICE.announce[0])<.14&&pages[0].atMic&&pages[0].lamp>0,'Ortega pages Grevyn at the live microphone');
const returnLine=spoken.find(l=>l.text.startsWith('She sits by the west window'));
assert(Math.abs(returnLine.desk.x-school.x-OFFICE.receptionist[0])<.14&&!returnLine.lamp,'conversation continues only when she returns to the counter');
assert.deepEqual(paSounds,['school_pa_on','school_pa_off']);
assert(waited&&reloaded&&reloadedBench&&pointed&&passedBoard&&libraryVisited&&busVisited&&walked>80);
assert(atDoor&&reloadedAtDoor,'Room 9 opens with the door exchange and resumes it on load');
const doorSaid=spoken.map(l=>l.text).filter(t=>/are you the teacher|I am\. Mr\. Bell|sit next to Grevyn/.test(t));
assert.equal(doorSaid.length,3,'A-001 to A-003 are each spoken once at the door: '+JSON.stringify(doorSaid));
const said=spoken.map(l=>l.text),bell=said.findIndex(t=>/sit next to Grevyn/.test(t)),cards=said.findIndex(t=>t.startsWith("Okay, left card's a draft"));
assert(bell>=0&&cards===bell+1,'the seated lesson picks up at A-004 straight after the door, without repeating A-001 to A-003');
assert(fullTay&&shortTay&&fullJay&&shortJay,'each full caption changes only after her nickname introduction');
for(const id of ['timetable','seat','sources','friends','photo','sophomore'])assert(camp.st.facts['P01:'+id]);
assert(camp.st.introductions.TAY&&camp.st.introductions.TAYJ);assert(camp.st.seen['P01.A']&&camp.st.seen['P01.B']&&camp.st.seen['P01.C']);
assert.equal(camp.st.intermission?.phase,'home');assert.equal(camp.st.year,2091);camp.end();npcs.dispose();
console.log('guided P01: real NPC routes/doors/furniture, lagging-player wait/resume, mid-walk reload, timetable pointing, seated group, nickname timing, all story facts and chapter handoff pass; bench '+Math.round(duration)+' seconds');
