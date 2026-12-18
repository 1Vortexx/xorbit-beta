// Opt-in campaign grading; inactive for legacy campaigns and free roam. No rendering imports/cycles.
// A feature is a box {x,z,hx,hz,y,grade?,gradeX?,blend?,surface}: the ground inside is flat at y (sloped by grade
// along z and gradeX along x) and eases back into the natural ground over `blend` metres (12 by default).
// A ghost feature ({ghost:true, hit(x,z)}) does not grade anything: it only asks the terrain for dense mesh columns
// over its box, keeps scenery off it, and reports its surface where hit() is true (country roads graded by relief).
let buckets=new Map(), relief=null;
export function setAuthoredGround(features=[], reliefFn=null) {
  buckets=new Map(); relief=reliefFn;
  for (const f of features) {
    const b=(f.blend||12)+4;
    for (let k=Math.floor((f.z-f.hz-b)/128);k<=Math.floor((f.z+f.hz+b)/128);k++) {
      if (!buckets.has(k)) buckets.set(k,[]); buckets.get(k).push(f);
    }
  }
}
export function authoredFeatures(z) { return buckets.get(Math.floor(z/128)) || []; }
export function authoredSurface(x,z) {
  for (const f of authoredFeatures(z)) if (f.surface && Math.abs(x-f.x)<=f.hx && Math.abs(z-f.z)<=f.hz && (!f.hit || f.hit(x,z))) return f.surface;
  return null;
}
// Extra campaign relief (hills, ranges, country-road cuts) applied to the natural ground before the features
export function authoredRelief(x,z,h) { return relief ? relief(x,z,h) : h; }
// Overlapping features (two pads side by side, a road meeting a pad) blend by weight rather than the last one
// winning, so the ground between them is a smooth ramp, not a step.
export function authoredHeight(x,z,base) {
  let sum=0,wsum=0,wmax=0;
  for (const f of authoredFeatures(z)) {
    if (f.ghost) continue;
    const d=Math.max(Math.abs(x-f.x)-f.hx,Math.abs(z-f.z)-f.hz), b=f.blend||12;
    if (d>=b) continue;
    const t=Math.max(0,Math.min(1,1-d/b)), w=t*t*(3-2*t);
    sum+=w*(f.y+(f.grade||0)*(z-f.z)+(f.gradeX||0)*(x-f.x)); wsum+=w; if (w>wmax) wmax=w;
  }
  return wsum ? base+(sum/wsum-base)*wmax : base;
}
