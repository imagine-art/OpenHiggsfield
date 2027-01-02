export type MediaKind = 'image' | 'video' | 'audio';

/** A setting with a fixed list of values. `key` is the name the service itself uses. */
export interface Choice { key: string; values: string[]; initial?: string; /** Send as a number instead of text. */ numeric?: boolean; /** What to show instead of a value, such as a voice's name. */ labels?: Record<string, string> }
/** A place where the user's own media goes in. */
export interface Slot { key: string; accept: MediaKind; max: number; required: boolean; /** Send a list even for one file. */ list: boolean }

/**
 * One model of one service, described well enough to draw its controls and to send a request.
 * Services publish their models as data, so the app never lists models by hand.
 */
export interface ModelSpec {
  id: string;
  provider: string;
  name: string;
  maker: string;
  output: MediaKind;
  about: string;
  draftKey?: string;
  promptKey?: string;
  promptRequired: boolean;
  promptMax?: number;
  aspect?: Choice;
  resolution?: Choice;
  duration?: Choice;
  /** Name of the on/off switch for generated sound. */
  sound?: string;
  seed?: string;
  voice?: Choice;
  /** The sound file to ask for when a speech model cannot make an MP3. */
  soundFile?: 'wav' | 'pcm';
  /** Anything else with fixed values, such as a style or a file format. */
  extras: (Choice & { label: string })[];
  slots: { start?: Slot; end?: Slot; references?: Slot; video?: Slot; audio?: Slot };
  /** Its settings are read from the service when it is picked, because the list does not carry them. */
  partial?: boolean;
}

export interface MediaInput { blob: Blob; name?: string; /** Local lineage, removed before provider submission. */ assetId?: string }

export interface GenerateRequest {
  model: ModelSpec;
  prompt: string;
  aspect?: string;
  resolution?: string;
  duration?: string;
  sound?: boolean;
  seed?: number;
  voice?: string;
  extras?: Record<string, string>;
  start?: MediaInput;
  end?: MediaInput;
  references?: MediaInput[];
  video?: MediaInput;
  /** Optional local motion guide. White in a frame marks the area to regenerate. */
  mask?: MediaInput;
  audio?: MediaInput;
}
export interface MediaResult { kind: MediaKind; blob: Blob }
