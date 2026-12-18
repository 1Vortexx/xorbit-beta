// The people who work at Westhaven High: the Main Office (reception, the secretary, the principal) and two teachers.
// The building itself is school/ (the campus rebuild); OFFICE marks where each of them stands (school/layout.js).
import { OFFICE } from './school/layout.js';
export { OFFICE };
// The receptionist checks Cal in during P01 (school-tour.js); everyone else has a
// word for him. Returns {receptionist, all}; the campaign removes them when it ends.
const STAFF=[
 {key:'receptionist',name:'Ms. Ortega',role:'Receptionist',yaw:Math.PI/2,age:46,seed:902,
  lines:['Sign the visitor book if you’re not a student here.','The bus to the east gate leaves at ten to three.']},
 {key:'secretary',name:'Mr. Pham',role:'School secretary',yaw:Math.PI,age:38,seed:915,
  lines:['Attendance sheets, transfer records, bus passes. If it’s paper, it comes through me.','The copier jams if you look at it wrong.']},
 {key:'principal',name:'Principal Adeyemi',role:'Principal',yaw:Math.PI/2,age:57,seed:928,
  lines:['Welcome to Westhaven. Keep your head down in class and your eyes open everywhere else.','My door is open. Mostly.']},
 {key:'lab',name:'Ms. Kowalski',role:'Science teacher',yaw:-Math.PI/2,age:33,seed:941,
  lines:['Room 10. Goggles on before anything goes near a flame.','The gas taps are off at the main. You’re welcome to try.']},
 {key:'lounge',name:'Mr. Reyes',role:'Maths teacher',yaw:Math.PI,age:44,seed:954,
  lines:['Staff only in here, technically. Technically.','Coffee’s terrible. I drink it anyway.']},
];
export function staffSchool(camp){
 const s=camp.places.school,out={all:[]};
 for(const st of STAFF){
  const [x,z]=OFFICE[st.key],n=camp.ctx.npcs.spawn({id:'lh2:staff:'+st.key,name:st.name,role:'local',seed:st.seed,x:s.x+x,z:s.z+z,age:st.age,actor:camp.actorFor?.(st.key)});
  n.standAt?.({x:s.x+x,z:s.z+z});n.yaw=st.yaw;n.sync?.();let said=0;
  n.setTarget?.({name:st.name,info:()=>({note:st.role}),actions:()=>{
   const tour=camp.schoolTour;
   if(camp.playing||tour?.rec.phase==='checkin')return [];
   if(st.key==='receptionist'&&tour?.rec.phase==='office')return [{key:'use',label:'Check in at reception',run:()=>tour.checkIn()}];
   return [{key:'use',label:'Talk',run:()=>{camp.ctx.say(st.name,st.lines[said++%st.lines.length],4);n.talkFor?.(4);n.lookAt?.(camp.ctx.player().pos);}}];
  }});
  out[st.key]=n;out.all.push(n);
 }
 return out;
}
