import * as THREE from 'three';
import { surfaceMap as tex } from '../../../surfaces.js';
// Photographed CC0 surfaces (ambientCG, see assets/textures/pbr/CREDITS.txt): colour, normal and roughness maps.
// Geometry from kit.js carries UVs in metres divided by each surface's real repeat size (SIZE), so a brick is a brick
// everywhere, and a per-vertex colour that tints the neutral maps (block, stucco, vinyl tile, steel) and darkens the
// foot of walls. One material per surface serves every colour, which keeps the draw calls down.
// metres covered by one repeat of the texture, [across, up]
export const SIZE={
 brick:[2.4,1.2],block:[2.4,2.4],stucco:[3,3],terrazzo:[2.6,2.6],vct:[2.4,2.4],carpet:[1.6,1.6],ceiling:[3.6,3.6],
 asphalt:[5,5],concrete:[3,3],dirt:[5,5],dg:[3,1.5],grass:[3,3],gymfloor:[3.2,1.6],wood:[1.2,1.2],roofmetal:[1.6,1.6],
 metal:[1.2,1.2],chainlink:[1.2,1.2],tactile:[.6,.6],rubber:[1,1],
};
const MATS=new Map();
const HAS_ROUGH=new Set(Object.keys(SIZE));
// A textured surface. Options: rough (multiplier), metal, normal (strength), alpha ('opacity map'), side, name.
export function surface(key,o={}){
 const id=key+JSON.stringify(o);if(MATS.has(id))return MATS.get(id);
 const m=new THREE.MeshStandardMaterial({
  map:tex(key,'c'),normalMap:tex(key,'n'),roughnessMap:HAS_ROUGH.has(key)?tex(key,'r'):null,
  roughness:o.rough??1,metalness:o.metal??0,vertexColors:true,side:o.side??THREE.FrontSide,
 });
 const n=o.normal??1;m.normalScale.set(n,n);
 if(o.alpha){m.alphaMap=tex(key,'o');m.alphaTest=.45;m.side=THREE.DoubleSide;}
 if(o.polygonOffset){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-2;}
 m.name='pbr:'+key;m.userData.size=SIZE[key]||[1,1];m.userData.shared=true;MATS.set(id,m);return m;
}
// An untextured finish (paint, plastic, rubber, chrome); colour still comes from the vertices.
export function plain(name,{rough=.7,metal=0,emissive=0,emissiveIntensity=1,transparent=false,opacity=1,side}={}){
 const id='plain:'+name;if(MATS.has(id))return MATS.get(id);
 const m=new THREE.MeshStandardMaterial({roughness:rough,metalness:metal,vertexColors:true,transparent,opacity,side:side??THREE.FrontSide});
 if(emissive){m.emissive.setHex(emissive);m.emissiveIntensity=emissiveIntensity;}
 if(transparent)m.depthWrite=false;
 m.name=id;m.userData.size=[1,1];m.userData.shared=true;MATS.set(id,m);return m;
}
// Window glass: a faint reflection-ish tint, seen from both sides, never writing depth (so interiors show through)
export function glass(){
 const id='glass';if(MATS.has(id))return MATS.get(id);
 const m=new THREE.MeshStandardMaterial({color:0x9fbcc0,transparent:true,opacity:.22,roughness:.05,metalness:.6,side:THREE.DoubleSide,depthWrite:false,vertexColors:true});
 m.name='glass';m.userData.size=[1,1];m.userData.shared=true;MATS.set(id,m);return m;
}
export function disposeSurfaces(){for(const m of MATS.values())m.dispose();MATS.clear();}
