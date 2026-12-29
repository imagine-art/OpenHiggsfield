import { ToolBoxSkeleton, ToolHeroSkeleton, ToolSkeleton } from "@/components/skeletons";

/** Content Factory's bar, opening words and composer, where the page draws them. */
export default function Loading() {
  return (
    <ToolSkeleton title="Content Factory">
      <div className="mx-auto w-full max-w-[1240px] min-w-0 flex-1 px-4 pb-16 sm:px-6">
        <ToolHeroSkeleton
          className="mx-auto max-w-[660px] pt-16 sm:pt-[11vh]"
          subClassName="mx-auto mt-2 max-w-[520px] text-body text-muted-foreground"
          heading="Turn one idea into a video series"
          sub="Choose a style or add a reference. Edit the pacing, shots and narration before you make your first episode."
        >
          <ToolBoxSkeleton className="mt-7 h-[526px] sm:h-[408px]" />
        </ToolHeroSkeleton>
      </div>
    </ToolSkeleton>
  );
}
