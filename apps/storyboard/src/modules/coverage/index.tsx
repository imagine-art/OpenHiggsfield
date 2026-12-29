import { useState } from "react";
import { updateProject, useProject, useSelectedShot } from "../../core/store.ts";
import type { UiModule } from "../../modules.ts";
import type { Project, Shot } from "../../core/model.ts";
import { camera, castNames, crossing, insert, plan, project, reopen, setups, type Setup } from "./geometry.ts";
import "./coverage.css";

const colors = ["#ffa879","#70e1ce"];

function Frame({s}: {s:Setup}) {
  const people = [-1,1].map((x,i) => ({x,i,head:project(s,x,1.58)}))
    .filter(p=>p.head.depth>0.15).sort((a,b)=>b.head.depth-a.head.depth);
  return <svg viewBox="0 0 240 135" aria-hidden="true">
    <rect width="240" height="135" fill="#19242b"/>
    <path d="M0 45H240 M0 90H240 M80 0V135 M160 0V135" stroke="#32424a" strokeDasharray="3 4"/>
    {people.map(({x,i,head}) => {
      const hip = project(s,x,.84), foot=project(s,x,0), neck=project(s,x,1.38);
      const eye = project(s,x-Math.sign(x)*0.09,1.60);
      const width = .18*neck.scale;
      return <g key={x} fill={colors[i]} stroke="#121c21" strokeWidth="1.5">
        <path d={`M${hip.x-0.13*hip.scale} ${hip.y} L${foot.x-.16*foot.scale} ${foot.y}
          H${foot.x+.16*foot.scale} L${hip.x+.13*hip.scale} ${hip.y} Z`} opacity=".55"/>
        <path d={`M${neck.x-width} ${neck.y+width*.5} Q${neck.x} ${neck.y-width*.6} ${neck.x+width} ${neck.y+width*.5}
          L${hip.x+.16*hip.scale} ${hip.y} H${hip.x-.16*hip.scale} Z`}/>
        <ellipse cx={head.x} cy={head.y} rx={head.scale*.105} ry={head.scale*.14}/>
        {eye.depth<=head.depth+.025 && <circle cx={eye.x} cy={eye.y} r={head.scale*.012} fill="#19242b"/>}
      </g>;
    })}
    <path d="M8 20V8H20 M220 8H232V20 M8 115V127H20 M220 127H232V115" fill="none" stroke="#fff9"/>
  </svg>;
}

function MapView({s}: {s:Setup}) {
  const pos=camera(s), x=120+pos.x*18, y=105+pos.z*18;
  return <svg viewBox="0 0 240 210" role="img" aria-label="Overhead view of camera relative to the line from A to B">
    <rect width="240" height="210" rx="10" fill="#141d25"/>
    {[36,72,90].map(r=><circle key={r} cx="120" cy="105" r={r} stroke="#2e404a" fill="none"/>)}
    <path d="M0 105H240" stroke="#ebbf7d" strokeDasharray="4 4"/>
    <g transform={`translate(${x} ${y}) rotate(${-s.angle})`}>
      <path d={`M0 0 L${-s.distance*10.8} ${-s.distance*18} h${s.distance*21.6} Z`} fill="#85bafa28" stroke="#85bafa"/>
      <rect x="-7" y="-4" width="14" height="9" rx="2" fill="#def0ff"/>
    </g>
    {[102,138].map((cx,i)=><g key={i}><circle cx={cx} cy="105" r="10" fill={colors[i]}/>
      <text x={cx} y="109" fontSize="11" fontWeight="bold" textAnchor="middle" fill="#0c1419">{i?"B":"A"}</text></g>)}
  </svg>;
}

function Planner({p,shot}: {p:Project;shot:Shot}) {
  const [angles,setAngles]=useState(()=>reopen(shot).views);
  const [index,focus]=useState(()=>reopen(shot).index);
  const [order,queue]=useState<number[]>([]);
  const [status,say]=useState("");
  const names=castNames(p,shot);
  const current=angles[index]!;
  const selected=order.map(i=>angles[i]!);
  const list=plan(p,shot,selected);
  const adjust=(patch:Partial<Setup>)=>{
    setAngles(angles.map((s,i)=>i===index?{...s,...patch}:s));
    say("");
  };
  function add() {
    updateProject(project=>insert(project,shot.id,selected));
    say("Added "+selected.length+" shots after "+shot.title+".");
    queue([]);
  }
  return <div className="coverage-tool">
    <header><h2>Scene coverage</h2><span>A　{names[0]||"Stand-in"}　 ·　 B　{names[1]||"Stand-in"}</span></header>
    <p>Two marks, two metres apart. The default master places A on the left. Choose a framing to adjust it.</p>
    <div className="coverage-grid">
      <div className="coverage-views">
        {angles.map((s,i)=><button key={i} aria-pressed={i===index} onClick={()=>{focus(i);say("")}}>
          <Frame s={s}/><span>{order.includes(i)?(order.indexOf(i)+1)+" · ":""}{s.title}</span>
        </button>)}
      </div>
      <aside>
        <MapView s={current}/>
        <label>Camera angle · {current.angle}°
          <input type="range" min="-180" max="180" value={current.angle} onChange={e=>adjust({angle:+e.target.value})}/>
        </label>
        <label>Height · {current.height} m
          <input type="range" min="0.35" max="4" step="0.01" value={current.height} onChange={e=>adjust({height:+e.target.value})}/>
        </label>
        <button className="coverage-add" onClick={()=>{queue(order.includes(index)?order.filter(i=>i!==index):[...order,index]); say("")}}>
          {order.includes(index)?"Remove from plan":"Add to plan"}
        </button>
        <button onClick={()=>adjust(setups[index]!)}>Reset angle and height</button>
      </aside>
    </div>
    <p>Relative to the master · <b>{crossing(0,current.angle)}</b>. Diagrams show positions, not generated frames.</p>
    {list.map((item,i)=><div key={item.setup.title} className="coverage-cut">
      <b className={item.side==="same side"?"":"coverage-alert"}>{i+1} · {item.side}</b>
      <span>{item.note}</span></div>)}
    <button disabled={!order.length} onClick={add}>Insert selected shots ({order.length})</button>
    <span role="status">{status}</span>
  </div>;
}

function Coverage() {
  const p=useProject(), shot=useSelectedShot();
  return shot ? <Planner key={shot.id} p={p} shot={shot}/> : <p>Select a shot to plan coverage.</p>;
}

export default {id:"coverage",title:"Coverage",order:44,Component:Coverage} satisfies UiModule;
