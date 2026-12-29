import type { ChatMessage, ModelSpec } from '@openhiggsfield/contracts';
import { pixelArt, providerById } from '@openhiggsfield/providers';
import { sources } from '@openhiggsfield/studio-core';
import { Button, Segments, Spinner, toast } from '@openhiggsfield/ui';
import { MessageCircle, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { InputStatus, SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { useLive } from '../../kit/live.ts';
import { input, type Media } from '../../kit/media.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { askForSource, chat, isOn, run, talkers } from '../../kit/studio.ts';
import type { Preview } from './adapter.ts';
import type { Host } from './types.ts';

type Output = 'image' | 'video';
type Mode = Output | 'chat';

function accepts(model: ModelSpec, reference?: Media) {
  const { audio, end, video, references, start } = model.slots;
  if (!model.promptKey || audio?.required || end?.required) return false;
  if (reference?.kind === 'image') return !!(references || start) && !video?.required;
  if (references?.required || start?.required) return false;
  return reference ? !!video : !video?.required;
}

interface ComposeProps {
  host: Host;
  preview?: Preview;
  prompt: string;
  setPrompt(value: string): void;
  select(id: string): void;
  working: boolean;
  setWorking(on: boolean): void;
}

export function Compose(props: ComposeProps) {
  const { host, preview, setPrompt, working } = props;
  const [mode, setMode] = useState<Mode>('image');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, mode]);
  const tabs: [Mode, string][] = [['image', 'Image']];
  if (host.video) tabs.push(['video', 'Video']);
  tabs.push(['chat', 'Chat']);
  const active = preview?.input.kind === 'video' && mode === 'image' ? 'video' : mode;
  return <section className="stack plugin-compose">
    <div className="row between wrap"><h2>Make a version</h2>
      {!working && <Segments label="What to make" value={active} options={preview?.input.kind === 'video' ? tabs.slice(1) : tabs} onChange={setMode} />}
    </div>
    {active === 'chat' && messages.length > 0 && <div className="plugin-chat stack" ref={log} role="log" aria-label="Plugin chat">
      {messages.map(({ role, content }, i) => <div key={i}><strong className="small dim">{role === 'user' ? 'You' : 'Assistant'}</strong>
        <p>{content}</p>
        {role === 'assistant' && <Button size="small" disabled={working} onClick={() => {
          setPrompt(content);
          setMode(preview?.input.kind === 'video' ? 'video' : 'image');
        }}>Use as prompt</Button>}
      </div>)}
      <Button size="small" tone="line" disabled={working} onClick={() => setMessages([])}>Clear chat</Button>
    </div>}
    <Request key={active} {...props} mode={active} messages={messages} setMessages={setMessages} />
  </section>;
}

function Request({ host, mode, messages, setMessages, preview, prompt, setPrompt, select, working, setWorking }:
  ComposeProps & { mode: Mode; messages: ChatMessage[]; setMessages(messages: ChatMessage[]): void }) {
  useLive(sources);
  const [note, setNote] = useState('');
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const talking = mode === 'chat';
  const reference = preview?.original;
  const from = 'plugins/' + host.id;
  const draft = useDraft({
    kind: mode === 'video' ? 'video' : 'image', from,
    filter: model => !talking && accepts(model, reference),
  });
  const model = draft.model;
  const source = talking ? talkers()[0] : model && providerById(model.provider);
  const small = model?.provider === pixelArt.provider;
  const example = small ? 'Orange fox under a white moon' : host.example;

  async function send() {
    const words = prompt.trim();
    if (control.current || !words || !source || !isOn(source.id)) return;
    const request = new AbortController();
    const { signal } = request;
    control.current = request;
    setWorking(true);
    try {
      if (talking) {
        setNote('Waiting for ' + source.name);
        const file = preview?.input;
        const context = file ? `The selection is a ${file.width} × ${file.height} ${file.kind}. You cannot see its contents.` : 'There is no selection.';
        const turn: ChatMessage[] = [...messages.slice(-18), { role: 'user', content: words }];
        const answer = await chat([{
          role: 'system', content: `Help prepare artwork for ${host.name}. ${context} You only advise. Never claim to run tools or see files. For an edit request, reply with a short generation prompt. Here are the actual transfer steps. ${host.steps.join(' ')} ${host.undo}`,
        }, ...turn], [], signal);
        signal.throwIfAborted();
        if (!answer.content.trim()) throw Error('The assistant returned no text. Try a different question or text model.');
        setMessages([...turn, { role: 'assistant', content: answer.content.trim() }]);
        setPrompt('');
      } else if (model) {
        const media = input(reference);
        const attachment = !media ? {} : reference?.kind === 'video' ? { video: media }
          : model.slots.start && !model.slots.references?.required ? { start: media } : { references: [media] };
        const settings = draft.request(words, attachment);
        if (!settings) return;
        setNote('Waiting for ' + model.name);
        const result = await run(settings, from, { signal, onStatus: text => { if (!signal.aborted) setNote(text); } });
        signal.throwIfAborted();
        if (result?.status === 'done') select(result.id);
      }
    } catch (error) {
      if (!signal.aborted) toast((error as Error).message, { bad: true });
    } finally {
      control.current = null;
      setNote('');
      setWorking(false);
    }
  }

  return <>
    <textarea className="input" value={prompt} rows={3} disabled={working} aria-label={talking ? 'Message' : 'Prompt'}
      placeholder={talking ? 'Ask for a prompt or help with the transfer' : example}
      onChange={event => setPrompt(event.target.value)} />
    {!working && <button type="button" className="plugin-example" onClick={() => setPrompt(example)}>Try “{example}”</button>}
    {talking ? <p className="dim small">Chat sends this conversation and the selection’s size and type to {source?.name ?? 'your text model'}. The file stays here.</p>
      : <>
        <p className="small dim">{reference ? 'Uses the selected ' + (reference.kind === 'video' ? 'clip' : 'original picture') + ' as input.' : 'Starts from text alone.'} Results are saved in Library.</p>
        {!working && model && <div className="row wrap"><ModelChip draft={draft} /><SettingChips draft={draft} /></div>}
        {small && <p className="small dim">Draws a 16 × 16 sprite here. Use up to 12 English words. First use downloads up to 50 MB.</p>}
        {!working && source && isOn(source.id) && <InputStatus draft={draft} />}
      </>}
    {!talking && source && !isOn(source.id) && <p className="small dim">
      {source.needs === 'key' ? 'Add your ' + source.name + ' key to generate.' : 'Connect ' + source.name + ' to generate.'}
    </p>}
    {source && !source.local && <p className="small dim">{source.name} may charge for this request. {reference && !talking && 'Your original file will be sent after approval.'}</p>}
    {working ? <div className="row wrap" role="status"><Spinner /><span className="grow">{note}</span>
      <Button onClick={() => { control.current?.abort(); setNote('Stopping'); }}>Stop</Button></div>
      : !source || !isOn(source.id)
        ? <Button onClick={() => askForSource(talking ? 'Connect a text model to use chat.' : 'Connect a model that accepts this input.', source?.id)}>
          {talking ? 'Set up chat' : 'Set up a model'}
        </Button>
        : <Button tone="lime" disabled={!prompt.trim()} onClick={() => void send()}>
          {talking ? <MessageCircle size={16} /> : <Sparkles size={16} />}
          {talking ? 'Send message' : mode === 'video' ? 'Generate clip' : 'Generate picture'}
        </Button>}
  </>;
}
