export interface Note {
  slug:string;
  topic:string;
  title:string;
  href:string;
  why:string;
  steps:string;
  review:string;
  desktop:number;
  mobile:number;
}

export const notes:Note[] = [
  {
    slug: "portrait-edit", topic: "Video", title: "A short film for a narrow screen", href: "/reframe",
    why: "Put the action in the center third. A subject can disappear when a wide shot becomes a phone clip, even if it looks perfect on the first frame.",
    steps: "Choose a portrait crop. Scrub to the widest movement and shift the crop until both ends of the action are visible.",
    review: "Watch the exported file at phone size. If you have to choose between cutting a hand and cutting the horizon, keep the hand.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "motion-rhythm", topic: "Motion", title: "Give a moving title room to breathe", href: "/kinetic",
    why: "A title needs time to read after it arrives. Separate the entrance from the information you want the audience to remember.",
    steps: "Build a short phrase, put the important word last and preview the motion with the sound muted. Keep a still beat at the end.",
    review: "Read it aloud twice during playback. If you cannot, remove a word or lengthen the hold.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "assistant-brief", topic: "Motion", title: "Brief an assistant for a title card", href: "/mcp",
    why: "A reliable motion brief specifies the final frame. That gives another tool enough information to suggest useful changes without guessing at your design.",
    steps: "In the tool directory, inspect the inputs of a read-only action first. Give your assistant the target duration, pixel dimensions and two text lines.",
    review: "Read the proposed changes before you allow any write. If an action includes a render, confirm the selected engine and expected cost.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "window-light", topic: "Cinema", title: "Storyboarding a room at first light", href: "/storyboard",
    why: "Three drawings can sell the passage of time. Use a fixed camera and let the light do the work of a cut.",
    steps: "Start with an unlit kitchen. Draw a slice of sun on a back wall for frame two. In the final drawing, let it reach the cup on the table.",
    review: "Cover the captions. If the room seems to move, align one window corner in all three compositions before adding detail.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "compare-stills", topic: "Image", title: "Compare two models with a print test", href: "/image",
    why: "A detailed picture can look fine on a laptop and lose its subject in a small print. Judge the outline as well as texture.",
    steps: "Describe an enamel teapot and a folded blue towel on a white table. Keep the frame shape identical and change only the model between takes.",
    review: "Shrink both previews to the same size. Look for a closed handle, a clear spout and a contact shadow beneath the pot.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "patch-work", topic: "Edit", title: "Retouch one spot without a seam", href: "/inpaint",
    why: "An object often includes a reflection or shadow. A tight mask around the object alone can leave convincing evidence that something was removed.",
    steps: "Brush the object and its contact shadow. Extend slightly onto simple surrounding texture, then describe what belongs behind the object.",
    review: "Compare the edges at full size. If a line bends across the repair, narrow the mask near that line.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "cast-light", topic: "Cast", title: "Keep a character recognizable in new light", href: "/character-sheet",
    why: "Light changes the apparent width of a face. A cast sheet with a consistent camera distance makes those changes easier to diagnose.",
    steps: "Use a fictional character or an authorized reference. Prepare front and three-quarter views under soft light before describing the new location.",
    review: "Compare the hairline, eyes and ears between takes. Change a single lighting instruction before replacing the reference.",
    desktop: 168, mobile: 96,
  },
  {
    slug: "type-handoff", topic: "Motion", title: "Pass an animated title into an edit", href: "/kinetic",
    why: "Finishing a title in a second tool is easiest when the animation has a clear beginning and end. Allow a little extra time for trimming.",
    steps: "Choose the same canvas shape as your edit and build the title against a contrasting field. Export a preview before placing the title in the timeline.",
    review: "Inspect the first and last visible frames. A single mismatched frame can produce a distracting flash.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "camera-weight", topic: "Cinema", title: "Make a camera move feel deliberate", href: "/cinema",
    why: "A heavy camera rarely starts at full speed. A short pause before motion gives the viewer a sense of the scene’s scale.",
    steps: "Pick a subject with a foreground edge. Start wide, move closer on one axis and keep the subject near the same point in the frame.",
    review: "Watch the foreground edge. A sudden jump means the movement is too large for the length of the shot.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "silhouette", topic: "Edit", title: "Inspect a cutout on two backgrounds", href: "/layers",
    why: "A pale outline can hide against white and become obvious on a dark page. Test the edge before making a final composite.",
    steps: "Place the subject above a dark layer. Zoom into hair and narrow gaps, then switch the backing layer to a pale color.",
    review: "Only refine areas where the old background remains visible. Excessive erosion can remove the small details that sell the silhouette.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "preview-grid", topic: "Image", title: "Pick a model by testing one scene", href: "/image",
    why: "Give every model the same small challenge. A familiar object beside a reflective surface tests both shape and illumination.",
    steps: "Use a red pear on a steel tray beside a frosted window. Keep the prompt and aspect fixed and save the settings for each result.",
    review: "Look for consistent reflected color and the right number of objects. Keep a note about the fastest acceptable result.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "edit-or-layer", topic: "Edit", title: "When a layer is the safer edit", href: "/layers",
    why: "A new label, date or price often needs several revisions. Put that information in a layer so that changing it leaves the rest of the picture intact.",
    steps: "Import the original, put the caption on its own layer and check the top and bottom margins. Save the layered project before exporting.",
    review: "Reopen the saved project and change one word. The background should stay sharp and the label should remain editable.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "small-movements", topic: "Motion", title: "A toolkit for restrained movement", href: "/motion-control",
    why: "The eye follows the fastest movement. A single moving detail can direct attention more clearly than a sequence of large camera sweeps.",
    steps: "Use footage you own with a simple gesture and a clear silhouette. Match the framing of the reference to the role you want to animate.",
    review: "Check the beginning, midpoint and end. If the figure drifts, simplify the action or use a closer starting pose.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "long-form", topic: "Video", title: "Turn a long idea into short shots", href: "/storyboard",
    why: "Think in shots that each answer one question. It is easier to replace a single weak image than to rescue an overloaded sequence.",
    steps: "Draft an establishing view, a detail, an action and a reaction. Put each on a separate board and read the captions in order.",
    review: "Hide the first drawing and play the remainder. If the location is still clear, you may be able to start later.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "brand-frame", topic: "Marketing", title: "Keep a product consistent across cuts", href: "/marketing",
    why: "A product can change shape between takes when its proportions live only in a description. Anchor the composition with a photograph you own.",
    steps: "Use the same product reference throughout the campaign. Make one change at a time to the setting, audience or crop.",
    review: "Place the outputs side by side. Compare the outline, label and material. Replace invented lettering with the original artwork before distribution.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "paired-hooks", topic: "Marketing", title: "Test two openings with one offer", href: "/marketing",
    why: "A fair comparison keeps the offer, length and ending fixed. Change the first visual question the viewer sees.",
    steps: "Draft one opening around a problem and a second around the finished result. Pair each with the same closing line and product shot.",
    review: "Watch each version without sound for two seconds. Record which one communicates the product’s purpose sooner.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "drawn-poster", topic: "Image", title: "A poster test for image models", href: "/image",
    why: "Poster layouts expose how a model handles negative space. Leave the wording for a type layer so it stays editable.",
    steps: "Place a small orange kite below a diagonal cloud, with an open area at the top. Keep the same crop when trying a second model.",
    review: "Put a temporary headline over both images. Choose the one with a clean silhouette and enough space around the words.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "build-a-chain", topic: "Workflow", title: "Save a repeatable image workflow", href: "/canvas",
    why: "A reusable workflow separates choices from processing. The subject, style and output size should be easy to find when a project reopens.",
    steps: "Start with the local pixel art template. Change its description and run it once. Inspect each output before saving a second copy for a new subject.",
    review: "Reload the copy and verify the connections. A change to its subject should leave the original board untouched.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "which-build", topic: "Image", title: "Know which image model will run", href: "/gpt-image-2.5",
    why: "A model family can contain several releases. Check the specific name in the composer before comparing examples or estimating costs.",
    steps: "Open the guide and inspect the model selector. Pick a local engine for a private trial, or inspect a supported provider model if you have configured one.",
    review: "Look at the selected model after opening the draft. A release missing from the selector should never be assumed to be available.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "reference-line", topic: "Image", title: "One clear reference for a new edit", href: "/edit",
    why: "A single useful photograph explains perspective and lighting more precisely than a long list of adjectives. Begin with an uncluttered background.",
    steps: "Add an authorized photo and describe one change, such as replacing a blue tablecloth with cream linen. Mention the feature you want to keep.",
    review: "Compare the original against the edit at the same size. Watch the contact shadows near small objects.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "shot-length", topic: "Video", title: "Choose the length before the move", href: "/video",
    why: "Short clips work well for a single action. Fit the gesture to the available seconds before adding a camera instruction.",
    steps: "Start with a sail filling with wind. Try a fixed wide camera and one movement. For a longer shot add a gentle pan after the sail opens.",
    review: "Watch the end at half speed in your editor. Cut before the action reverses or the horizon shifts unexpectedly.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "media-choice", topic: "Workflow", title: "Start with a picture or a clip", href: "/canvas",
    why: "A strong starting image solves composition first. Starting with motion is useful when timing matters more than the exact silhouette.",
    steps: "Make a board with a source, a still and a motion stage. Run the still first, then decide whether its composition serves the intended movement.",
    review: "Keep the last acceptable still as a separate asset. That gives you a stable restart point if a later stage fails.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "cinema-blocking", topic: "Cinema", title: "Block a scene, plan the coverage and assemble the first cut", href: "/cinema",
    why: "A wide view can explain the room, but a close shot tells you what to look at. Draw the layout before you decide which angle comes first.",
    steps: "Place a table between two characters. Keep the camera on one side of the table for both singles and make a wide view to connect them.",
    review: "Play the shots without dialogue. If both characters appear to look in the same direction, move one camera back across its eyeline.",
    desktop: 224, mobile: 160,
  },
  {
    slug: "local-quality", topic: "Image", title: "Choose a local model for an illustration", href: "/connect",
    why: "The best starting point depends on the memory available while the studio is running. A compact model leaves room for the image and intermediate steps.",
    steps: "Open setup on your own computer. Check the model size and available space, then review the recommendation before starting a download.",
    review: "First make one square picture with a single subject. Increase the batch only after measuring the time and inspecting the output.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "copy-space", topic: "Image", title: "Reserve a quiet corner for the headline", href: "/image",
    why: "Text needs an area where the background changes slowly. Composition instructions work better when the subject has a clear place of its own.",
    steps: "Put a small yellow chair at the lower right of a pale green room. Ask for a smooth wall and soft afternoon shadows.",
    review: "Preview a dark and a light caption over the open corner. Save a version without lettering for future changes.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "timeline-bridge", topic: "Motion", title: "Take a motion study into the timeline", href: "/editor",
    why: "A short animation is easier to revise when the source and the finished clip remain separate. Save the original project alongside its export.",
    steps: "Import the rendered clip and trim the quiet frames at the beginning. Leave a little room at the end to dissolve into the next shot.",
    review: "Watch the transition from the preceding shot. Align changes of direction to the cut and keep a separate copy before adjusting timing.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "shot-comparison", topic: "Video", title: "Compare two cuts without guesswork", href: "/editor",
    why: "If the timing and the footage change together it is hard to tell which change helped. Make a copy of the sequence first.",
    steps: "Shorten the pause just before a reaction in one copy. Keep the soundtrack in place and review the same section in both versions.",
    review: "Watch once without looking at the timeline. Pick the version where the action is clearest and the reaction still has time to land.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "desk-product", topic: "Marketing", title: "Make a tabletop product photograph", href: "/marketing",
    why: "One window and a white card can give a small product an even base photograph. Clean edges make later changes easier to judge.",
    steps: "Photograph the object in indirect light and leave space on all four sides. Import the picture and plan one setting with matching light direction.",
    review: "Compare the finished object to the source. Check that the cap, seams, label and reflections have kept their proportions.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "cosmetic-shot", topic: "Marketing", title: "Plan a close shot of a glass bottle", href: "/marketing",
    why: "A strip of reflected light describes a glass edge. Keep that highlight consistent when cutting from a wide view to a close detail.",
    steps: "Place the bottle against a dark matte surface. Plan a slow change of angle that reveals the edge and then the label.",
    review: "Watch for a changing fill level or cap shape between frames. Keep the original product photo available for the end card.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "loop-board", topic: "Motion", title: "Draw a loop with a clean join", href: "/storyboard",
    why: "A loop works when the viewer expects the last pose to lead into the first. Design that join before filling in the middle.",
    steps: "Draw a paper pinwheel at the start, halfway around and just before it returns. Keep its axle in the same spot on every board.",
    review: "Play the sequence twice. If the motion hesitates on the join, remove a repeated endpoint or shorten its hold.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "costume-lock", topic: "Cast", title: "Track a costume across several scenes", href: "/influencer",
    why: "A few stable details can hold a character together. Choose a silhouette, one material and one accessory that will be visible in different settings.",
    steps: "Define a fictional cast member with a cropped jacket and a brass clasp. Save the look and vary the location before changing the pose.",
    review: "Compare the placement of the clasp across scenes. A mirrored detail can be more distracting than a minor color shift.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "video-engines", topic: "Video", title: "Test a video model", href: "/kling",
    why: "Use an action with an obvious start and finish. A rolling ball crossing the edge of a shadow is simple enough to compare between engines.",
    steps: "Open a model guide and prepare the same short description twice. Review the name of the selected engine and the length each time.",
    review: "Count unwanted reversals and changes in shape. Save the preferred settings alongside the clip.",
    desktop: 56, mobile: 64,
  },
  {
    slug: "campaign-sequence", topic: "Marketing", title: "From an offer to a three-shot campaign", href: "/marketing",
    why: "A useful ad shows the problem, the action and the result. Give each shot one job and save the offer for the final frame.",
    steps: "Choose a single product picture. Draft one view in context, one close demonstration and one still ending with room for a caption.",
    review: "Read the offer against the ending. If the action needs more explanation, simplify the demonstration before adding words.",
    desktop: 168, mobile: 96,
  },
  {
    slug: "photo-texture", topic: "Image", title: "Make texture believable", href: "/image",
    why: "Real materials vary across a surface. Mention the size of a weave or the grain of wood and choose light that reveals it.",
    steps: "Describe a linen napkin beside an oak plate in side light. Ask for a close view with a soft background and a sharp edge on the plate.",
    review: "Zoom in on the boundary between the materials. If their textures merge, reduce the number of objects and try a simpler composition.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "motion-cues", topic: "Video", title: "Make motion readable", href: "/video",
    why: "A viewer reads speed from nearby objects. Give your moving subject something stationary to pass so the distance is easy to judge.",
    steps: "Frame a cyclist beside a row of fence posts. Keep the camera still and use one direction of travel throughout the clip.",
    review: "Watch the spacing between the wheels and the ground. Sudden changes often reveal the first frame worth trimming.",
    desktop: 112, mobile: 64,
  },
  {
    slug: "still-sequence", topic: "Workflow", title: "Take a still image into a moving sequence", href: "/canvas",
    why: "Choose a still with space in the direction of travel. A motion stage can use that extra room to keep the subject on screen.",
    steps: "Save the chosen still, add it as the source for your motion stage and connect an output. Keep a sound stage separate until the timing works.",
    review: "Run the stages in order and inspect the result at each point. If the crop fails, revise the source before rebuilding the sound.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "prompt-order", topic: "Image", title: "Write a short brief with one clear priority", href: "/nano-banana",
    why: "The first sentence should explain what the viewer is meant to notice. Add supporting details only when they help the composition.",
    steps: "Begin with a blackbird on a red gate. Add a low viewpoint, then try one lighting direction. Keep each change in a separate draft.",
    review: "View all three takes as thumbnails. Keep the shortest description that communicates the scene clearly.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "family-print", topic: "Edit", title: "Repair a scan in small passes", href: "/inpaint",
    why: "Keep an untouched scan. Start with a small area of paper damage far from a face or inscription, where you can judge the repair confidently.",
    steps: "Mask one scratch and describe the surrounding texture. Save the result separately before moving on to another area.",
    review: "Compare features and handwriting against the original. Retain a record of restored areas so another reader knows what changed.",
    desktop: 112, mobile: 96,
  },
  {
    slug: "art-direction", topic: "Image", title: "Make a palette survive a change of subject", href: "/moodboards",
    why: "A useful board repeats the same color relationship across different subjects. Choose a dominant color, a secondary tone and a small accent.",
    steps: "Assemble authorized images with similar light. Put the most representative picture first and save the reference board before starting Image.",
    review: "Try a completely different subject. Compare the balance of colors in the two subjects.",
    desktop: 168, mobile: 128,
  },
  {
    slug: "reduce-reruns", topic: "Workflow", title: "Control the cost of repeated video takes", href: "/canvas",
    why: "A failed final step should not force you to recreate the source. Keep reusable stages separate and check the price before each provider request.",
    steps: "Save a stable first frame. Try the shortest useful clip with a batch of one and review the selected engine. Keep notes on the one detail to change next.",
    review: "Retry only the affected stage when possible. If a provider is involved, check its job history before resubmitting a request after a timeout.",
    desktop: 168, mobile: 128,
  },
];

const noteMap = new Map(notes.map(n=>[n.slug,n]));
export const noteBySlug = (slug:string) => noteMap.get(slug);
export const contents = notes.map(({slug,title,topic,why})=>({slug,title,topic,why}));
export const topics = [...new Set(contents.map(n=>n.topic))];
export function filterNotes(items:typeof contents, topic:string, words:string) {
  const phrases = words.toLowerCase().trim().split(/\s+/);
  return items.filter(n=>(!topic || topic===n.topic) && phrases.every(p=>(n.topic+" "+n.title+" "+n.why).toLowerCase().includes(p)));
}
