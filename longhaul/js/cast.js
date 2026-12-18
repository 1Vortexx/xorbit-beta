// Long Haul – who the story's people are, from the campaign script's character directory: gender and playing age.
// Used for how they walk and stand (js/npc/model.js via the campaign) and how they sound (js/speech.js).
export const CAST = {
  Tayla:{g:'f',age:26,voiceKey:'Tay'},TayJay:{g:'f',age:26,voiceKey:'TayJ'},
  Callum:{g:"m",age:26}, Grevyn:{g:"f",age:26}, Riped:{g:"m",age:26}, Tay:{g:"f",age:26}, TayJ:{g:"f",age:26}, Orin:{g:"m",age:62}, "Commander Voss":{g:"m",age:46}, Lio:{g:"m",age:21}, Jess:{g:"f",age:21},
  "Ms. Ortega": { g: "f", age: 46 },
};
// Roadside strangers' names (js/npc/index.js) that read as one or the other; the rest are decided by a hash
const STRANGERS = { Mara: "f", Wes: "m", Sam: "m", Jo: "f", Rosa: "f", Eli: "m", Val: "f", Jess: "f", Ruth: "f", Dev: "m", Avery: "f", Kit: "f" };

export function castOf(name) {
  if (CAST[name]) return CAST[name];
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { g: STRANGERS[name] || (h % 2 ? "m" : "f"), age: 25 + (h % 45) };
}
