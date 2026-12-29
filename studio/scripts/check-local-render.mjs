// --real starts one job. Use only with an isolated, loopback-only owner server and verified, installed weights.
// --resume visits a previous job without submitting anything. Without switches the checker stays offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { chromium } from "playwright-core";

const [kind, command, port, ...extra] = process.argv.slice(2);
assert(["image", "video"].includes(kind) && extra.length === 0);
const video = kind === "video";
const model = video ? "oss-wan21-compact" : "oss-z-image-turbo";
const prompt = video
  ? "A bright yellow sailboat glides across a turquoise bay, sail billowing, rippling water in the afternoon sun. Steady wide view."
  : "A handmade orange paper lighthouse on a rocky island with teal waves, tiny silver seagulls and layered cut paper clouds, warm low sunlight, crisp detailed diorama photography.";
const dir = "coverage/local-render-" + kind + "/";
const file = dir + (video ? "bay.mp4" : "lighthouse.png");
const hash = data => createHash("sha256").update(data).digest("hex");
const save = (name, data) => writeFileSync(dir + name + ".json", JSON.stringify(data, null, 2) + "\n");
const read = name => JSON.parse(readFileSync(dir + name + ".json", "utf8"));
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));

if (command) {
  assert(["--real", "--resume"].includes(command) && /^\d+$/.test(port));
  mkdirSync(dir, { recursive: true });
  const origin = "http://127.0.0.1:" + port;
  async function get(path, binary = false) {
    assert(/^\/api\/[\w./-]+$/.test(path));
    const response = await fetch(origin + path, { redirect: "error" });
    assert(response.ok, path + " failed with " + response.status);
    return binary ? Buffer.from(await response.arrayBuffer()) : response.json();
  }
  const status = await get("/api/status");
  assert.equal(status.demoMode, "off");
  assert.equal(status.engineMode, "open");
  assert(!status.pool && !status.remote && !status.ownerGpu && !status.viewer);
  assert(status.providers.comfyui.configured);
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const page = await browser.newPage({viewport:{width:1440,height:900}, serviceWorkers:"block", reducedMotion:"reduce"});
  const shot = async name => page.screenshot({path:dir + name + ".png", animations:"disabled"});
  const realJob = url => url.pathname === "/api/generations" && url.searchParams.get("preview") !== "1";
  let sent = false;
  page.setDefaultTimeout(30000);
  await page.route("**/*", route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (["GET","HEAD"].includes(req.method())) return route.continue();
    if (req.method() !== "POST") return route.abort();
    if (url.pathname === "/api/gpu/check") return route.continue();
    if (url.pathname !== "/api/generations" || command !== "--real") return route.abort();
    const body = req.postDataJSON();
    if (body?.modelId !== model || body.prompt !== prompt || (body.count ?? 1) !== 1) return route.abort();
    if (realJob(url)) {
      if (sent) return route.abort();
      sent = true;
    }
    return route.continue();
  });
  try {
    if (command === "--real") {
      await page.goto(origin,{waitUntil:"domcontentloaded"});
      const card = page.locator('section[aria-labelledby="first-model-title"]');
      const reopen = page.getByRole("button", {name:"Set up a local model"});
      await card.or(reopen).first().waitFor();
      if (await reopen.isVisible()) await reopen.click();
      await card.getByRole("button", {name:video?"Choose a model":"Best model for my computer"}).click();
      if (video) await card.getByText(/Set up video/).click();
      const open = card.getByRole("link",{name:video?"Open Video":/Open in Image with Z-Image Turbo/i});
      await open.waitFor();
      await shot("setup");
      await open.click();
      await page.waitForURL(origin + "/" + kind + "?model=" + model);
      await page.getByRole("button", {name:video?/^Model: Wan 2.1 Compact/:/^Model: Z-Image Turbo/}).first().waitFor();
      const input = page.getByRole("textbox",{name:"Prompt",exact:true}).first();
      await input.fill(prompt);
      await delay(800);
      await shot("composer");
      const started = Date.now();
      const [res] = await Promise.all([
        page.waitForResponse(r => r.request().method() === "POST" && realJob(new URL(r.url())), {timeout:180000}),
        page.getByRole("button",{name:"Generate",exact:true}).first().click()
      ]);
      const body = await res.json();
      assert.equal(res.status(),201,body.error);
      assert.equal(body.items.length,1);
      const id = body.items[0].id;
      save("job",{id,started,model,prompt});
      console.log("Submitted in the studio",kind,id);
      await shot("pending");
      // The server owns the running job. Release the composer's GPU resources
      // while the model runs on the same computer.
      await page.goto("about:blank");
    }
    const {id,started,model:selected,prompt:words} = read("job");
    assert.equal(selected, model);
    assert.equal(words, prompt);
    let job;
    const end = Date.now()+3600000;
    do {
      job = await get("/api/generations/" + id);
      assert.equal(job.modelId,model);
      assert.equal(job.provider,"comfyui");
      assert.equal(job.prompt,prompt);
      if (job.status === "succeeded") break;
      assert(["queued","running"].includes(job.status), job.error || job.status);
      assert(Date.now() < end,"Still running. Use --resume to check this job.");
      console.log(new Date().toISOString(),job.status,job.progress);
      await delay(5000);
    } while (true);
    assert(!job.costUsd);
    const url = job.outputs[0].url;
    assert.match(url,/^\/api\/files\//);
    const bytes = await get(url,true);
    writeFileSync(file,bytes);
    const seconds = ((job.completedAt || Date.now()) - started)/1000;
    const proof = {id,model,prompt,kind,provider:job.provider,seconds,url,sha:hash(bytes),file,bytes:bytes.length};
    save("render",proof);
    await page.goto(origin + "/library?open=" + encodeURIComponent(id),{waitUntil:"domcontentloaded"});
    const media = page.locator((video?"video":"img")+'[src*="'+url+'"]:visible').last();
    await media.waitFor();
    if (video) {
      proof.playback = await media.evaluate(async player => {
        player.muted = true;
        await player.play();
        await new Promise(resolve=>setTimeout(resolve,500));
        player.pause();
        return {time:player.currentTime,duration:player.duration,width:player.videoWidth,height:player.videoHeight};
      });
      assert(proof.playback.time>0);
    } else {
      await media.evaluate(img=>img.decode());
    }
    await shot("library");
    const browserCopy = await page.request.get(origin + url, {maxRedirects:0});
    assert(browserCopy.ok());
    proof.download = hash(await browserCopy.body());
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link",{ name:"Download", exact:true }).last().click()
    ]);
    assert.equal(await download.failure(),null);
    proof.libraryDownload = hash(readFileSync(await download.path()));
    assert.equal(proof.libraryDownload,proof.sha);
    save("evidence",proof);
  } catch (error) {
    await shot("failed").catch(()=>{});
    console.error((await page.locator("body").innerText()).slice(-500));
    throw error;
  } finally { await browser.close(); }
}
const evidence = read("evidence");
const submission = read("job");
const render = read("render");
const bytes = readFileSync(file);
assert.equal(submission.model,model);
assert.equal(submission.prompt,prompt);
assert.equal(evidence.id,submission.id);
assert.equal(evidence.kind,kind);
assert.equal(evidence.prompt,prompt);
assert.equal(evidence.file,file);
assert.equal(evidence.bytes,bytes.length);
for(const field of ["id","kind","model","prompt","provider","url","seconds","sha","bytes","file"]) {
  assert.equal(render[field],evidence[field],field + " differs between the generation and Library");
}
assert.equal(evidence.model,model);
assert.equal(evidence.provider,"comfyui");
assert.equal(evidence.sha,hash(bytes));
assert.equal(evidence.download,evidence.sha);
assert.equal(evidence.libraryDownload,evidence.sha);
assert(evidence.seconds>0 && evidence.seconds<86400);
for (const step of ["setup","composer","pending","library"]) assert(readFileSync(dir+step+".png").length>5000);
if (video) {
  assert.equal(bytes.toString("ascii",4,8),"ftyp");
  assert(bytes.length>100000 && evidence.playback.time>0 && evidence.playback.duration>1);
  assert(evidence.playback.width>=320 && evidence.playback.height>=240);
  assert.deepEqual([evidence.playback.width,evidence.playback.height],[512,288]);
  assert(Math.abs(evidence.playback.duration-49/16)<0.1);
} else {
  const {width,height,format} = await sharp(bytes).metadata();
  assert.equal(format,"png");
  assert(width>=768 && height>=768);
  assert((await sharp(bytes).stats()).channels.some(c=>c.stdev>20));
}
console.log(kind, model, evidence.seconds, "seconds", evidence.bytes, "bytes",file);
