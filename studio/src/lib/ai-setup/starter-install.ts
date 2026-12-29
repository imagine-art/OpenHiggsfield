// Exact compact pack size, checked against the three pinned files by the installer test.
export const compactBytes = 12_168_299_735;

export type StarterState = "available" | "external" | "checking" | "downloading" | "finished" | "stopped" | "failed";

export interface InstallProgress {
  state: StarterState;
  message: string;
  total: number;
  downloaded: number;
  remaining: number;
  run?: string;
}

export const activeInstall = (state?: StarterState) => state === "checking" || state === "downloading";
export const installSize = (bytes: number) => bytes >= 1e9 ? (bytes / 1e9).toFixed(bytes < 10e9 ? 2 : 1) + " GB" : Math.ceil(bytes / 1e6) + " MB";
