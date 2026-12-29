import { get, set } from 'idb-keyval';

export const hosts = {
  photoshop:['Photoshop','Take your picture, caption and backing into Photoshop as separate layers.',
    'Download layers','Open the layered document in Photoshop. Drag the layers into another file together or edit the copy. Close the copy without saving to discard it.'],
  'after-effects':['After Effects','Make a layered title card for a composition and choose its duration.',
    'Download composition','Unpack the folder. In After Effects, choose File → Scripts → Run Script File and open the included script. Undo once to remove the composition.'],
  'premiere-pro':['Premiere Pro','Prepare a sequence with each part of your design on its own video track.',
    'Download sequence','Unpack the folder. Use File → Import and choose the XML sequence. If clips appear offline, locate the pictures in the same folder. Undo the import or remove the new sequence.'],
  davinci:['DaVinci Resolve','Prepare a timeline with separate tracks for the image, backing and caption.',
    'Download timeline','Unpack the folder and use File → Import → Timeline. Choose the XML file and point Resolve to this folder if asked for media. Remove the imported timeline to undo.'],
  figma:['Figma','Add your design to a selected frame or a new frame with an editable title.',
    'Download Figma layers','Unpack the folder. In Figma desktop, create a development plugin for Figma Design using Run once. Replace its generated script with the included one. Select a frame or clear your selection, then run the plugin. Undo once to remove the new artwork.'],
  blender:['Blender','Place your picture and caption in a scene as separate textured planes.',
    'Download 3D layers','In Blender, choose File → Import → glTF 2.0. Open the model, switch to Material Preview and look at the planes from the front. Undo once to remove the import.'],
  minecraft:['Minecraft','Turn a picture into a wall of coloured blocks you can paste into your world.',
    'Download build','Use WorldEdit for Minecraft Java 1.20 or later in a world where you can build. Back up your world and choose an empty space. The Advanced section has the import and undo commands.'],
  roblox:['Roblox Studio','Build an editable mural made of anchored parts from your picture.',
    'Download model','In Studio, right-click Workspace in Explorer, choose Insert from File and select the model. Move the group into position. Undo once to remove the new parts.'],
  slack:['Slack','Review a picture and share it in one channel or reply to a selected message.',
    'Download picture','Sharing needs your own Slack app and the local studio helper. You can always download a copy here.'],
} as const;
export type Host = keyof typeof hosts;
export const hostList = Object.keys(hosts) as Host[];
export function hostOf(path:string | undefined): Host {
  return path && Object.hasOwn(hosts,path) ? path as Host : 'photoshop';
}
export const usesTime = (host:Host) => ['after-effects','premiere-pro','davinci'].includes(host);
export const usesTiles = (host:Host) => host==='minecraft' || host==='roblox';
export interface Card {
  picture?:Blob; name?:string; title:string; placement:'top'|'middle'|'bottom'; paper:string; ink:string;
  shape:'wide'|'square'|'tall'; zoom:number; seconds:number; columns:number;
}
export const initial:Card = {title:'Night ferry', placement:'bottom', paper:'#151a23', ink:'#d6ff76', shape:'wide', zoom:100,seconds:5,columns:64};
// A transfer copy belongs only to this exact revision. An edit, undo or redo drops the link.
export interface History { past:Card[]; now:Card; next:Card[]; transferCopy?:string }
export function revise(d:History, patch:Partial<Card> | 'undo' | 'redo'):History {
  if (patch==='undo') return !d.past.length ? d : {past:d.past.slice(0,-1),now:d.past.at(-1)!,next:[d.now,...d.next]};
  if (patch==='redo') return !d.next.length ? d : {past:[...d.past,d.now],now:d.next[0]!,next:d.next.slice(1)};
  return {past:[...d.past.slice(-29),d.now],now:{...d.now,...patch},next:[]};
}
// All destinations use the same artwork. Never store host permissions, credentials or private conversations.
const key = 'openhiggsfield.plugins.artwork.v1';
export const reopen = () => get<History>(key);
export const remember = (draft:History) => set(key,draft);
