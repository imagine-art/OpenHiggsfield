import { connection } from "next/server";
import { requestViewer } from "@/server/auth";
import { addProject, communityFeed, removeProject } from "@/server/community";

export async function GET(request: Request) {
  await connection();
  return communityFeed(requestViewer(request));
}

export async function POST(request: Request) {
  return addProject(requestViewer(request), await request.json().catch(() => null));
}

export async function DELETE(request: Request) {
  return removeProject(requestViewer(request), await request.json().catch(() => null));
}
