import { useState } from "react";
import type { Project, Shot } from "../../core/model.ts";
import { updateShot, useProject, useSelectedShot } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import { direction, moods, previous, put, read, seconds, type Cue, type Mood } from "./cues.ts";
import "./style.css";

function Editor({project, shot}: {project: Project; shot: Shot}) {
  const cast = project.characters.filter(c => shot.characterIds.includes(c.id));
  const [picked, pick] = useState("");
  const actor = cast.find(c => c.id === picked) ?? cast[0];
  const [at, seek] = useState(0);
  const [message, notify] = useState("");
  const cues = read(shot);
  const text = direction(project, shot);
  if (!actor) return <p>No cast in this shot. Select a shot with a character to direct a performance.</p>;
  const track = cues.filter(c => c.actor === actor.id);
  const selected = track.find(c => c.at === at);
  const last = previous(project, shot, actor.id);
  const time = (n: number) => seconds(n, shot.durationSec) + "s";

  function save(next: Cue[]) {
    notify("");
    updateShot(shot.id, {extras: {...shot.extras, performance: next}});
  }
  function choose(mood: Mood) {
    save(put(cues, selected ? {...selected, mood} : {actor: actor.id, at, mood, level: 50, note: ""}));
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied");
    } catch { notify("Select the text below and copy it manually."); }
  }

  return <div className="perf">
    <div className="pf-top">
      <div><small>PERFORMANCE　 /　 {shot.durationSec} SEC</small><h2>{shot.title}</h2></div>
      <label>Direct
        <select value={actor.id} onChange={e => {pick(e.target.value); seek(0); notify("");}}>
          {cast.map((c,i) => <option value={c.id} key={c.id}>{i+1} · {c.name || "Unnamed"}</option>)}
        </select>
      </label>
    </div>
    <div className="pf-grid">
      <div>
        <div className="pf-top"><b>Performance beats</b><output>{time(at)}</output></div>
        <div className="pf-plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline fill="none" stroke="#a2c9c3" strokeWidth="2" vectorEffect="non-scaling-stroke"
              points={track.map(c => [c.at,100-c.level].join(",")).join(" ")} />
          </svg>
          <i style={{left:at+"%"}}/>
          {track.map(c => <button key={c.at} type="button" aria-pressed={at===c.at}
            aria-label={moods[c.mood][0]+" at "+time(c.at)} title={moods[c.mood][0]+" · "+time(c.at)}
            onClick={()=>seek(c.at)} style={{left:c.at+"%",top:(100-c.level)+"%",background:moods[c.mood][1]}} />)}
        </div>
        <input aria-label="Cue position" type="range" min="0" max="100" value={at} onChange={e=>seek(+e.target.value)}/>
        <div className="pf-top"><small>0s</small><small>{shot.durationSec}s</small></div>
        <div className="pf-beats">{track.map(c =>
          <button key={c.at} aria-pressed={c.at === at} onClick={() => seek(c.at)}>
            {time(c.at)} · {moods[c.mood][0]} · {c.level}%
          </button>)}</div>
        <p>Move the playhead, then choose a feeling to set a cue.</p>
        <div className="pf-moods">{(Object.keys(moods) as Mood[]).map(m=>
          <button key={m} aria-pressed={selected?.mood===m} onClick={()=>choose(m)}>
            <span style={{background:moods[m][1]}}/>{moods[m][0]}
          </button>)}</div>
        {selected && <div className="pf-edit">
          <label>Intensity · {selected.level}%
            <input type="range" min="1" max="100" value={selected.level}
              onChange={e=>save(put(cues,{...selected,level:+e.target.value}))}/>
          </label>
          <label>Visible action
            <input maxLength={240} placeholder={moods[selected.mood][2]} value={selected.note}
              onChange={e=>save(put(cues,{...selected,note:e.target.value}))}/>
          </label>
          <button onClick={()=>save(cues.filter(c=>c!==selected))}>Remove cue</button>
        </div>}
        {last && !track.some(c=>c.at===0) && <button className="pf-carry" onClick={()=>{
          save(put(cues,{...last,at:0,note:""})); seek(0);
        }}>Open with previous {last.mood} · {last.level}%</button>}
      </div>
      <aside>
        <small>ALL CAST　/　DIRECTION</small>
        <p>{shot.action}</p>
        <textarea readOnly aria-label="Performance direction" rows={9} value={text}
          placeholder="Your cues will appear here in shot order." />
        <div className="pf-top"><button className="pf-copy" disabled={!text} onClick={copy}>Copy direction</button>
          <span role="status">{message}</span></div>
        <p>Paste into your shot prompt. Timing is guidance for the model.</p>
      </aside>
    </div>
  </div>;
}

function Performance() {
  const project = useProject();
  const shot = useSelectedShot();
  return shot ? <Editor key={shot.id} project={project} shot={shot}/> : <p>Select a shot first.</p>;
}

export default {id:"performance", title:"Performance", order:45, Component:Performance} satisfies UiModule;
