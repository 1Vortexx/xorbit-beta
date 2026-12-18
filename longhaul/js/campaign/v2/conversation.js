const FULL={TAY:'Tayla',TAYJ:'TayJay'};
export function speakerName(state,code,names){
 return FULL[code]&&!state.introductions?.[code]?FULL[code]:(names[code]||code);
}
export function finishSpokenLine(state,line){if(line?.introduces)state.introductions[line.introduces]=true;}
export function readingSeconds(line){return Math.max(2.5,.8+line.text.trim().split(/\s+/).length*.34)+(line.pause??.3);}
