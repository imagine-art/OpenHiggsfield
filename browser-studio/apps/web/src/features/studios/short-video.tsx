import { addCreation, asset, creations } from '@openhiggsfield/studio-core';
import { Button, Field, LinkButton } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { ending, type Media } from '../../kit/media.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { ModuleRun } from '../../kit/modules/index.tsx';
import { plannerTopic } from './episodes/launch.ts';
import './short-video.css';

type Input = Pick<Media, 'blob' | 'name'>;
const formats = ['9:16', '1:1', '16:9'];
const languages = { en:'English', fr:'French', de:'German', es:'Spanish', it:'Italian', pt:'Portuguese',
  hi:'Hindi', ur:'Urdu', ar:'Arabic', ja:'Japanese', zh:'Chinese' };
const sizeLimit = 8 * 1024 ** 3 - 1024 ** 2;
function ext(file: Input) {
  const suffix = ending(file.blob.type);
  return suffix === 'bin' ? file.name.split('.').pop()?.toLowerCase() : suffix;
}

function Preview({ item }: {item: Input}) {
  const [url, show] = useState('');
  useEffect(() => {
    const link = URL.createObjectURL(item.blob);
    show(link);
    return () => URL.revokeObjectURL(link);
  }, [item]);
  return <figure>
    {item.blob.type.startsWith('audio/') ? <audio controls src={url || undefined}/> :
      <video controls playsInline preload="metadata" src={url || undefined}/>}
    <figcaption>{item.name}</figcaption>
  </figure>;
}

function Key({label, value, set}: {label:string; value:string; set:(v:string)=>void}) {
  return <Field label={label}><input type="password" className="input" autoComplete="off" spellCheck={false}
    value={value} onChange={e=>set(e.target.value.trim())}/></Field>;
}

function Shape({aspect, set}: {aspect:string; set:(s:string)=>void}) {
  return <Field label="Frame"><select className="input" value={aspect} onChange={e=>set(e.target.value)}>
    {formats.map((shape,i)=><option key={shape} value={shape}>{['Portrait','Square','Landscape'][i]} · {shape}</option>)}
  </select></Field>;
}

async function saveVideo(file: File, modelName: string, prompt: string) {
  const item = await addCreation(file, {kind:'video', from:'video', modelName, prompt});
  return item.id;
}

function Highlights({use}: {use:string|null}) {
  const [movie, pick] = useState<Input>();
  const [error, fail] = useState('');
  const [busy, lock] = useState(false);
  const [aspect, frame] = useState('9:16');
  const [count, limit] = useState(3);
  const [language, speak] = useState('');
  const [provider, choose] = useState('openai');
  const [key, setKey] = useState('');
  const [approved, approve] = useState(false);
  const name = provider === 'openai' ? 'OpenAI' : 'Gemini';
  const [loading, load] = useState(Boolean(use));
  function select(input?: Input) {
    approve(false);
    const valid = input?.blob.size && /^(mp4|mov|mkv|webm)$/.test(ext(input) || '');
    fail(!valid ? 'Choose a recording in MP4, MOV, MKV or WebM format.' :
      input.blob.size > sizeLimit ? 'Trim the recording to under 8 GB first.' : '');
    pick(valid && input.blob.size <= sizeLimit ? input : undefined);
  }
  useEffect(() => {
    if (!use) return;
    let current = true;
    void (async () => {
      await creations.load();
      const entry = creations.find(use);
      const blob = await asset(entry?.assetId);
      if (!entry || !blob || entry.kind !== 'video') throw Error();
      if (current) select({blob, name: entry.prompt.slice(0,80) || entry.modelName});
    })().catch(() => { if (current) fail('This video is missing from Library. Choose another recording.'); })
      .finally(() => { if (current) load(false); });
    return () => {current = false;};
  }, [use]);
  const files:Record<string, Blob> = {};
  if (movie) files['movie.' + ext(movie)] = movie.blob;
  return <>
    <p>Turn a talk or interview into short clips that follow the speaker.</p>
    <div className="short-layout">
      <fieldset className="panel stack" disabled={busy || loading}>
        <Field label="Choose a recording with speech"><input className="input" type="file" accept=".mp4,.mov,.webm,.mkv"
          onChange={e=>{const file=e.target.files?.[0]; if(file) select({blob:file,name:file.name}); e.target.value='';}}/></Field>
        <MediaButton accept="video" label="Pick a Library video" onPick={([m])=>select(m)}>Choose from Library</MediaButton>
        {loading && <p role="status">Opening video…</p>}
        {error && <p role="alert">{error}</p>}
        {movie ? <Preview item={movie}/> : <small>Try an interview with a clear voice. For a recording up to 8 GB, choose the file directly.</small>}
        <div className="short-pair">
          <Field label="Clips to find"><select className="input" value={count} onChange={e=>limit(Number(e.target.value))}>
            {[1,2,3,4,5].map(n=><option key={n} value={n}>Up to {n}</option>)}
          </select></Field>
          <Shape aspect={aspect} set={frame}/>
        </div>
        <Field label="Spoken language"><select className="input" value={language} onChange={e=>speak(e.target.value)}>
          <option value="">Detect automatically</option>
          {Object.entries(languages).map(([id,title])=><option key={id} value={id}>{title}</option>)}
        </select></Field>
        <Field label="Choose highlights with"><select className="input" value={provider}
          onChange={e=>{choose(e.target.value);setKey('');approve(false);}}>
          <option value="openai">OpenAI</option><option value="gemini">Gemini</option>
        </select></Field>
        <Key label={name + ' key'} value={key} set={setKey}/>
        <small>The video stays on this computer. Your key is used for this request and isn’t saved in the project.</small>
        <label><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/> Send the transcript to {name} to rank moments. Charges may apply.</label>
      </fieldset>
      <ModuleRun id="shorts" title="Find highlights" label={'Find clips with ' + name}
        requirements="Setup needs internet access. Allow about 2 GB for tools plus room for your clips, and 4 GB of memory. A writing service key is required."
        files={files} options={{count, aspect, language, provider, key, approved}}
        disabled={!movie || !key || !approved || loading} onBusy={lock}
        onResult={file=>saveVideo(file, 'Highlights', movie!.name + ' · ' + file.name)}/>
    </div>
  </>;
}

