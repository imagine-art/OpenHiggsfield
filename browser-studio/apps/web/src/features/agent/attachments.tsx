import { addCreation, creations, type Attachment } from '@openhiggsfield/studio-core';
import { Button, IconButton, Pop, toast } from '@openhiggsfield/ui';
import { Paperclip, X } from 'lucide-react';
import { useRef } from 'react';
import { useLive } from '../../kit/live.ts';
import { checkMedia, picture } from '../../kit/media.ts';
import { Media } from '../../kit/results.tsx';

export async function attach(file: File): Promise<Attachment> {
  const name = file.name;
  if (/\.(txt|md|csv)$/i.test(name)) {
    if (!file.size || file.size > 32_000) throw Error('Choose a text file up to 32 KB.');
    const text = await file.text();
    if (!text.trim() || text.includes('\0')) throw Error('Choose a readable text file.');
    return { name, text };
  }
  if (checkMedia(file, name) !== 'image') throw Error('Choose a picture or text file.');
  const bitmap = await picture(file);
  bitmap.close();
  const saved = await addCreation(file, { kind:'image', from:'upload', title:name, prompt:name, modelName:'Uploaded picture' });
  return { name, image:saved.id };
}

export function Files({ list, remove, open }: { list: Attachment[]; remove?: (i: number) => void; open: (id:string) => void }) {
  const all = useLive(creations.items);
  if (!list.length) return null;
  return <div className="row wrap agent-files">{list.map((file, i) => {
    const image = 'image' in file && all.find(c => c.id === file.image);
    return <div key={i} className="agent-file">
      {image ? <button type="button" className="row" onClick={() => open(image.id)}>
        <Media creation={image}/><span className="cut">{file.name}</span>
      </button> : 'text' in file ? <details><summary>{file.name}</summary><p className="say">{file.text}</p></details> : <span>Picture missing · {file.name}</span>}
      {remove && <IconButton label={'Remove ' + file.name} onClick={() => remove(i)}><X size={14}/></IconButton>}
    </div>;
  })}</div>;
}

export function AddFiles({ disabled, room, add, setBusy }: {
  disabled: boolean; room: number; add: (file:Attachment) => void; setBusy:(v:boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const images = useLive(creations.items).filter(c => c.kind === 'image' && c.status === 'done' && c.assetId);
  async function choose(files: File[]) {
    if (files.length > room) { toast('Attach up to four files per request.', {bad:true}); return; }
    setBusy(true);
    try { for (const file of files) add(await attach(file)); }
    catch (e) { toast((e as Error).message, {bad:true}); }
    finally { setBusy(false); }
  }
  return <>
    <input hidden ref={input} type="file" multiple aria-label="Pictures or text files" accept="image/*,.txt,.md,.csv" onChange={e => {
      const files = [...(e.target.files ?? [])]; e.target.value = ''; void choose(files);
    }}/>
    <Button size="small" disabled={disabled || !room} onClick={() => input.current?.click()}><Paperclip size={14}/>Attach</Button>
    {!!images.length && <Pop label="Choose a picture from Library" disabled={disabled || !room} face="Library" width={260}>
      {close => images.map(image => <button key={image.id} type="button" className="menu-item agent-source" onClick={() => {
        add({ name:image.title || image.prompt || image.modelName, image:image.id }); close();
      }}><Media creation={image}/><span className="cut">{image.title || image.prompt || image.modelName}</span></button>)}
    </Pop>}
  </>;
}
