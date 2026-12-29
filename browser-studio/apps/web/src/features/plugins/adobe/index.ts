import type { Files, Host } from '../types.ts';
import placeArtwork from './place.psjs?raw';
import exportArtwork from './export.psjs?raw';
import photoshopLicense from './photoshop-MIT.txt?raw';
import photoshopCopyright from './photoshop-COPYRIGHT.txt?raw';
import compScript from './after-effects.jsx?raw';
import effectsLicense from './after-effects-MIT.txt?raw';
import manifest from './premiere.json?raw';
import panel from './premiere.html?raw';
import panelScript from './premiere.js?raw';
import premiereLicense from './premiere-Apache-2.0.txt?raw';
import premiereCopyright from './premiere-COPYRIGHT.txt?raw';

// The shared archive writer adds the media and Studio guide. Keep credits
// attached to the standalone scripts even if moved out of the archive.
function standalone(script: string, license: string, copyright = '') {
  return script + '\n/*\n' + [copyright, license].filter(Boolean).join('\n\n') + '\n*/\n';
}

function exchange(host: Omit<Host, 'setup' | 'build'>, setup: Files): Host {
  return {
    ...host,
    setup,
    async build(input) {
      if (input.kind === 'video' && !host.video) throw new Error('Choose a picture to place in Photoshop.');
      return { ...setup };
    },
  };
}

const hosts: Host[] = [
  exchange({
    id: 'photoshop',
    name: 'Photoshop',
    summary: 'Edit a copy of your design in Studio and place the result on its own layer in Photoshop.',
    example: 'Add soft reflections to the glass and keep the product label sharp.',
    steps: [
      'Unzip the scripts. In desktop Photoshop 24.1 or later, open your document and choose File → Scripts → Browse.',
      'Run Export PNG.psjs and open the saved copy in Studio. The copy combines visible layers.',
      'Unzip your Studio result. In the target document, run Place artwork.psjs the same way and choose artwork.png. Save as PSD to keep the layers.',
    ],
    undo: 'Choose Edit → Undo to remove the placed layer or delete the layer later. The scripts run only when you open them.',
  }, {
    'Export PNG.psjs': standalone(exportArtwork, photoshopLicense, photoshopCopyright),
    'Place artwork.psjs': standalone(placeArtwork, photoshopLicense, photoshopCopyright),
    'LICENSE.txt': photoshopLicense,
    'COPYRIGHT.txt': photoshopCopyright,
    'Source.txt': 'Adapted from https://github.com/AdobeDocs/uxp-photoshop-plugin-samples/tree/d937f1a36f3a2149a92c3f5af56181a3caaae036/layer-creation-js-sample (MIT).',
  }),

  exchange({
    id: 'after-effects',
    name: 'After Effects',
    video: true,
    summary: 'Add a Studio image or clip to your composition at the playhead and edit it as a separate layer.',
    example: 'Make a drifting cloud of gold dust on black for a title overlay.',
    steps: [
      'To edit a frame in Studio, choose Composition → Save Frame As → File in After Effects. Set the output format to PNG, render and open the PNG in Studio.',
      'Unzip the result where you keep project footage. Move the playhead to the insert point. With no active composition, the script creates one.',
      'Choose File → Scripts → Run Script File and open Add footage.jsx. It uses the included media or asks for a PNG or MP4. Stills last up to five seconds. Keep the media in place when you save.',
    ],
    undo: 'Use Edit → Undo to reverse the import and layer together. Later, select the added layer and press Delete to remove it. The script runs only when you open it.',
  }, {
    'Add footage.jsx': standalone(compScript, effectsLicense),
    'LICENSE.txt': effectsLicense,
    'Source.txt': 'Adapted from https://github.com/Adobe-CEP/Samples/blob/e4946b73ac1e566dced8e95dba10811c31036927/AfterEffectsPanel/jsx/After%20Effects.jsx (MIT).',
  }),

  exchange({
    id: 'premiere-pro',
    name: 'Premiere Pro',
    video: true,
    summary: 'Send a frame to Studio and open the edited picture or clip in a new Premiere sequence.',
    example: 'Change the daytime skyline to blue hour with the same framing and skyline shape.',
    steps: [
      'Use Premiere Pro 25.6 or later and Adobe UXP Developer Tool 2.2 or later. Enable developer mode in the tool and in Premiere settings under Plugins, then restart Premiere.',
      'Unzip the panel. In UXP Developer Tool, choose Add Plugin, select manifest.json and click Load. Open a project, then Window → UXP Plugins → Studio Exchange.',
      'Choose Save frame as PNG to edit the current frame in Studio. Unzip the result into your project folder, click Create sequence and pick artwork.png or artwork.mp4. Keep the file there.',
    ],
    undo: 'Remove the new sequence in the Project panel and delete the imported clip if unused. To disconnect, unload the panel in UXP Developer Tool and turn off developer mode if you enabled it for this panel.',
  }, {
    'manifest.json': manifest,
    'index.html': panel,
    'panel.js': standalone(panelScript, premiereLicense, premiereCopyright),
    'LICENSE.txt': premiereLicense,
    'COPYRIGHT.txt': premiereCopyright,
    'Source.txt': 'Adapted from https://github.com/AdobeDocs/uxp-premiere-pro-samples/tree/2d05616144d688696c92302c0745e17409b60564/sample-panels/premiere-api (Apache-2.0).',
  }),
];

export default hosts;
