export type Bind = { node: string; field: string; template?: string };
export type SetField = { node: string; field: string; value: unknown };
export type Option = { value: unknown; label: string; sets?: SetField[] };
export type Input = {
  id: string;
  type: "text" | "textarea" | "number" | "slider" | "select" | "toggle" | "seed" | "image" | "video" | "audio";
  label: string;
  help?: string;
  default?: unknown;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: Option[];
  gallery?: boolean;
  /** selects: several options at once, in the order picked; templates get them joined */
  multiple?: { max?: number; join?: string; prefix?: string; suffix?: string; ordered?: boolean };
  /** image inputs: the image input this one is painted over in the web UI (a white-on-black mask) */
  paint?: string;
  limits?: { max_mb?: number; seconds?: [number, number] };
  bind?: Bind[];
};
export type Preset = { id: string; label: string; sets: SetField[] };
export type App = { id: string; inputs: Input[]; presets?: Preset[] };

const FILE_TYPES = new Set(["image", "video", "audio"]);

export function isFileInput(input: Input): boolean {
  return FILE_TYPES.has(input.type);
}
