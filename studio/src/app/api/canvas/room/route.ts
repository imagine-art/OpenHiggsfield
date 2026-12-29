import { requestViewer } from "@/server/auth";
import { RoomError, roomRequest } from "@/server/canvas-room";

const headers = { "Cache-Control": "private, no-store" };

/** Room credentials travel only in the request body, including for reads. */
export async function POST(request: Request) {
  try {
    const viewer = requestViewer(request);
    const body = await request.json().catch(() => null);
    return Response.json(roomRequest(viewer, body), { headers });
  } catch (err) {
    if (!(err instanceof RoomError)) throw err;
    return Response.json({ error: err.message }, { status: err.status, headers });
  }
}
