import type { Art, Project } from "@/lib/community";

export type Collection = {
  id: string; name: string; work: string; art: Art; tint: number; intro: string; prompt: string;
  tool: string; action: string;
};

// Studio collections are descriptions of the work. They are not user accounts.
export const collections: Collection[] = [
  {
    id: "breakwater", name: "Breakwater", art: "harbour", tint: 2, work: "The returning tide",
    intro: "A study of how little light a dark landscape needs to feel alive.",
    prompt: "A beam from a painted beacon passes the bow of a fishing boat. Slow motion through fog, moody amber light and a rocky shore cut from folded paper.",
    tool: "/cinema", action: "Plan a shot",
  },
  {
    id: "paper-wing", name: "Paper Wing", art: "flight", tint: -18, work: "Lift at noon",
    intro: "Three small wing shapes show the height of the mountains behind them.",
    prompt: "Small angular birds above a turquoise lake in the highlands. Stack four distant ridges in cut paper, from a deep green foreground to a pale blue horizon.",
    tool: "/layers", action: "Draw layers",
  },
  {
    id: "red-earth", name: "Red Earth", art: "dunes", tint: -24, work: "The ridge path",
    intro: "A path turns into negative space between two warm hills.",
    prompt: "View from a dune at first light. A narrow unmarked path crosses waves of red earth. A linen texture and the restrained colors of a screen print.",
    tool: "/storyboard", action: "Sketch a sequence",
  },
  {
    id: "sunroom", name: "Sunroom", art: "dawn", tint: 27, work: "After the storm",
    intro: "Soft reflections connect the two halves of a square landscape.",
    prompt: "Low wooded headlands reflected in a pool of mint green water at sunrise, a paper white disc of sun on the right, small horizontal marks of a fine brush.",
    tool: "/image", action: "Compose an image",
  },
  {
    id: "field-lines", name: "Field Lines", art: "radio", tint: 31, work: "Return signal",
    intro: "Copper rings weave together through a single slow rotation.",
    prompt: "A copper wire sculpture, rings orbiting a bright center, turns against midnight purple. Fixed overhead camera, one unbroken loop with no cuts.",
    tool: "/editor", action: "Edit a loop",
  },
  {
    id: "parallax", name: "Parallax", art: "orbit", tint: -26, work: "Transit in violet",
    intro: "Objects passing in front of a sphere and behind it reveal its size.",
    prompt: "A white stone crosses the face of a large violet sphere. It vanishes behind the sphere and returns along a sloped orbit. Gentle star field in the distance.",
    tool: "/video", action: "Direct a clip",
  },
  {
    id: "wayfinder", name: "Wayfinder", art: "harbour", tint: -33, work: "Last crossing",
    intro: "A moving beam on an island is a clock for the last ferry.",
    prompt: "An island in dark green water. A strip of yellow light turns above a tiny ferry as the roofs on shore fade into mist. Wide camera with the horizon level.",
    tool: "/editing-room", action: "Edit the shot",
  },
  {
    id: "cirrus", name: "Cirrus", art: "flight", tint: 76, work: "Two pale banks",
    intro: "Flat banks of cloud put a sense of distance into a simple print.",
    prompt: "A long violet cloud over a series of blue ridges. A flock of paper birds passes under a pale disc of sun. Cool screen print, frayed edges.",
    tool: "/image", action: "Try a landscape",
  },
  {
    id: "saffron", name: "Saffron", art: "dunes", tint: 24, work: "A ribbon of gold",
    intro: "A narrow line of ochre joins the lowest point in each dune.",
    prompt: "A winding golden line crossing terracotta dunes in an almost empty desert at sunset. Wide crop and large repeating silhouettes in warm paper collage.",
    tool: "/layers", action: "Layer a collage",
  },
  {
    id: "stillwater", name: "Stillwater", art: "dawn", tint: -54, work: "The early hour",
    intro: "Parallel strokes in the lake keep a bright sky from dominating the frame.",
    prompt: "One small island before sunrise in an alpine lake. Soft peach sunlight in angular reflections, deep plum headlands, restrained gouache shapes.",
    tool: "/canvas", action: "Plan a workflow",
  },
  {
    id: "resonance", name: "Resonance", art: "radio", tint: 145, work: "Blue interval",
    intro: "Thin arcs of light drift through a measured pulse.",
    prompt: "A quiet mechanical sculpture, steel blue wires moving slowly in an ordered wave. Light follows each wire in turn. Fixed lens with a black backdrop.",
    tool: "/audio/sfx", action: "Design a sound",
  },
  {
    id: "umbra", name: "Umbra", art: "orbit", tint: 57, work: "A ring of ice",
    intro: "The gap between a stone and its shadow gives a flat disc depth.",
    prompt: "A small white moon passes in front of a cold mineral planet at the edge of a ring of ice. Cinematic violet shadows, still camera and a field of pinprick stars.",
    tool: "/cinema", action: "Plan the orbit",
  },
  {
    id: "low-tide", name: "Low Tide", art: "harbour", tint: 39, work: "The signal hut",
    intro: "A small warm window anchors a scene built around an empty shore.",
    prompt: "On a quiet shore at low tide a lamp sends a beam across a tiny signal hut, bright against a coastline at night. Layers of hand tinted green paper.",
    tool: "/genkai", action: "Color a clip",
  },
  {
    id: "northwind", name: "Northwind", art: "flight", tint: -103, work: "The first flock",
    intro: "Dark wings echo the sloping banks on a lake at winter dusk.",
    prompt: "A flock of tiny sharp paper birds between snowy mountains above a coral lake. Fading light at dusk. Three distinct bands of folded paper.",
    tool: "/storyboard", action: "Plan another view",
  },
  {
    id: "solstice", name: "Solstice", art: "dunes", tint: -78, work: "The long shadow",
    intro: "Long plum shadows help describe the shape of a quiet valley.",
    prompt: "Evening shadows sliding between violet dunes in a silent valley, one winding sandy track, deep cool foreground and a muted lavender sun.",
    tool: "/layers", action: "Draw a valley",
  },
];

