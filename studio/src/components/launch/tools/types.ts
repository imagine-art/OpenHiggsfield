import type { LaunchMode } from "@/lib/launch-draft";

// Hero spacing at the desktop and phone design widths. Longer localized text can grow.
export type HeroMetrics = [top: number, heading: number, paragraph: number, action: number, width: number, height: number, size: number];
export interface ToolPage {
  slug: string;
  title: string;
  detail: string;
  example: string;
  aspect: string;
  mode: LaunchMode;
  clip?: "clip" | "remove";
  href?: string;
  label?: string;
  desktop: HeroMetrics;
  mobile: HeroMetrics;
}
