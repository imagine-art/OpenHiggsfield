// node scripts/check-layers-recovery.mjs [--run DEMO_PORT | --source SOURCE_PORT]
// Use a disposable local studio. Without flags we verify the recorded proof offline.
import { assert, runRecovery } from "./editor-recovery-tools.mjs";

await runRecovery("layers", [
  "projects-view.tsx", "layers-editor.tsx", "layers-panel.tsx", "top-bar.tsx", "use-layers.ts",
], ["list", "retry", "reopened", "missing"], async ({ page, button, card, store, result, snap, origin, width }) => {
  const ready = async () => {
    if (width === 390) await button("Edit layers").click();
    await page.getByRole("img", { name: /^Canvas,/ }).first().waitFor();
    await button("Select layer Original image").click();
    const transform = page.getByRole("button", { name: /^Opacity, position and size/ }).first();
    if (await transform.getAttribute("aria-expanded") !== "true") await transform.click();
    return page.getByRole("slider", { name: "Opacity", exact: true });
  };
  const list = origin + "/api/layers";
  const busy = (route) => route.fulfill({ status: 503, json: { error: "Storage is busy. Please try again." } });
  await page.route(list, busy);
  await page.goto(origin + "/layers");
  await button("Reload projects").scrollIntoViewIfNeeded();
  await snap("list");
  await page.unroute(list, busy);
  const [loaded] = await Promise.all([page.waitForResponse((r) => r.url() === list && r.ok()), button("Reload projects").click()]);
  result.recovered = loaded.status();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("Upload Media").click()]);
  await chooser.setFiles(card);
  await page.waitForURL((url) => /^\/layers\/[\w-]+$/.test(url.pathname));
  const slider = await ready();
  const path = new URL(page.url()).pathname;
  const read = async () => (await store("/api" + path)).doc.nodes[0];
  const original = await read();
  result.original = original.src;
  // Persist through a transient error. Keep all automatic retries blocked until we test the button.
  let blocked = true;
  await page.route(origin + "/api" + path, (route) => {
    const request = route.request();
    if (request.method() === "PATCH" && blocked && request.postDataJSON().doc) return busy(route);
    return route.fallback();
  });
  await slider.press("ArrowLeft");
  await button("Not saved. Retry now").waitFor();
  result.interrupted = (await read()).opacity ?? 1;
  await snap("retry");
  blocked = false;
  await button("Not saved. Retry now").click();
  await page.getByRole("status").filter({ hasText: /^Saved/ }).first().waitFor();
  result.saved = (await read()).opacity;
  await page.reload();
  const reopened = await ready();
  await reopened.waitFor();
  result.opacity = await reopened.getAttribute("aria-valuenow");
  result.restored = (await read()).src;
  await snap("reopened");
  await page.goto(origin + path.replace(/\/layers\/.../, "/layers/zzz"));
  const back = page.getByRole("link", { name: "Back to Layers" });
  await back.waitFor();
  await snap("missing");
  await back.click();
  await page.waitForURL(origin + "/layers");
  await page.locator('a[href="' + path + '"]').first().waitFor();
  result.returned = new URL(page.url()).pathname;
}, (r) => {
  assert.equal(r.recovered, 200);
  assert.equal(r.interrupted, 1);
  assert.equal(r.saved, 0.99);
  assert.equal(r.opacity, "99");
  assert(r.original && r.original === r.restored);
  assert.equal(r.returned, "/layers");
});
