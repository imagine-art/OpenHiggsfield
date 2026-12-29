// node scripts/check-editor-recovery.mjs [--run DEMO_PORT | --source SOURCE_PORT]
// Use a disposable local studio. Without flags we verify the recorded proof offline.
import { assert, runRecovery } from "./editor-recovery-tools.mjs";

await runRecovery("editor", [
  "index.tsx", "editor.css", "requests.ts", "projects.tsx",
], ["retry", "conflict", "reopened", "missing"], async ({ page, button, card, store, result, snap, origin }) => {
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  const timeline = page.locator(".timeline-editor");
  const read = (id) => store("/api/edits/" + id);
  const saved = () => timeline.getByText("Saved", { exact: true }).first().waitFor();
  const id = () => new URL(page.url()).searchParams.get("id");
  await page.goto(origin + "/editor");
  await button("Add from Library").waitFor();
  await timeline.locator("input[type=file][multiple]").first().setInputFiles(card);
  await timeline.locator(".clip-image").waitFor();
  await page.waitForURL(/\/editor\?id=/);
  await saved();
  result.original = id();
  const path = "/api/edits/" + result.original;
  const initial = await read(result.original);
  result.asset = initial.doc.clips[0].assetId;
  result.first = initial.revision;
  // Interrupt one write. Only a successful retry can advance the persisted revision.
  await page.route(origin + path, (route) => {
    assert.equal(route.request().method(), "PATCH");
    return route.fulfill({ status: 503, json: { error: "Storage is busy. Please try again." } });
  }, { times: 1 });
  await name.fill("Still water");
  await button("Retry save").waitFor();
  result.interrupted = (await read(result.original)).revision;
  await snap("retry");
  await button("Retry save").click();
  await saved();
  const retried = await read(result.original);
  result.retried = [retried.revision, retried.name];
  // A different tab legitimately saves another title while this timeline is open.
  await store(path, { revision: retried.revision, name: "Distant bank" });
  const conflict = page.waitForResponse((r) => r.url() === origin + path && r.status() === 409);
  await name.fill("Shallow pool");
  await conflict;
  await button("Save a copy").waitFor();
  await button("Reload saved edit").waitFor();
  await snap("conflict");
  await button("Save a copy").click();
  await page.waitForURL((url) => url.searchParams.get("id") && url.searchParams.get("id") !== result.original);
  await saved();
  result.copy = id();
  await page.reload();
  await timeline.locator(".clip-image").waitFor();
  result.reopenedTitle = await name.inputValue();
  await snap("reopened");
  const remote = await read(result.original), copy = await read(result.copy);
  result.saved = [remote.name, remote.revision, copy.name, copy.revision];
  result.assets = [remote, copy].map(({ doc }) => doc.clips.map((c) => c.assetId));
  await page.goto(origin + "/editor?id=gone-" + result.original.slice(-7));
  await button("Retry").waitFor();
  await snap("missing");
  await page.getByRole("link", { name: "Recent edits" }).click();
  await page.getByRole("link", { name: /Shallow pool/ }).first().waitFor();
  result.returned = new URL(page.url()).search;
}, (r) => {
  assert(r.original && r.copy && r.original !== r.copy && r.asset);
  assert.equal(r.interrupted, r.first);
  assert.deepEqual(r.retried, [r.first + 1, "Still water"]);
  assert.deepEqual(r.saved, ["Distant bank", r.first + 2, "Shallow pool (copy)", 1]);
  assert.equal(r.reopenedTitle, r.saved[2]);
  assert.deepEqual(r.assets, [[r.asset], [r.asset]]);
  assert.equal(r.returned, "");
});
