import type { PluginID } from '../../kit/plugin-links.ts';

export type HostID = PluginID;
export type Files = Record<string, string | Uint8Array>;
export interface HostInput {
  title: string;
  width: number;
  height: number;
  seconds: number;
  kind: 'image' | 'video';
  filename: 'artwork.png' | 'artwork.mp4';
  bytes: Uint8Array;
  pixels?: Uint8ClampedArray;
}
export interface Host {
  id: HostID;
  name: string;
  summary: string;
  example: string;
  steps: string[];
  undo: string;
  video?: boolean;
  maxSide?: number;
  preview?: (pixels: Uint8ClampedArray) => Uint8ClampedArray;
  setup?: Files;
  build: (input: HostInput) => Promise<Files>;
}
