import type { Host } from '../types.ts'
import blender from './studio_blender.py?raw'
import blenderNotice from './blender-MIT.txt?raw'
import resolveImport from './resolve-import.lua?raw'
import resolveExport from './resolve-export.lua?raw'
import resolveNotice from './resolve-MIT.txt?raw'
import blenderGuide from './blender-guide.txt?raw'
import resolveGuide from './resolve-guide.txt?raw'

// The installed copies travel separately from the zip. Keep their credits attached.
function withNotice(script: string, notice: string, prefix: string) {
  return script + '\n' + notice.trimEnd().split('\n').map(line => prefix + ' ' + line).join('\n') + '\n'
}

const blenderSetup = {
  'studio_blender.py': withNotice(blender, blenderNotice, '#'),
  'blender-MIT.txt': blenderNotice,
  'README.txt': blenderGuide,
}

const resolveSetup = {
  'Studio Import.lua': withNotice(resolveImport, resolveNotice, '--'),
  'Studio Export.lua': withNotice(resolveExport, resolveNotice, '--'),
  'resolve-MIT.txt': resolveNotice,
  'README.txt': resolveGuide,
}

const hosts: Host[] = [
  {
    id: 'blender',
    name: 'Blender',
    summary: 'Turn a render into a picture or movie, then bring it back as a textured plane or a separate video edit.',
    example: 'Keep the shape of this chair and replace the fabric with pale green linen in warm window light.',
    video: true,
    setup: blenderSetup,
    steps: [
      'In Blender 4.2 or later, unzip the setup and open Edit → Preferences → Add-ons. Choose Install from Disk from the menu, select studio_blender.py and enable Studio media.',
      'Render a frame, then choose File → Export → Studio Render. Open that picture here to edit it.',
      'Unzip your result and choose File → Import → Studio Media in Blender. Pick the picture or movie and choose 3D scene or New video edit. Keep the folder for linked media.',
    ],
    undo: 'Use Edit → Undo to remove the plane. For a video edit, switch back to your original scene and remove the new Studio scene. Disable Studio media in Add-ons to remove the commands.',
    async build({ filename, title, seconds }) {
      return {
        ...blenderSetup,
        'studio-clip.json': JSON.stringify({ filename, title: title.slice(0, 120), seconds }, null, 2),
      }
    },
  },
  {
    id: 'davinci',
    name: 'DaVinci Resolve',
    summary: 'Edit a frame from the playhead and return a picture or movie to its own timeline in DaVinci Resolve Studio.',
    example: 'Turn the bright afternoon in this frame into blue hour and keep the shop windows glowing.',
    video: true,
    setup: resolveSetup,
    steps: [
      'Use DaVinci Resolve Studio 19 or later from Blackmagic Design. Unzip the setup, copy both scripts into the Utility folder shown in README.txt and restart Resolve.',
      'Pause on a frame. In Workspace → Scripts, choose Studio Export and save a new picture. Open it here to make your changes.',
      'Unzip your result where you keep project media. Choose Workspace → Scripts → Studio Import and select the picture or movie. Resolve opens a separate timeline.',
    ],
    undo: 'Reopen your previous timeline. Remove the new Studio timeline and any unused imported clip from the Media Pool. Delete both installed scripts and restart Resolve to remove the commands.',
    async build() {
      return { ...resolveSetup }
    },
  },
]

export default hosts
