import * as THREE from "three";
import { heightAt, surfaceAt } from "../world/terrain.js";
import { circleFree, pathBlocked, resolveCircle } from "../core/collide.js";
import { addTarget, removeTarget } from "../core/targets.js";
import { emit, sfx } from "../core/bus.js";
import { buildPerson, pose, animate, animateFace, walkSpeed } from "./model.js";
import { cycleLength } from "./pose.js";
import { planDetour } from "./path.js";
import { dressCrowdRig, disposeCrowdRig } from "./crowd-model.js";
export { HITCH_RULES } from "./hitch.js";

export async function prepare(report = () => {}) { report(1, "Roadside travellers ready"); }
const names = ["Mara","Wes","Sam","Jo","Rosa","Eli","Val","Jess","Ruth","Dev","Avery","Kit"];
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const GRAVITY = 9.8, GET_UP = 3.2;      // seconds lying there before someone who was only knocked down gets up
class Npc {
  constructor(manager, spec) {
    this.manager=manager;
    const {id,role,seed=1,x=0,z=0,yaw=0} = spec;
    Object.assign(this,{id,role,seed,yaw,state:"idle",health:100,seat:null,hostile:false,arrived:true});
    this.name = spec.name || names[(seed>>>0)%names.length];
    this.pos = new THREE.Vector3(x,heightAt(x,z),z);
    this.rig = buildPerson(seed,role,{age:spec.age});
    if(manager.crowdDetail&&!spec.actor)dressCrowdRig(this.rig,seed);
    this.age = this.rig.age; this.gait = 0; this.moved = 0;
    this.mesh = this.rig.mesh;
    this.mesh.name = id;
    this.setActor(spec.actor);
    manager.root.add(this.mesh);
    this.phase = (seed>>>0)%31;
    this.senseIn = (seed>>>0)%13/60;
    this.stepDistance = this.animAge = 0;
    this.sync();
  }
  setActor(actor) {
    this.actor?.group.removeFromParent();
    this.actor=actor;
    this.rig.body.visible=!actor;
    this._lhCasters=null;this._lhTier=undefined;
    if(actor)this.mesh.add(actor.group);
  }
  around(p=this.pos) {
    return (this.manager.getColliders(p.x,p.z,4)||[]).filter(c=>c.npc!==this);
  }
  // Something in the hands: obj (an Object3D, e.g. items.js buildMesh) in the right hand, or held in front in both
  // hands ("front", for a battery or a box carried with work:"carry"). null puts it away. Returns the old one.
  hold(obj,where="right") {
    const old=this.held||null;
    old?.removeFromParent();
    this.held=obj||null;
    if(!obj) return old;
    if(where==="front"){ obj.position.set(0,-.36,.34); this.rig.spine.add(obj); }
    else { obj.position.set(0,-.1,.05); this.rig.hands[0].add(obj); }
    return old;
  }
  idle() { this.order=null; this.arrived=true; if(!this.seat && !this.perch && this.state!=="down") this.state="idle"; }
  lookAt(p) { if(p && this.state!=="sit") this.yaw=Math.atan2(p.x-this.pos.x,p.z-this.pos.z); }
  walkTo(x,z,{run=false,arrive=.24,keepPath=false}={}) {
    if(this.seat || this.state==="down") return;
    if(this.perch) this.standAt(this.perch.out||this.pos);
    this.pathSpeed=0;
    this.order={x,z,run,keep:arrive,keepPath}; this.arrived=false; this.state="walk"; this.newRoute();
  }
  follow(getPos,{run=true,keep=1.5}={}) {
    if(this.seat || this.state==="down") return;
    this.pathSpeed=0;this.newRoute();
    this.order={getPos,run,keep}; this.arrived=false; this.state="pursue";
  }
  flee(from) {
    const dx=this.pos.x-from.x,dz=this.pos.z-from.z,len=Math.hypot(dx,dz)||1;
    this.walkTo(this.pos.x+30*(dx||.1)/len,this.pos.z+30*dz/len,{run:true});
    if(this.order) this.state="flee";
  }
  threaten(on=true) {
    if(this.state==="down"||this.seat) return;
    if(on && this.state!=="threaten") sfx("threat",{pos:this.pos});
    this.idle(); this.hostile=on; this.state=on?"threaten":"idle";
  }
  strike() {
    if(this.striking) return this.striking.promise;
    this.state="strike";
    let finish;
    const promise=new Promise(resolve=>{finish=resolve;});
    this.striking={time:.25,finish,promise};
    return promise;
  }
  // Take dmg health. At zero they drop where they are (out of any seat) and stop being a threat. true = put down now.
  wound(dmg) {
    if(this.state==="down") return false;
    this.health=Math.max(0,this.health-dmg);
    if(this.health>0) return false;
    if(this.seat) { const v=this.manager.getVehicle(this.seat.vehicle); if(v) this.releaseClaim(v); else this.seat=null; this.standAt(this.pos); }
    this.state="down"; this.order=null; this.hostile=false; this.setTarget(null);
    return true;
  }
  setTarget(def) {
    removeTarget(this.mesh);
    if(def) addTarget(this.mesh,{id:this.id,reach:3,...def});
  }
  say(text,ms=4500) { emit("npc:say",{npc:this,name:this.name,text,ms}); sfx("npc_talk",{pos:this.pos}); this.talkFor(ms/1000); }
  // The mouth moves for this long (campaign scenes call it for each line)
  talkFor(secs) {
    const now=this.animT||0;
    this.talkUntil=now+secs;
    this.talkStart=now;
    this.talkGesture=((this.talkGesture??this.seed)+1)%3;
  }
  stopTalking() { this.talkUntil=this.animT||0; }
  attendTo(person,seconds,respond=false,turnBody=true) {
    const now=this.animT||0;
    this.attention={person,until:now+seconds,nodAt:respond?now+seconds*.65:Infinity,turnBody};
  }
  shiftStance(x,z) {
    const p=this.pos;
    if(!pathBlocked(p.x,p.z,x,z,.26,this.around(),p.y+.12,p.y+1.6))this.walkTo(x,z,{arrive:.04,keepPath:true});
  }

