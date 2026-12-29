import { sources } from '@openhiggsfield/studio-core';
import { Button, Field, toast } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { useLive } from '../../kit/live.ts';
import { askForSource, chat, talkers } from '../../kit/studio.ts';
import { directions, suggestion, type Project } from './project.ts';

export function Brief({project,patch}: {project:Project;patch:(value:Partial<Project>)=>void}) {
  useLive(sources);
  const provider = talkers()[0];
  const [stage, setStage] = useState('');
  const [error, fail] = useState('');
  const control = useRef<AbortController>(undefined);
  const active = useRef(project);
  active.current = project;
  useEffect(()=>()=>control.current?.abort(),[]);
  async function request() {
    const run = new AbortController();
    control.current = run;
    fail('');
    setStage('Waiting for '+provider?.name+'…');
    try {
      const answer = await chat([{role:'system',content:directions(project)},{role:'user',content:project.brief}],[],run.signal);
      run.signal.throwIfAborted();
      setStage('Checking settings…');
      if (active.current!==project) throw Error('Your design changed. Submit the request again to apply it here.');
      const next = suggestion(project,answer.content);
      patch(next);
      toast('Applied your request. Undo restores the previous design.');
    } catch (error) {
      if (!run.signal.aborted) fail((error as Error).message || 'Check your text model and try again.');
    } finally {
      if (control.current===run) setStage('');
    }
  }
  return <details className="play-fold">
    <summary>Describe a change</summary>
    <div className="stack">
      <Field label="Private request"><textarea className="input" value={project.brief} maxLength={1200} onChange={e=>patch({brief:e.target.value})}
        placeholder={project.mode==='apps'?'Make study cards for five French fruits':'Make a quick coral maze with a ten-second timer'}/></Field>
      {provider ? <>
        <p className="small dim">Sends this request, text and settings to {provider.name}. Pictures and destinations stay here. Your provider may charge you.</p>
        {stage ? <div className="row wrap"><span role="status">{stage}</span><Button onClick={()=>{control.current?.abort(); setStage('');}}>Cancel</Button></div> :
          <Button disabled={!project.brief.trim()} onClick={request}>{error?'Try again':'Adapt the template'}</Button>}
      </> : <>
        <p className="small dim">Written requests need a text model. You can edit everything below for free.</p>
        <Button onClick={()=>askForSource('Choose a text model for your Playables request.')}>Connect a text model</Button>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </details>;
}
