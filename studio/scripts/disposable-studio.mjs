// Run only against an isolated, credential-free studio bound to a local IPv4 port.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

export async function disposableStudio() {
  const [flag, port] = process.argv.slice(2);
  assert.ok(flag === "--disposable" && /^\d+$/.test(port) && +port > 0 && +port < 65536);
  const endpoints = execFileSync("lsof", ["-nP", "-iTCP:" + port, "-sTCP:LISTEN", "-Fn"], { encoding: "utf8" }).split("\n").filter(x => x.startsWith("n"));
  assert.deepEqual(endpoints, ["n127.0.0.1:" + port]);
  const origin = "http://127.0.0.1:" + port;
  async function local(path, method = "GET", body) {
    assert.ok(path.startsWith("/api/") && !path.includes(".."));
    const response = await fetch(origin + path, { method, redirect: "error", headers: { origin, "content-type": "application/json" },
      body: body == null ? undefined : JSON.stringify(body) });
    assert.ok(response.ok, method + " " + path + " returned " + response.status);
    return response.status === 204 ? null : response.json();
  }
  const me = await local("/api/auth/me");
  const settings = await local("/api/settings");
  const chat = await local("/api/chat/me");
  assert.ok(me.owner && !me.passwordSet && !me.publicSignup && chat.owner && !chat.key && !chat.mature && !settings.settings.some(s => s.secret && s.isSet));
  return { origin, local };
}

/** Keep the development worker's initial connection but ignore unrelated code reloads during QA. */
export async function stableDevelopmentPage(page) {
  if (process.env.FUOBE_DEV_REVIEW !== "1") return;
  await page.routeWebSocket("**/_next/hmr?*", socket => {
    socket.connectToServer().onMessage(message => {
      let kind;
      if (typeof message === "string") try { kind = JSON.parse(message).type; } catch {}
      if (!["building", "built", "turbopack-message", "reloadPage"].includes(kind)) socket.send(message);
    });
  });
}
