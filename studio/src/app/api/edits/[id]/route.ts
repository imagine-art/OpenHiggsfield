import { connection } from "next/server";
import { editOwner, openEdit, missingEdit, writeEdit } from "@/server/edits";

type Context = RouteContext<"/api/edits/[id]">;

export async function GET(request: Request, ctx: Context) {
  await connection();
  const owner = editOwner(request);
  if (owner instanceof Response) return owner;
  const project = openEdit(owner, (await ctx.params).id);
  return project ? Response.json(project) : missingEdit();
}

export async function PATCH(request: Request, ctx: Context) {
  return writeEdit(request, "update", (await ctx.params).id);
}

export async function DELETE(request: Request, ctx: Context) {
  return writeEdit(request, "delete", (await ctx.params).id);
}
