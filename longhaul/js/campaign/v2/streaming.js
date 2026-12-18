import * as THREE from 'three';
import { origin } from '../../core/origin.js';
// Distance streaming for what the prologue keeps loaded all the time: both towns' static pieces, and the people and
// cars that fill them. Far things are hidden (no draw calls, no shadow passes); middling ones stop casting shadows.

// Static town pieces: each direct child of the towns group is hidden once the camera is beyond its range
// (plus its own size). Re-collected whenever the group gains or loses children.
export class TownCull {
  constructor(group,skip,lite){this.group=group;this.skip=skip;this.lite=lite;this.items=[];this.size=-1;this.wait=0;}
  collect(){
    const skip=this.skip(),box=new THREE.Box3(),sphere=new THREE.Sphere();
    this.group.updateMatrixWorld(true);this.items=[];this.size=this.group.children.length;
    for(const o of this.group.children){
      if(skip.has(o)||o.isLight)continue;
      box.setFromObject(o);if(box.isEmpty())continue;
      box.getBoundingSphere(sphere);
      // roads and large batches carry the view of the town from afar; small fittings only matter close up
      this.items.push({o,c:sphere.center.clone().add(origin),r:sphere.radius,range:o.userData.cullRange??(sphere.radius<4?380:sphere.radius<30?900:1500)});
    }
  }
  update(dt,cam){
    if(this.group.children.length!==this.size)this.collect();
    if((this.wait-=dt)>0)return;this.wait=.25;
    const lite=this.lite(),k=lite?.65:1;
    for(const it of this.items){
      const distance=it.c.distanceToSquared(cam),R=it.range*k+it.r;
      it.o.visible=distance<R*R;
      const foliage=it.o.userData.foliage;
      if(!foliage)continue;
      foliage.near.visible=!lite&&distance<(it.r+115)**2;
      foliage.far.visible=!foliage.near.visible;
      if(foliage.details)foliage.details.visible=!lite&&distance<(it.r+72)**2;
    }
  }
}

