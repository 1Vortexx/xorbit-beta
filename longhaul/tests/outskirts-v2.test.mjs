// The prologue's surroundings: town ground, lawns, street trees, country roads and the relief round them.
//   node --import <loader registering tools/three-loader.mjs> tests/outskirts-v2.test.mjs
import assert from 'node:assert/strict';
const c2=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={body:{append(){}},createElement:()=>({width:0,height:0,getContext:()=>c2,setAttribute(){},append(){},remove(){},hidden:false,style:{},dataset:{}})};
const { setSeed, roadX, roadY } = await import('../js/world/base.js');
const { heightAt, surfaceAt } = await import('../js/world/terrain.js');
const { setAuthoredGround } = await import('../js/world/authored.js');
const { makePlan } = await import('../js/campaign/v2/sites.js');
const { makeRelief } = await import('../js/campaign/v2/outskirts.js');
const { lawnRects, paved, BUILDINGS } = await import('../js/campaign/v2/streets.js');
setSeed(19112112);
const plan=makePlan(),{school,depot,drywell,workshop}=plan.sites,relief=makeRelief(plan.country,[school,depot,drywell,workshop]);
setAuthoredGround(plan.features,relief);relief.grade();

// no bank round a town: within 150 m of the pad edge the ground stays gentle
for(const s of [school,drywell])for(let a=0;a<6.28;a+=.2){
  let prev=heightAt(s.x+Math.cos(a)*120,s.z+Math.sin(a)*120);
  for(let r=124;r<260;r+=4){const y=heightAt(s.x+Math.cos(a)*r,s.z+Math.sin(a)*r);assert.ok(Math.abs(y-prev)/4<.3,`steep ground ${r} m from ${s.name} at ${a.toFixed(1)}: ${((y-prev)/4).toFixed(2)} ${surfaceAt(s.x+Math.cos(a)*r,s.z+Math.sin(a)*r)}`);prev=y;}
}
// ranges rise beyond the strip, while the main road keeps its own level
const far=heightAt(roadX(1500)+2600,1500)-roadY(1500);assert.ok(far>120,'mountains out east: '+far);
assert.equal(heightAt(roadX(900),900),roadY(900));
// country roads: graded bed, gravel underfoot, no steeper than 9.5 %
for(const r of plan.country){
  for(let x=r.x0+20;x<r.x1-20;x+=37){const z=r.zAt(x);assert.equal(surfaceAt(x,z),'gravel',r.name);assert.ok(Math.abs(heightAt(x,z+2)-heightAt(x,z))<.15,r.name+' bed not level across');}
  for(let i=1;i<r.ys.length;i++)assert.ok(Math.abs(r.ys[i]-r.ys[i-1])/8<.095,r.name+' too steep');
}
// lawns never run under a building, and nothing paved is inside a lawn's tuft area check
for(const [x0,x1,z0,z1] of lawnRects())for(const [bx,bz,w,d] of BUILDINGS)assert.ok(x1<=bx-w/2||x0>=bx+w/2||z1<=bz-d/2||z0>=bz+d/2,'lawn under a building');
assert.ok(paved(-70+6.4,10,.3),'old street tree spot was on the pavement');
assert.ok(!paved(-70+8.6,10,.35),'verge is clear');
setAuthoredGround();
console.log('outskirts-v2 ok');

// no street stops in the middle of nowhere: every end of a neighbourhood street meets another road, or is a
// cul-de-sac's turning circle
{
  const { HIGH, CROSS } = await import('../js/campaign/v2/streets.js');
  setAuthoredGround(plan.features,relief);
  const lines=[];
  for(const r of plan.routes)lines.push([r.a,r.b]);
  for(const l of plan.suburbs)for(const r of l.roads)for(let i=0;i<r.pts.length-1;i++)lines.push([r.pts[i],r.pts[i+1],r]);
  for(const t of [school,drywell]){for(const x of HIGH)lines.push([{x:t.x+x,z:t.z-90},{x:t.x+x,z:t.z+90}]);for(const z of CROSS)lines.push([{x:t.x-100,z:t.z+z},{x:t.x+100,z:t.z+z}]);}
  const dist=(p,[a,b])=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);};
  for(const l of plan.suburbs)for(const r of l.roads)for(const end of [r.pts[0],r.pts.at(-1)]){
    if(l.culs.some(c=>Math.hypot(end.x-c.x,end.z-c.z)<1))continue;
    assert.ok(lines.some(ln=>ln[2]!==r&&dist(end,ln)<8),`${l.name}: ${r.name} ends in nowhere at ${end.x.toFixed(0)},${end.z.toFixed(0)}`);
    assert.ok(['asphalt','concrete'].includes(surfaceAt(r.pts[2].x,r.pts[2].z)),r.name+' is paved underfoot');
  }
  setAuthoredGround();
  console.log('suburbs: every street end joins another road or a turning circle');
}
