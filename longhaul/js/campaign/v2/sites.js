import { clue } from './clues.js';
import { detailedBuilding } from './buildings.js';
import * as THREE from 'three';
import { roadX, roadY, heightAt } from '../../world/terrain.js';
import { setAuthoredGround } from '../../world/authored.js';
import { addOccluder, removeOccluder, addTarget, removeAllUnder } from '../../core/targets.js';
import { M, box } from '../mesh.js';
import { dressTown, lampGlow, lampMatRef } from './streets.js';
import { OUTER_WALK_X, SCHOOL_FRONT, TOWN_CROSSWALKS, TOWN_GROUPS } from './pedestrian-paths.js';
import { M as worldMaterials } from '../../world/tex.js';
import { boxSurface, surfaceMap } from '../../surfaces.js';
import { samplePath } from './cinematics.js';
import { Outskirts, countryRoads, roadFeatures, makeRelief } from './outskirts.js';
import { TownCull } from './streaming.js';
import { suburbLayout, buildSuburb, path, asphaltGhosts } from './suburbs.js';
import { buildCampus } from './school/index.js';
import { TOWN_PLANS } from './streets.js';
import { openingShots } from './direction.js';
import { PUBLIC_BENCHES, parkBench, litterBin } from './outdoor-furniture.js';
export function makePlan() {
  const z0=200, town=(z)=>({x:roadX(z)+420,z,y:roadY(z),yaw:0});
  const school={...town(z0),name:'Westhaven High School'},depot={...town(z0+900),name:'Westhaven Service Depot'},drywell={...town(z0+2400),name:'Drywell Pump Station'};
  const bridge={x:roadX(z0+1700)+280,z:z0+1700,y:roadY(z0+1700),yaw:0,name:'Destroyed east approach'};
  const workshop={...town(z0+2650),name:'Drywell recovery clinic'};
  // the Reeds' house, No. 13 on the north row (the old lot is inside the school grounds since the rebuild)
  const home={x:school.x-42,z:school.z+78,y:school.y,yaw:0,town:'Westhaven',name:'Cal’s home',home:true};
  const sites={school,home,depot,drywell,bridge,workshop};
  const features=[];
  // the pads ease back into the natural ground over 70 m: a town on a gentle rise or in a hollow, never in a cut
  // (the two towns' pads also take the ring road round them, see suburbs.js)
  for (const s of [school,depot,drywell,workshop]) features.push({...s,hx:s===school||s===drywell?136:110,hz:s===school||s===drywell?120:95,blend:70,surface:'concrete'});
  // A second two-way highway: independent lanes, junctions, destinations and an end-to-end drivable loop.
  const routes=[];
  for(let z=z0-140;z<z0+2850;z+=40) {
    const a={x:roadX(z)+280,z}, b={x:roadX(z+40)+280,z:z+40};
    routes.push({a,b,name:'Highway 9'});
    features.push({x:(a.x+b.x)/2,z:z+20,y:roadY(z+20),grade:(roadY(z+40)-roadY(z))/40,hx:7,hz:20,blend:20,surface:'asphalt'});
  }
  // past its end junctions Highway 9 sweeps round and merges with the main road instead of stopping in the desert
  for(const [z1,dir] of [[z0-140,-1],[z0+2850,1]]){
    const pts=path([[280,0],[262,90],[200,190],[110,270],[30,330],[11,370]].map(([o,dz])=>{const z=z1+dir*dz;return {x:roadX(z)+o,z};}),10);
    for(let i=0;i<pts.length-1;i++)routes.push({a:pts[i],b:pts[i+1],name:'Highway 9'});
    features.push(...asphaltGhosts(pts,6));
  }
  for(const z of [z0-140,z0+900,z0+2400,z0+2850]) {
    const start=roadX(z);
    routes.push({a:{x:start,z},b:{x:start+530,z},name:'Westhaven / Drywell connector'});
    features.push({x:start+265,z,y:roadY(z),hx:265,hz:6,blend:20,surface:'asphalt'});
  }
  // The towns join the roads: Westhaven's centre street runs south to the connector, and in both towns the south
  // cross street runs west to Highway 9, so you can drive in from the main road.
  const link=(a,b,name,y0,y1)=>{
   routes.push({a,b,name,w:9});
   const alongZ=a.x===b.x,len=alongZ?Math.abs(b.z-a.z):Math.abs(b.x-a.x);
   features.push({x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(y0+y1)/2,grade:alongZ?(y1-y0)/(b.z-a.z):0,gradeX:alongZ?0:(y1-y0)/(b.x-a.x),hx:alongZ?4.5:len/2,hz:alongZ?len/2:4.5,blend:20,surface:'asphalt'});
  };
  link({x:school.x,z:school.z-90},{x:school.x,z:z0-140+6},'Westhaven Road',school.y,roadY(z0-140));
  for(const [s,name] of [[school,'Westhaven'],[drywell,'Drywell']]){
   const z=s.z-55,hx=roadX(z)+280+6;
   link({x:hx,z},{x:s.x-100,z},name+' / Highway 9',roadY(z),s.y);
   s.junction={x:hx,z,name};
  }
  link({x:depot.x-24,z:depot.z},{x:depot.x-24,z:depot.z-23},'Service Depot driveway',depot.y,depot.y);
  link({x:depot.x-24,z:depot.z-23},{x:depot.x+16,z:depot.z-23},'Service Depot parking',depot.y,depot.y);
  // the neighbourhoods round both towns: a ring road that every street end joins, residential streets that curve and
  // loop back to the highway, cul-de-sacs. Westhaven's north connector, which used to stop short of town, is its ring's north arm.
  const suburbs=[
    suburbLayout(school,'Westhaven',1,{north:{z:z0-140-school.z,from:roadX(z0-140)+530-school.x}}),
    suburbLayout(drywell,'Drywell',-1,{eastLink:true}),
  ];
  for(const l of suburbs)features.push(...l.pads);
  // gravel country roads out into the hills and ranges (graded by the relief, see outskirts.js)
  const country=countryRoads(sites,z0);features.push(...roadFeatures(country));
  return {sites,routes,features,z0,country,suburbs};
}
export class PrologueWorld {
  constructor(ctx) {this.ctx=ctx;this.plan=makePlan();this.sites=this.plan.sites;this.objects=new Map();this.solids=[];this.ownedMaterials=[];this.roadParts=[];this.buildings=[];this.doors=new Map();this.doorStates={};this.clueFixtures=new Set();this.labelMaterials=new Map();}
  bind() {const {school,depot,drywell,workshop}=this.sites,relief=makeRelief(this.plan.country,[school,depot,drywell,workshop]);setAuthoredGround(this.plan.features,relief);relief.grade();}
  build() {
    this.trees=[];this.lamps=[];this.group=new THREE.Group();this.group.name='The Way Back / towns';
    this.lampMat=lampMatRef.m=new THREE.MeshStandardMaterial({color:0xe9dfc0,emissive:0xffd29a,emissiveIntensity:0,roughness:.5});this.ownedMaterials.push(this.lampMat);this.ctx.root.add(this.group);
    for(const r of this.plan.routes) this.road(r.a,r.b,r.w||12,r.name);
    // where the town roads leave Highway 9: a sign pointing the way in
    for(const s of [this.sites.school,this.sites.drywell])if(s.junction){const j=s.junction;this.sign(j.x+5,heightAt(j.x+5,j.z-9)+2.2,j.z-9,j.name.toUpperCase()+'  →  TOWN CENTRE');this.prop({x:j.x+5,y:heightAt(j.x+5,j.z-9),z:j.z-9},0,0,.1,2.2,.1,0x576c61);}
    this.town(this.sites.school,'Westhaven');this.town(this.sites.drywell,'Drywell');
    this.room(this.sites.depot,24,20,'SERVICE DEPOT',0x697c81);
    const depot=this.sites.depot;
    this.sign(depot.x-19,depot.y+1.7,depot.z-4,'SERVICE DEPOT / PARKING');
    for(const x of [-5,-1.6,1.8,5.2,8.6,12])this.prop(depot,x,-18,.075,.04,4,0xe1d4b1);
    this.room(this.sites.workshop,24,20,'DRYWELL CLINIC',0xb59b7b);
    this.campus=buildCampus(this);
    const s=this.sites.drywell;this.room(s,26,20,'DRYWELL PUMP STATION',0x837e68);
    for(const x of [-8,-4,0,4,8])this.prop(s,x,-22,2.4,1,1,0x8b7060,true);
    const b=this.sites.bridge;
    this.sign(b.x,b.y+2,b.z-20,'ROAD CLOSED / SPAN DESTROYED');
    this.bridgeBarrier=this.prop(b,0,0,13,1.3,2,0x69645e,true);this.bridgeBarrier.material=boxSurface('concrete',0xaca18e);this.bridgeCollider=this.solids[this.solids.length-1]; // solid barricade, never a lethal invisible void
    this.sign(roadX(this.plan.z0-140)+20,roadY(this.plan.z0-140)+2,this.plan.z0-140,'WESTHAVEN → / HIGHWAY 9');
    this.sign(roadX(this.plan.z0+2400)+20,roadY(this.plan.z0+2400)+2,this.plan.z0+2400,'DRYWELL → / HIGHWAY 9');
    this.streetDetails(this.sites.school,'Westhaven');this.streetDetails(this.sites.drywell,'Drywell');this.pumpCourt(this.sites.drywell);
    this.busSign=this.busSign||null;   // the 14:50 sign at the east gate is the campus's (school/grounds.js)
    this.interiorLights=[new THREE.PointLight(0xffead0,0,18,2),new THREE.PointLight(0xe5ece3,0,18,2)];for(const light of this.interiorLights)this.group.add(light);
    for(const l of this.plan.suburbs)buildSuburb(this,l.site,l);
    this.flushRoads();
    this.glow=lampGlow(this.lamps,()=>((this.ctx.time?.()??.5)%1)*24);this.group.add(this.glow.mesh);this.ownedMaterials.push(this.glow.mesh.material);
    this.batchBuildings();
    this.outskirts=new Outskirts({root:this.ctx.root,roads:this.plan.country,lite:()=>!!this.ctx.lite?.()});
    for(const r of this.plan.country){
      // a fingerpost where each country road leaves its junction
      const x=r.xs+r.dir*9,z=r.zAt(x)-r.half-2.2,y=heightAt(x,z),sign=this.sign(x,y+2.1,z,(r.dir>0?'':'←  ')+r.name.toUpperCase()+(r.dir>0?'  →':''));
      sign.rotation.y=r.dir>0?-Math.PI/2:Math.PI/2;sign.scale.set(.6,1,1);this.prop({x,y,z},0,0,.1,2.1,.1,0x576c61);
    }
    this.cull=new TownCull(this.group,()=>this.cullSkip(),()=>!!this.ctx.lite?.());
    this.outskirts.update(this.ctx.camera?.position||this.sites.school,true);
  }
  // pieces whose visibility the story drives: never hidden or shown by distance
  cullSkip(){
    const skip=new Set([this.glow?.mesh,this.bridgeBarrier?.parent,...(this.interiorLights||[])]);
    for(const o of this.objects.values())for(let p=o.mesh;p&&p!==this.group;p=p.parent)skip.add(p);
    return skip;
  }
  batchBuildings(){
    // Keep interaction meshes and the mutable blockade separate. Batch the static town geometry.
    this.group.updateMatrixWorld(true);
    const inverse=new THREE.Matrix4().copy(this.group.matrixWorld).invert(),batches=new Map(),old=[];
    this.group.traverse(o=>{
      if(!o.isMesh||o.isInstancedMesh||o.geometry?.type!=='BoxGeometry'||o===this.bridgeBarrier)return;
      for(let p=o;p&&p!==this.group;p=p.parent)if(p.userData.dynamic||p.userData.target)return;
      const p=o.geometry.parameters,m=new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld);
      const origin=new THREE.Vector3().setFromMatrixPosition(m),key=o.material.uuid+':'+Math.floor(origin.x/160)+':'+Math.floor(origin.z/160);
      if(!batches.has(key))batches.set(key,{material:o.material,base:origin.clone(),items:[]});
      batches.get(key).items.push({matrix:m,scale:new THREE.Matrix4().makeScale(p.width,p.height,p.depth)});old.push(o);
    });
    if(!batches.size)return;
    const unit=new THREE.BoxGeometry(1,1,1);
    for(const {material,base,items}of batches.values()){
      const mesh=new THREE.InstancedMesh(unit,material,items.length);mesh.position.copy(base);mesh.castShadow=mesh.receiveShadow=true;
      items.forEach(({matrix,scale},i)=>{const m=matrix.clone();m.elements[12]-=base.x;m.elements[13]-=base.y;m.elements[14]-=base.z;mesh.setMatrixAt(i,m.multiply(scale));});
      mesh.computeBoundingSphere();this.group.add(mesh);addOccluder(mesh);
    }
    for(const o of old){removeOccluder(o);o.geometry.dispose();o.removeFromParent();}
  }
  road(a,b,width,name,stripes=true) {
    const len=Math.hypot(b.x-a.x,b.z-a.z),steps=Math.max(1,Math.ceil(len/12));
    for(let i=0;i<steps;i++) {
      const t=(i+.5)/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,seg=len/steps;
      const at=k=>heightAt(a.x+(b.x-a.x)*k,a.z+(b.z-a.z)*k),ya=at(i/steps),yb=at((i+1)/steps);
      const y=Math.max(heightAt(x,z),(ya+yb)/2)+.045,yaw=Math.atan2(b.x-a.x,b.z-a.z),pitch=-Math.atan2(yb-ya,seg);
      this.roadParts.push({x,y,z,yaw,pitch,w:width,h:.055,d:seg+.12,kind:'asphalt'});
      if(stripes&&i%2===0)this.roadParts.push({x,y:y+.04,z,yaw,pitch,w:.15,h:.025,d:Math.min(3,seg),kind:'stripe'});
    }
  }
  flushRoads() {
    const batches=new Map();
    for(const p of this.roadParts){const key=Math.floor(p.z/400)+':'+p.kind;if(!batches.has(key))batches.set(key,[]);batches.get(key).push(p);}
    const unit=new THREE.BoxGeometry(1,1,1),matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(0,0,0,'YXZ');
    for(const list of batches.values()){
      const first=list[0],base={x:first.x,y:first.y,z:Math.floor(first.z/400)*400};
      const material=first.kind==='stripe'?M('lh2stripe',0xe4cc82):(worldMaterials.townRoad??M('lh2asphalt',0x383c3b));
      const mesh=new THREE.InstancedMesh(unit,material,list.length);
      mesh.position.set(base.x,base.y,base.z);mesh.receiveShadow=true;
      Object.assign(mesh.material,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});   // wins against the ground it lies on, even from far off
      list.forEach((p,i)=>{matrix.compose(new THREE.Vector3(p.x-base.x,p.y-base.y,p.z-base.z),q.setFromEuler(e.set(p.pitch||0,p.yaw,0)),new THREE.Vector3(p.w,p.h,p.d));mesh.setMatrixAt(i,matrix);});
      mesh.computeBoundingSphere();this.group.add(mesh);
    }
    this.roadParts=[];
  }
  town(s,name) {
    // Six blocks, two cross streets, a high street and accessible public buildings off the highway.
    const campus=s===this.sites.school,TP=TOWN_PLANS[campus?0:1];
    for(const x of [-70,0,70]){
     // in Westhaven the centre street stops at the school's front gate and starts again behind it
     if(campus&&x===0){this.road({x:s.x,z:s.z-90},{x:s.x,z:s.z-55},9,name+' Road');this.road({x:s.x,z:s.z+55},{x:s.x,z:s.z+90},9,name+' High Street');}
     else this.road({x:s.x+x,z:s.z-90},{x:s.x+x,z:s.z+90},9,name+' High Street');
    }
    for(const z of [-55,55])this.road({x:s.x-100,z:s.z+z},{x:s.x+100,z:s.z+z},9,name+' Cross Street');
    // Continuous sidewalks and marked crossings give pedestrians an actual downtown route.
    for(const z of TOWN_CROSSWALKS){
      for(const [a,b]of [[-108,-70],[-70,0],[0,70],[70,108]])if(!(campus&&Math.abs(z)<52&&Math.abs(a+b)<140))this.prop(s,(a+b)/2,z,b-a-10,.06,4,0xc5b89f);
      for(const x of [-70,0,70])if(!(campus&&x===0&&Math.abs(z)<60))for(let stripe=-3;stripe<=3;stripe++)this.prop(s,x+stripe,z,.48,.075,3,0xe7deca);
    }
    for(const side of [-1,1]){
      this.prop(s,side*OUTER_WALK_X,33.925,2.4,.11,34.25,0xbdb4a2);
      this.prop(s,side*101.9,49.85,4.6,.11,2,0xbdb4a2);
    }
    for(const [x,z] of TP.groups)this.prop(s,x,z,3.8,.08,3.2,0xbdb4a2);
    // school crossings over the front cross street: at the gate either side of Westhaven Road, and at both corners
    if(campus)for(const xc of [-63.4,-7,7,63.4])for(let stripe=-3;stripe<=3;stripe++)this.prop(s,xc,-55+stripe*1.2,3,.075,.55,0xe7deca);
    const names=['GENERAL STORE','DINER','WORKSHOP','POST & RADIO','WATER OFFICE','TOWN HALL','HOUSE 1','HOUSE 2','HOUSE 3','HOUSE 4','ROOMS','CLINIC'];
    const spots=[[-92,-28],[-42,-28],[42,-28],[92,-28],[-92,30],[-42,30],[42,30],[92,30],[-92,78],[-42,78],[42,78],[92,78]];
    // Westhaven: the diner, workshop and town hall stand across the front cross street, facing it; the Reeds' house
    // (No. 13) is the north row's west house; the old house lot is school ground
    const MOVED={1:[-42,-78],2:[42,-78],5:[-92,-78]};
    spots.forEach(([x,z],i)=>{
      if(campus&&i===6)return;
      const home=campus&&i===9,flip=campus&&!!MOVED[i];if(flip)[x,z]=MOVED[i];
      const building=this.room(home?this.sites.home:{x:s.x+x,z:s.z+z,y:s.y,yaw:0,town:name,flip},16,14,home?'HOUSE 1':names[i],[0xaf987b,0x8c9b94,0xa98570][i%3]);
      if(home){
        this.homeBuilding=building;
        this.label(building.group,'REED / 13',0,2.68,-7.19,1.6,.26);
      }
    });
    this.sign(s.x-15,s.y+2,s.z-80,name.toUpperCase()+' / SERVICES / HIGHWAY 9');
    // Sidewalks, shade, benches, and working supply counters make a town a usable stop.
    for(const x of [-62,62])for(const z of [-48,48]) {
      this.prop(s,x,z,1,.25,3,0xb7ac96);
      this.prop(s,x,z, .15,4,.15,0x535d5a);
      this.solid(s.x+x,s.z+z,.16,.16,s.y,s.y+4);
    }
    const store=this.buildings.find(b=>b.type==='store'&&b.site.town===name),counter=store.group.getObjectByName('Cash register');
    addTarget(counter,{id:'lh2:shop:'+name,name:name+' supplies',reach:2.2,actions:()=>[{key:'use',label:'Buy supplies',run:()=>this.ctx.dialogue({speaker:name+' supplies',role:'Community store',lines:['Water, food and basic repairs. Stocks for travellers are separate from clinic supplies.'],choices:[{id:'water',label:'Water',cost:'$3'},{id:'beans',label:'Canned food',cost:'$5'},{id:'repairkit',label:'Repair kit',cost:'$20'},{id:'back',label:'Leave'}],onChoose:id=>{if(id==='back')return;const price={water:3,beans:5,repairkit:20}[id];if(this.ctx.stock.pay({money:price}))this.ctx.stock.give({items:[{type:id,n:1}]});else this.ctx.notify('Not enough money.');}})}]});
  }
  streetDetails(s,name){
    const school=s===this.sites.school;
    for(const x of [-62,62])for(const z of [-48,48]){
      this.prop(s,x+.45,z,1,.09,.18,0x53645c).position.y+=3.96;this.prop(s,x+.9,z,.6,.12,.4,0xd9cfa9).position.y+=3.94;
      litterBin(this,s,x-1,z);
    }
    if(!school)for(const [x,z]of PUBLIC_BENCHES)parkBench(this,s,x,z);
    const avoid=school?samplePath(openingShots(s)[0]).filter(p=>p.y<s.y+11):[];
    const extra=PUBLIC_BENCHES.map(([x,z])=>[x,z,2.84,.94]);
    this.trees=(this.trees||[]).concat(dressTown(this,s,{avoid,extra,campus:school}).map(t=>({...t,x:s.x+t.x,z:s.z+t.z})));
    for(const [x,z,number]of [[47,67,13],[97,67,25],[-47,67,37],[-97,67,49]]){
      this.prop(s,x,z,.08,.95,.08,0x88704e);const box=this.prop(s,x,z,.48,.27,.26,0x61786a);box.position.y+=.9;
      this.label(this.group,String(number),s.x+x,s.y+1.1,s.z+z-.15,.3,.13);
    }
    this.prop(s,6,-62,.08,2.6,.08,0x576c61);this.sign(s.x+6,s.y+2.65,s.z-62,name.toUpperCase()+' / MESA STREET');
  }
  pumpCourt(s){
    this.prop(s,0,-16,14,.16,6,0x6f8279).position.y+=3.5;
    for(const x of [-6.5,6.5])this.prop(s,x,-16,.16,3.5,.16,0xb5bea8,true);
    for(const x of [-4,4]){
      const g=new THREE.Group();g.position.set(s.x+x,s.y,s.z-16);this.group.add(g);
      box(g,.8,1.4,.6,M('lh2pump',0x788b7e),0,.7,0);box(g,.64,.3,.035,M('lh2pumpDisplay',0x283c33),0,1.03,-.32);
      this.label(g,'FUEL / 5 L',0,1.03,-.35,.55,.23);
      const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(.42,1.1,0),new THREE.Vector3(.8,.8,-.1),new THREE.Vector3(.7,.25,-.05),new THREE.Vector3(.36,.4,0)]);
      const hose=new THREE.Mesh(new THREE.TubeGeometry(curve,12,.035,5,false),M('lh2hose',0x29332d));g.add(hose);
      this.solid(s.x+x,s.z-16,.8,.6,s.y,s.y+1.4);
      addTarget(g,{id:'lh2:fuel:'+x,name:'Drywell fuel pump',reach:2.4,actions:()=>{const v=this.ctx.truck?.();return [{key:'use',label:'Buy 5 L fuel ($10)',blocked:!v||Math.hypot(v.pos.x-(s.x+x),v.pos.z-(s.z-16))>8?'Park the pickup beside the pump.':v.running?'Turn the engine off first.':v.fuel>=v.def.tank?'The tank is full.':null,run:()=>{if(v&&this.ctx.stock.pay({money:10})){v.fuel=Math.min(v.def.tank,v.fuel+5);this.ctx.sfx?.('pour_start');this.pourTime=.6;this.ctx.notify('Added fuel to the pickup.');}else this.ctx.notify('Not enough money.');}}];}});
    }
  }
  room(s,w,d,title,color){return detailedBuilding(this,s,w,d,title,color);}
  label(parent,text,x,y,z,width=3,height=.4){
    const cached=this.labelMaterials.get(text);
    if(cached){const m=new THREE.Mesh(new THREE.PlaneGeometry(width,height),cached);m.position.set(x,y,z);m.rotation.y=Math.PI;parent.add(m);return m;}
    const c=document.createElement('canvas');c.width=1024;c.height=128;const p=c.getContext('2d');
    p.fillStyle='#29413d';p.fillRect(0,0,1024,128);p.strokeStyle='#c6b38d';p.lineWidth=5;p.strokeRect(8,8,1008,112);p.fillStyle='#f7e4bf';p.font='bold 42px sans-serif';p.textAlign='center';p.fillText(text,512,79,970);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.y=Math.PI;parent.add(m);this.labelMaterials.set(text,m.material);return m;
  }
  indoorAt(x,z){const inside=b=>Math.abs(x-b.site.x)<b.w/2&&Math.abs(z-b.site.z)<b.d/2;return this.buildings.find(inside)||(this.rooms||[]).find(inside)||(this.campus?.inside(x,z)?this.schoolBuilding:null);}
  openSceneDoors(id,site){
    const b=this.buildings.find(b=>b.site===site);if(!b)return;
    // Keep the foyer door shut behind the group during the school scenes.
    for(const d of b.doors)if(!d.id.includes('map-cabinet'))d.setOpen(!(/^P01\./.test(id)&&d.id.includes(':entry:in:')),true,false);
  }
  update(dt){
    this.glow?.update();
    const cam=this.ctx.camera?.position;if(cam){this.outskirts?.update(cam);this.cull?.update(dt,cam);this.campus?.update(dt,cam);}
    for(const door of this.doors.values())door.update(dt);
    if(this.pourTime>0){this.pourTime-=dt;if(this.pourTime<=0)this.ctx.sfx?.('pour_stop');}
    const p=this.ctx.player?.()?.pos,b=p&&this.indoorAt(p.x,p.z);
    for(const [i,light]of (this.interiorLights||[]).entries()){
      light.intensity=b&&!b.campus?27:0;if(b&&!b.campus)light.position.set(b.site.x+(i?1:-1)*b.w*.24,b.site.y+2.85,b.site.z);
    }
  }
  solid(x,z,w,d,y0,y1){this.solids.push({kind:'box',x,z,hx:w/2,hz:d/2,yaw:0,y0,y1});}
  prop(s,x,z,w,h,d,color,solid=false) {
    const g=new THREE.Group();g.position.set(s.x+x,s.y,s.z+z);this.group.add(g);
    const mesh=box(g,w,h,d,M('lh2prop'+color,color),0,h/2,0);
    if(solid){this.solid(s.x+x,s.z+z,w,d,s.y,s.y+h);addOccluder(mesh);}return mesh;
  }
  sign(x,y,z,text) {
    const c=document.createElement('canvas');c.width=1024;c.height=128;const p=c.getContext('2d');
    p.fillStyle='#375651';p.fillRect(0,0,1024,128);
    p.strokeStyle='#b9b39a';p.lineWidth=3;p.strokeRect(9,7,1006,114);
    for(let y=0;y<128;y++){
      p.fillStyle=y<76?`rgba(233,230,196,${.18*(1-y/76)})`:`rgba(75,52,34,${.4*(y-76)/52})`;
      p.fillRect(0,y,1024,1);
    }
    let seed=7397;
    for(let i=0;i<250;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const sx=seed%1024,sy=(seed>>>12)%128;
      p.fillStyle=sy<12||sy>113?'rgba(89,52,30,.46)':'rgba(219,206,179,.17)';
      p.fillRect(sx,sy,1+(seed>>>28)*.32,1+(seed>>>29)*.15);
    }
    for(const sx of [22,1002]){p.fillStyle='#a19c8c';p.beginPath();p.arc(sx,64,4,0,Math.PI*2);p.fill();}
    p.fillStyle='#f7e4bf';p.font='bold 42px sans-serif';p.textAlign='center';p.fillText(text,512,80,980);
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
    const mat=new THREE.MeshStandardMaterial({map,normalMap:surfaceMap('metal','n'),normalScale:new THREE.Vector2(.19,.19),roughness:.78,side:THREE.DoubleSide});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(6,.75),mat);m.position.set(x,y,z);m.rotation.y=Math.PI;this.group.add(m);return m;
  }
  // The ROOM 9 plate on the corridor wall beside the history classroom door: what the hints point at until it opens
  entrance(){
    const s=this.sites.school,g=new THREE.Group();g.position.set(s.x-38.83,s.y+1.55,s.z+4.52);this.group.add(g);
    const paper=box(g,.24,.28,.03,M('lh2doorplate',0xcfb891),0,0,0);paper.material.transparent=true;paper.material.opacity=0;
    addTarget(g,{id:'lh2:classroom',name:'Room 9 · History',reach:2.2,info:()=>({note:'Orin Bell · Ninth-grade history'}),actions:()=>[]});
    this.objects.set('classroom',{mesh:g,paper,label:'History classroom',pos:g.position.clone(),site:'school'});return g;
  }
  addObject(id,site,x,z,label,run){
    const {target}=clue(this,id,site,x,z,label,run);
    addTarget(target,{id:'lh2:'+id,name:label,reach:2.2,info:()=>({note:label}),actions:()=>[{key:'use',label:'Inspect',run}]});return target;
  }
  colliders(x,z,r,out) {for(const c of this.solids)if(Math.abs(c.x-x)<r+c.hx&&Math.abs(c.z-z)<r+c.hz)out.push(c);}
  dispose() {
    this.outskirts?.dispose();this.outskirts=null;this.cull=null;this.campus?.dispose();this.campus=null;
    setAuthoredGround();if(this.pourTime>0)this.ctx.sfx?.('pour_stop');if(!this.group)return;removeAllUnder(this.group);
    const mats=new Set(),geos=new Set();this.group.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geos.add(o.geometry);if(o.material?.map&&!o.material.userData.shared)mats.add(o.material);});
    for(const m of this.ownedMaterials)m.dispose();this.ownedMaterials=[];
    for(const g of geos)g.dispose();for(const m of mats){m.map.dispose();m.dispose();}
    this.group.removeFromParent();this.objects.clear();this.solids=[];this.doors.clear();this.buildings=[];this.glass?.dispose();this.rooms=[];for(const light of this.interiorLights||[])light.dispose?.();this.labelMaterials.clear();this.clueFixtures.clear();
  }
}
