// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
// Includes Massless by Chuck Crawley (MIT). See public/vendor/openhiggsfield/massless.txt.
export interface FileSpec {
  url: string;
  size: number;
  sha256: string;
}
type Progress = (fraction: number, label: string) => void;
interface Tensor {
  data: Float32Array;
  dispose(): void;
}
export interface ModelSession {
  backend: "wasm";
  ort: { Tensor: new (type: "float32" | "int64", data: Float32Array | BigInt64Array, dims: number[]) => Tensor };
  session: { outputNames: string[]; run(inputs: Record<string, Tensor>): Promise<Record<string, Tensor>> };
}
export const RUNTIME: { lib: FileSpec; wasm: FileSpec };
export function mb(bytes: number): string;
export function fetchVerified(file: FileSpec, label: string, progress: Progress, localFiles?: File[], signal?: AbortSignal): Promise<ArrayBuffer>;
export function withModel<T>(model: { name: string; files: { wasm: FileSpec } }, run: (entry: ModelSession) => Promise<T>, progress: Progress, localFiles?: File[]): Promise<T>;
