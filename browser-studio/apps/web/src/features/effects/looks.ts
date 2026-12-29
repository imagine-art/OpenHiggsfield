import { newMoment, type Moment, type MomentKind } from '@openhiggsfield/studio-core';

// The five controls use the same ranges and units as Moments on the timeline.
type Choice = [title:string, light:number, colour:number, focus:number, camera:number, angle:number, x:number, y:number, fade:number];
const palette:Choice[]=[
  ['Cotton sky',24,-27,12,-18,0,49,32,12],
  ['Pencil shadows',-9,-100,3,12,0,50,50,0],
  ['Red orchard',6,47,14,24,-11,38,43,14],
  ['Street at dusk',-36,36,2,-19,11,65,38,4],
  ['Slow entrance',4,13,16,68,0,54,44,0],
  ['Quiet departure',-7,-18,17,-62,0,50,49,0],
  ['High window',31,-40,28,19,-18,67,25,23],
  ['First train',-14,21,35,41,20,22,60,4],
  ['Green valley',7,39,52,-27,-14,36,64,8],
  ['Night crossing',-41,-32,64,36,9,35,24,12],
  ['Porcelain',24,-46,20,12,0,50,51,3],
  ['Newsprint',14,-100,0,-15,-5,50,46,0],
  ['Lantern crowd',-15,64,18,55,14,71,55,16],
  ['Coastline',18,20,2,-32,-17,33,28,18],
  ['Winter orchard',9,-70,22,18,-4,48,56,0],
  ['Last platform',-5,22,50,-44,17,69,58,0],
  ['Noon market',5,59,34,30,-10,55,62,10],
  ['Blue hour',-18,-20,8,43,12,30,45,14],
  ['Paper village',4,27,88,20,6,48,42,4],
  ['Attic light',25,-32,31,-30,18,70,18,25],
  ['Hard rain',-19,-71,30,48,-19,26,36,0],
  ['Bright turn',42,28,9,52,26,68,62,36],
  ['Soft landing',8,-6,37,-52,-7,58,57,20],
  ['Side street',-6,15,43,28,41,24,58,0],
  ['Cloud curtain',-8,-28,76,15,-12,55,27,42],
  ['Arcade floor',-24,82,32,47,22,36,75,10],
  ['Old receipt',13,-89,10,-8,8,64,43,0],
  ['White terrace',39,-53,11,-39,-23,73,44,10],
  ['Ferry lights',-20,44,40,22,11,53,65,37],
  ['Satin table',14,10,67,19,-11,62,56,8],
  ['Darkroom',-38,-100,26,37,4,47,51,25],
  ['Sun flare',65,-16,36,-20,18,64,36,45],
  ['Amber bridge',3,34,37,40,-25,61,48,5]
];
export const looks=palette.map(([title,light,colour,focus,camera,angle,x,y,fade])=>({
  title,id:title.toLowerCase().replaceAll(' ','-'),x,y,fade,steps:{light,colour,focus,camera,angle}
}));
export type Look=typeof looks[number];
export function applyLook(look:Look,seconds:number,amount:number):Moment[]{
  if(!Number.isFinite(seconds)||seconds<0.2||!Number.isFinite(amount)||amount<1||amount>100)throw new Error('Choose a valid length and strength.');
  return Object.entries(look.steps).filter(([,value])=>value!==0).map(([name,value])=>{
    const kind=name as MomentKind;
    return {...newMoment(kind,0,seconds),length:seconds,strength:Math.round(value*amount)/100,
      fade:kind==='camera'?0:look.fade,x:look.x,y:look.y};
  });
}
