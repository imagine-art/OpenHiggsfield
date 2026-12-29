import { newShot, type Framing, type Project, type Shot } from "../../core/model.ts";

export type Setup = {
  title: string;
  framing: Framing;
  angle: number;
  height: number;
  distance: number;
  target: number;
};

export const setups: Setup[] = [
  { title:"Master", framing:"wide", angle:0, height:1.55, distance:5, target:0 },
  { title:"Two-shot", framing:"medium", angle:18, height:1.5, distance:3.3, target:0 },
  { title:"High wide", framing:"wide", angle:-35, height:4, distance:4.3, target:0 },
  { title:"Over B to A", framing:"medium", angle:69, height:1.65, distance:3, target:-1 },
  { title:"A reaction", framing:"close-up", angle:53, height:1.58, distance:1.35, target:-1 },
  { title:"A low", framing:"medium", angle:30, height:0.65, distance:2.1, target:-1 },
  { title:"Over A to B", framing:"medium", angle:-69, height:1.65, distance:3, target:1 },
  { title:"B reaction", framing:"close-up", angle:-53, height:1.58, distance:1.35, target:1 },
  { title:"B low", framing:"medium", angle:-30, height:0.65, distance:2.1, target:1 },
];

const radians = (degrees:number) => degrees * Math.PI / 180;
export function camera(s:Setup) {
  return {x:s.target + s.distance*Math.sin(radians(s.angle)), z:s.distance*Math.cos(radians(s.angle))};
}

export function crossing(a:number, b:number) {
  const side = (angle:number) => Math.cos(radians(angle));
  if (Math.abs(side(a)) < 0.001 || Math.abs(side(b)) < 0.001) return "on axis";
  return side(a)*side(b) < 0 ? "crosses axis" : "same side";
}

// Camera-space right, up and forward components in a 3D pinhole projection.
export function project(s:Setup, x:number, y:number, z=0) {
  const pos = camera(s);
  const a = radians(s.angle);
  const focus = s.framing==="close-up" ? 1.57 : s.framing==="wide" ? 1 : 1.32;
  const pitch = Math.atan2(focus-s.height, s.distance);
  const right = (x-pos.x)*Math.cos(a)-(z-pos.z)*Math.sin(a);
  const forward = -(x-pos.x)*Math.sin(a)-(z-pos.z)*Math.cos(a);
  const up = (y-s.height)*Math.cos(pitch)-forward*Math.sin(pitch);
  const depth = forward*Math.cos(pitch)+(y-s.height)*Math.sin(pitch);
  const scale = 200 / Math.max(0.01, depth);
  return { x:120+right*scale, y:67.5-up*scale, depth, scale };
}

export function castNames(p:Project, shot:Shot) {
  return shot.characterIds.slice(0,2).map(id => p.characters.find(c=>c.id===id)?.name.trim() || "");
}

export function reopen(shot:Shot) {
  const saved = shot.extras.coverage as Partial<Setup> | undefined;
  const i = setups.findIndex(s=>s.title===saved?.title);
  const a = saved?.angle, h = saved?.height;
  if (i<0 || typeof a!=="number" || !Number.isFinite(a) || Math.abs(a)>180 ||
      typeof h!=="number" || !Number.isFinite(h) || h<0.35 || h>4) return {views:setups,index:0};
  return {views:setups.map((s,n)=>n===i?{...s,angle:a,height:h}:s),index:i};
}

export function plan(p:Project, source:Shot, choices:Setup[]) {
  const [a,b] = castNames(p,source);
  const base = reopen(source);
  return choices.map((s,i) => {
    const side = crossing(choices[i-1]?.angle ?? base.views[base.index]!.angle,s.angle);
    const target = s.target===0 ? "both" : s.target<0 ? a || "A" : b || "B";
    const order = crossing(0,s.angle);
    const layout = order==="on axis" ? "Camera on the line of action" :
      (order==="same side" ? "A left, B right" : "B left, A right") + " in the master view";
    const note = [s.title, "A = "+(a||"stand-in")+", B = "+(b||"stand-in"), layout,
      "Aim at "+target, "camera "+s.angle+"° from front, "+s.height+" m high, "+s.distance+" m back"].join(". ");
    return {side, note, setup:s};
  });
}

export function insert(p:Project, id:string, choices:Setup[]):Project {
  const at = p.shots.findIndex(s=>s.id===id);
  if (at<0 || choices.length===0) return p;
  const source = p.shots[at]!;
  const additions = plan(p,source,choices).map(({note,setup}) => newShot({
    title:source.title+" · "+setup.title, framing:setup.framing, move:"static",
    durationSec:source.durationSec, action:[source.action,note].filter(Boolean).join("\n"),
    characterIds:[...source.characterIds], extras:{coverage:{...setup}},
  }));
  return {...p, shots:[...p.shots.slice(0,at+1), ...additions, ...p.shots.slice(at+1)]};
}