function Narration({studio}: {studio:string}) {
  const [topic, write] = useState(()=>plannerTopic(studio).slice(0,240));
  const [script, narrate] = useState('');
  const [generate, draft] = useState(false);
  const [stock, search] = useState(false);
  const [shots, arrange] = useState<Input[]>([]);
  const [voice, speak] = useState('recording');
  const [audio, record] = useState<Input>();
  const [captions, caption] = useState(true);
  const [aspect, frame] = useState('9:16');
  const [seconds, length] = useState(5);
  const [fit, resize] = useState('cover');
  const [writingKey, writer] = useState('');
  const [footageKey, footage] = useState('');
  const [approved, approve] = useState(false);
  const [busy, lock] = useState(false);
  const [error, fail] = useState('');
  const recording = voice === 'recording';
  const online = stock || !recording || generate;
  function append(items:Input[]) {
    fail('');
    if (shots.length+items.length>24) return fail('Choose up to 24 pictures and clips in total.');
    if (items.some(item=>!item.blob.size || !/^(jpe?g|png|mp4|mov)$/.test(ext(item) || '')))
      return fail('Use JPG or PNG pictures and MP4 or MOV clips.');
    arrange([...shots,...items]);
  }
  const files:Record<string, Blob> = {};
  if (!stock) shots.forEach((item,i)=>{files['shot-' + String(i+1).padStart(2,'0') + '.' + ext(item)] = item.blob;});
  if (recording && audio) files['voice.' + ext(audio)] = audio.blob;
  const large = Object.values(files).reduce((sum,blob)=>sum+blob.size,0) > sizeLimit;
  const ready = topic.trim() && (generate ? writingKey : script.trim()) && (stock ? footageKey : shots.length)
    && (!recording || audio) && !large && (!online || approved);
  const options = {topic, script:generate?'':script, stock, voice, seconds, aspect, fit, captions:!recording && captions,
    approved:online && approved, writingKey:generate?writingKey:'', footageKey:stock?footageKey:''};
  return <>
    <p>Combine a story, a voice and pictures into a finished video without appearing on camera.</p>
    <div className="short-layout">
      <fieldset className="panel stack" disabled={busy} onChange={()=>approve(false)}>
        <Field label="Topic"><input className="input" maxLength={240} value={topic} onChange={e=>write(e.target.value)}/></Field>
        <Button size="small" disabled={Boolean(script.trim())} onClick={()=>{
          approve(false); draft(false);write('A paper garden');
          narrate('One little square of paper can grow a whole garden. Fold it corner to corner. Bring both sides up into petals. Now give your first tulip a stem and a sunny window.');
        }}>Start with a paper garden example</Button>
        <Field label="Narration"><select className="input" value={voice} onChange={e=>{
          speak(e.target.value); if (e.target.value==='recording') draft(false);
        }}>
          <option value="recording">My recording · local</option>
          <option value="en-US-JennyNeural-Female">Jenny · US English · online</option>
          <option value="en-US-GuyNeural-Male">Guy · US English · online</option>
          <option value="en-GB-SoniaNeural-Female">Sonia · British English · online</option>
        </select></Field>
        {recording ? <>
          <Field label="Voice recording"><input className="input" type="file" accept=".wav,.m4a,.mp3" onChange={e=>{
            const file=e.target.files?.[0];
            record(file?.size ? {blob:file,name:file.name}:undefined);
          }}/></Field>
          {audio && <Preview item={audio}/>}
        </> : <>
          <label><input type="checkbox" checked={generate} onChange={e=>draft(e.target.checked)}/> Write a script with OpenAI</label>
          <label><input type="checkbox" checked={captions} onChange={e=>caption(e.target.checked)}/> Include captions</label>
        </>}
        {generate ? <Key label="OpenAI key" value={writingKey} set={writer}/> :
          <Field label={recording?'Words in your recording':'English script'}>
            <textarea className="input" rows={5} maxLength={5000} value={script} onChange={e=>narrate(e.target.value)}/>
          </Field>}
        <Field label="Footage"><select className="input" value={stock?'stock':'local'} onChange={e=>search(e.target.value==='stock')}>
          <option value="local">My pictures and clips</option><option value="stock">Find clips on Pexels · online</option>
        </select></Field>
        {stock ? <Key label="Pexels key" value={footageKey} set={footage}/> : <>
          <Field label="Add up to 24 files in order"><input type="file" className="input" multiple accept=".jpg,.jpeg,.png,.mp4,.mov"
            onChange={e=>{append(Array.from(e.target.files??[],file=>({blob:file,name:file.name})));e.target.value='';}}/></Field>
          <div className="row wrap">
            <MediaButton label="Add Library pictures" accept="image" onPick={append} many>Add pictures</MediaButton>
            <MediaButton label="Add Library clips" accept="video" onPick={append} many>Add clips</MediaButton>
          </div>
          {error && <small role="alert">{error}</small>}
          {shots.map((item,i)=><div key={i} className="row wrap">
            <span className="cut">{i+1}. {item.name}</span>
            {i>0 && <Button size="small" onClick={()=>{
              const copy=shots.slice(); copy.splice(i,1); copy.splice(i-1,0,item); arrange(copy);
            }}>Move up</Button>}
            <Button size="small" onClick={()=>{arrange(shots.filter((_,j)=>i!==j));fail('');}}>Remove</Button>
          </div>)}
        </>}
        <div className="short-pair">
          <Shape aspect={aspect} set={frame}/>
          <Field label="Shot length"><select value={seconds} className="input" onChange={e=>length(Number(e.target.value))}>
            {[3,5,8].map(n=><option key={n} value={n}>{n} seconds</option>)}
          </select></Field>
        </div>
        <Field label="Fit"><select className="input" value={fit} onChange={e=>resize(e.target.value)}>
          <option value="cover">Fill the frame</option><option value="contain">Keep the whole shot</option>
        </select></Field>
        {large && <p role="alert">Remove some footage to stay under 8 GB.</p>}
      </fieldset>
      <div className="stack">
        {online ? <fieldset className="panel stack" disabled={busy}>
          <strong>Before you create</strong>
          {generate && <p>OpenAI receives the topic to write your script. Charges may apply.</p>}
          {!recording && <p>Microsoft receives the script to make the narration.</p>}
          {stock && <p>Pexels receives search words to find footage. Review your rights before sharing.</p>}
          <label><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/> Allow these requests for this video</label>
        </fieldset> : <p>After setup, your script, recording and pictures stay on this computer.</p>}
        <ModuleRun id="turbo" title="Narrated video" label="Make video" onBusy={lock}
          requirements="Setup needs internet access. Allow about 4 GB for tools plus room for your video, and 8 GB of memory."
          files={files} options={options} disabled={!ready}
          onResult={file=>saveVideo(file,'Narrated video',topic.trim())}/>
      </div>
    </div>
  </>;
}

export default function ShortVideo({studio, highlights, use}: {studio:string; highlights:boolean; use:string|null}) {
  return <div className="page short-video stack">
    <nav className="row wrap">
      <LinkButton href={'#/studios/'+studio}>Back to planner</LinkButton>
      <LinkButton href={'#/studios/'+studio+(highlights?'/narrate':'/highlights')}>
        {highlights?'Start from a topic':'Start from a long video'}
      </LinkButton>
    </nav>
    <h1 className="display page-title">{highlights?'Find highlights':'Make a narrated short'}</h1>
    {highlights ? <Highlights key={use} use={use}/> : <Narration studio={studio}/>}
  </div>;
}
