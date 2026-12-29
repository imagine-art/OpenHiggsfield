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
  ['Product photography','product-shot','A green glass perfume bottle on a sunlit ledge'],
  ['Social posts','sticker','An orange cat asleep inside a blue coffee cup'],
  ['Cover art','cover','A violet archway over a moonlit black lake'],
  ['Storyboards','storyboard-sheet','Two cyclists cross an empty bridge in heavy fog'],
  ['Packaging','packshots','A scarlet tea tin with a white crane emblem'],
  ['Interiors','interior','A curved oak chair beside a tall paper lantern']
] as const;
export const movieCases = [
  ['Independent film','night-crossing','A cyclist crosses the rainlit street as the camera pulls back'],
  ['Advertising','product-spin','A bottle turns slowly against an amber background'],
  ['Short videos','game-intro','A small robot waves as the lift doors close'],
  ['Product demos','unbox','A box opens and a green glass bottle rises'],
  ['Animation','violet-gate','A violet arch glows as paper birds fly through it'],
  ['Travel films','amber-dunes','The camera rises above a dune to reveal the sea']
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
    ['in-hand','Small gold watch resting across a red glove'],
    ['pour','Citrus soda pouring into a frosted glass'],
    ['product-spin','Pair of enamel rings on a marble pedestal'],
    ['unbox','Blue camera emerging from an open paper box']
  ],
  sticker:[
    ['emoji','Small yellow robot holding a letter'],
    ['voxel','Tiny square purple sheep wearing red boots'],
    ['miniature','Pine tree growing in a white coffee cup'],
    ['comic','Pink cloud raining tiny yellow stars']
  ],
  cover:[
    ['night-crossing','Dark alley glowing with blue paper lanterns'],
    ['after-hours','Teal roadster reflected in a midnight puddle'],
    ['amber-dunes','Solitary traveller under two amber suns'],
    ['soundscape','White headphones floating over concentric rings']
  ],
  'storyboard-sheet':[
    ['start-end','A courier pushes open a heavy wooden door'],
    ['video-scene','A red balloon escapes above the rooftops'],
    ['nine-angles','A blue satellite drifting past a cratered moon'],
    ['new-angle','Low angle view of a hovering orange bus']
  ],
  packshots:[
    ['billboard','Two-tone poster for a summer lemonade stand'],
    ['trading-card','Playing card featuring a silver owl'],
    ['poster','Green paper sleeve around a ceramic mug'],
    ['figurine','Tiny violet figurine in a clear gift box']
  ],
  interior:[
    ['relight','Wide circular window catching the last orange sunlight'],
    ['sketch','Ink sketch of an arched library doorway'],
    ['studio-arc','Red cylindrical plinth on a dark stage'],
    ['seamless','Repeating pattern of yellow stars on a navy rug']
  ]
} as const;