// People and vehicles. A person is ~30 meshes and a car ~100, so a full town costs thousands of draw calls:
//  · people: full rig with shadows up close, without shadows a little further, then a stand-in (legs, body and head
//    in their own clothes, all stand-ins in three instanced draw calls), then nothing;
//  · cars: full with shadows up close, then no shadows, then without their small fittings (lamps, mirrors, badges,
//    handles…), then nothing. The driven car is always full.
// Only meshes that cast shadows / were visible when first seen are switched, so nothing the models hide on purpose
// is shown again.
const unitBox=new THREE.BoxGeometry(1,1,1),unitHead=new THREE.SphereGeometry(1,8,6);
function casters(obj,root){
  if(!obj._lhCasters){obj._lhCasters=[];root.traverse(m=>{if(m.isMesh&&m.castShadow)obj._lhCasters.push(m);});}
  return obj._lhCasters;
}
// A car's parts by size: [fittings under ~0.4 m, panels under ~1 m]; dropped at middle and long range
function partsBySize(v){
  if(v._lhSmall)return v._lhSmall;
  const out=[[],[]],s=new THREE.Vector3();v.mesh.updateMatrixWorld(true);
  v.mesh.traverse(m=>{
    if(!m.isMesh||!m.visible||m.material?.visible===false||!m.geometry)return;
    if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();
    const r=m.geometry.boundingSphere.radius*Math.max(...m.getWorldScale(s).toArray());
    if(r<.42)out[0].push(m);else if(r<1)out[1].push(m);
  });
  return v._lhSmall=out;
}
// 0 full · 1 no shadows · 2 no fittings · 3 body shell only · 4 hidden
function carTier(v,d,k,driven){
  const t=v===driven?0:d>340*k?4:d>150*k?3:d>60*k?2:d>45*k?1:0,was=v._lhTier??0;
  if(v._lhTier===t)return;
  v.mesh.visible=t<4;
  for(const m of casters(v,v.mesh))m.castShadow=t===0;
  const [fit,panel]=partsBySize(v);
  if((t>=2)!==(was>=2))for(const m of fit)m.visible=t<2;
  if((t>=3)!==(was>=3))for(const m of panel)m.visible=t<3;
  v._lhTier=t;
}
export class ActorCull {
  constructor(){this.parts=null;}
  standins(root){
    if(this.parts)return this.parts;
    const mat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.94}),make=geo=>{
      const m=new THREE.InstancedMesh(geo,mat,256);m.count=0;m.frustumCulled=false;m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(256*3),3);m.name='People far off';root.add(m);return m;};
    return this.parts={mat,legs:make(unitBox),body:make(unitBox),head:make(unitHead)};
  }
  update(cam,{vehicles,npcs,dogs=[],driven=null,lite}){
    const k=lite?.7:1;
    for(const v of vehicles?.list||[])if(v.mesh)carTier(v,v.pos.distanceTo(cam),k,driven);
    for(const g of dogs)if(g.mesh){const d=g.pos.distanceTo(cam),t=d<30*k?0:d<90*k?1:2;if(g._lhTier!==t){g.mesh.visible=t<2;for(const m of casters(g,g.mesh))m.castShadow=t===0;g._lhTier=t;}}
    if(!npcs?.root)return;
    const P=this.standins(npcs.root);let n=0;
    const m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),pos=new THREE.Vector3(),sc=new THREE.Vector3(),c=new THREE.Color();
    const put=(mesh,x,y,z,sx,sy,sz,yaw,hex)=>{q.setFromEuler(e.set(0,yaw,0));mesh.setMatrixAt(n,m.compose(pos.set(x,y,z),q,sc.set(sx,sy,sz)));mesh.setColorAt(n,c.setHex(hex));};
    for(const p of npcs.list){
      if(!p.mesh)continue;
      const d=p.pos.distanceTo(cam),free=p.mesh.parent===npcs.root&&!p.seat&&!p.fly&&p.state!=='sit'&&p.state!=='down'&&!!p.rig?.colors;
      const t=d<25*k?0:d<45*k||(!free&&d<60*k)?1:d<200*k&&free&&n<256?2:3;
      if(p._lhTier!==t){p.mesh.visible=t<2;for(const mm of casters(p,p.mesh))mm.castShadow=t===0;p._lhTier=t;}
      if(t!==2)continue;
      const {skin,shirt,pants}=p.rig.colors,h=p.rig.scale?.h||1,w=p.rig.scale?.w||1,x=p.pos.x,y=p.pos.y,z=p.pos.z,yaw=p.yaw||0;
      put(P.legs,x,y+.45*h,z,.36*w,.9*h,.22,yaw,pants);put(P.body,x,y+1.2*h,z,.44*w,.62*h,.26,yaw,shirt);put(P.head,x,y+1.63*h,z,.12,.15*h,.12,yaw,skin);
      n++;
    }
    for(const mesh of [P.legs,P.body,P.head]){mesh.count=n;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
  }
  // everything back to full (the prologue ending: free roam does its own thing)
  dispose(vehicles,npcs){
    for(const v of vehicles?.list||[])if(v.mesh){v.mesh.visible=true;for(const m of v._lhCasters||[])m.castShadow=true;if(v._lhTier>=2)for(const m of v._lhSmall[0])m.visible=true;if(v._lhTier>=3)for(const m of v._lhSmall[1])m.visible=true;v._lhTier=undefined;}
    for(const p of npcs?.list||[])if(p.mesh){p.mesh.visible=true;for(const m of p._lhCasters||[])m.castShadow=true;p._lhTier=undefined;}
    if(this.parts){for(const k of ['legs','body','head']){this.parts[k].removeFromParent();this.parts[k].dispose();}this.parts.mat.dispose();this.parts=null;}
  }
}
