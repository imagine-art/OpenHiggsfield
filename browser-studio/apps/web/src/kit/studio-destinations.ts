/** A shared index for discovery, search and direct links. Keep subtool paths here
 * so an address copied from a card reopens the same workspace after a refresh. */
export const studioDestinations = [
  ['text-to-speech', 'audio/speech', 'Text to speech', 'Read a script aloud', 'studio/text-to-speech'],
  ['voice-cloning', 'audio/clone', 'Voice cloning', 'Use a recording you have permission to use', 'studio/voice-cloning'],
  ['lipsync-studio', 'audio/lip-sync', 'Lip sync', 'Match a portrait to a recording', 'studio/lip-sync'],
  ['commercial', 'studios/ads', 'Commercial', 'Plan a product video', 'studio-arc'],
  ['url-to-video', 'studios/ads/url', 'URL to video', 'Start a video from a product link', 'studio/url-to-video'],
  ['musical-cards', 'audio/cards', 'Musical cards', 'Pair a picture with sound', 'soundscape'],
  ['script-to-video', 'studios/series/script', 'Script to video', 'Break a script into scenes', 'storyboard-sheet'],
  ['soul-cinema', 'cinema/stills', 'Film stills', 'Frame and grade a widescreen picture', 'night-crossing'],
  ['genkai', 'motion/animation', 'Genkai', 'Restyle a shot', 'restyle'],
  ['genjutsu', 'motion/transfer', 'Genjutsu', 'Transfer movement to a character', 'studio/motion-transfer'],
  ['nano-banana-pro-prompt-guide', 'learn/prompt-guide', 'Picture prompt guide', 'Describe a picture and try the prompt', 'amber-dunes'],
  ['original-series', 'studios/series', 'Original series', 'Write episodes and plan a cast', 'studio/series'],
] as const;

export const studioTools = studioDestinations.map(([slug, , name, about, cover]) =>
  ({ name, about, href: '#/' + slug, cover, kind: 'Tool' }));
