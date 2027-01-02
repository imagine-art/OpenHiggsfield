export const imageTools = [
  ['poster','Design a poster','Build around a short headline and a strong silhouette. Leave clear space to set your type in the final layout.'],
  ['restyle','Compare visual styles','Try a paper cutout, ink drawing or watercolour with the same subject and composition.'],
  ['new-angle','Change the point of view','Use a reference to place the camera higher, closer or across the room.'],
  ['character-sheet','Keep a character consistent','Make a front, side and back view. Save the sheet with your character to guide later scenes.'],
  ['repair','Repair old photographs','Start from a clear scan. Keep a copy of the original so you can check the face, small details and colour.'],
  ['relight','Direct the light','Try window light or the blue hour. Look at the shadows to see which version fits your scene.'],
  ['animate','Set a still in motion','Add a small movement to a picture and choose a model that can use your starting frame.']
] as const;
export const videoTools = [
  ['Plan the first and last frames','Start with two pictures. Use a model that accepts both frames, then describe the action between them.','start-end','night-crossing','apps/start-end'],
  ['Change the look of a clip','Bring in a shot you already own. Describe a new setting, light or texture and choose an editor that accepts video.','video-scene','video-restyle','video/edit'],
  ['Work from a performance','Pair an authorised portrait with a recording. Recreate uses the movement in the clip to guide the new take.','video-face','headshot','ai/video/recreate']
] as const;
export const lessons = [
  ['move','Make a still move','animate'],['prompt','Write a clear first prompt','amber-dunes'],
  ['camera','Pick a camera path','after-hours'],['same','Keep a face consistent','character-sheet'],
  ['line','Maintain screen direction','nine-angles'],['film','Break a script into shots','storyboard-sheet'],
  ['canvas','Build a workflow','figurine'],['local','Run a model locally','voxel'],['source','Connect another model','studio-arc'],
] as const;
export const shots = [
  ['Decide the framing','Choose a wide view for the setting, a close-up for a reaction or an insert for a detail.','nine-angles','apps/nine-angles'],
  ['Plan the camera path','Pair a slow push with a tilt, then watch how the background moves behind your subject.','after-hours','motion'],
  ['Prepare a shot list','Set a length for each beat and check the order before making any clips.','storyboard-sheet','storyboard'],
  ['Cut to sound','Arrange your takes, place the voiceover and trim the shot to the end of the sentence.','soundscape','editor']
] as const;
export const cases = [
  ['Product photography','product-shot','A blue steel flask on pale limestone in a splash of water'],
  ['Social posts','sticker','A thumb peels a fox sticker off a scratched aluminium suitcase'],
  ['Cover art','cover','A man in a white suit floats in a pool full of oranges'],
  ['Storyboards','storyboard-sheet','Eight pencil frames of a rooftop chase pinned to a desk'],
  ['Packaging','packshots','Six juice bottles throw coloured shadows on limestone steps'],
  ['Interiors','interior','A green velvet reading nook in an old railway carriage']
] as const;
export const movieCases = [
  ['Independent film','night-crossing','A red double-decker bus drives through shallow water under the moon'],
  ['Product advertising','studio-arc','Water arcs over a red kettle on a rotating red pedestal'],
  ['Suspense','ember-tide','Waves crash against a lighthouse as a keeper grips the railing'],
  ['Night scenes','after-hours','A pelican perches on a mint coupe under petrol station lights'],
  ['Fantasy','violet-gate','Snow falls around a woman and a fox at a glowing violet gate'],
  ['Travel films','amber-dunes','Two hikers cross an orange dune above a deep blue lake']
] as const;
export const questions = [
  ['Where do my results go?', 'Open Library in this browser. Download finished media before clearing site data or changing browsers.'],
  ['Can I start from a photo?', 'Use the plus button with a model that supports a start frame or reference. The full editor shows the slots available on that model.'],
  ['Can I generate on my computer?', 'Open the desktop launcher and choose a model in Sources. The setup screen checks your computer and shows the size before you download.'],
  ['How do I avoid provider fees?', 'Use a local model or try Camera Moves on a photo in your browser. Check provider pricing before sending a cloud request.'],
  ['How do I change the shape?', 'Choose an aspect ratio beside the model name. If your model has a fixed shape, open Reframe after you download the result.'],
  ['Can I make several versions?', 'Use the count control in the full editor. Where seeds are supported, the editor uses consecutive seeds so you can reproduce each take.'],
  ['Can I reuse a character?', 'Save pictures you have permission to use in Elements. Type @ in your prompt to include the character with a compatible model.'],
  ['How do I fix one detail?', 'Open Edit image with your picture, brush over the area to change and describe what should replace it. You can undo brush strokes before you send the edit.'],
  ['Can I share a workflow?', 'Open a Canvas room and share the room address with a collaborator. Your own media and connection details stay in your browser.'],
  ['Can I add sound?', 'Record or generate speech in Audio. Bring the file into Editing Room, align it with your footage and export the cut.']
] as const;

// Every short example works with the browser model's 12-word limit.
export const variations = {
  'product-shot':[
    ['in-hand','Hand holding a glass perfume bottle against the low sun'],
    ['pour','Golden olive oil folding like silk ribbon on a white plate'],
    ['product-spin','Bentwood chair spinning on a turntable, multiple exposure'],
    ['unbox','Alpine meadow growing out of an open cardboard parcel']
  ],
  sticker:[
    ['emoji','Plasticine girl in a yellow rain hat, laughing'],
    ['voxel','Sperm whale and diver built from small wooden cubes'],
    ['miniature','Tiny fishing village inside an open sardine tin'],
    ['comic','Cut-paper fox carrying a lantern across a rope bridge']
  ],
  cover:[
    ['night-crossing','Double-decker bus driving through the shallow sea at night'],
    ['after-hours','Mint green coupe at a seaside petrol station after midnight'],
    ['amber-dunes','Two hikers on the sharp ridge of an orange dune'],
    ['soundscape','Cellist playing alone on a cracked frozen lake']
  ],
  'storyboard-sheet':[
    ['start-end','One diver shown nine times from tower to water'],
    ['video-scene','Man carries a cello case across a jungle rope bridge'],
    ['nine-angles','Racing driver in an orange helmet from nine angles'],
    ['new-angle','Dancer in an orange skirt seen through a glass floor']
  ],
  packshots:[
    ['billboard','Painted swimmer on a wall with real water pouring out'],
    ['trading-card','Foil trading card of a tree frog doing judo'],
    ['poster','Coral paper lantern printed on a deep navy sheet'],
    ['figurine','Painted figurine of a girl riding a giant snail']
  ],
  interior:[
    ['relight','Fisherman lit half by blue window, half by an orange flame'],
    ['sketch','Grey heron stepping out of its own ink drawing'],
    ['studio-arc','Red enamel kettle on red discs, water arc in the air'],
    ['seamless','Block-printed toucans, figs and tigers in indigo and red']
  ]
} as const;
