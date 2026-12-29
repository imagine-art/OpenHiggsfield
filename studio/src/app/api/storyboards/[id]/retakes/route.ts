import { z } from "zod";
import { reviewedRun } from "@/server/paid-review";
import { bodyTooBig, guestRun, onceForAccount, runAccountTool, toolViewer, toolWishes } from "@/server/account-tool-run";
import { planRetake, startRetake } from "@/server/storyboard";
import { refusedRun } from "@/server/connect-refusal";
import { once } from "@/server/shorts-schemas";

const id = z.string().min(1).max(64);
const Body = z.object({ frameId: id, previousId: id.optional(), requestId: id });

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const viewer = toolViewer(request);
  if (viewer.kind === "guest") return guestRun();
  const big = bodyTooBig(request);
  if (big) return big;
  const wishes = viewer.kind === "account" ? await toolWishes(request) : {};
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Choose a frame to retry." }, { status: 400 });
  const input = parsed.data;
  const { id: batchId } = await ctx.params;
  const scope = "storyboard-retake:" + batchId;
  if (viewer.kind === "owner") {
    try {
      const result = await once(scope, input.requestId, () =>
        reviewedRun(request, { ...input, batchId }, () => startRetake(batchId, planRetake(batchId, input))));
      return Response.json(result, { status: 201 });
    } catch (e) {
      return refusedRun(e, request);
    }
  }
  let plan: ReturnType<typeof planRetake>;
  return onceForAccount(viewer.account, scope, input.requestId, () =>
    runAccountTool(request, viewer.account, {
      tool: "storyboard", ...wishes,
      // The request accepts only IDs. planRetake can read only this account's original board.
      files: [],
      plan: () => {
        plan = planRetake(batchId, input);
        return [{ request: plan.request, deps: plan.after ? 1 : 0 }];
      },
      start: () => startRetake(batchId, plan),
    }),
    ({ value, gpuWarning }) => Response.json({ ...value, ...(gpuWarning && { gpuWarning }) }, { status: 201 }),
  );
}
