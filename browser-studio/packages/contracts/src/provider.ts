import type { GenerateRequest, MediaResult, ModelSpec } from './model.ts';

/** What a service handed back after accepting a job. Enough to collect the result after the page was closed. */
export type JobHandle = Record<string, string>;

export interface ProviderContext {
  /** The user's own key, or empty when the source needs none. */
  key: string;
  /** Address of a server the user runs, for sources that have one. */
  url: string;
  signal?: AbortSignal;
  /** Short plain words about what is happening now. */
  onStatus?: (text: string) => void;
  /** Called as soon as the service accepts a job, before waiting, so a paid job is never lost. */
  onAccepted?: (handle: JobHandle) => void;
  /** Browser review for text or dubbing sent separately from generation. */
  approveTransfer?: (model: string, summary: string) => boolean;
  /** A launcher image may cost money. Ask once immediately before each submission. */
  approveImage?: (service: string, model: string, prompt: string) => boolean;
  /** Supplied by the page so providers stay independent of the on-device package. */
  speak?: (options: { text: string; voice: string; speed: number; signal?: AbortSignal; onStatus?: (text: string) => void }) => Promise<Blob>;
  makeSprite?: (options: { prompt: string; seed: number; signal?: AbortSignal; onProgress: (percent: number, label: string) => void }) => Promise<Blob>;
  fetch?: typeof fetch;
  /** Pause between status checks. Tests set it to 0. */
  pause?: number;
}

export interface ChatMessage { role: 'system' | 'user' | 'assistant' | 'tool'; content: string; tool_calls?: ChatToolCall[]; tool_call_id?: string }
export interface ChatToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
export interface ChatTool { name: string; description: string; parameters: Record<string, unknown> }

export interface Provider {
  id: string;
  name: string;
  about: string;
  /** `none` runs in this browser. `key` uses the user's key. `url`: a server the user runs. `runner`: the helper that comes with this app. */
  needs: 'none' | 'key' | 'url' | 'runner';
  /** True when the media never leaves the user's computer. */
  local: boolean;
  /** Works on a static page. False means the helper has to be running. */
  inBrowser: boolean;
  keyPage?: string;
  defaultUrl?: string;
  makes: ('image' | 'video' | 'audio' | 'text')[];
  models(context: ProviderContext, onTextModels?: (ids: string[]) => void): Promise<ModelSpec[]>;
  /** Fills in the settings of a `partial` model. */
  describe?(model: ModelSpec, context: ProviderContext): Promise<ModelSpec>;
  generate(request: GenerateRequest, context: ProviderContext): Promise<MediaResult[]>;
  /** Collects a job that was accepted earlier. */
  resume?(handle: JobHandle, context: ProviderContext): Promise<MediaResult[]>;
  chat?(messages: ChatMessage[], tools: ChatTool[], model: string, context: ProviderContext): Promise<ChatMessage>;
  chatModel?: string;
}

/** An error whose message is written for the person using the app. */
export class PlainError extends Error {
  /** True when the service may already have started, and charged for, the job. */
  maybeCharged: boolean;
  constructor(message: string, maybeCharged = false) { super(message); this.name = 'PlainError'; this.maybeCharged = maybeCharged; }
}
