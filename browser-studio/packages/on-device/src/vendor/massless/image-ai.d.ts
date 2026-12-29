export function runJob<T>(type: 'transcribe' | 'depth' | 'remove-bg' | 'upscale' | 'erase', payload: object, options?: { signal?: AbortSignal; transfer?: Transferable[]; onProgress?: (fraction: number, label: string) => void }): Promise<T>;
export function downloadNote(model: string): Promise<{ bytes: number; text: string }>;
export function clearModels(): Promise<boolean>;
export function hasWebGPU(): Promise<boolean>;
