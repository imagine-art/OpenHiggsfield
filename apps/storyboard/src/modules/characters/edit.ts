import { newId, type Character, type Project } from "../../core/model.ts";

export function addCharacter(project: Project): Project {
  const character: Character = { id: newId("char"), name: "New character", description: "", wardrobe: "" };
  return { ...project, characters: [...project.characters, character] };
}

export function editCharacter(project: Project, id: string, patch: Partial<Character>): Project {
  return { ...project, characters: project.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)) };
}

export function removeCharacter(project: Project, id: string): Project {
  return {
    ...project,
    characters: project.characters.filter((c) => c.id !== id),
    shots: project.shots.map((s) => ({ ...s, characterIds: s.characterIds.filter((other) => other !== id) })),
  };
}

export function setAppears(project: Project, characterId: string, shotIds: string[], appears: boolean): Project {
  return {
    ...project,
    shots: project.shots.map((s) => {
      if (!shotIds.includes(s.id)) return s;
      const others = s.characterIds.filter((id) => id !== characterId);
      return { ...s, characterIds: appears ? [...others, characterId] : others };
    }),
  };
}
