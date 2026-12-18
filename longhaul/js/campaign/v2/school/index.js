import * as THREE from 'three';
import { Kit } from './kit.js';
import { plain } from './pbr.js';
import { buildShell, dressWindows } from './shell.js';
import { buildInteriors } from './interiors.js';
import { buildGrounds, buildCampusTrees } from './grounds.js';
import { BuildingDoor } from '../doors.js';
import { DOORS, ROOM9, room9Seats, INDOORS, MAIN, VEST, GYM, CANTEEN, EXT, INT, CAMPUS } from './layout.js';
export * from './layout.js';
// Westhaven High School and its grounds (the P01 map rebuild, sheet A-1). buildCampus(world) builds the whole block
// into one group at the school site and returns the building record the story code works with:
//   b.doors (hinged leaves, ids `${b.id}:${key}`), b.seats (Room 9 chairs), b.windowSeat, b.receptionMicLamp,
//   world.schoolBuilding, world.mapDoor (the map cabinet), world.busSign (the 14:50 sign, for pointing at).
// campus.update(dt, camera) runs the interior light pool and hides furniture when you're far away.
export function buildCampus(world){
 const site=world.sites.school,group=new THREE.Group();group.name='Westhaven High School campus';group.position.set(site.x,site.y,site.z);world.group.add(group);
 const id=Math.round(site.z)+':westhaven-high-school';
 const b={world,site,group,id,type:'school',title:'WESTHAVEN HIGH SCHOOL',w:0,d:0,details:[],doors:[],isSchool:true,campus:true};
 world.buildings.push(b);world.schoolBuilding=b;
 const K=new Kit({cell:64}),lights=[],owned=[],trees=[];
 const solid=(x0,z0,x1,z1,y0,y1)=>{if(x1-x0<.005||z1-z0<.005)return;world.solid(site.x+(x0+x1)/2,site.z+(z0+z1)/2,x1-x0,z1-z0,site.y+y0,site.y+y1);};
 const ctx={K,solid,lights,doorSpecs:DOORS,world,site,group,b,owned,trees};
 const shell=buildShell(ctx);
 dressWindows(ctx,shell);
 doorFrames(K);
 buildInteriors(ctx);
 buildGrounds(ctx,shell);
 b.details=[...K.parts].flatMap(([name,n])=>Array(n).fill(name));
 const {layers}=K.flush(group);
 group.add(buildCampusTrees({x:0,y:0,z:0},trees));
 // doors: every leaf a real hinged door with its own collider (doors.js)
 for(const d of DOORS){
  const h=d.style==='storefront'?2.36:2.13,swing=d.swing??(['entry','entry:in','resources'].includes(d.key)?-1:1);
  const leaves=d.pair?[1,-1]:[1];
  for(const side of leaves){
   const w=d.pair?d.w/2:d.w,key=d.pair?d.key+':'+side:d.key;
   const x=d.wall==='x'?d.x-side*d.w/2:d.x,z=d.wall==='z'?d.z+side*d.w/2:d.z;
   b.doors.push(new BuildingDoor(world,{id:id+':'+key,parent:group,x,z,yaw:d.wall==='z'?Math.PI/2:0,width:w,height:h,side,swing,style:d.style,name:d.name,pair:d.pair?id+':'+d.key:null}));
  }
 }
 // the map cabinet's door (P03 opens it and lifts the back panel)
 { const c=ROOM9.cabinet;
   const map=new BuildingDoor(world,{id:id+':map-cabinet',parent:group,x:c.x-.49,z:c.z-c.w/2+.03,y:.3,yaw:-Math.PI/2,width:c.w-.06,height:1.85,style:'wood',name:'map cabinet'});
   b.doors.push(map);world.mapDoor=map;
   const chart=world.label(map.hinge,'WORLD MAP / HISTORY ARCHIVE',(c.w-.06)/2,1.02,.065,1.5,.9);chart.rotation.y=0; }
 b.seats=room9Seats().map(({id,x,z})=>({id,x,z}));
 b.windowSeat={x:ROOM9.window.x,z:ROOM9.window.z-ROOM9.chairBack};
 // the interior light pool: four lamps that move to the fittings nearest the camera while it is indoors
 const pool=[0,1,2,3].map(()=>{const l=new THREE.PointLight(0xfff1de,0,11,1.6);l.castShadow=false;group.add(l);return l;});
 const inside=(x,z)=>INDOORS.some(([x0,x1,z0,z1])=>x>x0&&x<x1&&z>z0&&z<z1);
 const furnished=[layers.int,layers.wall].filter(Boolean);
 let wait=0;
 const campus={
  group,b,lights,layers,
  inside:(x,z)=>inside(x-site.x,z-site.z),
  update(dt,cam){
   if(!cam)return;if((wait-=dt)>0)return;wait=.15;
   const lx=cam.x-site.x,lz=cam.z-site.z,ly=cam.y-site.y,inn=inside(lx,lz)&&ly<8;
   if(inn){
    const near=lights.map(l=>({l,d:(l.x-lx)**2+(l.z-lz)**2+(l.y-ly)**2})).sort((a,c)=>a.d-c.d).slice(0,pool.length);
    pool.forEach((p,i)=>{const n=near[i];if(!n){p.intensity=0;return;}p.position.set(n.l.x,n.l.y,n.l.z);p.intensity=n.d<200?9:0;});
   }else for(const p of pool)p.intensity=0;
   // furniture and partitions only within reach
   const dx=Math.max(0,Math.abs(lx)-(MAIN.x1+5)),dz=Math.max(0,lz<MAIN.z0?MAIN.z0-lz:lz>GYM.z1?lz-GYM.z1:0),far=Math.hypot(dx,dz)>85;
   for(const g of furnished)g.visible=!far;
  },
  dispose(){for(const o of owned)o.dispose?.();for(const p of pool)p.dispose?.();},
 };
 world.campus=campus;
 return campus;
}

// Steel door frames (hollow metal, painted) round every leafed door; aluminium for the storefront ones.
function doorFrames(K){
 const steel=plain('steel-paint',{rough:.45,metal:.35}),alu=plain('aluminium',{rough:.35,metal:.7});
 K.layer='wall';
 for(const d of DOORS){
  const ext=(d.wall==='x'&&[MAIN.z0,MAIN.z1,VEST.z0].some(z=>Math.abs(d.z-z)<.01))||(d.wall==='z'&&[MAIN.x0,MAIN.x1,GYM.x1].some(x=>Math.abs(d.x-x)<.01));
  const t=(ext?EXT:d.key==='entry'?.15:INT)+.05,top=d.style==='storefront'?2.4:2.18,m=d.style==='storefront'?alu:steel,c=d.style==='storefront'?0xa9aca6:0x3a4a4b;
  const line=d.wall==='x'?(ext?(d.z===MAIN.z1?d.z-EXT/2:d.z+EXT/2):d.z):(ext?(d.x===MAIN.x1?d.x-EXT/2:d.x+EXT/2):d.x);
  const u=d.wall==='x'?d.x:d.z,h=(d.w+.1)/2;
  const B=(u0,u1,y0,y1)=>d.wall==='x'?K.box(m,u0,y0,line-t/2,u1,y1,line+t/2,{c}):K.box(m,line-t/2,y0,u0,line+t/2,y1,u1,{c});
  B(u-h-.05,u-h+.0,0,top+.05);B(u+h,u+h+.05,0,top+.05);B(u-h-.05,u+h+.05,top,top+.05);
  // the stop: a thin lip inside the frame the leaf closes against
  B(u-h,u-h+.015,0,top);B(u+h-.015,u+h,0,top);
 }
}
