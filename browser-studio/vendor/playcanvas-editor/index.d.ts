import type { EventHandler } from 'playcanvas';
export declare function registerViewport(editor: EventHandler & {
  readonly signal: AbortSignal;
  api: { globals: { history: { add: (action: { name: string; undo(): void; redo(): void }) => void } } };
  emit: EventHandler['fire'];
  method: (name: string, callback: (...args: any[]) => unknown) => void;
  call: (name: string, ...args: any[]) => unknown;
}): void;
