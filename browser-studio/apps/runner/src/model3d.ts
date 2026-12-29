/** Optional TripoSR adapter. Only the studio operator chooses the checkout, interpreter and weights.
 * Interface: github.com/VAST-AI-Research/TripoSR/blob/107cefdc244c39106fa830359024f6a2f1c78871/run.py
 * TripoSR runs separately under its MIT licence. Nothing downloads on setup or during inference. */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';

const steps: Record<string, string> = {
  'Initializing model': 'Loading TripoSR',
  'Processing images': 'Preparing your picture',
  'Running model': 'Reconstructing the object',
  'Extracting mesh': 'Building the surface',
  'Exporting mesh': 'Packing the 3D file',
};
let occupied = false;

export async function serveModel3d(req: IncomingMessage, res: ServerResponse, url: URL, dev: boolean) {
  res.setHeader('cache-control', 'no-store');
  const reply = (status: number, error?: string) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(error ? { error } : { ready: true }));
  };
  const origin = req.headers.origin;
  if (req.method !== 'POST' || !origin || !(origin === 'http://' + req.headers.host ||
    (dev && /^http:\/\/(localhost|127\.0\.0\.1):5187$/.test(origin)))) return reply(403, 'Open the local studio to use TripoSR.');
  const dir = process.env.TRIPOSR_DIR, weights = process.env.TRIPOSR_WEIGHTS;
  if (!dir || !weights || !isAbsolute(dir) || !isAbsolute(weights) ||
    !(await Promise.all([join(dir, 'run.py'), join(weights, 'config.yaml'), join(weights, 'model.ckpt')].map(
      file => stat(file).then(info => info.isFile(), () => false),
    ))).every(Boolean)) return reply(409, 'Set up the TripoSR program and local model files in Advanced.');
  if (url.searchParams.has('setup')) return reply(200);
  const detail = url.searchParams.get('detail');
  if (detail !== '128' && detail !== '192' && detail !== '256') return reply(400, 'Choose a detail level.');
  if (req.headers['content-type'] !== 'image/png') return reply(415, 'Choose a picture first.');
  if (occupied) return reply(409, 'Another object is in progress. Wait for it to finish and try again.');
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 8_000_000) return reply(413, 'Choose a smaller picture.');
    chunks.push(chunk);
  }
  const png = Buffer.concat(chunks);
  if (png.length < 24 || png.readUInt32BE() !== 0x89504e47 || png.readUInt32BE(16) > 1536 ||
    png.readUInt32BE(20) > 1536) return reply(400, 'Choose a smaller PNG image.');
  if (occupied) return reply(409, 'Another object is in progress. Wait for it to finish and try again.');
  occupied = true;
  let temp: string | undefined;
  const send = (event: object) => { if (!res.destroyed) res.write(JSON.stringify(event) + '\n'); };
  try {
    temp = await mkdtemp(join(tmpdir(), 'studio-3d-'));
    const file = join(temp, 'photo.png');
    await writeFile(file, png, { mode: 0o600 });
    if (res.destroyed) return;
    // JSON lines report actual runner stages. The size line is followed by exactly that many GLB bytes.
    res.writeHead(200, { 'content-type': 'application/octet-stream' });
    send({ stage: 'Starting TripoSR' });
    const child = spawn(process.env.TRIPOSR_PYTHON || 'python3', [
      '-u', join(dir, 'run.py'), file, '--pretrained-model-name-or-path', weights,
      '--mc-resolution', detail, '--no-remove-bg', '--model-save-format', 'glb', '--output-dir', temp,
    ], {
      cwd: dir, stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1' },
    });
    const stop = () => { child.kill('SIGTERM'); };
    res.once('close', stop);
    const timer = setTimeout(stop, 20 * 60_000);
    let failure = 'TripoSR stopped. Check its Python environment, saved weights and cached DINO settings in Advanced.';
    const log = createInterface({ input: child.stderr });
    log.on('line', line => {
      const stage = Object.entries(steps).find(([label]) => line.endsWith(label + ' ...'));
      if (stage) send({ stage: stage[1] });
      if (line.includes('out of memory') || line.includes('MemoryError')) failure = 'There was not enough memory. Try a lower detail level.';
    });
    try {
      const exitCode = await new Promise<number | null>((resolve, reject) => {
        child.once('error', reject);
        child.once('close', resolve);
      });
      if (res.destroyed) return;
      if (exitCode !== 0) { send({ error: failure }); res.end(); return; }
      const output = join(temp, '0', 'mesh.glb');
      const info = await stat(output);
      if (info.size > 80_000_000 || !info.size) { send({ error: 'Try a lower detail level to make a smaller file.' }); res.end(); return; }
      const data = await readFile(output);
      send({ size: data.length });
      res.end(data);
    } finally {
      clearTimeout(timer);
      log.close();
      res.removeListener('close', stop);
    }
  } catch {
    const error = 'The local 3D program could not produce a file. Check setup and free disk space.';
    if (!res.destroyed) {
      if (!res.headersSent) reply(500, error);
      else { send({ error }); res.end(); }
    }
  } finally {
    occupied = false;
    if (temp) await rm(temp, { recursive: true, force: true }).catch(() => {});
  }
}
