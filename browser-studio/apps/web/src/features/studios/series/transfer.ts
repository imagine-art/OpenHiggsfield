import type { ModelSpec } from '@openhiggsfield/contracts';
import type { ModelSettings } from './generator.tsx';
import type { Artwork } from './script.ts';

export const looks = {
  ink: ['Cel ink','Paint a cel animation with bright flat colours, clean ink outlines and crisp shadows.'],
  paper: ['Paper dots','Draw a monochrome manga print using black ink and halftone shading on paper.'],
  print: ['Colour press','Illustrate a retro colour comic printed with small offset dots.'],
  night: ['After dark','Use deep violet shadows and saturated blue lights with sharp painted outlines.']
} as const;
export const changes = {
  person:'Person', object:'Object', place:'Setting', outfit:'Outfit', style:'Style'
};
export type Look = keyof typeof looks;
export type Change = keyof typeof changes;
export type Sound = 'source' | 'mute' | 'replace' | 'generated';
export interface Footage extends Artwork { seconds:number }
export interface Transfer {
  title:string; clip?:Footage; mode:'local'|'model'; settings:ModelSettings;
  target:string; change:Change; instruction:string; references:Artwork[];
  look:Look; level:number; sound:Sound; recording?:Artwork; size:480|1080;
  result?:Artwork; example?:string;
}

export function startTransfer(anime:boolean):Transfer {
  return {title:anime?'Illustrated video':'Motion transfer',mode:anime?'local':'model',
    change:anime?'style':'person',settings:{},target:'',instruction:'',references:[],
    look:'ink',level:85,size:480,sound:anime?'source':'generated'};
}
export function referenceLimit(model:ModelSpec|undefined, anime:boolean) {
  return Math.min(anime?10:30, model?.slots.references?.max ?? (model?.slots.start ? 1 : 0));
}
export function compatible(model:ModelSpec, change:Change) {
  if (!model.slots.video || !model.promptKey || model.slots.audio?.required || model.slots.end?.required) return false;
  if (model.provider==='comfyui') return model.id==='swap' && change==='person';
  return change!=='person' || !!(model.slots.references || model.slots.start);
}
export function transferPrompt(doc:Transfer) {
  const target=doc.target.trim() || 'the main subject';
  const action={
    person:'Replace '+target+' with the person in picture 1. Match the original pose, facial motion and timing.',
    outfit:'Change the clothes worn by '+target+'. Keep the same face, body and motion.',
    object:'Replace '+target+' while keeping its movement and the surrounding scene.',
    place:'Replace the setting behind '+target+'. Preserve the foreground subjects.',
    style:looks[doc.look][1]
  }[doc.change];
  return [action,'Keep the camera path, shot order and timing.',
    ...doc.references.map((_,i)=>'Picture '+(i+1)+' guides '+(i===0 ? changes[doc.change].toLowerCase() : 'additional appearance details')+'.'),
    doc.instruction.trim()].filter(Boolean).join(' ');
}
export function clipProblem(seconds:number,anime:boolean) {
  const max=anime?44:30;
  if (!Number.isFinite(seconds) || seconds<=0) return 'This clip could not be read. Choose an MP4 that plays in this browser.';
  if (seconds>max+.001 || (!anime && seconds<3.999)) return anime?'Choose a clip up to 44 seconds long.':'Choose a clip between 4 and 30 seconds long.';
  return '';
}
export function transferProblem(doc:Transfer, model?:ModelSpec) {
  if (!doc.clip) return 'Choose a clip first.';
  if (doc.mode==='model' && (doc.change==='person' || doc.change==='outfit') && doc.example)
    return 'For this change, choose your own clip that shows a person.';
  if (doc.mode==='model' && doc.change==='person' && !doc.references.length) return 'Add a picture of the person to bring into the clip.';
  if (doc.mode==='model' && (doc.change==='object'||doc.change==='place'||doc.change==='outfit') && !doc.references.length && !doc.instruction.trim())
    return 'Add a reference picture or describe the replacement.';
  if (doc.mode==='model' && model?.slots.start?.required && model.slots.references && !doc.references.length)
    return 'Add a first frame for this model.';
  if (doc.sound==='replace' && !doc.recording) return 'Choose a recording to replace the sound.';
  return '';
}
