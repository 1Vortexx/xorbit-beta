import * as THREE from 'three';
import { surface, plain } from './pbr.js';
import { M, FONT, draw, frame, clock, exitSign, speaker, pullStation, extinguisher, fountain, lockers, studentDesk, chair, table, bookshelf, filing, bin, plant, noticeboard, poster, roomPlate } from './props.js';
import { MAIN, CORR, FOYER, VEST, CANTEEN, KITCHEN, DOORS, ROOM9, room9Seats, TIMETABLE, RECEPTION, RESOURCE_DESK, OFFICE, H, EXT, INT } from './layout.js';
// Everything inside Westhaven High. Each room is dressed as a working room on a September morning in 2085.
const rnd=s=>{const x=Math.sin(s*91.7+13.3)*43758.5453;return x-Math.floor(x);};
const CHAIRS=[0x3e6f74,0x3e6f74,0xb5643a,0x3e6f74,0x6b7f3e,0x3e6f74,0x2f4f6f];
export function buildInteriors(ctx){
 const {K,solid,b}=ctx;K.layer='int';
 const wood=M.wood(),lam=M.laminate(),st=M.steel(),chrome=M.chrome(),pl=M.plastic(),paper=M.paper(),fab=M.fabric(),screen=M.screen(),ceramic=M.ceramic();

 // ── corridors: lockers between the doors, plates, fountains, signs ──
 const doorAt=(z)=>DOORS.filter(d=>d.wall==='x'&&Math.abs(d.z-z)<.01).map(d=>({a:d.x-d.w/2-.25,b:d.x+d.w/2+.25,d}));
 const lockerRuns=(z,face,x0,x1,extra=[],seed=1)=>{
  const gaps=[...doorAt(z),...extra].sort((p,q)=>p.a-q.a);let cur=x0;
  for(const g of [...gaps,{a:x1,b:x1}]){const a=cur,bb=Math.min(g.a,x1);if(bb-a>.9){const off=face==='+z'?z+INT/2:z-INT/2;lockers(K,solid,(a+bb)/2,off,face,bb-a,{seed:seed+Math.round(a)});}cur=Math.max(cur,g.b);}
 };
 // west corridor
 lockerRuns(CORR.z0,'+z',MAIN.x0+EXT+.4,FOYER.x0-.4,[{a:-16.6,b:-14.2}],3);
 lockerRuns(CORR.z1,'-z',MAIN.x0+EXT+.4,FOYER.x0-.4,[],7);
 fountain(K,-15.4,CORR.z0+INT/2,'+z');
 // east corridor: lockers along the south wall, the canteen side has its doorways and a trophy of a menu board
 lockerRuns(CORR.z0,'+z',FOYER.x1+.4,MAIN.x1-EXT-.4,[],11);
 for(const d of DOORS.filter(d=>d.room&&d.wall==='x'&&(Math.abs(d.z-CORR.z0)<.01||Math.abs(d.z-CORR.z1)<.01))){
  const into=Math.abs(d.z-CORR.z0)<.01?'+z':'-z',z=d.z+(into==='+z'?INT/2:-INT/2),num={room9:'9',room11:'11',room8:'8',room10:'10',lounge:'T',room5:'5',library:'L',girls:'G',boys:'B',custodian:'C',kitchen:'K'}[d.room];
  const name={room9:'HISTORY',room11:'ENGLISH',room8:'MATHEMATICS',room10:'SCIENCE',lounge:'STAFF',room5:'ART',library:'RESOURCES',girls:'GIRLS',boys:'BOYS',custodian:'CUSTODIAN',kitchen:'STAFF ONLY'}[d.room];
  roomPlate(K,d.x+d.w/2+.25,z,into,num,name);
 }
 for(const x of [-30,-12,20,33]){clock(K,x,2.45,x<0?CORR.z1-INT/2:CORR.z0+INT/2,x<0?'-z':'+z');}
 for(const x of [-36,-25,16,30])speaker(K,x,2.6,x<0?CORR.z0+INT/2:CORR.z1-INT/2,x<0?'+z':'-z');
 // pennants along the upper corridor walls
 for(let x=-40;x<-8;x+=3.3){const zz=CORR.z1-INT/2;K.decal(x,2.42,zz-.003,.9,.3,'-z',(g,w,h)=>{g.fillStyle=rnd(x)>.5?'#2f6f73':'#d9a441';g.beginPath();g.moveTo(0,0);g.lineTo(w,h/2);g.lineTo(0,h);g.fill();g.fillStyle='#f6efdd';g.font=`800 ${h*.42}px ${FONT}`;g.fillText(['ROADRUNNERS','WHS','GO RUNNERS','CLASS OF 88','DEBATE','ROBOTICS','CHOIR','TRACK','WHS'][Math.abs(Math.round(x))%9],w*.06,h*.64,w*.66);},{ppm:260});}
 // exit signs: over the foyer mouths (facing down the corridors), the east doors, the front doors
 exitSign(K,FOYER.x0-INT/2-.01,2.62,6,'-x');exitSign(K,FOYER.x1+INT/2+.01,2.62,6,'+x');
 exitSign(K,MAIN.x1-EXT-.01,2.62,6,'-x');exitSign(K,0,2.85,FOYER.z0+EXT/2+.01,'+z');exitSign(K,0,2.85,MAIN.z1-EXT/2-.01,'-z');
 pullStation(K,FOYER.x0-INT/2-.05,4.55+.25,'-x');pullStation(K,MAIN.x1-EXT-.01,7.3,'-x');
 extinguisher(K,-26.5,CORR.z1-INT/2,'-z');extinguisher(K,28,CORR.z1-INT/2,'-z');
 // the west end: the big window, a bench and a plant under it
 { const x=MAIN.x0+EXT;K.box(wood,x+.2,.42,4.9,x+.6,.46,7.1,{c:0x9c7a55});for(const z of [5,7])K.box(st,x+.25,0,z-.03,x+.55,.42,z+.03,{c:0x3f4544});solid(x+.2,4.9,x+.6,7.1,0,.46);}

 // ── the foyer ──
 const fy=FOYER;
 // terrazzo crest in the floor: the roadrunner in a ring
 K.decal(0,.017,5.2,4.2,4.2,'+y',(g,w,h)=>{
  g.clearRect?.(0,0,w,h);g.fillStyle='#d8cdb7';g.fillRect(0,0,w,h);
  g.strokeStyle='#2f6f73';g.lineWidth=w*.05;g.beginPath();g.arc(w/2,h/2,w*.43,0,7);g.stroke();g.strokeStyle='#d9a441';g.lineWidth=w*.012;g.beginPath();g.arc(w/2,h/2,w*.385,0,7);g.stroke();
  g.fillStyle='#2f6f73';g.font=`800 ${w*.055}px ${FONT}`;g.textAlign='center';
  const ring=(t,r,a0,dir)=>{for(let i=0;i<t.length;i++){const a=a0+dir*i*.105;g.save();g.translate(w/2+Math.cos(a)*r,h/2+Math.sin(a)*r);g.rotate(a+dir*Math.PI/2);g.fillText(t[i],0,0);g.restore();}};
  ring('WESTHAVEN HIGH',w*.345,-Math.PI/2-.68,1);ring('EST 1974',w*.37,Math.PI/2+.37,-1);
  // the bird: body, tail, crest, legs, a speed line
  g.fillStyle='#3a3a36';g.beginPath();g.ellipse(w*.5,h*.52,w*.12,h*.06,-.35,0,7);g.fill();
  g.beginPath();g.moveTo(w*.6,h*.47);g.lineTo(w*.8,h*.32);g.lineTo(w*.78,h*.36);g.lineTo(w*.62,h*.5);g.fill();
  g.beginPath();g.ellipse(w*.38,h*.44,w*.045,h*.04,0,0,7);g.fill();g.beginPath();g.moveTo(w*.35,h*.42);g.lineTo(w*.24,h*.45);g.lineTo(w*.35,h*.46);g.fill();
  g.beginPath();g.moveTo(w*.37,h*.41);g.lineTo(w*.4,h*.33);g.lineTo(w*.42,h*.41);g.fill();
  g.strokeStyle='#3a3a36';g.lineWidth=w*.012;g.beginPath();g.moveTo(w*.48,h*.57);g.lineTo(w*.42,h*.68);g.lineTo(w*.36,h*.7);g.moveTo(w*.53,h*.57);g.lineTo(w*.58,h*.68);g.lineTo(w*.64,h*.66);g.stroke();
  g.strokeStyle='#d9a441';g.lineWidth=w*.01;for(let i=0;i<3;i++){g.beginPath();g.moveTo(w*(.66+i*.04),h*(.56+i*.03));g.lineTo(w*(.8+i*.03),h*(.56+i*.03));g.stroke();}
 },{ppm:240,lift:.002});
 // brass divider strips in the terrazzo
 for(let z=-2.5;z<15.5;z+=2.4)K.box(plain('brass',{rough:.3,metal:.9}),fy.x0+.1,0,z,fy.x1-.1,.016,z+.012,{c:0xb99a5a});
 // the timetable board: cork in an oak frame, a header strip, notices round the printed sheet (the sheet itself is
 // the story object, clues.js)
 { const T=TIMETABLE,w=2.9,h=1.5;noticeboard(K,T.x,T.y,T.z,'+x',w,h,41);
   K.decal(T.x+.03,T.y+h/2+.16,T.z,1.6,.22,'+x',draw.plate('TIMETABLE · NOTICES',{bg:'#2f6f73',size:.62}),{ppm:300}); }
 // reception: the sign over the window, the transaction shelf on the foyer side, a bell, a leaflet rack
 K.decal(fy.x0+INT/2+.005,2.55,(RECEPTION.z0+RECEPTION.z1)/2,2.4,.34,'+x',draw.plate(['MAIN OFFICE · RECEPTION'],{bg:'#2f6f73',size:.6}),{ppm:300});
 K.box(lam,fy.x0+INT/2,1.0,RECEPTION.z0,fy.x0+INT/2+.32,1.05,RECEPTION.z1,{c:0xcdbd9c});
 for(const z of [RECEPTION.z0+.4,RECEPTION.z1-.4])K.box(st,fy.x0+INT/2,.75,z-.02,fy.x0+INT/2+.28,1.0,z+.02,{c:0x5a5f5c});
 K.decal(fy.x0+INT/2+.005,1.6,RECEPTION.z1+.55,.42,.55,'+x',draw.poster(77,'BUS CARDS',['Lost or not working? Ask at reception.','Route 14 · east gate · 14:50']),{ppm:280});
 // trophy case on the east wall
 { const x=fy.x1-INT/2,z0=9.2,z1=12.8,gl=plain('caseglass',{rough:.05,metal:.3,transparent:true,opacity:.18});
   K.box(wood,x-.5,0,z0,x,.8,z1,{c:0x6b4a32});K.box(wood,x-.5,2.2,z0,x,2.35,z1,{c:0x6b4a32});K.box(pl,x-.02,.8,z0,x,2.2,z1,{c:0x2f3b3f});
   for(const y of [1.25,1.7])K.box(plain('caseglass2',{rough:.1,metal:.2,transparent:true,opacity:.35}),x-.46,y,z0+.05,x-.04,y+.012,z1-.05,{c:0xffffff});
   for(let i=0;i<11;i++){const zz=z0+.3+i*.31,y=[.8,1.262,1.712][i%3],gold=plain('gold',{rough:.25,metal:.95});
    K.box(wood,x-.3,y,zz-.06,x-.18,y+.06,zz+.06,{c:0x3a2a20});K.cyl(gold,x-.24,y+.06,zz,.015,.16+rnd(i)*.12,{c:0xd4af37,seg:8});K.cyl(gold,x-.24,y+.2+rnd(i)*.12,zz,.05,.07,{r2:.07,c:0xd4af37,seg:12});}
   K.box(gl,x-.52,.8,z0,x-.5,2.2,z1,{c:0xffffff});solid(x-.52,z0,x,z1,0,2.35);
   K.decal(x-.53,2.05,(z0+z1)/2,2.6,.22,'-x',draw.plate('ROADRUNNERS · STATE QUALIFIERS 2079 · 2081 · 2084',{bg:'#2f3b3f',fg:'#d9a441',size:.6}),{ppm:300}); }
 // benches either side, plants, a lost-and-found crate, the e-ink notice screen on the north wall
 for(const [x,z,face] of [[fy.x1-INT/2-.25,-1,'-x'],[fy.x1-INT/2-.25,1.6,'-x']]){const F=frame(K,x,z,face);F.B(wood,-.9,.42,-.2,.9,.47,.2,{c:0x9c7a55});for(const a of [-.75,.75])F.B(st,a-.03,0,-.18,a+.03,.42,.18,{c:0x3f4544});solid(x-.25,z-.9,x+.25,z+.9,0,.47);}
 plant(K,-3.4,-3.1);plant(K,3.4,-3.1);plant(K,5.9,14.9,{pot:0x5b6e72});
 { const z=MAIN.z1-EXT-.01;K.box(pl,-2.6,1.45,z-.06,-1.2,2.25,z,{c:0x1d2222});K.decal(-1.9,1.85,z-.061,1.3,.72,'-z',(g,w,h)=>{g.fillStyle='#e4e1d6';g.fillRect(0,0,w,h);g.fillStyle='#1f2a2a';g.font=`800 ${h*.13}px ${FONT}`;g.fillText('WELCOME BACK, ROADRUNNERS',w*.05,h*.18,w*.9);g.font=`400 ${h*.085}px ${FONT}`;['Week 1 · Mon 4 September 2085','Lunch: long break after period 3','Buses: east gate · Route 14 at 14:50','Lost? Reception is on your left.','Football tryouts Thurs · field'].forEach((t,i)=>g.fillText(t,w*.05,h*(.36+i*.13),w*.9));},{glow:true,ppm:400}); }
 // signs over the corridor mouths (read from the foyer)
 K.decal(fy.x0+INT/2+.005,3.05,6,2.6,.32,'+x',draw.plate('← ROOMS 8–11 · RESTROOMS',{bg:'#2f6f73',size:.6}),{ppm:300});
 K.decal(fy.x1-INT/2-.005,3.05,6,2.6,.32,'-x',draw.plate('CANTEEN · LIBRARY · ROOM 5 →',{bg:'#2f6f73',size:.6}),{ppm:300});
 // a banner across the clerestory and the school letters inside the north wall
 K.decal(0,4.35,MAIN.z1-EXT-.02,7,.7,'-z',(g,w,h)=>{g.fillStyle='#2f6f73';g.fillRect(0,0,w,h);g.fillStyle='#d9a441';g.fillRect(0,h*.86,w,h*.14);g.fillStyle='#f6efdd';g.font=`800 ${h*.5}px ${FONT}`;g.textAlign='center';g.fillText('HOME OF THE ROADRUNNERS',w/2,h*.62);},{ppm:160});
 // vestibule: walk-off mat
 K.box(M.rubber(),VEST.x0+.15,0,VEST.z0+.15,VEST.x1-.15,.024,VEST.z1-.1,{c:0x3a3d3b});

 // ── Main Office ──
 const office={x0:-19+INT/2,x1:FOYER.x0-INT/2,z0:MAIN.z0+EXT,z1:CORR.z0-INT/2};
 { // the reception counter along the foyer wall, staff side, its PA microphone with the transmit lamp
   const x0=office.x1-.62,x1=office.x1;K.box(wood,x0,0,RECEPTION.z0-.4,x1,1.0,RECEPTION.z1+.3,{c:0x7e694b});K.box(lam,x0-.08,1.0,RECEPTION.z0-.45,x1,1.05,RECEPTION.z1+.35,{c:0xcdbd9c});
   solid(x0,RECEPTION.z0-.4,x1,RECEPTION.z1+.3,0,1.05);
   K.box(lam,x0-.6,.72,RECEPTION.z0-.4,x0,.76,RECEPTION.z1+.3,{c:0xcdbd9c});solid(x0-.6,RECEPTION.z0-.4,x0,RECEPTION.z1+.3,0,.76);
   const [mx,mz]=OFFICE.microphone;K.box(pl,mx-.12,1.05,mz-.09,mx+.12,1.1,mz+.09,{c:0x292d27});K.cyl(chrome,mx,1.1,mz,.012,.3,{c:0x414747,pitch:-.3,seg:8});K.box(pl,mx-.04,1.38,mz-.06,mx+.04,1.44,mz+.06,{c:0x222525});
   const lamp=new THREE.Mesh(new THREE.BoxGeometry(.04,.025,.04),new THREE.MeshStandardMaterial({color:0x792719,emissive:0xff4b21,emissiveIntensity:0}));
   lamp.position.set(mx-.08,1.115,mz+.05);ctx.group.add(lamp);b.receptionMicLamp=lamp.material;ctx.owned.push(lamp.material,lamp.geometry);
   K.decal(mx,1.101,mz+.115,.2,.04,'+y',draw.plate('PA INTERCOM',{bg:'#292d27',size:.7}),{ppm:600});
   K.box(pl,x0+.1,1.05,RECEPTION.z0+.2,x0+.4,1.08,RECEPTION.z0+.55,{c:0xe8dcc0});                     // sign-in book
   K.cyl(chrome,x0+.25,1.05,RECEPTION.z1-.3,.05,.05,{c:0xc9b26a,seg:12});                               // desk bell
   K.box(screen,x0-.45,1.06,-1.9,x0-.4,1.42,-1.35,{c:0x1c2224});K.box(pl,x0-.5,.76,-1.75,x0-.35,1.06,-1.5,{c:0x2a2e2e});
 }
 // staff desks under the windows, chairs, monitors; filing; copier; staff mail slots; a clock
 for(const [x,z] of [[-12.6,-3.0],[-10.0,-3.0]]){table(K,solid,x,z,1.5,.72,{c:0xbfae8a});K.box(screen,x-.25,.74,z+.05,x+.25,1.06,z+.08,{c:0x1c2224});K.box(pl,x-.04,.74,z+.08,x+.04,.82,z+.14,{c:0x2a2e2e});K.box(pl,x-.22,.74,z-.22,x+.22,.765,z-.08,{c:0x3b3f3d});chair(K,x,z-.0+.6,'-z',{color:0x2f3f4f});}
 for(let i=0;i<3;i++)filing(K,solid,-13.8+i*.5,office.z1-.65,'-z');
 { const x=-10.2,z=office.z1;K.box(st,x-.5,0,z-.65,x+.5,1.05,z,{c:0xd9d7cf});K.box(st,x-.45,1.05,z-.6,x+.45,1.25,z-.05,{c:0xc5c3bb});K.box(screen,x-.15,1.25,z-.5,x+.15,1.27,z-.35,{c:0x1c2224});solid(x-.5,z-.65,x+.5,z,0,1.25);
   // staff mail pigeonholes
   const F=frame(K,-8.6,z,'-z');F.B(wood,-.7,1.05,0,.7,2.1,.32,{c:0x8a6a48});for(let r=0;r<5;r++)for(let c=0;c<6;c++){F.B(pl,-.66+c*.22,1.08+r*.2,.01,-.47+c*.22,1.24+r*.2,.3,{c:0x2a2522});if(rnd(r*7+c)>.4)F.B(paper,-.64+c*.22,1.09+r*.2,.2,-.49+c*.22,1.14+r*.2,.33,{c:0xf1ead8});}}
 clock(K,-13,2.45,office.z1,'-z');noticeboard(K,-16.5,1.6,office.z1,'-z',1.6,1,52);
 // the principal's room
 { const pr={x0:office.x0,x1:-14-INT/2,z0:office.z0,z1:.3-INT/2};
   K.box(fab,pr.x0+.4,0,pr.z0+.5,pr.x1-.3,.022,pr.z1-.4,{c:0x6e4b3c});
   table(K,solid,-16.3,-1.15,1.6,.8,{c:0x6b4a32,m:wood});chair(K,-16.3,-.45,'-z',{color:0x3a3330});for(const x of [-16.8,-15.8])chair(K,x,-2.2,'+z',{color:0x7a5a46});
   K.box(screen,-16.6,.74,-1.0,-16.1,1.05,-.97,{c:0x1c2224});bookshelf(K,solid,pr.x0+.17,-1.5,'+x',2.2,{seed:9,h:2});
   K.cyl(plain('pole',{rough:.3,metal:.8}),pr.x1-.35,0,pr.z1-.35,.02,2.3,{c:0xb5a77a,seg:8});K.decal(pr.x1-.35,1.95,pr.z1-.33,.6,.4,'-z',(g,w,h)=>{g.fillStyle='#2f4a74';g.fillRect(0,0,w,h);g.fillStyle='#d9a441';g.fillRect(0,h*.4,w,h*.2);},{ppm:150});
   for(let i=0;i<3;i++){const z=-2.9+i*.6;K.box(wood,pr.x0+.005,1.6,z-.18,pr.x0+.03,1.9,z+.18,{c:0x3a2a20});K.decal(pr.x0+.031,1.75,z,.3,.24,'+x',draw.paper(80+i,'Certificate',{lines:3,hand:false}),{ppm:300});}
 }

 // ── Room 9 ──
 const R=ROOM9.inner;
 for(const s of room9Seats()){
  const k=s.id.length*7+s.dx*3;studentDesk(K,solid,s.dx,s.dz,{seed:Math.round(Math.abs(k*13))});
  chair(K,s.x,s.z,'+z',{color:s.id==='window'||s.id==='grevyn'?0x3e6f74:CHAIRS[Math.abs(Math.round(k))%CHAIRS.length]});
  if(rnd(k)>.55&&s.id!=='window'){K.box(fab,s.x+.25,0,s.z-.15,s.x+.55,.38,s.z+.05,{c:[0x2f4a6b,0x7a2e2b,0x3f5a3a,0x404040,0xb5643a][Math.floor(rnd(k+1)*5)]});}
 }
 { // the whiteboard and the lesson on it, the marker tray, roll-down maps above, a projector
   const B=ROOM9.board;K.box(chrome,B.x-B.w/2-.04,B.y-B.h/2-.04,B.z-.03,B.x+B.w/2+.04,B.y+B.h/2+.04,B.z,{c:0xb7bab5});
   K.decal(B.x,B.y,B.z-.031,B.w,B.h,'-z',(g,w,h)=>{
    g.fillStyle='#f4f5f1';g.fillRect(0,0,w,h);g.fillStyle='rgba(120,130,130,.08)';for(let i=0;i<8;i++)g.fillRect(rnd(i)*w,rnd(i+5)*h,w*.3,h*.08);
    const pen=(c,s,t,x,y,font='"Comic Sans MS","Chalkboard SE",cursive')=>{g.fillStyle=c;g.font=`${s*h}px ${font}`;g.fillText(t,x*w,y*h);};
    pen('#1d3f8a',.1,'SOURCES & EVIDENCE',.05,.14);pen('#1d3f8a',.055,'Mon 4 Sept 2085 · Hist 9',.66,.1);
    pen('#222',.065,'1. Who made it?   2. When?   3. Why?',.05,.3);pen('#222',.065,'4. What does it leave out?',.05,.42);
    pen('#a32a20',.07,'Two accounts > one account',.05,.6);pen('#222',.055,'Primary = there at the time',.05,.74);pen('#222',.055,'Secondary = made later, about it',.05,.84);
    g.strokeStyle='#1d3f8a';g.lineWidth=h*.008;g.strokeRect(w*.62,h*.3,w*.32,h*.48);pen('#1d3f8a',.05,'Card A: public notice',.64,.4);pen('#1d3f8a',.05,'Card B: earlier draft',.64,.52);pen('#a32a20',.05,'What changed?',.64,.68);
   },{ppm:380});
   K.box(chrome,B.x-B.w/2,B.y-B.h/2-.1,B.z-.09,B.x+B.w/2,B.y-B.h/2-.06,B.z,{c:0xb7bab5});
   for(const [x,c] of [[-36.6,0x1d3f8a],[-36.45,0xa32a20],[-36.3,0x222222]])K.cyl(pl,x,B.y-B.h/2-.06,B.z-.05,.009,.12,{axis:'x',c,seg:6});
   K.box(pl,-36.9,B.y-B.h/2-.06,B.z-.07,-36.75,B.y-B.h/2-.02,B.z-.03,{c:0x3a3a3a});
   K.box(st,B.x-B.w/2,2.72,B.z-.12,B.x+B.w/2,2.84,B.z,{c:0x6a6e6a});for(const [x,c] of [[-36.6,0xd8c79a],[-34.6,0xa9c3b0]]){K.box(paper,x-.7,2.25,B.z-.1,x+.7,2.72,B.z-.09,{c});}
   K.decal(-36.6,2.48,B.z-.111,1.3,.42,'-z',(g,w,h)=>{g.fillStyle='#d8c79a';g.fillRect(0,0,w,h);g.fillStyle='#7d9cb4';g.beginPath();g.ellipse(w*.3,h*.55,w*.2,h*.35,0,0,7);g.fill();g.beginPath();g.ellipse(w*.72,h*.5,w*.18,h*.3,.3,0,7);g.fill();g.fillStyle='#4f6f4f';g.fillRect(w*.25,h*.4,w*.1,h*.2);g.fillStyle='#333';g.font=`700 ${h*.14}px ${FONT}`;g.fillText('THE WORLD · 2060',w*.03,h*.15);},{ppm:300});
   K.box(pl,-35.5,H.ceil-.3,1.2,-35.1,H.ceil-.12,1.6,{c:0xe9e6dc});K.cyl(chrome,-35.3,H.ceil-.12,1.4,.02,.12,{c:0x9a9a9a,seg:6});
 }
 // Orin's desk and chair, laptop, mug, a stack of source cards waiting, an apple someone left
 { const T=ROOM9.teacher;table(K,solid,-31.45,3.45,1.5,.72,{c:0x8a6a48,m:wood});chair(K,-31.45,4.0,'-z',{color:0x2f3f4f});
   K.box(pl,-31.9,.74,3.3,-31.5,.755,3.55,{c:0x2b2f2d});K.obox(screen,-31.7,.88,3.6,.4,.26,.012,{pitch:.25,c:0x1c2224});
   K.cyl(ceramic,-31.0,.74,3.3,.04,.1,{c:0xb5643a,seg:12});K.box(paper,-31.25,.74,3.55,-30.95,.8,3.75,{c:0xe8dcc0});K.cyl(plain('apple',{rough:.4}),-30.95,.74,3.2,.035,.06,{r2:.03,c:0x9e2a1f,seg:10}); }
 // the map cabinet's carcass on the east wall (its door is the hinged story door, its back panel lifts out in P03)
 { const c=ROOM9.cabinet,x1=c.x,x0=c.x-.48;K.box(wood,x0,0,c.z-c.w/2,x1,.3,c.z+c.w/2,{c:0x6e5236});K.box(wood,x0,c.h+.25,c.z-c.w/2-.03,x1+.01,c.h+.35,c.z+c.w/2+.03,{c:0x6e5236});
   for(const z of [c.z-c.w/2,c.z+c.w/2-.03])K.box(wood,x0,0,z,x1,c.h+.25,z+.03,{c:0x6e5236});
   K.box(wood,x1-.04,.3,c.z-c.w/2+.03,x1-.01,c.h+.25,c.z+c.w/2-.03,{c:0x8a6a48});                             // the loose back panel
   for(const y of [.75,1.3,1.8])K.box(wood,x0+.03,y,c.z-c.w/2+.03,x1-.04,y+.02,c.z+c.w/2-.03,{c:0x7a5a3e});
   for(let i=0;i<7;i++)K.cyl(paper,x0+.12+rnd(i)*.2,.32+(i%3)*.55,c.z-.7+i*.22,.035+rnd(i+1)*.02,.38,{c:[0xe8dcc0,0xd8c79a,0xcfc0a0][i%3],seg:8});
   solid(x0,c.z-c.w/2,x1,c.z+c.w/2,0,c.h+.35); }
 // shelves under the south windows, a globe; the flag; posters; a noticeboard of student work; the clock; bins
 bookshelf(K,solid,-34.4,R.z0+.02,'+z',2.2,{h:.9,seed:23});K.cyl(plain('globe',{rough:.4}),-33.7,.9,R.z0+.2,.012,.1,{c:0x3a2a20,seg:6});
 { const s=new THREE.SphereGeometry(.15,16,12);const g=new THREE.Mesh(s,new THREE.MeshStandardMaterial({color:0x6f93ad,roughness:.4}));g.position.set(-33.7,1.15,R.z0+.2);g.castShadow=true;ctx.group.add(g);ctx.owned.push(s,g.material);}
 poster(K,-36.4,1.75,R.z0+.005,'+z',.62,.86,5,'PRIMARY OR SECONDARY?',['Ask who made it, and when.']);
 poster(K,R.x0+.005,1.75,1.1,'+x',.62,.86,8,'TIMELINE 1900–2080',['Corroborate every date.']);
 poster(K,R.x0+.005,1.75,2.4,'+x',.62,.86,13,'READ THE MARGINS',['Drafts tell you what changed.']);
 noticeboard(K,R.x1-.005,1.55,.6,'-x',1.8,1.05,88);
 clock(K,-38.3,2.5,R.z1,'-z');speaker(K,-33.2,2.6,R.z1,'-z');bin(K,-38.6,R.z1-.35);bin(K,-38.15,R.z1-.35,{recycle:true});
 { K.cyl(plain('pole',{rough:.3,metal:.8}),R.x0+.25,1.4,R.z1-.25,.012,1.2,{c:0xb5a77a,seg:6,pitch:.35});K.decal(R.x0+.38,2.3,R.z1-.15,.45,.3,'-z',(g,w,h)=>{g.fillStyle='#2f6f73';g.fillRect(0,0,w,h);g.fillStyle='#d9a441';g.font=`800 ${h*.4}px ${FONT}`;g.fillText('WHS',w*.1,h*.62);},{ppm:200}); }

 // ── Room 11 (English): desk pods, a reading corner ──
 { const r={x0:-30.5+INT/2,x1:-19-INT/2,z0:MAIN.z0+EXT,z1:CORR.z0-INT/2};
   K.box(chrome,-28.6,1.0,r.z1-.03,-24.6,2.2,r.z1,{c:0xb7bab5});K.decal(-26.6,1.6,r.z1-.031,3.8,1.1,'-z',(g,w,h)=>{g.fillStyle='#f4f5f1';g.fillRect(0,0,w,h);g.fillStyle='#2a5a2a';g.font=`${h*.13}px "Comic Sans MS",cursive`;g.fillText('Narrative voice: who tells the story?',w*.04,h*.2);g.fillText('Unreliable narrators — find 3 clues',w*.04,h*.42);g.fillStyle='#a32a20';g.fillText('Essays due Friday',w*.04,h*.7);},{ppm:300});
   let n=0;for(const [px,pz] of [[-27.8,-1.6],[-23.2,-1.6],[-27.8,1.4],[-23.2,1.4]])for(const [dx,dz,f] of [[-.36,-.3,'+z'],[.36,-.3,'+z'],[-.36,.3,'-z'],[.36,.3,'-z']]){studentDesk(K,solid,px+dx,pz+dz*.9,{seed:300+n++});chair(K,px+dx,pz+dz*2.5,f,{color:CHAIRS[n%CHAIRS.length]});}
   bookshelf(K,solid,r.x0+.17,-1.8,'+x',2.6,{seed:31});K.box(fab,r.x0+.4,0,-3.4,r.x0+2.4,.024,-1.2,{c:0x8c5a3c});for(const [x,z,c] of [[r.x0+.9,-2.7,0x2f6f73],[r.x0+1.8,-2.0,0xd9a441]])K.cyl(fab,x,0,z,.38,.36,{r2:.25,c,seg:12});
   table(K,solid,-20.0,2.5,1.4,.7,{c:0x8a6a48,m:wood});chair(K,-20.0,3.05,'-z',{color:0x2f3f4f});clock(K,-24.6,2.5,r.z1,'-z');
   for(let i=0;i<3;i++)poster(K,r.x1-.005,1.7,-2.6+i*1.4,'-x',.6,.84,40+i,['READ','WRITE','REVISE'][i],['Westhaven English']); }

 // ── Room 8 (Mathematics): rows facing the east wall board ──
 { const r={x0:MAIN.x0+EXT,x1:-30.5-INT/2,z0:CORR.z1+INT/2,z1:MAIN.z1-EXT};
   K.box(chrome,r.x1-.03,1.0,9.2,r.x1,2.2,14.4,{c:0xb7bab5});K.decal(r.x1-.031,1.6,11.8,5,1.1,'-x',(g,w,h)=>{g.fillStyle='#f4f5f1';g.fillRect(0,0,w,h);g.fillStyle='#1d3f8a';g.font=`${h*.15}px "Comic Sans MS",cursive`;g.fillText('y = mx + c',w*.05,h*.25);g.fillText('m = rise / run',w*.05,h*.5);g.strokeStyle='#1d3f8a';g.lineWidth=3;g.beginPath();g.moveTo(w*.6,h*.9);g.lineTo(w*.6,h*.1);g.moveTo(w*.55,h*.8);g.lineTo(w*.95,h*.8);g.moveTo(w*.6,h*.75);g.lineTo(w*.9,h*.2);g.stroke();},{ppm:280});
   let n=0;for(const x of [-40.4,-38.4,-36.4,-34.4])for(const z of [9,10.5,12,13.5,15]){if(z>14.9&&x>-38)continue;studentDesk(K,solid,x+.3,z,{seed:500+n,w:.48,d:.6});chair(K,x-.32,z,'+x',{color:CHAIRS[n++%CHAIRS.length]});}
   table(K,solid,-31.6,9.0,.75,1.4,{c:0x8a6a48,m:wood});clock(K,r.x0+.0,2.55,8.6,'+x');poster(K,r.x0+.005,1.7,15,'+x',.6,.84,60,'π ≈ 3.14159',['Show your working.']); }

 // ── Room 10 (Science lab): epoxy benches with sinks and gas taps, fume hood, eyewash ──
 { const r={x0:-30.5+INT/2,x1:-19-INT/2,z0:CORR.z1+INT/2,z1:MAIN.z1-EXT},epoxy=plain('epoxy',{rough:.35});
   for(const z of [10.2,12.6])for(const x of [-28.3,-24.1]){
    K.box(wood,x-1.2,0,z-.38,x+1.2,.86,z+.38,{c:0x55524a});K.box(epoxy,x-1.25,.86,z-.42,x+1.25,.9,z+.42,{c:0x1f2424});solid(x-1.25,z-.42,x+1.25,z+.42,0,.9);
    K.box(ceramic,x-.2,.88,z-.15,x+.2,.905,z+.15,{c:0x2a2f2f});K.cyl(chrome,x,.9,z+.25,.012,.3,{c:0xc0c3c0,seg:6});K.cyl(chrome,x+.7,.9,z+.3,.015,.1,{c:0xb08a3a,seg:6});
    for(const dx of [-.8,-.25,.35,.85])K.cyl(chrome,x+dx,0,z-.75,.16,.66,{r2:.17,c:0x3a3f3f,seg:10,caps:true});
    K.cyl(plain('glassware',{rough:.05,transparent:true,opacity:.4}),x-.6,.9,z,.04,.14,{c:0xd8f0f0,seg:10});
   }
   { const x=r.x0,z=14.2;K.box(st,x,0,z-.8,x+.8,2.3,z+.8,{c:0xd6d8d2});K.box(plain('caseglass2',{rough:.1,transparent:true,opacity:.35}),x+.79,.9,z-.7,x+.81,1.7,z+.7,{c:0xffffff});K.box(epoxy,x+.05,.88,z-.75,x+.75,.92,z+.75,{c:0x1f2424});solid(x,z-.8,x+.8,z+.8,0,2.3);}
   K.box(chrome,r.x1-.03,1.0,9.6,r.x1,2.2,13.6,{c:0xb7bab5});K.decal(r.x1-.031,1.6,11.6,4,1.1,'-x',draw.poster(99,'THE PERIODIC TABLE',['H He Li Be B C N O F Ne · Na Mg Al Si P S Cl Ar'],{bg:'#f3f1e8',fg:'#1d3f8a',accent:'#7fb1a0'}),{ppm:260});
   K.box(epoxy,r.x1-1.6,0,10,r.x1-.6,.95,13.4,{c:0x1f2424});solid(r.x1-1.6,10,r.x1-.6,13.4,0,.95);
   { const F=frame(K,r.x0+.01,9.2,'+x');F.B(pl,-.2,1.3,0,.2,1.65,.12,{c:0x3d8a4a});F.B(pl,-.12,1.36,.12,.12,1.58,.16,{c:0xf1ece0});}
   for(let i=0;i<4;i++)bookshelf(K,solid,-27+i*1.1,r.z1-.02,'-z',1,{h:1.9,seed:600+i,c:0x5a5f5c});
   clock(K,-25.8,2.55,r.z0,'+z'); }

 // ── Teachers' lounge ──
 { const r={x0:FOYER.x1+INT/2,x1:14-INT/2,z0:MAIN.z0+EXT,z1:CORR.z0-INT/2};
   K.box(fab,r.x0+.3,0,-3.3,r.x0+2.6,.42,-2.45,{c:0x6c7a5c});K.box(fab,r.x0+.3,.42,-3.55,r.x0+2.6,.9,-3.3,{c:0x5f6c50});for(const x of [r.x0+.3,r.x0+2.45])K.box(fab,x,.42,-3.55,x+.15,.65,-2.45,{c:0x5f6c50});solid(r.x0+.3,-3.55,r.x0+2.6,-2.45,0,.9);
   table(K,solid,r.x0+1.45,-1.6,1,.55,{top:.42,c:0x8a6a48,m:wood});
   K.box(wood,r.x1-.62,0,r.z0,r.x1,.9,r.z0+2.4,{c:0x8c8f82});K.box(lam,r.x1-.65,.9,r.z0,r.x1,.94,r.z0+2.4,{c:0xcdbd9c});solid(r.x1-.65,r.z0,r.x1,r.z0+2.4,0,.94);
   K.box(pl,r.x1-.45,.94,r.z0+.3,r.x1-.15,1.3,r.z0+.6,{c:0x2b2f2d});K.box(st,r.x1-.7,0,r.z0+2.5,r.x1,1.8,r.z0+3.2,{c:0xe4e2dc});solid(r.x1-.7,r.z0+2.5,r.x1,r.z0+3.2,0,1.8);
   table(K,solid,11.4,1.6,1.1,1.1,{c:0x8a6a48,m:wood});for(const [x,z,f] of [[10.6,1.6,'+x'],[12.2,1.6,'-x'],[11.4,2.4,'-z']])chair(K,x,z,f,{color:0x5c6f70});
   noticeboard(K,r.x0+.005,1.6,1.8,'+x',1.4,1,71); }

 // ── Room 5 (Art) ──
 { const r={x0:14+INT/2,x1:22-INT/2,z0:MAIN.z0+EXT,z1:CORR.z0-INT/2};
   for(const z of [-1.6,1.4]){table(K,solid,18,z,3.2,1.2,{c:0xb59d7a});for(const x of [16.8,18,19.2])for(const s of [-1,1])K.cyl(wood,x,0,z+s*.85,.17,.62,{c:0x6b5844,seg:10});
    for(let i=0;i<6;i++)K.decal(16.6+i*.55,.742,z+(rnd(i+z)-.5)*.6,.42,.3,'+y',draw.poster(700+i+Math.round(z*10),'',[]),{ppm:160});}
   K.box(st,r.x0,0,r.z1-.5,r.x0+1.2,1.2,r.z1,{c:0x6a6e6a});for(let i=0;i<10;i++)K.box(st,r.x0+.02,.1+i*.11,r.z1-.48,r.x0+1.18,.11+i*.11,r.z1-.02,{c:0x8a8e8a});solid(r.x0,r.z1-.5,r.x0+1.2,r.z1,0,1.2);
   K.box(ceramic,r.x1-.6,0,-.5,r.x1,.9,1.2,{c:0x9aa0a0});K.box(ceramic,r.x1-.55,.86,-.3,r.x1-.1,.9,.5,{c:0x5a5f5f});solid(r.x1-.6,-.5,r.x1,1.2,0,.9);
   for(let i=0;i<6;i++)poster(K,r.x1-.005,1.8,-3+i*.55,'-x',.45,.6,720+i,'',[]); }

 // ── restrooms and the custodian's room ──
 for(const [x0,x1,boys] of [[-19+INT/2,-15-INT/2,false],[-15+INT/2,-11-INT/2,true]]){
  const zb=MAIN.z1-EXT,part=plain('partition',{rough:.35}),cx=(x0+x1)/2;
  for(let i=0;i<3;i++){const a=x0+i*(x1-x0)/3;K.box(part,a,.15,zb-1.5,a+.025,1.95,zb,{c:boys?0x6d8a9a:0xb57a6a});
   K.box(part,a+.05,.15,zb-1.52,a+(x1-x0)/3-.05,1.95,zb-1.5,{c:boys?0x7d9aaa:0xc58a7a});K.box(ceramic,a+.4,0,zb-.7,a+.85,.42,zb-.05,{c:0xf4f4f0});K.box(ceramic,a+.45,.42,zb-.25,a+.8,.8,zb-.05,{c:0xf4f4f0});}
  K.box(part,x1-.025,.15,zb-1.5,x1,1.95,zb,{c:boys?0x6d8a9a:0xb57a6a});solid(x0,zb-1.55,x1,zb,0,1.95);
  K.box(ceramic,x0,.75,8.4,x0+.55,.88,10.6,{c:0xe9e7e0});solid(x0,8.4,x0+.55,10.6,0,.88);for(const z of [8.9,9.9])K.box(ceramic,x0+.1,.84,z-.2,x0+.45,.885,z+.2,{c:0xb9bdbb});
  K.box(plain('mirror',{rough:.02,metal:1}),x0+.005,1.15,8.4,x0+.02,1.95,10.6,{c:0xdfe6e8});K.box(st,x1-.15,1.0,9.2,x1,1.35,9.6,{c:0xcfd2d0});
 }
 { const r={x0:-11+INT/2,x1:-7-INT/2,z1:MAIN.z1-EXT};K.box(ceramic,r.x0,0,r.z1-.7,r.x0+.8,.45,r.z1,{c:0xd9dcda});for(let i=0;i<4;i++)K.box(st,r.x1-.45,.3+i*.45,9,r.x1,.32+i*.45,13,{c:0x6a6e6a});solid(r.x1-.45,9,r.x1,13,0,1.8);
   for(let i=0;i<8;i++)K.box(pl,r.x1-.42,.32+(i%4)*.45,9.1+i*.45,r.x1-.1,.55+(i%4)*.45,9.4+i*.45,{c:[0x2f5a8a,0xd9a441,0xe9e7e0,0x6b7f3e][i%4]});
   K.box(pl,r.x0+.4,0,9.5,r.x0+1.3,.9,10.4,{c:0xd9a441});solid(r.x0+.4,9.5,r.x0+1.3,10.4,0,.9); }

 // ── Resource library ──
 { const r={x0:22+INT/2,x1:MAIN.x1-EXT,z0:MAIN.z0+EXT,z1:CORR.z0-INT/2},D=RESOURCE_DESK;
   // stacks (double-sided) in the west half, running north–south
   for(const x of [23.6,26.6,29.6]){bookshelf(K,solid,x-.17,-1.0,'-x',4.2,{seed:Math.round(x*10),h:1.65});bookshelf(K,solid,x+.17,-1.0,'+x',4.2,{seed:Math.round(x*11),h:1.65});
    K.decal(x,1.82,1.1+.01,.5,.18,'+z',draw.plate(['000–399','400–699','700–999'][Math.round((x-23.6)/3)],{bg:'#2f6f73',size:.7}),{ppm:400});}
   // the resource desk: front panel, worktop, the loan book, the battered green meter, equipment shelves behind
   K.box(wood,D.x0,0,D.z-.45,D.x1,1.02,D.z+.45,{c:0x7e694b});K.box(lam,D.x0-.05,1.02,D.z-.5,D.x1+.05,1.06,D.z+.5,{c:0xcdbd9c});solid(D.x0,D.z-.5,D.x1,D.z+.5,0,1.06);
   K.decal((D.x0+D.x1)/2,.65,D.z-.451,2.6,.3,'-z',draw.plate('RESOURCES · EQUIPMENT LOANS',{bg:'#2f6f73',size:.6}),{ppm:300});
   K.box(paper,35.6,1.06,D.z-.3,36.1,1.08,D.z,{c:0x2f4a3a});K.box(paper,35.62,1.08,D.z-.28,36.08,1.085,D.z-.02,{c:0xf1ead8});
   for(let y=.4;y<2.2;y+=.45){K.box(st,D.x0,y,r.z1-.45,D.x1,y+.03,r.z1,{c:0x6a6e6a});
    for(let i=0;i<9;i++){if(rnd(y*10+i)<.25)continue;const x=D.x0+.1+i*.47;K.box(pl,x,y+.03,r.z1-.4,x+.3+rnd(i)*.1,y+.14+rnd(i+y)*.18,r.z1-.1,{c:[0x2f2f2f,0x5d8067,0xd9a441,0x5a6a7a,0x8c2f39][Math.floor(rnd(i*3+y)*5)]});}}
   solid(D.x0,r.z1-.45,D.x1,r.z1,0,2.2);
   // reading tables, terminals under the east window, a returns cart, plants, signs
   for(const x of [32.2,35.4]){table(K,solid,x,-2.5,2,.9,{c:0xcdbf9f});for(const dx of [-.5,.5])for(const s of [-1,1])chair(K,x+dx,-2.5+s*.65,s<0?'+z':'-z',{color:0x2f4f6f});}
   for(const z of [-2.6,-1.1,.4]){table(K,solid,r.x1-.4,z,.75,1.3,{c:0xcdbf9f});K.box(screen,r.x1-.5,.74,z-.3,r.x1-.45,1.08,z+.3,{c:0x1c2224});K.box(pl,r.x1-.75,.74,z-.22,r.x1-.6,.76,z+.22,{c:0x3b3f3d});chair(K,r.x1-1.1,z,'+x',{color:0x2f4f6f});}
   { const x=31.6,z=2.6;K.box(st,x-.45,.2,z-.25,x+.45,.85,z+.25,{c:0x5a5f5c});for(const y of [.3,.58])K.box(st,x-.45,y,z-.25,x+.45,y+.02,z+.25,{c:0x7a7f7c});for(let i=0;i<10;i++)K.box(paper,x-.4+i*.08,.6,z-.2,x-.34+i*.08,.82,z+.2,{c:[0x7a3b2e,0x2f5a6b,0x5f6b45,0xb7893c][i%4]});solid(x-.45,z-.25,x+.45,z+.25,0,.85);}
   plant(K,r.x1-.4,r.z1-.4);plant(K,22.6,-3.2,{pot:0x5b6e72});clock(K,31,2.5,r.z1,'-z');
   K.decal(30.5,2.7,r.z1-.01,4,.4,'-z',draw.plate('RESOURCE LIBRARY',{bg:'#f3ead6',fg:'#2f6f73',size:.65,border:'#2f6f73'}),{ppm:260});
   poster(K,r.x0+.005,1.7,-2.2,'+x',.62,.86,160,'READ BETWEEN THE LINES',['Library hours 07:30–15:30']); }

 // ── canteen: serving line, tables with fixed stools, vending, menu board ──
 { const r={x0:CANTEEN.x0+INT/2,x1:CANTEEN.x1-EXT,z0:CORR.z1+INT/2,z1:CANTEEN.z1-EXT},ss=plain('stainless',{rough:.3,metal:.85});
   K.box(ss,r.x1-.8,0,8.6,r.x1-.05,.92,15.2,{c:0xc8cbc8});solid(r.x1-.8,8.6,r.x1-.05,15.2,0,.92);
   K.box(ss,r.x1-1.15,.82,8.6,r.x1-.8,.86,15.2,{c:0xb8bbb8});for(const z of [8.8,15])K.box(ss,r.x1-1.15,0,z-.03,r.x1-1.1,.82,z+.03,{c:0xb8bbb8});
   K.box(plain('caseglass2',{rough:.1,transparent:true,opacity:.35}),r.x1-.75,1.25,8.7,r.x1-.72,1.6,15.1,{c:0xffffff});
   for(let i=0;i<6;i++)K.box(ss,r.x1-.7,.86,9+i*1,r.x1-.15,.92,9.8+i*1,{c:0x9fa3a0});
   K.box(pl,r.x1-.4,.92,9,r.x1-.1,1.25,9.6,{c:0x8c2f39});
   K.decal(r.x1-.01,2.5,11.9,4.2,1.1,'-x',(g,w,h)=>{g.fillStyle='#1f2a2a';g.fillRect(0,0,w,h);g.fillStyle='#d9a441';g.font=`800 ${h*.16}px ${FONT}`;g.fillText('TODAY · MON',w*.04,h*.2);g.fillStyle='#f3ead6';g.font=`500 ${h*.11}px ${FONT}`;['Bean chilli & cornbread ........ 2.50','Veg wrap ............................. 2.00','Fruit cup · milk · water ....... 0.75','Free lunch cards: ask at reception'].forEach((t,i)=>g.fillText(t,w*.04,h*(.42+i*.15),w*.92));},{glow:true,ppm:200});
   for(const z of [11.6,15.2,18.8,22.4])for(const x of [11.4,18.6]){
    K.box(lam,x-1.5,.72,z-.38,x+1.5,.75,z+.38,{c:0xd3c7a8});K.box(st,x-1.4,.1,z-.05,x+1.4,.14,z+.05,{c:0x2f3433});for(const dx of [-1.2,1.2])K.box(st,x+dx-.03,0,z-.6,x+dx+.03,.72,z+.6,{c:0x2f3433});
    for(const s of [-1,1])for(let k=0;k<4;k++){const sx=x-1.1+k*.73;K.cyl(pl,sx,.44,z+s*.62,.17,.04,{c:[0x2f6f73,0xd9a441][(k+(s>0?1:0))%2],seg:12});K.box(st,sx-.02,.1,z+s*.3,sx+.02,.44,z+s*.62,{c:0x2f3433});}
    solid(x-1.5,z-.8,x+1.5,z+.8,0,.75);
   }
   for(const [z,c,label] of [[18.4,0x8c2f39,'COLD DRINKS'],[19.5,0x2f4a74,'SNACKS']]){K.box(st,r.x0,0,z-.48,r.x0+.85,1.85,z+.48,{c});K.decal(r.x0+.851,1.15,z,.7,1.2,'+x',(g,w,h)=>{g.fillStyle='#0f1414';g.fillRect(0,0,w,h);for(let i=0;i<20;i++){g.fillStyle=['#c33','#3a6','#36c','#dd3','#eee'][i%5];g.fillRect(w*(.08+(i%4)*.22),h*(.08+Math.floor(i/4)*.17),w*.14,h*.1);}g.fillStyle='#fff';g.font=`800 ${h*.06}px ${FONT}`;g.fillText(label,w*.08,h*.97);},{glow:true,ppm:220});solid(r.x0,z-.48,r.x0+.85,z+.48,0,1.85);}
   bin(K,r.x0+.4,15.8,{r:.28,h:.85});bin(K,r.x0+.4,16.5,{r:.28,h:.85,recycle:true});
   clock(K,(r.x0+r.x1)/2,3.3,r.z1,'-z');exitSign(K,r.x0+.01,2.7,23.5,'+x');
   K.decal(18,3.6,r.z1-.01,9,.7,'-z',draw.plate('ROADRUNNER CANTEEN',{bg:'#2f6f73',size:.62}),{ppm:140}); }

 // ── kitchen ──
 { const r={x0:30+INT/2,x1:MAIN.x1-EXT,z0:CORR.z1+INT/2,z1:MAIN.z1-EXT},ss=plain('stainless',{rough:.3,metal:.85});
   K.box(ss,r.x0+1.2,0,r.z1-.75,r.x1-1,.92,r.z1,{c:0xc8cbc8});solid(r.x0+1.2,r.z1-.75,r.x1-1,r.z1,0,.92);
   K.box(ss,r.x0+1.4,1.9,r.z1-1.1,r.x0+4.4,2.5,r.z1,{c:0xb8bbb8});for(let i=0;i<6;i++)K.cyl(st,r.x0+1.7+(i%3)*.5,.92,r.z1-.5+Math.floor(i/3)*.25,.1,.02,{c:0x222,seg:10});
   K.box(ss,r.x0+3,0,10.4,r.x0+7,.92,11.6,{c:0xc8cbc8});solid(r.x0+3,10.4,r.x0+7,11.6,0,.92);
   K.box(ss,r.x1-.08,0,8.4,r.x1,2.2,9.6,{c:0xd8dbd8});K.box(st,r.x1-.12,1.0,9.4,r.x1-.08,1.3,9.5,{c:0x333});
   for(let y=.3;y<2;y+=.45)K.box(st,r.x0,y,8,r.x0+.5,y+.03,10.2,{c:0x8a8e8a}); }
}
