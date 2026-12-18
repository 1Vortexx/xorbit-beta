import { pathBlocked } from '../../core/collide.js';
import { readingSeconds, finishSpokenLine } from './conversation.js';
import { OFFICE } from './school-wings.js';
import { STOPS, ROOMS } from './school/layout.js';
// P01 opens at the Main Office (west wing): Cal checks in at reception, the receptionist calls Grevyn out of Room 9
// over the intercom, and she walks down to the office to meet him. From her greeting on, the tour is as before.
const CHECK_IN=[
 {speaker:'RECEPTION',text:'Good morning. You must be the transfer, Callum. Your records came through last week.'},
 {speaker:'CAL',text:'That’s me. They told me to check in here first.'},
 {speaker:'RECEPTION',text:'You’re all signed in. Ninth-grade history, Room 9, with Mr. Bell. Somebody from your class can show you round.'},
 {speaker:'RECEPTION',text:'Grevyn, to the main office please. Grevyn to the main office.',direction:'clearly, into the intercom',pa:true},
 {speaker:'RECEPTION',text:'She sits by the west window in Room 9. Have a seat. She won’t be a minute.'},
 {speaker:'CAL',text:'Thanks. I’ll wait here.'},
];
const ANNOUNCEMENT=CHECK_IN.findIndex(line=>line.pa);
// Westhaven High (school/layout.js): Room 9 is the last door on the west corridor, reception and the timetable are
// in the foyer, the group's picnic table is under the mesquite south of Room 9, the library's courtyard door is at
// the east end, and the 14:50 stop is outside the east gate. Routes keep to aisles, corridors and paths.
const OUT_OF_9=[[-38.4,3.1],[-39.5,3.5],[-39.55,5.2],[-38.5,6]],INTO_9=[[-38.5,6],[-39.55,5.2],[-39.5,3.5],[-38.4,3.1],[-38.4,-1.3],STOPS.seat];
const PATHS={
 // from her desk in Room 9, along the west corridor to the foyer and the reception window
 summon:[[-38.4,-1.9],...OUT_OF_9,[-8,6],[-5.2,4.2],STOPS.greeting],
 // to the timetable board on the foyer's west wall, with Cal
 board:[STOPS.greeting,[-5.4,4.5],STOPS.board],
 class:[STOPS.board,[-7.5,6],...INTO_9],
 // out through the history door and the front entrance, across the courtyard to the bench
 bench:[STOPS.seat,...OUT_OF_9,[-7.5,6],[-2,4.5],[0,1],[0,-4.6],[0,-7.6],[0,-9.5],[0,-12.6],[-10,-12.6],[-24,-12.6],[-31,-12.6],STOPS.bench],
 // along the courtyard to the east library door and in to the resource desk
 library:[STOPS.bench,[-24,-12.6],[0,-12.6],[20,-12.6],[36,-8],[38.6,-5.4],[38.6,-2.6],[37.6,-.4],STOPS.library],
 // back out of the library, over the east lawn to the gate and the bus sign
 bus:[STOPS.library,[37.6,-.4],[38.6,-2.6],[38.6,-5.4],[44,-12],[50,-20],[58.5,-20],[61.4,-19.4],STOPS.bus],
 // September 2086: in through the front doors, the old route back to the window seats
 return:[[0,-9.5],[0,-7.6],[0,-4.6],[0,1],[-2,4.5],[-7.5,6],...INTO_9],
};
// P01.A opens at the Room 9 door: Cal asks who the teacher is and Mr. Bell answers while Grevyn goes on to her seat
// (A-001 to A-003, standing gameplay speech). The seated lesson then resumes from A-004.
const DOOR_LINES=3,ROOM9=ROOMS.find(r=>r.id==='room9');
const PHASES=new Set(['office','checkin','summon','greeting','walk_board','board','walk_class','door','scene_a','walk_bench','scene_b','walk_library','library','walk_bus','bus','term','walk_return','scene_c','done']);
const DIALOGUE={greeting:'P01.D',board:'P01.E',walk_bench:'P01.F',library:'P01.G',bus:'P01.H'};
const ROUTE_DOORS={summon:[':history'],board:[],class:[':history'],bench:[':history',':entry:'],library:[':library'],bus:[':library'],return:[':entry:',':history']};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class SchoolTour {
 constructor(camp){
  this.c=camp;this.waiting=false;this.live=false;this.remaining=0;this.ready=false;this.paLead=null;
  const old=camp.st.schoolTour,seen=camp.st.seen;
  const phase=seen['P01.C']?'done':seen['P01.B']?'walk_library':seen['P01.A']?'walk_bench':'office';
  this.rec=camp.st.schoolTour=old&&PHASES.has(old.phase)?old:{version:1,phase,cursor:0,line:0};
  this.rec.cursor=Math.max(0,Math.min(20,this.rec.cursor|0));this.rec.line=Math.max(0,this.rec.line|0);
  if(seen['P01.A'])for(const id of ['timetable','seat','sources'])this.observe(id);
 }
 get active(){return this.c.st.mission==='P01'&&this.rec.phase!=='done';}
 get transitioning(){return this.active&&this.rec.phase==='term';}
 get guide(){return this.c.people.find(n=>n.code==='GREVYN');}
 get focus(){return this.rec.phase==='board'?'timetable':null;}
 point(x,z){const s=this.c.places.school;return {x:s.x+x,z:s.z+z};}
 get desk(){return this.c.office?.receptionist;}
 get target(){const n=this.guide,r=this.desk;if((this.rec.phase==='office'||this.rec.phase==='checkin')&&r)return {mesh:r.mesh,pos:r.pos.clone().setY(r.pos.y+1.5),label:'Main Office reception'};return this.focus?this.c.world.objects.get('P01:timetable'):n?{mesh:n.mesh,pos:n.pos.clone().setY(n.pos.y+1.5),label:'Grevyn'}:null;}
 get objective(){
  if(this.rec.phase==='checkin'){
   if(this.waiting)return 'Return to reception · Ms. Ortega is waiting';
   if(this.rec.line===ANNOUNCEMENT)return 'Stay by the counter · Listen for Grevyn’s page';
  }
  if(this.waitingForCompanion)return 'Wait for TayJ · She is joining you at the library';
  if(this.waiting&&this.rec.phase==='door')return 'Mr. Bell is talking to you · Step back into Room 9';
  if(this.waiting)return 'Grevyn is waiting · Return to her to continue';
  return ({office:'Check in at the Main Office · West wing of the school',checkin:'Talk to the receptionist',summon:'Wait in the office · Grevyn is on her way',greeting:'Meet Grevyn · She came down from Room 9 for you',walk_board:'Follow Grevyn · She will show you the timetable',board:'Listen to Grevyn · The timetable is beside her',walk_class:'Follow Grevyn to Room 9 · She has a seat for you',door:'Meet your history teacher · Room 9',scene_a:'Sit next to Grevyn · Mr. Bell saved you the window side',walk_bench:'Follow Grevyn outside · Sit with the group',scene_b:'Join the group at the bench',walk_library:'Follow Grevyn and TayJ · The resource library is next',library:'Stay with the group · TayJ has found the meter',walk_bus:'Follow Grevyn · She will show you the east-gate bus stop',bus:'Wait with Grevyn · You know the way home',term:'September 2086 · A new school year',walk_return:'Walk with Grevyn · Back to the window seats',scene_c:'Join your friends · A year of small things'})[this.rec.phase]||'Finish the school visit';
 }
 get objectives(){return [
  {text:'Check in at the school office and meet the student sent to show you round.',done:!['office','checkin','summon'].includes(this.rec.phase)},
  {text:'Follow Grevyn as she explains the timetable and shows you Room 9.',done:!!this.c.st.seen['P01.A']},
  {text:'Walk outside together and get to know everyone at the bench.',done:!!this.c.st.seen['P01.B']},
  {text:'Return for sophomore year and keep the group photograph.',done:!!this.c.st.seen['P01.C']},
 ];}
 observe(id){
  const st=this.c.st,key='P01:'+id;if(st.facts[key])return;
  st.facts[key]=true;st.evidence[key]={source:id,year:st.year,private:true,method:'experienced with the group'};
 }
 advanceLine(){if(this.live){this.remaining=0;this.c.ctx.stopVoice();}}
 setPhase(phase){
  this.guide?.idle?.();if(this.guide)this.guide.pointing=false;
  if(phase!=='checkin'&&this.guide?.perch)this.guide.standAt?.(this.guide.perch.out||this.guide.pos);
  this.walkGoal=null;this.rec.phase=phase;this.rec.cursor=0;this.rec.line=0;this.ready=true;this.live=false;this.remaining=0;this.waiting=false;
  if(phase==='walk_bench')this.c.prepareBenchGroup();
  if(phase==='walk_library')this.followCompanion();
  if(!this.c.sceneFinishing)this.c.checkpoint();
 }
 prepare(){
  const n=this.guide;if(!n)return false;
  const phase=this.rec.phase,key=phase.replace('walk_',''),path=PATHS[key];
  // Reconstruct the last reached waypoint on load; Cal's saved position is retained.
  if(phase==='office'||phase==='checkin'){
   if(phase==='checkin'&&this.rec.line>ANNOUNCEMENT){
    this.desk?.standAt(this.point(...OFFICE.announce));
    this.desk?.lookAt(this.point(...OFFICE.microphone));
    if(this.rec.cursor>0)n.standAt(this.point(...PATHS.summon[Math.min(this.rec.cursor-1,PATHS.summon.length-1)]));
   }
   this.ready=true;return true;
  }
  if(phase==='door')this.rec.cursor=PATHS.class.length;
  const loc=phase==='door'?this.point(...STOPS.seat):phase==='greeting'?this.point(...STOPS.greeting):phase==='board'?this.point(...STOPS.board):
   phase==='scene_a'||phase==='scene_c'?this.point(...STOPS.seat):phase==='scene_b'?this.point(...STOPS.bench):phase==='library'?this.point(...STOPS.library):phase==='bus'?this.point(...STOPS.bus):
   path?this.point(...(path[Math.max(0,Math.min(path.length-1,this.rec.cursor-1))])):null;
  if(loc)n.standAt?.(loc);
  if(phase==='walk_bench'||phase==='scene_b')this.c.prepareBenchGroup();
  if(phase==='walk_library'||phase==='library'){
   const n=this.c.people.find(n=>n.code==='TAYJ');
   if(phase==='library')n?.standAt?.(this.point(...STOPS.meter));
   else {
    n?.standAt?.({x:this.guide.pos.x-.8,z:this.guide.pos.z-.8});
    this.followCompanion();
   }
  }
  this.ready=true;return true;
 }
 followCompanion(){const n=this.c.people.find(n=>n.code==='TAYJ');if(n?.perch)n.standAt?.(n.perch.out||n.pos);n?.follow?.(()=>this.guide.pos,{run:false,keep:1.6});}
 updateDialogue(dt,id){
  const scene=this.c.data.missions[0].scenes.find(s=>s.id===id),line=scene?.lines[this.rec.line];
  if(!line)return true;
  const n=this.guide,p=this.c.ctx.player();
  if(!p.onFoot||dist(n.pos,p.pos)>6){
   this.waiting=true;if(this.live){this.c.ctx.stopVoice();this.live=false;this.remaining=0;}return false;
  }
  this.waiting=false;
  if(!this.live){
   this.remaining=readingSeconds(line);this.live=true;
   this.c.sayConversationLine(line,this.remaining);
   if(n&&!n.order&&!this.rec.phase.startsWith('walk_'))n.lookAt?.(p.pos);
   const busSign=this.rec.phase==='bus'&&this.rec.line===0?this.c.world.busSign:null;
   n.pointing=line.speaker==='GREVYN'&&(this.focus==='timetable'||!!busSign);
   if(n.pointing){n.pointTarget=busSign?.position||this.c.world.objects.get('P01:timetable').pos;n.lookAt?.(n.pointTarget);}
  }
  this.remaining-=dt;
  if(this.remaining<=0&&!this.c.ctx.speaking()){
   finishSpokenLine(this.c.st,line);this.c.updateActorNames();this.rec.line++;this.live=false;n.pointing=false;this.c.checkpoint();
  }
  return this.rec.line>=scene.lines.length;
 }
 inRoom9(){
  const p=this.c.ctx.player(),a=this.point(ROOM9.x0,ROOM9.z0),b=this.point(ROOM9.x1,ROOM9.z1);
  // a step past the doorway (the door is on the corridor wall, z1), not merely standing in the frame
  return p.onFoot&&p.pos.x>Math.min(a.x,b.x)+.2&&p.pos.x<Math.max(a.x,b.x)-.2&&p.pos.z>Math.min(a.z,b.z)+.2&&p.pos.z<Math.max(a.z,b.z)-.35;
 }
 updateDoor(dt){
  const scene=this.c.data.missions[0].scenes.find(s=>s.id==='P01.A'),line=scene?.lines[this.rec.line];
  if(!line||this.rec.line>=DOOR_LINES)return true;
  const orin=this.c.people.find(n=>n.code==='ORIN'),p=this.c.ctx.player();
  if(!orin||!this.inRoom9()){
   this.waiting=true;if(this.live){this.c.ctx.stopVoice();this.live=false;this.remaining=0;}return false;
  }
  this.waiting=false;
  if(!this.live){
   this.remaining=readingSeconds(line);this.live=true;
   this.c.sayConversationLine(line,this.remaining);
   orin.lookAt?.(p.pos);
  }
  this.remaining-=dt;
  if(this.remaining<=0&&!this.c.ctx.speaking()){
   finishSpokenLine(this.c.st,line);this.rec.line++;this.live=false;this.c.checkpoint();
  }
  return this.rec.line>=DOOR_LINES;
 }
 walk(dt,key,escort=true){
  const path=PATHS[key],n=this.guide,p=this.c.ctx.player();
  // Hysteresis prevents stutter at the edge of the conversational following distance.
  if(escort){
   const gap=dist(n.pos,p.pos);if(gap>6||!p.onFoot)this.waiting=true;else if(gap<3.5)this.waiting=false;
   if(this.waiting){
    if(n.order)n.idle?.();
    n.attendTo?.(p,.5,false,false);
    return false;
   }
  }
  if(this.rec.cursor>=path.length)return true;
  for(const door of this.c.world.schoolBuilding.doors){
   if(!ROUTE_DOORS[key].some(id=>door.id.includes(id)))continue;
   if(door.id.includes('map-cabinet')||dist(n.pos,door.origin)>3.2)continue;
   if(!door.open)door.setOpen(true,false,false);
   if(door.amount<.9){n.idle?.();return false;}
  }
  // Keep the current walking target until reached. At the next turn skip any
  // waypoints that a straight route can safely bypass.
  if(this.walkGoal===null||this.walkGoal===undefined){
   this.walkGoal=this.rec.cursor;
   for(let i=path.length-1;i>this.rec.cursor;i--){
    const farther=this.point(...path[i]);
    if(!pathBlocked(n.pos.x,n.pos.z,farther.x,farther.z,.44,this.c.world.solids,n.pos.y+.12,n.pos.y+1.6)){
     this.walkGoal=i;
     break;
    }
   }
  }
  const to=this.point(...path[this.walkGoal]);
  if(dist(n.pos,to)<.34){
   n.idle?.();
   this.rec.cursor=this.walkGoal+1;this.walkGoal=null;
   this.c.checkpoint();return this.rec.cursor>=path.length;
  }
  if(!n.order||dist(n.order,to)>.2)n.walkTo?.(to.x,to.z,{arrive:.23});
  return false;
 }
 near(){const p=this.c.ctx.player();return p.onFoot&&dist(p.pos,this.guide.pos)<3.2;}
 // reception's "Check in" action (and the tests): only while Cal is at the counter
 canCheckIn(){const p=this.c.ctx.player(),r=this.desk;return this.active&&!this.c.playing&&this.rec.phase==='office'&&!!r&&p.onFoot&&dist(p.pos,r.pos)<3.4;}
 checkIn(){if(!this.canCheckIn())return false;this.setPhase('checkin');return true;}
 walkReceptionist(mark){
  const r=this.desk,to=this.point(...mark);
  if(dist(r.pos,to)<.14){if(r.order)r.idle();return true;}
  if(!r.order||dist(r.order,to)>.1)r.walkTo(to.x,to.z,{arrive:.07});
  return false;
 }
 openIntercom(dt,mic){
  const r=this.desk;
  if(!this.walkReceptionist(OFFICE.announce))return false;
  const turn=Math.atan2(mic.x-r.pos.x,mic.z-r.pos.z)-r.yaw;
  const delta=Math.atan2(Math.sin(turn),Math.cos(turn));
  r.yaw+=Math.sign(delta)*Math.min(Math.abs(delta),dt*3.5);
  if(Math.abs(delta)>.12)return false;
  if(this.paLead==null){
   r.atMic=true;this.c.world.schoolBuilding.receptionMicLamp.emissiveIntensity=1.4;
   this.c.ctx.sfx('school_pa_on',{pos:mic});this.paLead=.38;
  }
  this.paLead-=dt;
  return this.paLead<=0;
 }
 updateCheckIn(dt){
  const line=CHECK_IN[this.rec.line];if(!line)return true;
  const r=this.desk,p=this.c.ctx.player();
  const mic=line.pa?{...this.point(...OFFICE.microphone),y:this.c.places.school.y+1.44}:null;
  if(mic){
   if(!this.live&&!this.openIntercom(dt,mic))return false;
  }else{
   if(this.rec.line>ANNOUNCEMENT&&!this.walkReceptionist(OFFICE.receptionist))return false;
   if(!p.onFoot||dist(r.pos,p.pos)>5){this.waiting=true;if(this.live){this.c.ctx.stopVoice();this.live=false;}return false;}
  }
  this.waiting=false;
  if(!this.live){
   this.remaining=readingSeconds(line);this.live=true;
   const name=line.speaker==='CAL'?this.c.name('CAL'):r.name;
   this.c.ctx.say(name,line.text,this.remaining,null,line.direction);
   if(line.speaker!=='CAL')r.talkFor?.(this.remaining);
   if(!mic)r.lookAt(p.pos);
  }
  this.remaining-=dt;
  if(this.remaining<=0&&!this.c.ctx.speaking()){
   if(mic){
    r.atMic=false;this.c.world.schoolBuilding.receptionMicLamp.emissiveIntensity=0;
    this.c.ctx.sfx('school_pa_off',{pos:mic});
   }
   this.rec.line++;this.live=false;this.c.checkpoint();
  }
  return this.rec.line>=CHECK_IN.length;
 }
 start(id){
  if(this.c.st.queue[0]!==id||!this.near())return false;
  if(!this.c.visible({pos:this.guide.pos.clone().setY(this.guide.pos.y+1.2)}))return false;
  this.c.startScene(id);return true;
 }
 nextTerm(dt){
  const c=this.c;this.termAge=(this.termAge||.8)+dt;
  if(!this.termStarted){this.termStarted=true;c.ctx.releaseInput();c.film.show();c.film.opacity(1);c.film.chapter('September 2086','Not strangers any more',1);}
  const t=this.termAge;c.film.opacity(t<.8?t/.8:t<1.6?1:Math.max(0,1-(t-1.6)/1.1));
  if(t>=.8&&!this.termMoved){
   this.termMoved=true;c.st.year=2086;const T=STOPS.term;c.stagePlayer(c.places.school.x+T.player[0],c.places.school.z+T.player[1],0);c.fillSchool();this.guide.standAt?.(this.point(...T.guide));c.ctx.gameplayCamera?.();
  }
  if(t>=2.7){c.film.hide();c.ctx.releaseInput();this.setPhase('walk_return');}
 }
 update(dt){
  if(!this.active||this.c.scene||this.c.opening||this.c.transition||this.c.handoff>0||this.c.grace>0)return;
  if(!this.ready&&!this.prepare())return;
  const phase=this.rec.phase;
  if(phase==='term'){this.nextTerm(dt);return;}
  if(phase==='office')return;                                  // waiting for Cal at the counter (reception's action)
  if(phase==='checkin'){
   const finished=this.updateCheckIn(dt);
   const arrived=this.rec.line>ANNOUNCEMENT&&this.walk(dt,'summon',false);
   if(finished){
    if(arrived)this.setPhase('greeting');
    else {this.rec.phase='summon';this.rec.line=0;this.waiting=false;this.c.checkpoint();}
   }
   return;
  }
  if(phase==='summon'){if(this.walk(dt,'summon',false))this.setPhase('greeting');return;}
  if(phase==='greeting'){if(this.near()&&this.updateDialogue(dt,DIALOGUE.greeting))this.setPhase('walk_board');return;}
  if(phase==='board'){if(this.updateDialogue(dt,DIALOGUE.board)){this.observe('timetable');this.setPhase('walk_class');}return;}
  if(phase==='library'){
   const jay=this.c.people.find(n=>n.code==='TAYJ');
   const meterDesk=this.point(...STOPS.meter);
   this.waitingForCompanion=!!jay&&dist(jay.pos,meterDesk)>.4;
   if(this.waitingForCompanion){
    if(!jay.order||typeof jay.order.getPos==='function')jay.walkTo?.(meterDesk.x,meterDesk.z,{arrive:.25});
    return;
   }
   if(jay?.order)jay.idle?.();
   if(this.updateDialogue(dt,DIALOGUE.library))this.setPhase('walk_bus');
   return;
  }
  if(phase==='bus'){if(this.updateDialogue(dt,DIALOGUE.bus))this.setPhase('term');return;}
  if(phase==='walk_class'&&this.inRoom9()){const cursor=this.rec.cursor;this.setPhase('door');this.rec.cursor=cursor;return;}
  if(phase==='door'){
   const seated=this.walk(dt,'class',false),spoken=this.updateDoor(dt);
   if(seated&&spoken){this.c.st.conversation={scene:'P01.A',line:DOOR_LINES};this.setPhase('scene_a');}
   return;
  }
  if(phase.startsWith('walk_')){
   const key=phase.slice(5);
   const talked=key!=='bench'||this.updateDialogue(dt,DIALOGUE.walk_bench);
   const arrived=this.walk(dt,key);
   if(!arrived)return;
   if(key==='board')this.setPhase('board');
   else if(key==='class')this.setPhase('scene_a');
   else if(key==='bench'&&talked)this.setPhase('scene_b');
   else if(key==='return')this.setPhase('scene_c');
   else if(key==='library')this.setPhase('library');
   else if(key==='bus')this.setPhase('bus');
   return;
  }
  if(phase==='scene_a'){this.c.st.facts['P01:door']=true;this.start('P01.A');}
  if(phase==='scene_b')this.start('P01.B');
  if(phase==='scene_c')this.start('P01.C');
 }
 completed(id){
  if(id==='P01.A'){for(const k of ['timetable','seat','sources'])this.observe(k);this.setPhase('walk_bench');}
  if(id==='P01.B'){this.observe('friends');this.setPhase('walk_library');}
  if(id==='P01.C'){for(const k of ['photo','sophomore'])this.observe(k);this.setPhase('done');}
 }
 dispose(){this.guide?.idle?.();if(this.guide)this.guide.pointing=false;}
}
