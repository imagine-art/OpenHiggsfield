import { connection } from "next/server";
import { requestViewer } from "@/server/auth";
import { communityMedia } from "@/server/community";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  return communityMedia(requestViewer(request), request, (await params).id);
}
