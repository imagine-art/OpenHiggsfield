import type { Project, Shot } from "../../core/model.ts";

export interface Issue {
  shotId?: string;
  message: string;
}

const COLOURS = "black|white|grey|gray|red|orange|yellow|green|blue|purple|pink|brown|beige";
const CLOTHES = "jacket|coat|shirt|dress|sweater|hoodie|parka|suit|jeans|trousers|pants|skirt|boots|shoes|hat|cap|scarf|gloves|helmet|uniform|vest";
const clothing = () => new RegExp(`\\b(${COLOURS})\\b(?:\\s+[\\w-]+){0,2}?\\s+(${CLOTHES})\\b`, "gi");
const pieces = (text: string) => Array.from(text.matchAll(clothing()), (m) => ({ colour: m[1]!.toLowerCase().replace("gray", "grey"), item: m[2]!.toLowerCase() }));

/** Colour of a garment in the action that differs from every matching wardrobe entry in the shot. */
function wardrobeClashes(project: Project, shot: Shot): string[] {
  const worn = project.characters.filter((c) => shot.characterIds.includes(c.id)).flatMap((c) => pieces(c.wardrobe));
  return pieces(shot.action).flatMap(({ colour, item }) => {
    const same = worn.filter((w) => w.item === item);
    return same.length && !same.some((w) => w.colour === colour) ? [`The action says ${colour} ${item}, but the wardrobe says ${same[0]!.colour} ${item}.`] : [];
  });
}

export function checkContinuity(project: Project): Issue[] {
  const issues: Issue[] = [];
  for (const character of project.characters) {
    const shots = project.shots.filter((s) => s.characterIds.includes(character.id));
    const name = character.name || "Unnamed character";
    if (!shots.length) issues.push({ message: `${name} is not cast in any shot.` });
    else {
      if (!character.wardrobe.trim()) issues.push({ shotId: shots[0]!.id, message: `${name} has no wardrobe, so it can change between shots.` });
      if (!character.imageId) issues.push({ shotId: shots[0]!.id, message: `${name} has no reference image.` });
    }
  }
  project.shots.forEach((shot, i) => {
    const flag = (message: string) => issues.push({ shotId: shot.id, message: `Shot ${i + 1}: ${message}` });
    if (!shot.action.trim()) flag("no action is written.");
    if (!shot.imageId) flag("no reference image.");
    if (shot.durationSec <= 2 && shot.speed >= 1.5 && shot.move !== "static") flag(`a fast ${shot.move} in ${shot.durationSec} s may be hard to read.`);
    const previous = project.shots[i - 1];
    if (previous && previous.framing === shot.framing && previous.move === shot.move) flag(`same framing and move as shot ${i}, so the cut may look like a jump.`);
    wardrobeClashes(project, shot).forEach(flag);
  });
  return issues;
}
