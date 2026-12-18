import * as THREE from 'three';
import { surface, plain } from './pbr.js';
// Furniture and fixtures for Westhaven High, built with the kit (kit.js) in site-local metres. Each builder takes the
// build context {K, solid} and a position; `face` is the direction the front of the thing looks: '+x' '-x' '+z' '-z'.
// Printed matter (signs, posters, the whiteboard, flyers) is drawn on canvas into the kit's atlas.
const rnd=s=>{const x=Math.sin(s*91.7+13.3)*43758.5453;return x-Math.floor(x);};
export const FONT='"Helvetica Neue",Helvetica,Arial,sans-serif';
export const M={
 laminate:()=>plain('laminate',{rough:.5}),steel:()=>plain('steel-paint',{rough:.45,metal:.35}),chrome:()=>plain('chrome',{rough:.18,metal:.9}),
 plastic:()=>plain('plastic',{rough:.55}),rubber:()=>plain('rubber',{rough:.85}),fabric:()=>plain('fabric',{rough:.95}),
 wood:()=>surface('wood',{rough:.85}),metal:()=>surface('metal',{metal:.4,rough:.75}),paper:()=>plain('paper',{rough:.9}),
 screen:()=>plain('screen',{rough:.15,metal:.2}),ceramic:()=>plain('ceramic',{rough:.2}),
};
// local frame for a thing facing `face`: P(across, up, out) → site-local [x,y,z]; box in local coordinates
export function frame(K,x,z,face){
 const f={'+z':[1,0,0,1],'-z':[-1,0,0,-1],'+x':[0,-1,1,0],'-x':[0,1,-1,0]}[face];   // [rx,rz,fx,fz]: right, front
 const P=(a,y,o)=>[x+a*f[0]+o*f[2],y,z+a*f[1]+o*f[3]];
 const B=(m,a0,y0,o0,a1,y1,o1,opt={})=>{const p=P(a0,y0,o0),q=P(a1,y1,o1);K.box(m,Math.min(p[0],q[0]),y0,Math.min(p[2],q[2]),Math.max(p[0],q[0]),y1,Math.max(p[2],q[2]),opt);};
 const yaw={'+z':0,'-z':Math.PI,'+x':Math.PI/2,'-x':-Math.PI/2}[face];
 return {P,B,yaw,face};
}
const wrap=(g,text,x,y,maxW,lh)=>{const words=String(text).split(' ');let line='';for(const w of words){const t=line?line+' '+w:w;if(g.measureText(t).width>maxW&&line){g.fillText(line,x,y);y+=lh;line=w;}else line=t;}if(line)g.fillText(line,x,y);return y+lh;};
export const draw={
 // a sign plate: background, border, centred text lines
 plate:(lines,{bg='#2f5f63',fg='#f3ead6',border=null,size=.42,weight='600',font=FONT}={})=>(g,w,h)=>{
  g.fillStyle=bg;g.fillRect(0,0,w,h);if(border){g.strokeStyle=border;g.lineWidth=Math.max(2,h*.04);g.strokeRect(g.lineWidth,g.lineWidth,w-g.lineWidth*2,h-g.lineWidth*2);}
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';const L=[].concat(lines),fs=h*size/Math.max(1,L.length*.8);
  L.forEach((t,i)=>{g.font=`${i===0?weight:'400'} ${i===0?fs:fs*.7}px ${font}`;g.fillText(t,w/2,h*(i+.5)/L.length,w*.92);});
 },
 // a printed poster: colour field, a big headline, a few lines and a graphic
 poster:(seed,title,body=[],{bg,fg='#1e2422',accent}={})=>(g,w,h)=>{
  const pal=[['#e7dcc2','#2d4a52','#c4572f'],['#f0e7d4','#43305a','#d9a441'],['#2f5f63','#f3ead6','#d9a441'],['#d9e3df','#7a2e2b','#2f5f63'],['#f4efe3','#2c3e2d','#a6452a'],['#c7d9e0','#1d2f3a','#e0a33c']][Math.floor(rnd(seed)*6)];
  const B=bg||pal[0],F=bg?fg:pal[1],A=accent||pal[2];
  g.fillStyle=B;g.fillRect(0,0,w,h);g.fillStyle=A;
  const k=Math.floor(rnd(seed+1)*4);
  if(k===0)g.fillRect(0,h*.62,w,h*.06);else if(k===1){g.beginPath();g.arc(w*.72,h*.3,w*.22,0,7);g.fill();}else if(k===2){for(let i=0;i<5;i++)g.fillRect(w*.08+i*w*.18,h*.55-i*h*.06,w*.12,h*.06+i*h*.06);}else{g.beginPath();g.moveTo(0,h*.7);g.lineTo(w*.5,h*.45);g.lineTo(w,h*.7);g.lineTo(w,h*.75);g.lineTo(0,h*.75);g.fill();}
  g.fillStyle=F;g.textAlign='left';g.textBaseline='alphabetic';g.font=`800 ${w*.12}px ${FONT}`;let y=wrap(g,title,w*.08,h*.18,w*.84,w*.13);
  g.font=`400 ${w*.055}px ${FONT}`;y=Math.max(y,h*.8);for(const t of body)y=wrap(g,t,w*.08,y,w*.84,w*.07);
 },
 // a sheet of paper with a heading and ruled/written lines
 paper:(seed,head,{lines=8,hand=true}={})=>(g,w,h)=>{
  g.fillStyle=['#f6f2e6','#fbf8ef','#f1ead6','#e8eef0','#f6ebd9'][Math.floor(rnd(seed)*5)];g.fillRect(0,0,w,h);
  g.fillStyle='#29302e';g.font=`700 ${w*.075}px ${FONT}`;g.textAlign='left';g.fillText(head,w*.08,h*.12,w*.84);
  for(let i=0;i<lines;i++){const y=h*.2+i*h*.75/lines;g.fillStyle='rgba(60,80,110,.25)';g.fillRect(w*.08,y,w*.84,Math.max(1,h*.004));
   if(hand&&rnd(seed+i)>.25){g.fillStyle='rgba(30,40,70,.75)';g.fillRect(w*.09,y-h*.022,w*(.3+rnd(seed*3+i)*.5),Math.max(1,h*.012));}}
 },
 clock:()=>(g,w,h)=>{
  const r=Math.min(w,h)/2;g.fillStyle='#2b2f2e';g.beginPath();g.arc(w/2,h/2,r,0,7);g.fill();g.fillStyle='#f7f4ea';g.beginPath();g.arc(w/2,h/2,r*.9,0,7);g.fill();
  g.fillStyle='#222';for(let i=0;i<12;i++){const a=i/12*Math.PI*2;g.save();g.translate(w/2,h/2);g.rotate(a);g.fillRect(-r*.02,-r*.85,r*.04,r*(i%3?.08:.16));g.restore();}
  g.font=`600 ${r*.12}px ${FONT}`;g.textAlign='center';g.fillText('WESTHAVEN USD',w/2,h/2+r*.4);
  const hand=(a,l,t)=>{g.save();g.translate(w/2,h/2);g.rotate(a);g.fillRect(-t/2,-l,t,l*1.15);g.restore();};hand(.3,r*.5,r*.06);hand(2.1,r*.75,r*.04);g.fillStyle='#b33';hand(4.4,r*.8,r*.015);
 },
 exit:()=>(g,w,h)=>{g.fillStyle='#16110f';g.fillRect(0,0,w,h);g.fillStyle='#ff3a26';g.font=`700 ${h*.62}px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.fillText('EXIT',w/2,h*.54);},
 cork:(seed,n=9)=>(g,w,h)=>{
  g.fillStyle='#b08a5c';g.fillRect(0,0,w,h);for(let i=0;i<900;i++){g.fillStyle=rnd(i+seed)>.5?'rgba(80,50,20,.18)':'rgba(240,200,150,.15)';g.fillRect(rnd(i*3+seed)*w,rnd(i*7+seed)*h,2,2);}
  for(let i=0;i<n;i++){const pw=w*(.14+rnd(seed+i)*.1),ph=pw*(1.1+rnd(seed+i*2)*.4),x=rnd(seed*5+i)*(w-pw),y=rnd(seed*9+i)*(h-ph);
   g.save();g.translate(x+pw/2,y+ph/2);g.rotate((rnd(i+seed*2)-.5)*.12);g.fillStyle=['#f6f2e6','#f3d77a','#cfe3e7','#f2c6b4','#e3efcf','#ffffff'][i%6];g.fillRect(-pw/2,-ph/2,pw,ph);
   g.fillStyle='#333';for(let k=0;k<5;k++)g.fillRect(-pw*.4,-ph*.3+k*ph*.13,pw*(.4+rnd(i*11+k)*.4),Math.max(1,ph*.025));g.fillStyle='#c33';g.beginPath();g.arc(0,-ph*.45,Math.max(2,pw*.04),0,7);g.fill();g.restore();}
 },
};

// ── fixtures ──
export function decal(K,x,y,z,w,h,face,fn,o){K.decal(x,y,z,w,h,face,fn,o);}
export function clock(K,x,y,z,face){const F=frame(K,x,z,face);F.B(M.plastic(),-.17,y-.17,0,.17,y+.17,.05,{c:0x2b2f2e});const [px,,pz]=F.P(0,y,.052);K.decal(px,y,pz,.32,.32,face,draw.clock(),{ppm:400});}
export function exitSign(K,x,y,z,face){const F=frame(K,x,z,face);F.B(M.plastic(),-.18,y-.11,0,.18,y+.11,.06,{c:0xe6e2d8});const [px,,pz]=F.P(0,y,.061);K.decal(px,y,pz,.32,.16,face,draw.exit(),{glow:true,ppm:300});}
export function speaker(K,x,y,z,face){const F=frame(K,x,z,face);F.B(M.plastic(),-.16,y-.16,0,.16,y+.16,.03,{c:0xe9e6dc});for(let i=0;i<7;i++)F.B(M.plastic(),-.12,y-.1+i*.033,.03,.12,y-.09+i*.033,.034,{c:0x77786f});}
export function pullStation(K,x,z,face){const F=frame(K,x,z,face);F.B(M.plastic(),-.06,1.15,0,.06,1.33,.05,{c:0xc0281f});F.B(M.plastic(),-.04,1.2,.05,.04,1.24,.07,{c:0xf1ece0});}
export function extinguisher(K,x,z,face){
 const F=frame(K,x,z,face);F.B(M.steel(),-.24,.85,0,.24,1.62,.03,{c:0xd8d6cf});F.B(M.steel(),-.22,.87,.03,.22,1.6,.05,{c:0xe9e7e0});
 const [px,,pz]=F.P(0,1.25,.052);K.decal(px,1.25,pz,.36,.62,face,(g,w,h)=>{g.fillStyle='#dfe6e6';g.fillRect(0,0,w,h);g.fillStyle='#b5221a';g.fillRect(w*.32,h*.18,w*.36,h*.7);g.fillStyle='#222';g.fillRect(w*.38,h*.08,w*.24,h*.12);g.fillStyle='#b5221a';g.font=`700 ${h*.07}px ${FONT}`;g.textAlign='center';g.fillText('FIRE',w/2,h*.97);},{ppm:220});
}
export function fountain(K,x,z,face){
 const F=frame(K,x,z,face),s=M.chrome(),c=M.ceramic();
 F.B(c,-.25,.72,0,.25,.95,.45,{c:0xd9dcda});F.B(c,-.23,.9,.04,.23,.96,.42,{c:0xb9bdbb});F.B(s,-.03,.96,.3,.03,1.02,.36,{c:0xcfd2d0});F.B(c,-.18,.3,.02,.18,.72,.2,{c:0xd0d3d1});
 F.B(c,.3,.95,0,.8,1.12,.45,{c:0xd9dcda});F.B(c,.32,1.08,.04,.78,1.13,.42,{c:0xb9bdbb});
}
// a bank of double-tier steel lockers along a wall, doors facing `face`, from a to b (across)
export function lockers(K,solid,x,z,face,len,{seed=1,colors=[0x4f7f86],height=1.83,depth=.38}={}){
 const F=frame(K,x,z,face),st=plain('locker-enamel',{rough:.42,metal:.25}),dark=M.steel(),n=Math.max(1,Math.floor(len/.305)),w=len/n;
 F.B(dark,-len/2,0,0,len/2,.1,depth-.02,{c:0x2c3130});
 F.B(st,-len/2,.1,0,len/2,height,depth*.4,{c:colors[0],skip:''});
 const sl=height+.18;F.B(st,-len/2,height,0,len/2,height+.02,depth,{c:colors[0]});
 // the sloped top
 const [ax,,az]=F.P(0,0,depth*.5);K.obox(st,ax,height+.09,az,F.face==='+z'||F.face==='-z'?len:depth*1.03,.02,F.face==='+z'||F.face==='-z'?depth*1.03:len,{c:colors[0],pitch:F.face==='+z'?-.45:F.face==='-z'?.45:0,roll:F.face==='+x'?.45:F.face==='-x'?-.45:0});
 for(let i=0;i<n;i++){
  const a=-len/2+i*w,mid=a+w/2,col=rnd(seed*31+i)<.06?[0x8c5a3c,0x6d7f52,0x7a8f96][i%3]:colors[0],tone=.92+rnd(seed+i*7)*.12;
  for(const [y0,y1] of [[.12,.96],[.99,height-.02]]){
   F.B(st,a+.008,y0,depth*.4,a+w-.008,y1,depth,{c:col,tone});
   for(let k=0;k<3;k++)F.B(dark,mid-.09,y1-.12-k*.035,depth,mid+.09,y1-.11-k*.035,depth+.006,{c:0x1f2423});      // vents
   F.B(st,a+w-.07,y0+(y1-y0)*.45,depth,a+w-.04,y0+(y1-y0)*.45+.14,depth+.03,{c:0xb8bbb6,tone:1});               // lift handle
   const [px,py,pz]=F.P(mid,y1-.2,depth+.007);
   if(y0>.5)K.decal(px,py,pz,.06,.03,face,draw.plate(String(100+((seed*37+i)%900)),{bg:'#b9bcb6',fg:'#1e2322',size:.8}),{ppm:500});
   if(rnd(seed*7+i+y0)<.18){const [qx,qy,qz]=F.P(a+w-.055,y0+(y1-y0)*.45-.07,depth+.04);K.box(M.chrome(),qx-.02,qy-.04,qz-.02,qx+.02,qy,qz+.02,{c:0x9b9e9a});}
   if(rnd(seed*13+i+y0)<.08){const [sx,sy,sz]=F.P(mid+(rnd(i)-.5)*.1,y0+.25+rnd(i+3)*.3,depth+.007);K.decal(sx,sy,sz,.08,.08,face,draw.poster(seed+i,'★',[]),{ppm:300});}
  }
 }
 const p=F.P(-len/2,0,0),q=F.P(len/2,0,depth);solid(Math.min(p[0],q[0]),Math.min(p[2],q[2]),Math.max(p[0],q[0]),Math.max(p[2],q[2]),0,height+.1);
}
// a student desk: laminate top on a steel frame with a book basket; returns nothing (its chair is separate)
export function studentDesk(K,solid,x,z,{seed=1,top=.74,w=.62,d=.48,clutter=true}={}){
 const lam=M.laminate(),st=M.steel();
 K.box(lam,x-w/2,top-.028,z-d/2,x+w/2,top,z+d/2,{c:0xc8b590,jitter:.03});K.box(M.plastic(),x-w/2,top-.034,z-d/2,x+w/2,top-.028,z+d/2,{c:0x5a4636});
 for(const sx of [-1,1])for(const sz of [-1,1])K.box(st,x+sx*(w/2-.04)-.014,0,z+sz*(d/2-.05)-.014,x+sx*(w/2-.04)+.014,top-.035,z+sz*(d/2-.05)+.014,{c:0x3f4544});
 K.box(st,x-w/2+.04,.04,z+d/2-.06,x+w/2-.04,.07,z+d/2-.04,{c:0x3f4544});
 for(let i=0;i<5;i++)K.box(st,x-w/2+.06+i*(w-.12)/4,top-.2,z-d/2+.06,x-w/2+.07+i*(w-.12)/4,top-.12,z+d/2-.06,{c:0x4a504f});
 K.box(st,x-w/2+.05,top-.2,z-d/2+.05,x+w/2-.05,top-.19,z+d/2-.05,{c:0x4a504f});
 if(clutter){
  const r=rnd(seed);
  if(r>.3)K.box(M.paper(),x-.2,top,z-.12,x+.02,top+.012,z+.18,{c:[0xd9c58b,0x9bb0a4,0xc7a27c,0x8d9fbf,0xb96b5a][seed%5]});
  if(r>.5)K.decal(x+.12,top+.002,z,.2,.28,'+y',draw.paper(seed,'Sources',{lines:7}),{ppm:250});
  if(r>.6)K.cyl(M.plastic(),x+.24,top,z-.15,.004,.15,{axis:'x',c:0xd1a640,seg:6});
 }
 solid(x-w/2,z-d/2,x+w/2,z+d/2,0,top);
}
// a moulded plastic chair on a steel frame, seat facing `face`
export function chair(K,x,z,face,{color=0x3e6f74,seat=.44}={}){
 const F=frame(K,x,z,face),pl=M.plastic(),st=M.chrome();
 F.B(pl,-.21,seat-.03,-.2,.21,seat,.2,{c:color});F.B(pl,-.2,seat,-.23,.2,seat+.04,-.19,{c:color});
 const [bx,,bz]=F.P(0,0,-.235);K.obox(pl,bx,seat+.27,bz,F.face[1]==='z'?.4:.025,.3,F.face[1]==='z'?.025:.4,{c:color,yaw:0,pitch:F.face==='+z'?-.12:F.face==='-z'?.12:0,roll:F.face==='+x'?.12:F.face==='-x'?-.12:0});
 for(const a of [-.18,.18])for(const o of [-.17,.17])F.B(st,a-.01,0,o-.01,a+.01,seat-.03,o+.01,{c:0x9fa3a0});
 for(const a of [-.18,.18])F.B(st,a-.01,seat,-.22,a+.01,seat+.3,-.2,{c:0x9fa3a0});
}
export function table(K,solid,x,z,w,d,{top=.74,c=0xcdbf9f,legs=0x3f4544,m}={}){
 K.box(m||M.laminate(),x-w/2,top-.035,z-d/2,x+w/2,top,z+d/2,{c,jitter:.02});K.box(M.plastic(),x-w/2,top-.04,z-d/2,x+w/2,top-.035,z+d/2,{c:0x4b3c30});
 for(const sx of [-1,1])for(const sz of [-1,1])K.box(M.steel(),x+sx*(w/2-.06)-.02,0,z+sz*(d/2-.06)-.02,x+sx*(w/2-.06)+.02,top-.04,z+sz*(d/2-.06)+.02,{c:legs});
 solid(x-w/2,z-d/2,x+w/2,z+d/2,0,top);
}
export function bookshelf(K,solid,x,z,face,len,{h=1.8,depth=.32,seed=1,fill=.85,c=0x8a6a48}={}){
 const F=frame(K,x,z,face),wd=M.wood();
 F.B(wd,-len/2,0,0,len/2,h,.02,{c});for(const a of [-len/2,len/2-.02])F.B(wd,a,0,0,a+.02,h,depth,{c});
 const rows=Math.max(2,Math.round(h/.36));
 for(let r=0;r<=rows;r++){const y=r*(h-.02)/rows;F.B(wd,-len/2,y,0,len/2,y+.02,depth,{c});
  if(r===rows)break;let a=-len/2+.03;const top=(h-.02)/rows-.04;
  while(a<len/2-.05){const bw=.025+rnd(seed+a*91)*.035,bh=top*(.6+rnd(seed+a*37)*.38);
   if(rnd(seed*3+a*53+r)<fill){F.B(M.paper(),a,y+.02,depth*.15,a+bw,y+.02+bh,depth-.02,{c:[0x7a3b2e,0x2f5a6b,0x5f6b45,0xb7893c,0x4b4f7a,0x8c2f39,0xd8cfb8,0x2b4a3a][Math.floor(rnd(seed+a*13)*8)],tone:.85+rnd(a)*.3});a+=bw+.002;}
   else a+=.06+rnd(a*7)*.1;}
 }
 const p=F.P(-len/2,0,0),q=F.P(len/2,0,depth);solid(Math.min(p[0],q[0]),Math.min(p[2],q[2]),Math.max(p[0],q[0]),Math.max(p[2],q[2]),0,h);
}
export function filing(K,solid,x,z,face,{drawers=4,c=0x8d9792}={}){
 const F=frame(K,x,z,face),st=M.steel(),h=drawers*.33;
 F.B(st,-.23,0,0,.23,h,.62,{c});for(let i=0;i<drawers;i++){F.B(st,-.21,.03+i*.33,.62,.21,.31+i*.33,.635,{c,tone:1.04});F.B(M.chrome(),-.07,.24+i*.33,.635,.07,.26+i*.33,.655,{c:0xb5b8b4});}
 const p=F.P(-.23,0,0),q=F.P(.23,0,.62);solid(Math.min(p[0],q[0]),Math.min(p[2],q[2]),Math.max(p[0],q[0]),Math.max(p[2],q[2]),0,h);
}
export function bin(K,x,z,{c=0x3e5b4c,r=.2,h=.62,recycle=false}={}){K.cyl(M.plastic(),x,0,z,r*.88,h,{r2:r,c:recycle?0x2f5a8a:c,seg:14,caps:false});K.cyl(M.plastic(),x,.01,z,r*.88,.01,{c:recycle?0x2f5a8a:c,seg:14});K.cyl(M.plastic(),x,h-.03,z,r+.012,.04,{c:recycle?0x2a4f7a:0x2f463a,seg:14,caps:false});}
export function plant(K,x,z,{pot=0xb5704a,h=1.1}={}){K.cyl(M.ceramic(),x,0,z,.18,.36,{r2:.24,c:pot,seg:14});K.cyl(surface('dirt'),x,.33,z,.22,.02,{c:0x4a3a2a,seg:14});
 for(let i=0;i<9;i++){const a=i*2.39,l=.35+rnd(i+x)*.5;K.obox(M.fabric(),x+Math.cos(a)*.08,.36+l/2,z+Math.sin(a)*.08,.07,l,.012,{yaw:a,roll:Math.cos(a)*.35,pitch:Math.sin(a)*.35,c:[0x4f6f3a,0x5f7f42,0x3f5f33][i%3]});}}
export function noticeboard(K,x,y,z,face,w,h,seed,{frameC=0x8a6a48}={}){const F=frame(K,x,z,face);F.B(M.wood(),-w/2-.04,y-h/2-.04,0,w/2+.04,y+h/2+.04,.025,{c:frameC});const [px,,pz]=F.P(0,y,.027);K.decal(px,y,pz,w,h,face,draw.cork(seed,Math.round(w*h*5)),{ppm:220});}
export function poster(K,x,y,z,face,w,h,seed,title,body,o){K.decal(x,y,z,w,h,face,draw.poster(seed,title,body,o),{ppm:240});}
// a room number plate with braille dots, beside the latch side of a door
export function roomPlate(K,x,z,face,num,label){const F=frame(K,x,z,face);F.B(M.plastic(),-.11,1.42,0,.11,1.68,.012,{c:0x2f5f63});const [px,,pz]=F.P(0,1.55,.013);K.decal(px,1.55,pz,.2,.24,face,(g,w,h)=>{g.fillStyle='#2f5f63';g.fillRect(0,0,w,h);g.fillStyle='#f3ead6';g.textAlign='center';g.font=`700 ${h*.42}px ${FONT}`;g.fillText(num,w/2,h*.48);g.font=`500 ${h*.11}px ${FONT}`;g.fillText(label,w/2,h*.68,w*.9);g.fillStyle='#e9dfc9';for(let i=0;i<6;i++)g.beginPath(),g.arc(w*(.3+(i%3)*.2),h*(.82+Math.floor(i/3)*.07),w*.022,0,7),g.fill();},{ppm:700});}
