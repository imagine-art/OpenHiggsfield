import type { ComponentType } from "react";

export interface UiModule {
  id: string;
  title: string;
  Component: ComponentType;
  /** Lower numbers come first in the tab bar. */
  order?: number;
}

const found = import.meta.glob<{ default: UiModule }>("./modules/*/index.tsx", { eager: true });

export const modules: UiModule[] = Object.values(found)
  .map((m) => m.default)
  .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.title.localeCompare(b.title));
