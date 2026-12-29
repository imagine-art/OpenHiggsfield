import { creatorId, type Project } from "./community";

export const SECTIONS = {
  home: "Home", projects: "Projects", contests: "Challenges", creators: "Creators",
  originals: "Originals", generations: "Gallery", blogs: "Guides",
};
export type Section = keyof typeof SECTIONS;
export type Route = { section: Section; id: string };
export const sectionPath = (section: Section) => section === "home" ? "/community" : "/community/" + section;

export function communityRoute(path: string[] = []): Route | null {
  if (!path.length) return { section: "home", id: "" };
  const [section, id = ""] = path;
  if (path.length > 2 || !Object.hasOwn(SECTIONS, section) || section === "home") return null;
  if (id && !["projects", "creators", "contests", "blogs"].includes(section)) return null;
  try {
    return { section: section as Section, id: decodeURIComponent(id) };
  } catch {
    return null;
  }
}

// These are our own drawings and animation studies. Each byline names a collection, never a fictional account.
export const studies: Project[] = [
  {
    id: "night-watch", art: "harbour", title: "Night Watch", creator: "Coast studies", genre: "Animation", createdAt: 0, kind: "video",
    description: "One beam of light follows the boats home as a winter tide comes in.",
    permission: "prompt", prompt: "Slow pan across a northern fishing inlet. A red lighthouse sends a single amber beam across ink blue water. Layered paper landscapes in deep teal and rose.",
  },
  {
    id: "silver-orbit", art: "orbit", title: "Silver Orbit", creator: "Orbital studies", genre: "Abstract", createdAt: 0, kind: "video",
    description: "A paper planet slips through an eclipse. Its rings keep time.",
    permission: "prompt", prompt: "A striped lavender planet hangs over a charcoal horizon. A small pale moon follows a tilted elliptical orbit past the planet and out of frame. Locked camera, grainy planetarium poster.",
  },
  {
    id: "crosswind", art: "flight", title: "Crosswind", creator: "Wind studies", genre: "Landscape", createdAt: 0, kind: "image",
    description: "Three swifts take the long way back, high over the blue ridge.",
    permission: "prompt", prompt: "Three sweeping dark swifts high above a mountain pass, misty ridgelines, pale sun at noon. A panoramic linocut in indigo, ochre and mineral blue.",
  },
  {
    id: "deep-signal", art: "radio", title: "Deep Signal", creator: "Signal studies", genre: "Design", createdAt: 0, kind: "video",
    description: "A rotating field of copper circles turns a single signal into a wave.",
    permission: "view",
  },
  {
    id: "sand-clock", art: "dunes", title: "Sand Clock", creator: "Desert studies", genre: "Illustration", createdAt: 0, kind: "image",
    description: "A trail passes between the dunes at the very edge of day.",
    permission: "prompt", prompt: "Woodcut illustration of a thin winding trail between rust-red dunes under a huge apricot sun. Plum shadows, high viewpoint, empty horizon.",
  },
  {
    id: "second-sun", art: "dawn", title: "Second Sun", creator: "Light studies", genre: "Landscape", createdAt: 0, kind: "image",
    description: "A study in reflections, drawn from a shore before sunrise.",
    permission: "prompt", prompt: "A still lake reflects the lemon sun in the early morning. Layered evergreen headlands in muted jade. A few broad brushstrokes catch the light on the water.",
  },
];

export const guides = [
  {
    id: "from-still-to-film", title: "From a still to a title film", work: "night-watch", href: "/canvas", action: "Open Canvas",
    intro: "Build a short sequence with a local image, a title and a camera move.",
    steps: ["Start with the pixel film template in Canvas. Describe one object against a simple background.", "Review the local model size or select your existing files. Set the title and choose a movement.", "Run the sequence and watch the steps finish in order. If the title needs a change, reuse the image and retry the film step.", "Open the film and save the exported clip. You can share it in your studio if you own the rights."],
  },
  {
    id: "share-with-care", title: "Credit and share your own work", work: "sand-clock", href: "/library", action: "Review Library",
    intro: "Choose exactly which piece and words other studio members may use.",
    steps: ["Open Library and check the finished piece, including any voices or text in the frame.", "As studio owner, open Community and choose Add work. Select one file and credit its creator.", "Leave remix off for viewing only. To offer a starting prompt, write only the words you want others to reuse.", "To stop sharing, open the project and remove its listing. This keeps the original file in Library. Copies already saved by others stay with them."],
  },
  {
    id: "shape-and-tone", title: "Plan a limited palette", work: "crosswind", href: "/image", action: "Open Image",
    intro: "How to keep a wide landscape readable at the size of a thumbnail.",
    steps: ["Start with three shapes. Place a dark silhouette in front of a middle-tone ridge and a much lighter sky.", "Describe two colours and a single accent. Use the same colours in a second composition.", "Compare both images at a small size. If the subject disappears, change either its value or its silhouette before adding more detail."],
  },
];

export const challenges = [
  {
    id: "one-light", title: "One moving light", work: "night-watch", href: "/canvas", action: "Start in Canvas",
    intro: "Tell a short story using light as the only moving subject.",
    steps: ["Choose a recognizable silhouette.", "Use one moving highlight to reveal a second detail.", "Export a silent clip. Watch it once without reading the title and ask what changed."],
  },
  {
    id: "two-tones", title: "Two colours, one accent", work: "second-sun", href: "/image", action: "Start in Image",
    intro: "Make a landscape that reads across the room.",
    steps: ["Choose a dark and a light hue.", "Build a landscape from three overlapping shapes.", "Add a single contrasting point and compare the two versions as small thumbnails."],
  },
];

export function selectProjects(projects: Project[], term: string, category: string, order: string) {
  const words = term.trim().toLowerCase();
  const result = projects.filter((p) => {
    const matches = !category || p.genre === category || p.kind === category ||
      (category === "remix" && p.permission === "prompt") || (category === "members" && !p.art);
    return matches && [p.title, p.description, p.creator, p.genre].some((s) => s.toLowerCase().includes(words));
  });
  if (order === "name") result.sort((a, b) => a.title.localeCompare(b.title));
  if (order === "recent") result.sort((a, b) => b.createdAt - a.createdAt);
  return result;
}

export function creatorGroups(items: Project[]) {
  const groups = new Map<string, Project[]>();
  for (const p of items) {
    const key = creatorId(p);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }
  return Array.from(groups.values());
}
