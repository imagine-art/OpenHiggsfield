import { ClickToAdBody, failure, readBody, runClickToAd } from "@/server/marketing";

/** Click to Ad: a 9:16 voiced ad with captions from a product kit and a style. */
export async function POST(request: Request) {
  const body = await readBody(request, ClickToAdBody, "Choose a saved item or paste a product link");
  if (body instanceof Response) return body;
  try {
    return Response.json(await runClickToAd(body, request), { status: 201 });
  } catch (e) {
    return failure(e);
  }
}
