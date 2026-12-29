import type { Host } from '../types.ts';
import code from './code.js?raw';
import panel from './ui.html?raw';
import license from './LICENSE-figma-samples.md?raw';

const name = 'OpenHiggsfield Transfer';
const steps = [
  'Unzip the download and keep the folder. In Figma desktop, open a design you can edit and choose Plugins → Development → Import plugin from manifest. Pick manifest.json once.',
  'Run OpenHiggsfield Transfer from Plugins → Development. To start from your design, select one layer or frame, save its PNG and open it in the studio.',
  'After editing, unzip the result. In the plugin, choose artwork.png, check the preview, pick a position and click Add layer.',
];
const undo = 'Use Edit → Undo in Figma to remove the new layer or Edit → Redo to bring it back. Close the panel to stop reading the selection.';
const files = {
  'manifest.json': JSON.stringify({
    name, id: 'openhiggsfield-transfer', api: '1.0.0', main: 'code.js', ui: 'ui.html',
    editorType: ['figma'], documentAccess: 'dynamic-page', networkAccess: { allowedDomains: ['none'] },
  }, null, 2),
  'code.js': code,
  'ui.html': panel,
  'LICENSE-figma-samples.md': license,
  'Figma instructions.txt': [
    name, ...steps, undo,
    'The plugin works locally. Adding the layer puts your picture in the current Figma design, where anyone with access can see it.',
    'Adapted from the barchart, invert-image, png-crop and post-message examples (MIT).',
    'https://github.com/figma/plugin-samples/tree/03131bef561eb25ee2b704e3b39e40acc70330e0',
  ].join('\n\n'),
};

const hosts: Host[] = [{
  id: 'figma', name: 'Figma', maxSide: 4096,
  summary: 'Edit a Figma selection in the studio and bring the picture back as a new layer with an editable image fill.',
  example: 'Turn the sketch into a cobalt blue paper cutout with a soft shadow. Keep the same outline.',
  steps, undo, setup: files,
  async build(input) {
    if (input.kind !== 'image' || input.filename !== 'artwork.png' || !input.bytes.byteLength
      || ![input.width, input.height].every(side => Number.isInteger(side) && side > 0)) {
      throw new Error('Choose a picture to add to Figma.');
    }
    if (Math.max(input.width, input.height) > 4096) throw new Error('Resize the picture to 4096 pixels or less on each side for Figma.');
    return { ...files };
  },
}];
export default hosts;
