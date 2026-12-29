import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/gpu/starter-install/route";

const { progress, target, address, refusal } = vi.hoisted(() => ({
  progress: vi.fn(async () => ({ state: "available" })),
  target: vi.fn(() => ({ kind: "install" })),
  address: vi.fn(() => "http://127.0.0.1:8188"),
  refusal: vi.fn((): string | null => null),
}));
vi.mock("@/server/gpu/starter-install", () => ({ starterProgress: progress }));
vi.mock("@/server/gpu/target", () => ({ gpuTargetFor: target, targetUrl: address }));
vi.mock("@/server/gpu/gate", () => ({ interactiveRefusal: refusal }));

function request(headers: Record<string, string> = {}, host = "localhost:3333") {
  const origin = "http://" + host;
  return new Request(origin + "/api/gpu/starter-install", { headers: { host, origin, ...headers } });
}

afterEach(() => vi.clearAllMocks());
describe("local model installer access", () => {
  it("does no work on read and requires a specific browser action", async () => {
    expect((await GET(request())).status).toBe(200);
    expect(progress).toHaveBeenCalledWith("status");
    expect((await POST(request())).status).toBe(400);
    expect((await POST(request({ origin: "", "x-studio-action": "install" }))).status).toBe(400);
    expect((await POST(request({ "x-studio-action": "download-file" }))).status).toBe(400);
    expect(progress).toHaveBeenCalledTimes(1);
    expect((await POST(request({ "x-studio-action": "install" }))).status).toBe(200);
    expect(progress).toHaveBeenLastCalledWith("install", undefined);
    expect((await POST(request({ "x-studio-action": "stop", "x-studio-run": "example-job" }))).status).toBe(200);
    expect(progress).toHaveBeenLastCalledWith("stop", "example-job");
  });

  it("refuses other sites, remote installations, shared accounts and non-browser requests", async () => {
    const headers = { "x-studio-action": "install" };
    refusal.mockReturnValueOnce("Open the studio here.");
    expect((await POST(request(headers))).status).toBe(403);
    for (const kind of ["none", "computer", "account"]) {
      target.mockReturnValueOnce({ kind });
      expect((await POST(request(headers))).status).toBe(403);
    }
    address.mockReturnValueOnce("https://example.org");
    expect((await POST(request(headers))).status).toBe(403);
    expect((await POST(request(headers, "example.org"))).status).toBe(403);
    expect((await GET(request({ host: "example.org" }))).status).toBe(403);
    expect((await GET(request({ authorization: "" }))).status).toBe(403);
    expect(progress).not.toHaveBeenCalled();
  });
});

it("only permits the predefined second pack and applies the same local access rules", async () => {
  const url = "http://localhost:3333/api/gpu/starter-install";
  for (const name of ["other","https://example.com",""]) {
    const r = new Request(url + "?pack=" + name, request({ "x-studio-action": "install" }));
    expect((await POST(r)).status).toBe(400);
  }
  expect(progress).not.toHaveBeenCalled();
  const video = new Request(url + "?pack=video", request({ "x-studio-action": "install" }));
  expect((await GET(video)).status).toBe(200);
  expect(progress).toHaveBeenCalledWith("status", undefined, "video");
  expect((await POST(video)).status).toBe(200);
  expect(progress).toHaveBeenLastCalledWith("install", undefined, "video");
});
