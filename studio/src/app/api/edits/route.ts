import { connection } from "next/server";
import { deletedEdit, editOwner, listEdits, writeEdit } from "@/server/edits";

export async function GET(request: Request) {
  await connection();
  const owner = editOwner(request);
  return owner instanceof Response ? owner : Response.json({ items: listEdits(owner), removed: deletedEdit(owner) });
}

export async function POST(request: Request) {
  return writeEdit(request, "create");
}
