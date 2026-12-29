import { Fountain } from 'fountain-js';
import type { WorldId } from '@openhiggsfield/scenes';
import type { SceneBrief } from './create-scene.tsx';

export interface Member {
  id: string; name: string; scriptName?: string; notes: string; reference?: { id: string; blob: Blob; name: string };
}
export interface Line { role: string; text: string }
export interface Take { id: string; key: string; file: Blob; assetId?: string }
export interface Artwork { id:string; name:string; blob:Blob }
export interface Prop extends Artwork { x:number; y:number; size:number }
export interface Part {
  id: string; title: string; action: string; lines: Line[]; world: WorldId | ''; move: string; seconds: number;
  takes: Take[]; chosen?: string; error?: string;
  backdrop?: Artwork; prop?: Prop; recording?: Artwork; brief?: SceneBrief;
}
export interface Episode { id: string; title: string; scenes: Part[] }
export type Tab = 'scene' | 'cast' | 'script' | 'style';
export interface Series {
  sampleCast?: boolean; title: string; script: string; aspect: string; mood: string; pace: number; quality: number;
  output: 'video' | 'image'; cast: Member[]; episodes: Episode[];
  draft?: string; view?: { episode:number; scene:number; tab:Tab };
}
const id = () => crypto.randomUUID();
export const member = (name: string): Member => ({ id:id(),name,notes:'' });
export const part = (title = 'New scene'): Part => ({
  id:id(), title, action:'', lines:[], world:'', move:'dolly-in', seconds:3, takes:[],
});
export const episode = (title = 'New episode'): Episode => ({ id:id(),title,scenes:[part()] });

const sample = `Title: Glass Bay

# Last crossing

EXT. HARBOUR - DUSK

A small ferry is leaving the harbour.

MIRA
The light is back.

EXT. CITY STREET - NIGHT

A courier runs towards the signal.

SOL
Then we still have time.

# The return

EXT. HARBOUR - DAWN

A warm glimmer at the end of the pier.

MIRA
Welcome home.`;

/** Only consume Fountain tokens. User input is always shown as text, never HTML. */
export function parseScript(script: string, existing: Member[] = []) {
  if (!script.trim()) throw Error('Enter a script or choose a Fountain or text file.');
  if (script.length > 150000) throw Error('Import a shorter script of at most 150,000 characters.');
  const tokens = new Fountain().parse(script.replace(/^\uFEFF/,''),true).tokens;
  let title = '', heading = 'Episode 1', current: Episode | undefined, shot: Part | undefined;
  const episodes: Episode[] = [], cast = [...existing];
  let speaker = '';
  const role = (value: string) => {
    const name = value.replace(/\s*\([^)]*\)\s*$/,'').trim();
    if (!name) return '';
    let entry = cast.find(m => m.scriptName?.toUpperCase() === name.toUpperCase()) ??
      cast.find(m => m.name.trim().toUpperCase() === name.toUpperCase());
    if (!entry) { entry = { ...member(name), scriptName:name }; cast.push(entry); }
    return entry.id;
  };
  const start = (name: string) => {
    if (!current) { current = { id:id(),title:heading,scenes:[] }; episodes.push(current); }
    const scene = part(name);
    current.scenes.push(scene);
    return scene;
  };
  const hasHeadings = tokens.some(t => t.type === 'scene_heading');
  for (const token of tokens) {
    const text = token.text?.trim() ?? '';
    if (token.type === 'title') title = text;
    else if (token.type === 'section' && token.depth === 1) {
      heading = text || 'Episode ' + (episodes.length+1); current = undefined; shot = undefined; speaker = '';
    } else if (token.type === 'scene_heading') {
      shot = start(text); speaker = '';
    } else if (token.type === 'action' && text) {
      if (!shot || !hasHeadings) shot = start('Scene ' + ((current?.scenes.length ?? 0) + 1));
      shot.action = [shot.action,text].filter(Boolean).join('\n');
    } else if (token.type === 'character') speaker = role(text);
    else if (token.type === 'dialogue' && text) {
      shot ??= start('Opening');
      shot.lines.push({ role:speaker,text });
      shot.seconds = Math.min(45,Math.max(3,shot.lines.length*3));
    } else if (token.type === 'dialogue_end') speaker = '';
  }
  if (!episodes.length) throw Error('Add an action paragraph or a scene heading to start an episode.');
  return { title, script, cast, episodes };
}
export function begin(vertical: boolean): Series {
  return { ...parseScript(sample), sampleCast:true, aspect:vertical ? '9:16':'16:9', output:'video', quality:480, mood:vertical ? 'neon':'dusk', pace:1 };
}
export function blankSeries(vertical:boolean):Series {
  return {...begin(vertical),sampleCast:false,title:'Untitled series',script:'',cast:[],episodes:[episode()]};
}
export function replaceScene(show: Series, ep: Episode, s: Part, patch: Partial<Part>): Series {
  return { ...show, episodes:show.episodes.map(e => e.id !== ep.id ? e : {
    ...e, scenes:e.scenes.map(row => row.id === s.id ? {...row,...patch} : row),
  }) };
}
/** Add to the takes that are there now. The scene may have changed in another tab while this one was rendering. */
export function addTake(show: Series, ep: Episode, s: Part, take: Take): Series {
  const now = show.episodes.find(e => e.id === ep.id)?.scenes.find(row => row.id === s.id);
  return now ? replaceScene(show, ep, s, { takes:[...now.takes,take], chosen:take.id, error:undefined }) : show;
}
export function move<T>(items: T[], index: number, offset: number): T[] {
  if (!items[index] || !items[index+offset]) return items;
  return items.toSpliced(index,1).toSpliced(index+offset,0,items[index]!);
}

/** Unrelated cast members and planning notes never invalidate an existing shot. */
export const signature = (p: Series, s: Part) => JSON.stringify([
  p.aspect,p.quality,p.mood,p.output,p.pace,s.title,s.action,s.world,s.seconds,s.move,
  s.lines.map(({role,text}) => {
    const m = p.cast.find(c => c.id === role);
    return [role,text,m?.name,m?.reference?.id];
  }),
  // Keep signatures from earlier browser versions usable. Recordings are mixed at episode export.
  ...(s.backdrop || s.prop ? [s.backdrop?.id,s.prop?.id,s.prop?.x,s.prop?.y,s.prop?.size] : []),
]);
export function selected(show: Series, scene: Part) {
  const key = signature(show,scene);
  return scene.takes.find(t => t.id === scene.chosen && t.key === key) ?? scene.takes.findLast(t => t.key === key);
}
export function status(show: Series, scene: Part) {
  if (scene.error) return 'Failed';
  if (selected(show,scene)) return 'Ready';
  return scene.takes.length ? 'Changed' : 'Waiting';
}