export function workFor(c: Collection): Project {
  const motion = c.art === "harbour" || c.art === "orbit" || c.art === "radio";
  return {
    id: "study-" + c.id, title: c.work, description: c.intro, creator: c.name, art: c.art, prompt: c.prompt,
    createdAt: 0, permission: "prompt", genre: motion ? "Animation" : "Illustration", kind: motion ? "video" : "image",
  };
}
export const creatorPath = (c: Collection) => "/creators/" + c.id;
export const workPath = (c: Collection) => creatorPath(c) + "/projects/" + workFor(c).id;

export type Lesson = {
  id: string; collection: string; lines: string[]; summary: string; headings: [string, string, string];
  steps: [string, string, string]; route: string; action: string;
};
export const lessons: Lesson[] = [
  {
    id: "light", collection: "breakwater", lines: ["Making a beacon", "read against a", "bright evening sky"],
    summary: "A brighter bulb can make a lighthouse disappear. Start with the sky.", headings: ["Block in the coastline", "Give the lamp a halo", "Test the silhouette"],
    steps: [
      "Make a wide canvas. Draw a headland with one level edge for the tower. Leave the top half empty for now. Try a few tower heights before choosing the sky color.",
      "On a new layer add a dark blue band behind the lamp. A single cream circle against the band can look brighter than a large white area against a pale sky.",
      "Shrink the view until the tower fits under your thumb. Hide the halo, then show it again. If the windows disappear, enlarge the contrast around them before adding more detail.",
    ], route: "/layers", action: "Draw a beacon",
  },
  {
    id: "timing", collection: "breakwater", lines: ["Choosing the", "right moment to", "cut a shot as", "a beam turns"],
    summary: "Plan a cut around the movement of light, even when both cameras are still.", headings: ["Name the event", "Match the direction", "Watch the seam"],
    steps: [
      "Choose a moment the audience can recognize in both views. Here the beam touches the water. Place your cut near that touch and leave a half second of extra footage on each side.",
      "Play each shot separately. If the beam travels left on both, a clean cut can make two different views feel like one move. A reversal can feel like a second lamp.",
      "Watch the sequence muted. Nudge the outgoing clip by a frame at a time until the second shot continues the rhythm. Bring the sound back and compare.",
    ], route: "/editor", action: "Try a cut",
  },
  {
    id: "pan", collection: "breakwater", lines: ["Keep a slow pan", "steady across a", "distant shoreline"],
    summary: "A fixed point on the horizon makes a change in speed easy to catch.", headings: ["Pick an anchor", "Set the endpoints", "Try a shorter move"],
    steps: [
      "Find a point that stays in frame from the first view to the last. A tower or a bright rock will do. Sketch its position near each edge.",
      "Keep the waterline level in both views. Hold the lens and lighting constant while setting the camera path so a brightness change cannot disguise a jump.",
      "Play the path preview. If the landmark travels too far before you can see it, bring the endpoints closer. Save this variation as its own shot.",
    ], route: "/cinema", action: "Block the camera",
  },
  {
    id: "scale", collection: "paper-wing", lines: ["Using a flock", "of tiny birds", "to give a ridge", "a sense of scale"],
    summary: "The same mountain can look close or distant when a familiar shape changes size.", headings: ["Start with two planes", "Place one wing", "Add a rhythm"],
    steps: [
      "Use two similar silhouettes along the horizon. Color the farther one a little closer to the sky. Make a copy of the drawing before you add the birds.",
      "Place one dark wing in front of the lighter ridge. Reduce the bird until the hill looks far enough away. Keep its shape simple enough to survive a small preview.",
      "Add two smaller marks with unequal gaps. Compare the new picture with the empty version. Check how quickly your eye travels from the nearest bird to the ridge.",
    ], route: "/layers", action: "Draw the flock",
  },
  {
    id: "depth", collection: "paper-wing", lines: ["Draw a wide lake", "with just three", "bands of color"],
    summary: "A distant shore, a strip of sky and a dark foreground can suggest miles of space.", headings: ["Set the horizon", "Separate the banks", "Remove a color"],
    steps: [
      "Draw a horizontal line one third of the way down the image. A low island just below it will establish the distance to the far shore.",
      "Darken the closest bank. Let its edge slope toward the island to guide the eye. Keep most of the water the same hue as the sky.",
      "Check the result in a small window. If two bands merge, separate their brightness. Delete a decorative stripe before reaching for an extra shade.",
    ], route: "/image", action: "Sketch a lake",
  },
  {
    id: "boards", collection: "paper-wing", lines: ["Plan a flight", "across a valley", "in three clear", "storyboard panels"],
    summary: "Give a moving subject a readable direction before you commit to animation.", headings: ["Show the route", "Approach the ridge", "Land the last frame"],
    steps: [
      "Open the sequence with the whole valley. Place one flock near the left bank and leave clear sky along its path.",
      "Move closer. Keep the flock traveling right and let the ridge grow large behind it. A second panel with the same horizon height makes the direction clear.",
      "Finish on a wider panel with a smaller flock. Save the board and scan the thumbnails from left to right. Check that every bird still faces the same way.",
    ], route: "/storyboard", action: "Start a board",
  },
  {
    id: "path", collection: "red-earth", lines: ["Build a path", "that carries", "the eye across", "three dunes", "and back to", "the horizon"],
    summary: "A painted path can describe height and distance without a single landmark.", headings: ["Choose a lookout", "Break the ribbon", "Reopen the view"],
    steps: [
      "Place the horizon high and draw three ridges below it. The lowest ridge should be the widest. Reserve a notch for the path to pass through.",
      "Paint a tapering shape from the lower edge toward the horizon. Mask it behind the middle dune, then reveal a thinner piece beyond the notch.",
      "Save a layered copy. Open it again and toggle the path layer to check that the ridges still overlap correctly. Export a flat copy once the gaps read clearly.",
    ], route: "/layers", action: "Create the layers",
  },
  {
    id: "warmth", collection: "red-earth", lines: ["How to keep", "a warm palette", "clear when the", "sun goes down"],
    summary: "Control the distance between warm shades before darkening the whole image.", headings: ["Sample a midtone", "Reserve one dark", "Compare crops"],
    steps: [
      "Start in the middle of the palette with the color of the largest dune. Use a paler version behind it and a deeper shade in front.",
      "Keep the darkest plum near the lower edge. If the middle and foreground dunes merge, lighten only the middle shape and leave the sky alone.",
      "Compare the image as a square and a vertical crop. Check that the lightest path still connects to the horizon in both versions.",
    ], route: "/image", action: "Explore the colors",
  },
  {
    id: "ink", collection: "red-earth", lines: ["Turn a short", "pan across", "the desert into", "a moving ink", "illustration"],
    summary: "Use a still picture to keep colors consistent through a moving shot.", headings: ["Choose a quiet clip", "Set a reference", "Check the edges"],
    steps: [
      "Choose a short clip with a clear horizon and steady motion. Trim off any sudden exposure changes before you test the effect.",
      "Use a picture you made as a palette reference. Preview a frame halfway through the pan. Start with a fine outline to keep the horizon clean.",
      "Export a short test. Watch the edges of the dunes for flicker. If the lines jump, try a simpler reference with broader areas of color.",
    ], route: "/genkai", action: "Try Cel Video",
  },
];

export function creatorPage(parts: string[] = []) {
  if (!parts.length) return { type: "index" as const, title: "Studio collections" };
  const collection = collections.find((item) => item.id === parts[0]);
  if (!collection) return null;
  if (parts.length === 1) return { type: "profile" as const, collection, title: collection.name };
  if (parts.length !== 3) return null;
  if (parts[1] === "guides") {
    const lesson = lessons.find((item) => item.collection === collection.id && item.id === parts[2]);
    return lesson ? { type: "guide" as const, lesson, collection, title: lesson.lines.join(" ") } : null;
  }
  if (parts[1] === "projects" && parts[2] === workFor(collection).id) {
    return { type: "project" as const, collection, title: collection.work };
  }
  return null;
}

export type CreatorPage = NonNullable<ReturnType<typeof creatorPage>>;
export const guidePath = (lesson: Lesson) => "/creators/" + lesson.collection + "/guides/" + lesson.id;
export function related(c: Collection) {
  const own = lessons.filter((item) => item.collection === c.id);
  if (own.length) return own;
  const index = collections.findIndex((item) => item.id === c.id);
  const start = Math.max(0, (index % 3) * 3);
  return lessons.slice(start, start + 3);
}
