import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFile, MP4BoxBuffer } from 'mp4box';

export async function bounded(task, timeout, label) {
  let timer;
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label + ' exceeded ' + timeout + 'ms')), timeout);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export async function downloadButton(page, control, timeout = 15000) {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout }), control.click()]);
  // The event marks the start of a download. Its path waits separately for completion.
  const path = await bounded(file.path(), timeout, 'Completing download from ' + control);
  return readFile(path);
}

// This function is serialized into the browser by Playwright. Pausing or seeking can
// return a decoded video to HAVE_METADATA without ever firing loadeddata again.
export async function frame(el, time) {
  if (el instanceof HTMLVideoElement) {
    el.pause();
    if (!Number.isFinite(time) || time < 0) throw Error('Expected a non-negative frame time');
    await new Promise((resolve, reject) => {
      const events = ['loadedmetadata', 'loadeddata', 'canplay', 'seeked', 'error', 'abort'];
      let requested = false;
      const timer = setTimeout(() => finish('Timed out'), 6000);
      function finish(reason) {
        clearTimeout(timer);
        for (const type of events) el.removeEventListener(type, update);
        if (!reason) return resolve();
        reject(new Error(reason + ' seeking to ' + time + 's (at ' + el.currentTime + 's, readyState=' +
          el.readyState + ', seeking=' + el.seeking + ', mediaError=' + (el.error?.code ?? 'none') + ')'));
      }
      function update(event) {
        if (el.error || event?.type === 'error' || event?.type === 'abort') return finish('Video load failed');
        if (el.readyState < HTMLMediaElement.HAVE_METADATA) return;
        if (!requested) {
          requested = true;
          try { el.currentTime = time; } catch (error) { return finish(error.message); }
        }
        if (!el.seeking && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            Math.abs(el.currentTime - time) < .001) finish();
      }
      for (const type of events) el.addEventListener(type, update);
      update();
    });
  }
  const ctx = new OffscreenCanvas(192, 108).getContext('2d');
  ctx.drawImage(el, 0, 0, 192, 108);
  const pixels = ctx.getImageData(0, 0, 192, 108).data;
  const rgb = [0, 0, 0];
  let yellow = 0, chroma = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    if (i > pixels.length * .82 && r > 200 && g > 165 && b < 145) yellow++;
    for (let channel = 0; channel < 3; channel++) rgb[channel] += pixels[i + channel];
    chroma += Math.max(r, g, b) - Math.min(r, g, b);
  }
  return { rgb: rgb.map(n => +(n / (192 * 108)).toFixed(3)), chroma: +(chroma / (192 * 108)).toFixed(3), yellow };
}

export const delta = (a, b) => Math.max(...a.rgb.map((n, i) => Math.abs(n - b.rgb[i])));
export async function preview(page, accept) {
  const view = page.locator('canvas[aria-label="Preview"][aria-busy="false"]');
  let last;
  for (let n = 0; n < 40; n++) {
    const data = await view.evaluate(frame);
    if (accept(data) && last && delta(last, data) < .01 && last.chroma === data.chroma) return data;
    last = data;
    await page.waitForTimeout(80);
  }
  throw Error('The preview did not update. ' + JSON.stringify(last) + ' ' + await page.locator('[role=alert]').allTextContents());
}
export async function number(page, label, seconds) {
  const input = page.getByRole('spinbutton', { name: label, exact: true });
  await input.fill(String(seconds));
  await input.press('Enter');
  assert.equal(+await input.inputValue(), seconds);
}

// All outputs must round-trip through the user's own Library unmodified.
export async function exportMovie({ page, goto, button }, name, seconds, sound, parents, aspect = '16:9') {
  const bytes = await downloadButton(page, button('Export'), 90000);
  return verifyMovie({ page, goto, button }, bytes, name, seconds, sound, parents, aspect);
}
export async function verifyMovie({ page, goto, button }, bytes, name, seconds, sound, parents, aspect = '16:9') {
  const mp4 = createFile(false);
  mp4.appendBuffer(MP4BoxBuffer.fromArrayBuffer(Uint8Array.from(bytes).buffer, 0), true);
  mp4.flush();
  const details = mp4.getInfo(), track = details.videoTracks[0];
  assert.equal(track.nb_samples, seconds * 24);
  assert.equal(track.duration / track.timescale, seconds);
  assert.ok(['16:9', '9:16'].includes(aspect));
  assert.deepEqual([track.video.width, track.video.height], aspect === '9:16' ? [1080, 1920] : [1920, 1080]);
  assert.equal(details.audioTracks.length, sound ? 1 : 0);
  await goto('#/assets');
  await button('Open ' + name).click();
  const dialog = page.getByRole('dialog');
  const copy = await downloadButton(page, dialog.getByRole('button', { name: 'Download', exact: true }));
  assert.ok(copy.equals(bytes));
  const record = JSON.parse(await downloadButton(page, button('Save details as JSON')));
  assert.equal(record.duration, String(seconds));
  assert.equal(record.aspect, aspect);
  assert.equal(record.sourceIds.length, parents);
  return { bytes, video: dialog.locator('video'), info: {
    ...track.video, frames: track.nb_samples, duration: seconds, codec: track.codec,
    audio: details.audioTracks[0]?.codec, unchangedDownload: true, sourceCount: parents,
  } };
}
