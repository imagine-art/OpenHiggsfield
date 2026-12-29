// Keep the search index small. Scripts, installers and licenses load with Plugins.
const destinations = [
  ['after-effects', 'After Effects', 'Add a layer at the playhead', 'ember-tide'],
  ['premiere-pro', 'Premiere Pro', 'Make a new sequence', 'studio-arc'],
  ['photoshop', 'Photoshop', 'Place artwork on a layer', 'packshots'],
  ['davinci', 'DaVinci Resolve', 'Open a separate timeline', 'night-crossing'],
  ['figma', 'Figma', 'Add an editable image fill', 'poster'],
  ['blender', 'Blender', 'Texture a plane or make a video edit', 'figurine'],
  ['minecraft', 'Minecraft', 'Build a block mural', 'voxel'],
  ['roblox', 'Roblox Studio', 'Import a mosaic of parts', 'retro-3d'],
  ['slack', 'Slack', 'Work from a message or attachment', 'billboard'],
] as const;

export type PluginID = typeof destinations[number][0];
export const pluginLinks = destinations.map(([id, name, about, cover]) => {
  const route = id === 'slack' ? 'connectors/slack' : id === 'roblox' ? 'roblox-studio-intro' : 'plugins/' + id;
  return { id, route, name, about, cover, href: '#/' + route, kind: 'Plugin' };
});
