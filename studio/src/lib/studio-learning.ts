export const rightsPath = "/creator-hub/help-center/account/who-owns-my-generations-and-can-i-use-them-commercially";
export const helpPath = "/creator-hub/help-center";
export const promptPath = "/nano-banana-pro-prompt-guide";
export const courses = [
  {
    id: "east-reach", title: "Give a wide landscape a strong sense of scale", summary: "Build a large scene around two familiar objects. Place the horizon deliberately and separate the layers with light.", image: "image",
    steps: [
      ["Anchor the foreground", "Put a small, recognizable object close to the lens. Leave enough space above it for a second, much larger shape. Try the same frame without this object and compare the apparent size of the background.", "A red canoe rests on a gravel shore, wide shot from just above the pebbles."],
      ["Add a distant landmark", "Put the next shape on the opposite side of the frame. A shared shoreline makes the distance easy to follow. Keep a clean gap around the canoe so its outline stays readable.", "Across a calm lake a steep limestone arch rises on the right. Its shadow stretches towards the canoe."],
      ["Separate with colour", "Use warmer light on the nearby surface. Cool haze reduces contrast at a distance. Check the result at thumbnail size in the Library before changing the crop.", "Warm late sunlight on red paint, pale blue mist at the far shore, clean shadows."],
    ],
  },
  {
    id: "riptide", title: "Keep your subject clear while the water moves", summary: "Plan a moving shot from a still composition. Use the direction of spray to show how fast a boat is travelling.", image: "video",
    steps: [
      ["Choose a direction", "Start with an uncluttered side view. Leave extra room where the boat will move. Keep a strip of distant land in the frame so that camera movement has a fixed reference.", "A small teal sailboat moves from left to right across the bay. A low headland sits on the horizon."],
      ["Set one camera move", "Choose a single sideways track. An orbit changes both the angle and the horizon, which makes it harder to judge the motion. Keep the sail near the upper third of the frame.", "The camera tracks beside the boat at a steady pace and keeps its full sail visible."],
      ["Describe the wake", "Describe what trails the moving subject. Review the first and last frame side by side, watching for an unexpected change of heading. Adjust speed before adding a second motion.", "White spray falls behind the stern. Short silver ripples travel away from the hull."],
    ],
  },
  {
    id: "tokyo-night", title: "Plan a night portrait with colour and reflections", summary: "Sketch the light sources before changing the subject. Give every reflection a reason to appear.", image: "cinema",
    steps: [
      ["Place the key light", "Choose one lamp close enough to explain the brightness on the face. Describe its position and colour first. Check the edge of the nose and the shadow below the chin.", "A night portrait of an adult violinist waiting by a quiet tram stop. A warm paper lantern lights the left cheek."],
      ["Shape the silhouette", "Place a cooler source far behind the subject. A narrow rim on the shoulder separates the dark coat from the street while keeping the lantern dominant.", "A blue window behind the musician draws a thin edge along the dark wool coat."],
      ["Tie in the ground", "Imagine which part of the pavement can reflect the brightest object. Use one reflection that aligns with the lamp. Reduce distracting points of light in the background.", "A single amber reflection falls on the wet stone below the lantern. Soft shadows and an uncluttered background."],
    ],
  },
] as const;
export type Lesson = typeof courses[number];

export function lessonPrompt(course: Lesson, through: number) {
  const limit = Math.max(1, Math.min(course.steps.length, Math.trunc(through) || 1));
  const prompt = course.steps.slice(0, limit).map(step => step[2]).join(" ");
  return { prompt, href: (course.image === "video" ? "/video?" : "/image?") + new URLSearchParams({ prompt }) };
}

export const helpEntries = [
  ["Set up a model", "Check memory, local GPU access or Google Colab.", "/gpu"],
  ["Plan a shoot", "Start an agent project and review its steps.", "/supercomputer"],
  ["Build a workflow", "Connect image, edit, sound and video stages on a canvas.", "/canvas"],
  ["Write a visual prompt", "Choose a subject, camera position and light.", promptPath],
  ["Save your work", "Find, inspect and download results from your Library.", "/library"],
  ["Check rights", "Review ownership, model terms and commercial use.", rightsPath],
  ["Make a game", "Create and export an interactive playable.", "/games-intro"],
  ["Connect a client", "Check installed MCP tools and permissions.", "/mcp"],
  ["Account settings", "Review access, sessions and security.", "/settings#security"],
  ...courses.map(course => [course.title, course.summary, "/guides/" + course.id]),
];

export function findLesson(query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return helpEntries.filter(([title, summary]) => terms.every(term => (title + " " + summary).toLowerCase().includes(term)));
}