  // ── physics: thrown by a car, tumbling, bouncing, sliding to a stop, then (if it was only a knock) getting up ──
  knock(vx,vy,vz) {
    if(this.seat) return;
    this.fly={v:new THREE.Vector3(vx,vy,vz),spin:new THREE.Vector3((Math.random()-.5)*14,0,(Math.random()-.5)*14),rest:0,ground:false};
    this.order=null; this.state="down"; this.arrived=true;
  }
  // A slow bump: a step or two backwards, still on their feet
  shove(vx,vz) {
    if(this.seat || this.state==="down") return;
    this.push={x:vx,z:vz,t:.35};
  }
  flyUpdate(dt) {
    const f=this.fly, v=f.v;
    v.y-=GRAVITY*dt;
    const p={x:this.pos.x+v.x*dt,z:this.pos.z+v.z*dt};
    const col=this.around(p), ground=heightAt(p.x,p.z);
    let y=this.pos.y+v.y*dt;
    if(resolveCircle(p,.3,col,Math.max(y,ground)+.12,Math.max(y,ground)+1.2)) { v.x*=-.35; v.z*=-.35; sfx("npc_step",{pos:this.pos}); }
    if(y<=ground) {
      y=ground;
      if(v.y<-2.2) { v.y=-v.y*.32; v.x*=.62; v.z*=.62; f.spin.multiplyScalar(.6); sfx("npc_step",{pos:this.pos,surface:surfaceAt(p.x,p.z)}); }
      else { v.y=0; f.ground=true; }
    }
    if(f.ground) {                         // sliding along the ground
      const k=Math.max(0,1-5*dt); v.x*=k; v.z*=k; f.spin.multiplyScalar(Math.max(0,1-6*dt));
    }
    this.pos.set(p.x,y,p.z);
    // tumble about the middle of the body, limbs flailing
    const r=this.mesh.rotation;
    if(!f.ground) { r.x+=f.spin.x*dt; r.z+=f.spin.z*dt; }
    else { r.x+=(-Math.PI/2-r.x)*Math.min(1,8*dt); r.z+=(0-r.z)*Math.min(1,8*dt); }
    const rig=this.rig, fl=f.ground?0:1, t=this.animT*9;
    rig.body.rotation.x=0; rig.body.position.y=-.9;
    for(let i=0;i<2;i++) {
      rig.arms[i].rotation.z=(i?-1:1)*(1.1+.5*Math.sin(t+i))*fl+(i?-1:1)*.4*(1-fl);
      rig.arms[i].rotation.x=(Math.sin(t*1.3+i*2)*1.2)*fl;
      rig.legs[i].rotation.x=(Math.sin(t*1.1+i*3)*.8)*fl;
      rig.knees[i].rotation.x=(.4+.4*Math.sin(t+i))*fl;
    }
    if(f.ground && Math.hypot(v.x,v.z)<.25 && (f.rest+=dt)>.4) {
      // come to rest: lying flat in the ordinary "down" pose
      this.fly=null; r.x=0; r.z=0;
      pose(this.rig,"down",this.phase,false,this.role);
      this.downFor=0;
    }
  }
  enterVehicle(v,seat) {
    if(this.seat||this.state==="down"||Math.abs(v.speed)>=1||!v.claimSeat(seat,this.id)) return false;
    this.seat={vehicle:v.id,seat}; this.state="enter"; this.order=null; this.arrived=false;
    this.doorAge=0; this.boardPath=null; this.newRoute();
    return true;
  }
  releaseClaim(v) {
    if(this.seat && v?.seatOf(this.id)===this.seat.seat) v.releaseSeat(this.seat.seat);
    this.seat=null;
  }
  // Sit on furniture (not a vehicle). spot = {x,y,z,yaw}: the hip point and facing; out = where to stand up to.
  // act is what they do there: "write" | "read" | "listen" | "chat" | "lean" | "raise" (see pose.js); turn for "chat".
  sitOn(spot,act="listen",turn=0) {
    if(this.seat || this.state==="down" || this.fly) return false;
    this.manager.root.add(this.mesh);
    this.perch={...spot}; this.act=act; this.turn=turn;
    this.order=null; this.push=null; this.state="sit"; this.arrived=true;
    this.pos.set(spot.x,spot.y,spot.z); this.yaw=spot.yaw||0; this.sync();
    return true;
  }
  standAt(p) {
    this.perch=null;
    this.manager.root.add(this.mesh);
    this.pos.set(p.x,heightAt(p.x,p.z),p.z);
    this.order=null; this.state="idle"; this.arrived=true; this.sync();
  }
  exitVehicle() {
    if(!this.seat) return false;
    const v=this.manager.getVehicle(this.seat.vehicle);
    if(!v||Math.abs(v.speed)>=1) return false;
    const seat=this.seat.seat, spot=v.doorSpot(seat);
    const choices=[spot,...v.exitSpots()];
    for(const base of [...choices]) {
      const dx=base.x-v.pos.x,dz=base.z-v.pos.z;
      choices.push({x:base.x+dx*.65,z:base.z+dz*.65});
    }
    const p=choices.find(q=>{
      const y=heightAt(q.x,q.z); return circleFree(q.x,q.z,.26,this.around(q),y+.12,y+1.6);
    });
    if(!p) return false;
    const door=v.def.seats[seat].door;
    v.setDoor(door,true); this.releaseClaim(v); this.standAt(p);
    this.closing={v,door,time:.5};
    emit("npc:exited",{npc:this}); return true;
  }
  newRoute() {
    this.detour=null;
    this.detourDestination=null;
    this.blockedFor=0;
    this.nextPlan=0;
  }
  moveAlongPath(dt,dest,keep,nearby,run=false) {
    const dx=dest.x-this.pos.x,dz=dest.z-this.pos.z,remaining=Math.hypot(dx,dz)-keep;
    if(remaining<=.015)return 'arrived';
    const yaw=Math.atan2(dx,dz);
    const maxSpeed=walkSpeed(this.rig,this.health,run);
    const pace=run||this.state==="enter"?maxSpeed:Math.min(maxSpeed,(this.pathSpeed??0)+3*dt,Math.max(.25,Math.sqrt(3*remaining)));
    const step=Math.min(remaining,pace*dt);
    const x=this.pos.x+Math.sin(yaw)*step,z=this.pos.z+Math.cos(yaw)*step,y=heightAt(x,z);
    if(!circleFree(x,z,.26,nearby,y+.12,y+1.6)){
      this.pathSpeed=0;
      return 'blocked';
    }
    this.yaw=yaw;
    this.pathSpeed=pace;
    this.pos.set(x,y,z);
    this.recordStep(step);
    return 'moving';
  }
  recordStep(travel) {
    this.moved+=travel;this.stepDistance+=travel;
    this.phase+=2*Math.PI*travel/cycleLength(Math.max(.5,this.gait));
    if(this.stepDistance>.8) { this.stepDistance-=.8; sfx("npc_step",{pos:this.pos,surface:surfaceAt(this.pos.x,this.pos.z)}); }
  }
  move(dt,dest,keep,run) {
    const nearby=this.around();
    const y0=this.pos.y+.12,y1=this.pos.y+1.6;
    // Recover if a vehicle or closing door has already overlapped the actor.
    if(resolveCircle(this.pos,.26,nearby,y0,y1))this.pos.y=heightAt(this.pos.x,this.pos.z);
    if(distance(dest,this.pos)<=keep+.03){this.newRoute();return true;}

    while(this.detour?.length&&distance(this.detour[0],this.pos)<.045)this.detour.shift();
    if(this.detour?.length&&this.detourDestination&&distance(dest,this.detourDestination)>1.5){
      const lookAhead=Math.min(1,3/distance(dest,this.pos));
      const x=this.pos.x+(dest.x-this.pos.x)*lookAhead,z=this.pos.z+(dest.z-this.pos.z)*lookAhead;
      if(!pathBlocked(this.pos.x,this.pos.z,x,z,.33,nearby,y0,y1))this.detour=null;
    }
    const goal=this.detour?.[0]||dest;
    const outcome=this.moveAlongPath(dt,goal,goal===dest?keep:.02,nearby,run);
    if(outcome!=='blocked'){
      this.blockedFor=0;
      return goal===dest&&outcome==='arrived';
    }

    // Wait briefly for a moving person and commit to a single route around a persistent obstacle.
    this.blockedFor=(this.blockedFor||0)+dt;
    if(this.blockedFor<.3||this.animT<this.nextPlan||this.manager.planBudget<=0)return false;
    this.manager.planBudget--;
    this.nextPlan=this.animT+1;
    const detour=planDetour(this.pos,dest,(x,z,r)=>{
      const colliders=(this.manager.getColliders(x,z,r)||[]).filter(c=>c.npc!==this);
      // Keep room around a standing person but let a passing walker clear the path.
      return colliders.filter(c=>!c.npc||!c.npc.order);
    });
    this.detour=detour;
    this.detourDestination={x:dest.x,z:dest.z};
    return false;
  }
  attach(v) {
    const seat=this.seat.seat;
    v.mesh.add(this.mesh);
    this.mesh.position.fromArray(v.def.seats[seat].pos);
    this.mesh.rotation.set(0,0,0);
    v.seatPos(seat,this.pos);
    this.state="sit"; this.arrived=true;
    pose(this.rig,this.state,this.phase,false,this.role);
  }
  vehicleUpdate(dt) {
    const v=this.manager.getVehicle(this.seat.vehicle);
    if(!v) return; // An unloaded seat and its claim survive until the car streams in.
    const seat=this.seat.seat;
    if(v.seatOf(this.id)!==seat && !v.claimSeat(seat,this.id)) {
      this.seat=null;
      const spot=v.doorSpot(seat), y=heightAt(spot.x,spot.z);
      resolveCircle(spot,.27,this.around(spot),y+.12,y+1.6);
      this.standAt(spot); return;
    }
    if(this.state==="enter") {
      if(Math.abs(v.speed)>=1) {
        v.setDoor(v.def.seats[seat].door,false);
        this.releaseClaim(v); this.standAt(this.pos); return;
      }
      const doorSpot=v.doorSpot(seat);
      if(!this.boardPath) {
        this.boardPath=[];
        // When the door is on the far side, walk around the nearest bumper.
        const dx=this.pos.x-v.pos.x, dz=this.pos.z-v.pos.z;
        const localX=dx*Math.cos(v.yaw)-dz*Math.sin(v.yaw);
        const localZ=dx*Math.sin(v.yaw)+dz*Math.cos(v.yaw);
        const side=Math.sign(v.def.seats[seat].pos[0]);
        if(localX*side<0) {
          const z=localZ>(v.def.zFront+v.def.zRear)/2 ? v.def.zFront+1 : v.def.zRear-1;
          for(const s of [-side,side]) this.boardPath.push(v.localToWorld(s*(v.def.halfW+.9),0,z));
        }
      }
      const next=this.boardPath[0];
      if(next) { if(this.move(dt,next,.22,false)) this.boardPath.shift(); return; }
      if(!this.move(dt,doorSpot,.48,false)) return;
      const door=v.def.seats[seat].door;
      v.setDoor(door,true); this.doorAge=(this.doorAge||0)+dt;
      if(this.doorAge<.35) return;
      this.attach(v); v.setDoor(door,false); emit("npc:seated",{npc:this});
    } else {
      if(this.mesh.parent!==v.mesh) this.attach(v);
      else v.seatPos(seat,this.pos);
    }
  }
  dodgeCar(v) {
    if(!v || Math.abs(v.speed)<3) return false;
    const dx=this.pos.x-v.pos.x, dz=this.pos.z-v.pos.z;
    const vx=v.vel.x, vz=v.vel.z, speed2=vx*vx+vz*vz;
    if(speed2<9) return false;
    const t=(dx*vx+dz*vz)/speed2;
    if(t<=0 || t>.85 || Math.hypot(dx-vx*t,dz-vz*t)>v.def.halfW+.6) return false;
    const speed=Math.sqrt(speed2), side=dx*vz-dz*vx>=0?1:-1;
    this.walkTo(this.pos.x+side*vz*2.6/speed,this.pos.z-side*vx*2.6/speed,{run:true});
    return true;
  }
  sync(dt=0) {
    if(this.mesh.parent===this.manager.root) {
      this.mesh.position.copy(this.pos);
      const previous=this.mesh.rotation.y;
      const turn=Math.atan2(Math.sin(this.yaw-previous),Math.cos(this.yaw-previous));
      this.mesh.rotation.y=dt>0&&!this.fly?previous+turn*(1-Math.exp(-10*dt)):this.yaw;
      if(this.fly) this.mesh.position.y+=.9;          // tumbling turns about the hips, not the feet
    }
  }
  update(dt,frame) {
    this.animT=(this.animT||0)+dt;
    const actor=this.actor;
    if(actor){actor.group.visible=!this.fly&&!this.seat&&this.state!=="down";this.rig.body.visible=!actor.group.visible;}
    if(this.fly) { this.flyUpdate(dt); this.sync(); return; }
    if(this.closing && (this.closing.time-=dt)<=0) { this.closing.v.setDoor(this.closing.door,false); this.closing=null; }
    if(this.striking && (this.striking.time-=dt)<=0) { this.striking.finish(); this.striking=null; this.state=this.seat?"sit":"idle"; }
    if(this.seat) this.vehicleUpdate(dt);
    else if(this.perch) { /* sitting on furniture: stays put */ }
    else if(this.state!=="down") {
      // Distant stationary people need fewer collision queries. Keep full rates for combat and moving orders.
      const nearPlayer=frame.playerPos && distance(this.pos,frame.playerPos)<35;
      this.senseIn-=dt;
      const sense=nearPlayer || !!this.order || this.senseIn<=0;
      if(sense) this.senseIn=.17;
      const nearby=sense ? this.around() : [];
      const hit=nearby.find(c=>c.vehicle && Math.abs(c.vehicle.speed)>3 && !circleFree(this.pos.x,this.pos.z,.25,[c],this.pos.y+.12,this.pos.y+1.6));
      if(hit) {
        const speed=Math.abs(hit.vehicle.speed), cv=hit.vehicle.vel||{x:0,z:0};
        this.health=Math.max(0,this.health-speed*4);
        // thrown along with the car and a little away from its centreline, up into the air
        const dx=this.pos.x-hit.vehicle.pos.x, dz=this.pos.z-hit.vehicle.pos.z, dl=Math.hypot(dx,dz)||1;
        const k=.85, side=Math.min(4,speed*.25);
        this.knock(cv.x*k+dx/dl*side, 1.5+speed*.28, cv.z*k+dz/dl*side);
        this.yaw=Math.atan2(-cv.x,-cv.z);
        emit("npc:hit",{npc:this,speed,vehicle:hit.vehicle});
      } else if(this.push) {
        const pu=this.push, step={x:this.pos.x+pu.x*dt,z:this.pos.z+pu.z*dt};
        resolveCircle(step,.26,nearby,this.pos.y+.12,this.pos.y+1.6);
        this.pos.set(step.x,heightAt(step.x,step.z),step.z);
        if((pu.t-=dt)<=0) this.push=null;
      } else if(this.order) {
        const o=this.order,dest=o.getPos?o.getPos():o;
        if(dest && (o.keepPath?this.moveAlongPath(dt,dest,o.keep,nearby)==='arrived':this.move(dt,dest,o.keep,o.run))) {
          if(!this.arrived) emit("npc:arrived",{npc:this});
          this.arrived=true;
          if(!o.getPos) this.idle();
        } else this.arrived=false;
      } else if(this.state==="idle") {
        // a car creeping into someone moves them out of the way; a fast one coming at them makes them jump clear
        const bump=nearby.find(c=>c.vehicle && Math.abs(c.vehicle.speed)>.4 && !circleFree(this.pos.x,this.pos.z,.3,[c],this.pos.y+.12,this.pos.y+1.6));
        if(bump) { const bv=bump.vehicle.vel||{x:0,z:0}; this.shove(bv.x*1.4,bv.z*1.4); }
        else if(nearby.some(c=>this.dodgeCar(c.vehicle))) this.state="walk";
      }
    }
    if(this.state==="down" && !this.seat && this.downFor!==undefined && this.health>=25 && !this.hostile && (this.downFor+=dt)>GET_UP) {
      this.downFor=undefined; this.state="idle"; this.idle();
      emit("npc:up",{npc:this});
    }
    const attention=this.attention?.until>this.animT?this.attention:null;
    const focus=attention?.person.pos;
    if(focus&&attention.turnBody&&!this.order&&!this.perch&&!this.seat&&this.state==='idle'&&distance(focus,this.pos)>.3){
      const desired=Math.atan2(focus.x-this.pos.x,focus.z-this.pos.z);
      const turn=Math.atan2(Math.sin(desired-this.yaw),Math.cos(desired-this.yaw));
      // Let the eyes lead; turn the body only as far as the conversation requires.
      this.yaw+=Math.sign(turn)*Math.min(Math.max(0,Math.abs(turn)-.45),dt*1.8);
    }
    this.sync(dt);
    this.rig.armed=this.hostile;
    const dist=frame.playerPos?distance(this.pos,frame.playerPos):0,seen=frame.viewPos?distance(this.pos,frame.viewPos):dist;
    this.animAge+=dt;
    // how fast they're really going over the ground (smoothed), for the gait
    const measured=dt>0?this.moved/dt:0; this.moved=0;
    this.gait+=(measured-this.gait)*Math.min(1,dt*8);
    const talking=this.animT<(this.talkUntil||0)||this.state==="talk";
    const speechAge=this.animT-(this.talkStart??this.animT);
    const nodAge=this.animT-(attention?.nodAt??Infinity);
    const nod=nodAge>0&&nodAge<.52?Math.sin(Math.PI*nodAge/.52)*.16:0;
    if(actor?.group.visible&&this.state!=="down") {
      if(!this.mesh.visible||this.animAge<(seen>28?.05:0))return;
      const partner=attention?.person;
      const nearby=focus||(dist<7?frame.playerPos:null);
      const gaze=nearby&&!this.atMic?{x:nearby.x,y:nearby.y+(partner?.perch ? .67 : 1.42),z:nearby.z}:null;
      const pointAt=this.pointing?this.pointTarget:null;
      actor.update(Math.min(.06,this.animAge),{speed:this.gait,seat:this.perch,talk:talking,focus:pointAt||gaze,pointAt,atMic:this.atMic});
      this.animAge=0;
      return;
    }
    if(this.rig.crowdMesh&&!this.mesh.visible){this.animAge=0;return;}
    if(seen<30 && this.state!=="down") animateFace(this.rig,this.animT,talking,dt);
    const audience=focus||(dist<7?frame.playerPos:null);
    const direction=audience?Math.atan2(audience.x-this.pos.x,audience.z-this.pos.z)-this.mesh.rotation.y:0;
    const glance=Math.atan2(Math.sin(direction),Math.cos(direction));
    const lookYaw=this.lean||this.atMic||(this.work&&this.work!=="carry")||this.state==="down"||Math.abs(glance)>1.95?0:glance;
    if(this.animAge>=(seen>100?.22:seen>28&&frame.lite?.06:0)) {
      const performance={dt:this.animAge,talk:talking,speechAge,gesture:this.talkGesture,nod,lookYaw,blend:true};
      if(this.perch) animate(this.rig,{...performance,mode:"sit",chair:true,recline:0.05,act:this.act,turn:focus?0:this.turn});
      else if(this.seat || this.state==="sit") pose(this.rig,"sit",0,false,this.role);
      else animate(this.rig,{...performance,mode:this.state==="down"?"down":"stand",speed:this.gait,phase:this.phase,health:this.health,
        point:!!this.pointing,threat:this.state==="threaten",armed:this.hostile,strike:this.striking?1-Math.max(0,this.striking.time)/.25:-1,
        hitch:this.role==="hitchhiker"&&this.state==="idle"&&!this.order?-1:0,lean:this.lean&&!this.order&&this.gait<.12,atMic:!!this.atMic,work:this.work||null});
      this.animAge=0;
    }
  }
  serialize() {
    return {id:this.id,name:this.name,role:this.role,seed:this.seed,pos:this.pos.toArray(),yaw:this.yaw,
      state:this.perch?"idle":this.state,seat:this.seat&&{...this.seat},health:this.health,hostile:this.hostile,
      order:this.order && !this.order.getPos ? {...this.order} : null};
  }
  restore(r) {
    if(r.pos) this.pos.fromArray(r.pos);
    this.state=r.state==="strike"?"idle":r.state||"idle"; this.seat=r.seat&&{...r.seat};
    this.yaw=r.yaw??this.yaw; this.health=r.health??100; this.hostile=!!r.hostile;
    this.order=r.order&&{...r.order}; this.arrived=!this.order;
    if(this.state==="down") this.downFor=0;               // a knock that was saved still wears off
    this.sync(); return this;
  }
}
export class Npcs {
  constructor({root,getColliders=()=>[],getVehicle=()=>null}) {
    Object.assign(this,{root,getColliders,getVehicle,list:[],byId:new Map()});
  }
  get(id) { return this.byId.get(id)||null; }
  setCrowdDetail(enabled) { this.crowdDetail=enabled; }
  spawn(spec) {
    if(this.get(spec.id)) return this.get(spec.id);
    const n=new Npc(this,spec);
    this.byId.set(n.id,n); this.list.push(n); return n;
  }
  remove(n) {
    if(!n||!this.byId.delete(n.id)) return;
    this.list.splice(this.list.indexOf(n),1);
    n.setTarget(null); n.mesh.removeFromParent(); disposeCrowdRig(n.rig);
    if(n.closing) n.closing.v.setDoor(n.closing.door,false);
    if(n.striking) n.striking.finish();
  }
  update(dt,frame={}) { this.planBudget=3; for(const n of this.list) n.update(dt,frame); }
  colliders(x,z,r,out=[]) {
    for(const n of this.list) if(n.state!=="sit" && Math.hypot(n.pos.x-x,n.pos.z-z)<r+.3) {
      out.push({kind:"circle",r:.27,x:n.pos.x,z:n.pos.z,y0:n.pos.y,y1:n.pos.y+(n.state==="down"?.3:1.65),npc:n});
    }
    return out;
  }
  setQuality({lite}) { this.lite=lite; }
  clear() { for(const n of [...this.list]) this.remove(n); }
  dispose() { this.clear(); }
}
