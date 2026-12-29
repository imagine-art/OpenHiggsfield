import { Button, Field } from '@openhiggsfield/ui';
import { useKept } from '../../kit/live.ts';
import styled from '../../vendor/marketing-freefield/apps/product-shot/app.json';
import closeUp from '../../vendor/marketing-freefield/apps/macro-product/app.json';
import finalFrame from '../../vendor/marketing-freefield/apps/packshot/app.json';
import skyline from '../../vendor/marketing-freefield/apps/giant-product/app.json';
import type { App, Input } from '../../vendor/marketing-freefield/server/registry.ts';
import { applyInputs, resolveValues } from '../../vendor/marketing-freefield/server/runner.ts';

// The studio owns the photo, model and generation settings. Only the text
// bindings belong in the editable scene that goes to the photo composer.
const scenes = [styled, closeUp, finalFrame, skyline].map(({id, name, inputs}) => ({
  id, name, inputs: (inputs as Input[]).filter(field => field.type==='select' || field.type==='textarea'),
}));

function direction(app:App, fields:Record<string,string>) {
  const values = resolveValues(app, fields);
  let scene = '';
  applyInputs(app, values, {
    setInput(_node, field, value) {
      if (field==='text' && typeof value==='string') scene = value;
    },
  }, () => undefined);
  return scene;
}

export function ProductDirections({onApply}:{onApply:(text:string)=>void}) {
  const [id, choose] = useKept('campaign.scene', styled.id);
  const [choices, save] = useKept<Record<string,Record<string,string>>>('campaign.scene-options',{});
  const scene = scenes.find(item=>item.id===id) ?? scenes[0]!;
  const fields = choices[scene.id] ?? {};
  const update = (key:string, value:string) => save({...choices, [scene.id]:{...fields, [key]:value}});
  const selected = Object.fromEntries(scene.inputs.map(field=>{
    const current = fields[field.id];
    const valid = !field.options || field.options.some(option=>option.value===current);
    return [field.id, valid && current != null ? current : String(field.default ?? '')];
  }));
  const text = direction(scene,selected);
  return <div className="stack">
    <Field label="Product scene">
      <select className="input" value={scene.id} onChange={e=>choose(e.target.value)}>
        {scenes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </Field>
    {scene.inputs.map(field=><Field key={field.id} label={field.label}>
      {field.options
        ? <select className="input" value={selected[field.id]} onChange={e=>update(field.id,e.target.value)}>
          {field.options.map(option=><option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}
        </select>
        : <textarea className="input" rows={2} maxLength={280} value={selected[field.id]}
            placeholder={field.help} onChange={e=>update(field.id,e.target.value)}/>}
    </Field>)}
    <div className="dim small" aria-live="polite">{text}</div>
    <Button tone="line" onClick={()=>onApply(text)}>Use this scene</Button>
  </div>;
}
