import type { Host } from '../types.ts'
import script from './studio.cjs?raw'
import manifest from './manifest.json?raw'
import instructions from './README.txt?raw'
import licence from './bolt-LICENSE.txt?raw'

const setup = {
  'studio.cjs': script,
  'manifest.json': manifest,
  'README.txt': instructions,
  'bolt-LICENSE.txt': licence,
  'package.json': JSON.stringify({
    name: 'studio-inbox',
    version: '1.0.0',
    private: true,
    engines: { node: '>=22' },
    dependencies: { '@slack/bolt': '5.2.1' },
  }, null, 2),
}

const hosts: Host[] = [{
  id: 'slack',
  name: 'Slack',
  summary: 'Save a chosen Slack brief or file on your computer and review the result before sharing it in the same thread.',
  example: 'Make a square launch graphic with the blue mug from the brief on a sunny breakfast table.',
  video: true,
  steps: [
    'You need Node.js 22 or later, permission to install a Slack app and your own Slack tokens. Download the setup and follow README.txt on the computer that runs Studio.',
    'In Slack, open a message menu and choose Select for Studio. Pick the text or attachment to save. Open the saved file in Studio or paste the brief as your prompt.',
    'Unzip your finished artwork separately. Review the PNG or MP4, including any sound and metadata in the clip. Follow README.txt in your original setup folder to confirm the thread before posting.',
  ],
  undo: 'Use the undo command in README.txt to delete the shared file. To disconnect, stop the listener, revoke the tokens and remove the app in Slack.',
  setup,
  async build({ bytes, filename, kind }) {
    if (!bytes.byteLength || bytes.byteLength > 100 * 1024 * 1024 || filename !== (kind === 'image' ? 'artwork.png' : 'artwork.mp4')) {
      throw new Error('Choose a picture or MP4 up to 100 MB for Slack.')
    }
    return { ...setup }
  },
}]

export default hosts
