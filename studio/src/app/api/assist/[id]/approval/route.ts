import { after } from "next/server";
import { z } from "zod";
import { answerStudioApproval, AssistBusyError } from "@/server/assist/agent";

const Body = z.object({ approve: z.boolean(), cardId: z.string().min(1).max(80) });

/** Approve (run) or decline the plan on the thread's approval card; the agent then carries on. */
export async function POST(request: Request, ctx: RouteContext<"/api/assist/[id]/approval">) {
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Choose a decision on the current approval card." }, { status: 400 });
  try {
    const { thread, done } = await answerStudioApproval(id, parsed.data.cardId, parsed.data.approve);
    after(() => done);
    return Response.json(thread);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: e instanceof AssistBusyError ? 409 : 404 });
  }
}
