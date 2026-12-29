import { newId, type AgentSettings } from '@openhiggsfield/studio-core';
import { Button, Dialog, Segments, toast } from '@openhiggsfield/ui';
import { get, update } from 'idb-keyval';
import { useEffect, useState } from 'react';
import { save } from '../../kit/media.ts';

type Skill = { id:string; name:string; prompt:string; tool?:NonNullable<AgentSettings['skill']>['tool']; example?:string; image?:string };
const starters: Skill[] = [
  { id:'shots', name:'Scene to shot list', prompt:'{{Scene}}', example:'The paper lantern lifts above the harbor. A child chases its shadow. The light vanishes into a cloud.', tool:'make_storyboard', image:'storyboard-sheet' },
  { id:'camera', name:'Camera ideas', prompt:'{{Movement}}', example:'dolly zoom', tool:'find_ideas', image:'new-angle' },
  { id:'portrait', name:'Recurring character', prompt:'Create and save a character for {{Story}}. Give them a silhouette, a favourite object and a recognisable outfit.', example:'a post office on the Moon', image:'character-sheet' },
  { id:'frames', name:'Light studies', prompt:'Make three square pictures of {{Subject}} in mist, hard sunlight and soft evening light. Keep the camera still.', example:'a stone greenhouse', image:'relight' },
  { id:'opening', name:'Opening shot', prompt:'Make a five-second wide clip introducing {{Setting}}. Move slowly past a foreground object to reveal the location.', example:'a hillside workshop at sunrise', image:'after-hours' },
  { id:'cut', name:'Short film treatment', prompt:'Outline a film about {{Theme}} in three scenes, then make a storyboard. Use one visual motif in every scene.', example:'a violin travelling by train', image:'night-crossing' },
];
const store = 'openhiggsfield.agent.skills.v1';

