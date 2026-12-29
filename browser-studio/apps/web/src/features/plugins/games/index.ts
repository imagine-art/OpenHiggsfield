import type { Host, HostInput } from '../types.ts';
import { concretePreview, mural } from './minecraft.ts';
import { model } from './roblox.ts';

const muralLimit = 96;
const modelLimit = 48;

function imagePixels({ width, height, kind, pixels }: HostInput, limit: number) {
  if (kind !== 'image') throw new Error('Choose a still image to make a mosaic.');
  if (![width, height].every(side => Number.isInteger(side) && side > 0 && side <= limit)
    || !pixels || pixels.length !== width * height * 4) {
    throw new Error('Could not read this picture. Reopen it or choose another image.');
  }
  return pixels;
}

const games: Host[] = [
  {
    id: 'minecraft',
    name: 'Minecraft',
    summary: 'Turn a picture into a concrete wall for Minecraft Java Edition with WorldEdit. Pixels below half opacity leave gaps.',
    example: 'A bright orange fox curled around a white moon on a dark blue background, bold pixel art',
    maxSide: muralLimit,
    preview: concretePreview,
    steps: [
      'Use Java Edition 1.20.1 or newer with WorldEdit and permission to paste. Back up your world and save any clipboard, selection or mask you need.',
      'Unzip the download and check the wall size in materials.txt. Copy mural.schem into config/worldedit/schematics or, on a plugin server, plugins/WorldEdit/schematics. Keep any older mural.schem elsewhere.',
      'In chat, run //schem load mural. If it succeeds, run //paste -n to select the area without placing blocks. With default placement, the wall starts two blocks north of you and extends east and up.',
      'Stay in place. If the area looks right, run //gmask air to protect existing blocks. Once it succeeds, run //paste -a. Clear the mask with //gmask or restore your earlier mask.',
    ],
    undo: 'Run //undo immediately after pasting. Use //redo to put the wall back.',
    build: async input => mural(input.width, input.height, imagePixels(input, muralLimit)),
  },
  {
    id: 'roblox',
    name: 'Roblox Studio',
    summary: 'Build a picture from colored tiles you can move and recolor in Roblox Studio.',
    example: 'A mint green rocket soaring past yellow stars, simple pixel art with a transparent background',
    maxSide: modelLimit,
    steps: [
      'Unzip the download and open your place in Roblox Studio in edit mode.',
      'Right-click Workspace in Explorer, choose Insert → Import Roblox Model (or Insert From File) and select mosaic.rbxmx.',
      'Select the new model and press F to find it. Move it as a group or expand it in Explorer to edit a single anchored tile.',
    ],
    undo: 'Use Undo right after importing and Redo to restore it. To remove it later, select the imported model in Explorer and delete it.',
    build: async input => model(input.width, input.height, imagePixels(input, modelLimit), input.title),
  },
];

export default games;
