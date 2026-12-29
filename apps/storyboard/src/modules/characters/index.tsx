import { putAsset, useAssetUrl } from "../../core/assets.ts";
import type { Character, Shot } from "../../core/model.ts";
import { updateProject, useProject } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { addCharacter, editCharacter, removeCharacter, setAppears } from "./edit.ts";

function Sheet({ character, shots }: { character: Character; shots: Shot[] }) {
  const url = useAssetUrl(character.imageId);
  const edit = (patch: Partial<Character>) => updateProject((p) => editCharacter(p, character.id, patch));
  const attach = async (file: File | undefined) => {
    if (!file) return;
    try {
      edit({ imageId: await putAsset(file) });
    } catch {
      alert("Could not store that image in this browser.");
    }
  };
  return (
    <fieldset className="panel">
      <legend>{character.name || "Unnamed"}</legend>
      <div className="row">
        {url && <img src={url} alt={`Reference for ${character.name}`} width={120} />}
        <label>Name<input value={character.name} onChange={(e) => edit({ name: e.target.value })} /></label>
        <label className="grow">Description<input value={character.description} onChange={(e) => edit({ description: e.target.value })} /></label>
        <label className="grow">Wardrobe<input value={character.wardrobe} onChange={(e) => edit({ wardrobe: e.target.value })} /></label>
        <label>Reference image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = ""; }} /></label>
      </div>
      <div className="row">
        <span className="muted">Appears in</span>
        {shots.map((shot, i) => {
          const on = shot.characterIds.includes(character.id);
          return (
            <button key={shot.id} aria-pressed={on} onClick={() => updateProject((p) => setAppears(p, character.id, [shot.id], !on))}>
              {i + 1} {shot.title}
            </button>
          );
        })}
        <button onClick={() => updateProject((p) => setAppears(p, character.id, p.shots.map((s) => s.id), true))}>Every shot</button>
        <button onClick={() => confirm(`Remove ${character.name}?`) && updateProject((p) => removeCharacter(p, character.id))}>Remove character</button>
      </div>
    </fieldset>
  );
}

function Characters() {
  const project = useProject();
  return (
    <>
      <h2>Characters and wardrobe</h2>
      <p className="muted">One description and reference per character, shared by every shot they appear in.</p>
      {project.characters.map((c) => <Sheet key={c.id} character={c} shots={project.shots} />)}
      <div><button onClick={() => updateProject(addCharacter)}>Add character</button></div>
    </>
  );
}

export default { id: "characters", title: "Characters", order: 20, Component: Characters } satisfies UiModule;