// Adapted from Fuobe src/lib/recipe.ts at bad7364 (MIT). Text fields only, all required.
const placeholder = /\{\{\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g;
export function fields(prompt: string) {
  return [...new Set([...prompt.matchAll(placeholder)].map(match => match[1]!))];
}
export function fillSkill(prompt: string, values: Record<string,string>) {
  return prompt.replace(placeholder, (_, id: string) => {
    if (!Object.hasOwn(values, id) || !values[id]?.trim()) throw Error('Fill in ' + id + ' first.');
    return values[id].trim();
  });
}
const describe = (s: Skill) => s.tool === 'find_ideas' ? 'Search for a move or effect from the studio collection.' :
  s.tool === 'make_storyboard' ? 'Turn each sentence into an editable shot in Cinema.' : s.prompt.replace(placeholder, '…');
function validation(name:string, text:string) {
  if (!name.trim() || name.length > 60 || !text.trim() || text.length > 4000) throw Error('Give your skill a short name and instructions up to 4,000 characters.');
  if (fields(text).length > 12 || /\{\{|\}\}/.test(text.replace(placeholder, ''))) throw Error('Use up to 12 fields like {{Subject}} with letters, digits or underscores.');
}

export function Skills({ draft, useSkill }: { draft: string; useSkill: (prompt:string, skill?:AgentSettings['skill']) => void }) {
  const [mine, list] = useState<Skill[]>([]);
  const [filter, select] = useState<'all'|'local'|'saved'>('all');
  const [search, type] = useState('');
  const [chosen, choose] = useState<Skill>();
  const [values, setValues] = useState<Record<string,string>>({});
  const [edit, change] = useState<Skill>();
  const [error, report] = useState('');
  const [busy, saving] = useState(false);
  useEffect(() => {
    let mounted = true;
    void get<Skill[]>(store).then(rows => { if (mounted) list(rows ?? []); }, () => report('Saved skills could not be read. Check browser storage.'));
    return () => { mounted = false; };
  }, []);
  const shown = (filter === 'saved' ? mine : filter === 'local' ? starters.filter(s => s.tool) : [...mine, ...starters])
    .filter(s => (s.name + ' ' + describe(s)).toLowerCase().includes(search.toLowerCase().trim()));
  function open(s:Skill) {
    choose(s); setValues(Object.fromEntries(fields(s.prompt).map(key => [key, s.example ?? '']))); report('');
  }
  async function storeChange(skill: Skill, remove = false) {
    saving(true);
    try {
      if (!remove) validation(skill.name, skill.prompt);
      await update<Skill[]>(store, old => {
        const others = (old ?? []).filter(s => s.id !== skill.id);
        return remove ? others : [{...skill,name:skill.name.trim(),prompt:skill.prompt.trim()}, ...others];
      });
      list(await get<Skill[]>(store) ?? []);
      report(''); change(undefined);
      if (!remove) { select('saved'); type(''); }
    } catch (e) { report((e as Error).message || 'Check your browser storage.'); }
    finally { saving(false); }
  }
  function run(s: Skill) {
    try {
      useSkill(fillSkill(s.prompt, values), s.tool ? { name:s.name, tool:s.tool } : undefined);
    } catch (e) { report((e as Error).message); }
  }
  return <section className="agent-skills stack">
    <nav className="row wrap" aria-label="Marketplace">
      <a href="#/agent">← Agent</a>
      <a href="#/supercomputer/marketplace/apps">Apps</a>
      <a href="#/supercomputer/marketplace/games">Games</a>
      <strong aria-current="page">Skills</strong>
    </nav>
    <div className="row between wrap">
      <div className="stack"><h1 className="display">Skills</h1><p className="dim">Choose a reusable task, add your details and review it in Agent.</p></div>
      <Button tone="lime" onClick={() => { change({id:newId('skill'),name:'',prompt:draft}); report(''); }}>New skill</Button>
    </div>
    <div className="row between wrap">
      <Segments label="Show skills" value={filter} options={[[ 'all', 'All' ],['local','No model needed'],['saved','My skills']]} onChange={select}/>
      <input type="search" className="input" aria-label="Search skills" placeholder="Search skills" value={search} onChange={e => type(e.target.value)}/>
    </div>
    {!shown.length && <p className="dim">{search ? 'No matching skills. Try fewer words.' : 'Save a task with New skill to use it here.'}</p>}
    {error && !edit && !chosen && <p role="alert">{error}</p>}
    <div className="agent-skill-grid">
      {shown.map(s => <article className="stack" key={s.id}>
        {s.image && <img src={'./reel/' + s.image + '.jpg'} alt=""/>}
        <small>{s.tool ? 'Runs here · $0' : 'Needs a chat model'}</small>
        <h2>{s.name}</h2><p className="dim">{describe(s)}</p>
        <div className="row wrap">
          <Button size="small" onClick={() => open(s)}>Use skill</Button>
          {!s.image && <><Button size="small" onClick={() => { change(s); report(''); }}>Edit</Button>
            <Button size="small" onClick={() => save(new Blob([s.prompt],{type:'text/plain'}),'skill.txt')}>Download</Button>
            <Button size="small" onClick={() => { if (window.confirm('Remove this saved skill?')) void storeChange(s,true); }}>Remove</Button></>}
        </div>
      </article>)}
    </div>
    {chosen && <Dialog title={chosen.name} open onClose={() => { choose(undefined); report(''); }}>
      <div className="stack"><p className="say">{describe(chosen)}</p>
        {fields(chosen.prompt).map(key => <label className="stack small" key={key}>{key.replaceAll('_',' ')}
          <textarea className="input" rows={3} value={values[key] ?? ''} onChange={e => setValues({...values,[key]:e.target.value})}/>
        </label>)}
        {error && <p role="alert">{error}</p>}
        <Button tone="lime" onClick={() => run(chosen)}>Review in Agent</Button>
      </div>
    </Dialog>}
    {edit && <Dialog title="Save a chat skill" open onClose={() => { change(undefined); report(''); }}>
      <div className="stack">
        <label className="stack small">Skill name<input className="input" data-focus maxLength={60} value={edit.name} onChange={e => change({...edit,name:e.target.value})}/></label>
        <label className="stack small">Instructions<textarea className="input" rows={6} maxLength={4000} placeholder="Plan a travel film about {{Place}}." value={edit.prompt} onChange={e => change({...edit,prompt:e.target.value})}/></label>
        <small className="dim">Put double braces around a word to ask for a new value each time. Your skill stays in this browser.</small>
        <label className="stack small">Load instructions from a text file<input type="file" accept=".txt,.md" onChange={async e => {
          const file = e.target.files?.[0]; if (!file) return;
          if (file.size > 16_000) { toast('Choose a file of up to 4,000 characters.',{bad:true}); return; }
          try { const prompt = await file.text(); change({...edit,prompt}); } catch { report('Could not open the file. Try another.'); }
        }}/></label>
        {error && <p role="alert">{error}</p>}
        <Button busy={busy} tone="lime" onClick={() => void storeChange(edit)}>Save skill</Button>
      </div>
    </Dialog>}
  </section>;
}
