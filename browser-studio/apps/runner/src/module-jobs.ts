/** Local modules. Only catalog entries can select a program, source tree or Python version. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { access, cp, lstat, mkdir, mkdtemp, open, readFile, rename, rm, writeFile, type FileHandle } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { modules } from './module-catalog.ts';

export class ModuleError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const windows = process.platform === 'win32';
const bin = windows ? 'Scripts' : 'bin';
const executable = (name: string) => windows ? name + '.exe' : name;
// Keep the adapter directory off sys.path. chatterbox.py must import the installed
// chatterbox package, and no worker should import code from the upload directory.
const pythonFlags = ['-I', '-B', '-X', 'utf8', '-u'];
const path = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute);
const root = isAbsolute(process.env.STUDIO_MODULES_DIR ?? '') ? process.env.STUDIO_MODULES_DIR! : join(homedir(), '.openhiggsfield', 'modules');
const uploadLimit = 8 * 1024 ** 3;
const filename = /^(?!result[.-])[a-z0-9][a-z0-9_-]{0,63}\.(?:mp4|mov|m4v|avi|mpeg|mpg|webm|mkv|wav|mp3|m4a|aac|flac|ogg|opus|aif|aiff|png|jpe?g|webp|gif|srt|vtt)$/i;
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;

interface Job {
  id: string;
  key: string;
  control: AbortController;
  stage: string;
  ready: boolean;
  done: boolean;
  error?: string;
  folder?: string;
  results: string[];
}

// Browser FormData only. Never use the browser's filename, and never write options (including keys)
// to disk. Keep at most a header or a possible partial delimiter between incoming chunks.
async function upload(req: IncomingMessage, folder: string, signal: AbortSignal) {
  const type = req.headers['content-type'] ?? '';
  const match = /^multipart\/form-data;\s*boundary=(?:"([\w'()+,./:=?-]{1,70})"|([\w'()+,./:=?-]{1,70}))$/i.exec(type);
  if (!match) throw new ModuleError(415, 'Send media and settings together.');
  const boundary = Buffer.from('\r\n--' + (match[1] ?? match[2]));
  const unreadable = () => new ModuleError(400, 'The upload was incomplete. Choose your files and try again.');
  const tooLarge = () => new ModuleError(413, 'Choose files that total less than 8 GB.');
  if (Number(req.headers['content-length']) > uploadLimit) throw tooLarge();
  let data = Buffer.from('\r\n'), options = Buffer.alloc(0), size = 0;
  let state: 'boundary' | 'headers' | 'data' | 'end' = 'boundary';
  let file: FileHandle | undefined;
  const names = new Set<string>();
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      signal.throwIfAborted();
      if ((size += chunk.length) > uploadLimit) throw tooLarge();
      data = Buffer.concat([data, chunk]);
      while (true) {
        if (state === 'end') {
          if (data.length > 2) throw unreadable();
          break;
        }
        if (state === 'boundary') {
          if (data.length < boundary.length + 2) break;
          if (!data.subarray(0, boundary.length).equals(boundary)) throw unreadable();
          const next = data.toString('latin1', boundary.length, boundary.length + 2);
          data = data.subarray(boundary.length + 2);
          if (next === '--') { state = 'end'; continue; }
          if (next !== '\r\n') throw unreadable();
          state = 'headers';
        }
        if (state === 'headers') {
          const end = data.indexOf('\r\n\r\n');
          if ((end < 0 ? data.length : end) > 8192) throw unreadable();
          if (end < 0) break;
          const header = data.toString('latin1', 0, end);
          const name = /^content-disposition:\s*form-data;\s*name="([^"\r\n]+)"(?:;|\r?$)/im.exec(header)?.[1];
          if (!name || (name !== 'options' && !filename.test(name)) || names.has(name.toLowerCase()) || names.size >= 128)
            throw new ModuleError(400, 'Check the input file types and remove duplicate files.');
          names.add(name.toLowerCase());
          if (name !== 'options') file = await open(join(folder, name), 'wx', 0o600);
          data = data.subarray(end + 4);
          state = 'data';
        }
        const end = data.indexOf(boundary);
        const take = end < 0 ? data.length - boundary.length + 1 : end;
        if (take < 0) break;
        const part = data.subarray(0, take);
        if (file) await file.writeFile(part);
        else {
          if (options.length + take > 128 * 1024) throw new ModuleError(413, 'Shorten the text and try again.');
          options = Buffer.concat([options, part]);
        }
        data = data.subarray(take);
        if (end < 0) break;
        await file?.close();
        file = undefined;
        state = 'boundary';
      }
    }
    if (state !== 'end') throw unreadable();
    try {
      const input = JSON.parse(options.toString('utf8'));
      if (input && typeof input === 'object' && !Array.isArray(input)) return JSON.stringify(input);
    } catch { /* No JSON excerpts in errors. */ }
    throw new ModuleError(400, 'Check the settings for this tool and try again.');
  } finally {
    await file?.close();
  }
}

async function available(file: string) {
  return access(file, constants.X_OK).then(() => true, () => false);
}
async function locate(name: string) {
  for (const dir of path) {
    const file = join(dir, executable(name));
    if (await available(file)) return file;
  }
}

async function regularFile(file: string) {
  return lstat(file).then(info => info.isFile(), () => false);
}

async function directoryExists(folder: string) {
  return lstat(folder).then(info => info.isDirectory(), () => false);
}

async function setup(id: string) {
  // The same commit and adapter used to ship bundled. Keep those installations ready.
  const { files, ...entry } = modules[id]!;
  const directory = join(root, id);
  const adapter = fileURLToPath(new URL(entry.adapter, import.meta.url));
  const vendor = fileURLToPath(new URL(entry.vendor, import.meta.url));
  const venv = join(directory, 'venv');
  const python = join(venv, bin, executable('python'));
  const marker = join(directory, '.ready');
  const code = await regularFile(adapter) && await readFile(adapter, 'utf8').catch(() => undefined);
  if (!code || !await regularFile(join(vendor, 'LICENSE')) || !/^[a-f0-9]{40}$/.test(entry.commit))
    throw new ModuleError(503, 'The local tool is missing files. Update the studio and restart it.');
  if (id === 'musetalk' && (process.platform !== 'linux' || process.arch !== 'x64'))
    throw new ModuleError(409, 'Open the studio on a 64-bit Intel or AMD Linux computer with an NVIDIA graphics card to use MuseTalk.');
  const pin = createHash('sha256').update(JSON.stringify(entry)).update(code).digest('hex');
  const installed = await directoryExists(directory) && await regularFile(marker)
    && await readFile(marker, 'utf8').catch(() => '') === pin && await available(python)
    && await directoryExists(join(directory, 'source'))
    && await regularFile(join(directory, 'source', entry.entry));
  const requires = id === 'chatterbox' ? [] : ['ffmpeg', 'ffprobe'];
  const missing = [];
  const git = installed ? undefined : await locate('git');
  if (!installed && !git) missing.push('Git');
  for (const program of requires) if (!await locate(program)) missing.push(program);
  const runtime = await locate('python' + entry.python);
  const uv = runtime ? undefined : await locate('uv');
  if (!installed && !runtime && !uv) missing.push('Python ' + entry.python + ' or uv');
  const error = missing.length ? 'Install ' + missing.join(', ') + ' and restart the studio.' : undefined;
  return { ...entry, files, git, directory, adapter, vendor, code, venv, pythonPath: python, marker, pin, runtime, uv, ready: installed && !error, error };
}

type Setup = Awaited<ReturnType<typeof setup>>;

/** Keep the worker environment separate from any keys in the helper's shell. */
function environment(venv?: string) {
  const env: NodeJS.ProcessEnv = {
    PATH: path.join(delimiter), PYTHONNOUSERSITE: '1', PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1',
    HF_HUB_DISABLE_TELEMETRY: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1', DO_NOT_TRACK: '1',
    PIP_DISABLE_PIP_VERSION_CHECK: '1', PIP_NO_INPUT: '1', GIT_TERMINAL_PROMPT: '0',
  };
  for (const name of ['HOME','USER','USERPROFILE','APPDATA','LOCALAPPDATA','SystemRoot','TEMP','TMP','TMPDIR','LANG','LC_ALL','CUDA_HOME','CUDA_VISIBLE_DEVICES','LD_LIBRARY_PATH'])
    if (process.env[name]) env[name] = process.env[name];
  if (venv) {
    env.VIRTUAL_ENV = venv;
    env.PATH = join(venv, bin) + delimiter + env.PATH;
  }
  return env;
}

async function command(job: Job, cwd: string, program: string, args: string[], failure: string, tool?: Setup, input = '') {
  const signal = job.control.signal;
  signal.throwIfAborted();
  const child = spawn(program, args, {
    cwd, env: environment(tool?.venv), detached: !windows, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
  });
  const stop = () => {
    if (!child.pid) return;
    // Kill the whole job including pip, ffmpeg and any model workers.
    if (windows) spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
      .on('error', () => child.kill()).on('exit', code => { if (code) child.kill(); });
    else {
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* Already stopped. */ }
    }
  };
  signal.addEventListener('abort', stop, { once: true });
  let error: string | undefined;
  if (tool) {
    // Adapters emit fixed labels, sometimes joining several sentences for an error.
    // Ignore other output, which may contain transcripts, credentials or file paths.
    const labels = new Set(Array.from(tool.code.matchAll(/(["'])([^\r\n]{0,240}?)\1/g), m => m[2]!.trim()));
    let line = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      const lines = (line + chunk).split(/[\r\n]/);
      line = lines.pop()!;
      if (line.length > 248) line = '…';
      for (const item of lines) {
        const message = /^(STAGE|ERROR) ([^\x00-\x1f]{1,240})$/.exec(item);
        const text = message?.[2]?.trim();
        if (!text || !(labels.has(text) || text.split(/(?<=[.!?])\s+/).every(sentence => labels.has(sentence)))) continue;
        if (message![1] === 'ERROR') error = text;
        else job.stage = text;
      }
    });
  } else child.stdout.resume();
  child.once('error', () => { error = failure; });
  const finished = new Promise<number | null>(resolve => child.once('close', resolve));
  child.stdin.on('error', () => {}); // A failed or cancelled worker may close its input first.
  child.stdin.end(input);
  const code = await finished;
  signal.removeEventListener('abort', stop);
  signal.throwIfAborted();
  if (code !== 0 || error) throw new ModuleError(500, error || failure);
}

async function downloadSource(job: Job, tool: Setup, source: string) {
  const checkout = await mkdtemp(join(tool.directory, '.download-'));
  const failure = 'Could not download the tool. Check Git, your connection to GitHub and free disk space, then retry.';
  const git = (...args: string[]) => command(job, checkout, tool.git!, args, failure);
  try {
    // Fetch the pinned tree and materialize only the files used by this adapter.
    await git('init', '--template=');
    await git('fetch', '--depth=1', '--no-tags', `https://github.com/${tool.repo}.git`, tool.commit);
    await git('checkout', tool.commit, '--', ...tool.files);
    if (!await regularFile(join(checkout, tool.entry))) throw new ModuleError(502, failure);

    // Keep local notices alongside the source. Never copy Git metadata or follow links.
    for (const tree of [tool.vendor, checkout]) {
      await cp(tree, source, {
        recursive: true, force: false, errorOnExist: true, dereference: false,
        async filter(file) {
          job.control.signal.throwIfAborted();
          if (file === join(tree, '.git')) return false;
          const info = await lstat(file);
          if (!info.isDirectory() && !info.isFile())
            throw new ModuleError(503, 'The local tool contains an unexpected file. Update the studio and retry setup.');
          return true;
        },
      });
    }
  } finally {
    await remove(checkout);
  }
}

async function install(job: Job, tool: Setup) {
  const { directory, venv, marker, adapter, pythonPath, pin } = tool;
  const signal = job.control.signal;
  const source = join(directory, 'source');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (!await directoryExists(directory))
    throw new ModuleError(409, 'Choose a local folder for studio tools and try setup again.');
  signal.throwIfAborted();
  await rm(marker, { force: true });
  const clean = (file: string) => rm(file, { force: true, recursive: true, maxRetries: 2 });
  job.stage = 'Preparing a separate Python environment';
  await clean(venv);
  const args = tool.runtime ? ['-I', '-m', 'venv', venv] : ['venv', '--python', tool.python, '--seed', venv];
  await command(job, directory, (tool.runtime ?? tool.uv)!, args,
    'Check that Python ' + tool.python + ' includes venv, or install uv and restart the studio.');
  signal.throwIfAborted();
  job.stage = 'Downloading the tool from GitHub';
  await clean(source);
  await downloadSource(job, tool, source);
  job.stage = 'Installing the tool';
  await command(job, directory, pythonPath, [...pythonFlags, adapter, 'install', directory],
    'Setup failed. Check your connection and free disk space, then try again.', tool);
  signal.throwIfAborted();
  await writeFile(marker, pin, { flag: 'wx', mode: 0o600, signal });
}

async function run(job: Job, tool: Setup, work: string, input: string) {
  job.stage = 'Starting the tool';
  await command(job, work, tool.pythonPath, [...pythonFlags, tool.adapter, 'run', tool.directory],
    'The tool stopped. Check your settings and try with a shorter recording.', tool, input);
  job.control.signal.throwIfAborted();
  job.stage = 'Saving the result';
  for (let n = 1; n <= (job.id === 'shorts' ? 5 : 1); n++) {
    const name = n > 1 ? 'result-' + n + '.mp4' : job.id === 'chatterbox' ? 'result.wav' : 'result.mp4';
    const file = join(work, name);
    const info = await lstat(file).catch(() => undefined);
    if (!info && n > 1) break;
    if (!info?.isFile() || info.nlink !== 1 || !info.size)
      throw new ModuleError(500, 'No output was saved. Check the source files and try again.');
    await rename(file, join(job.folder!, name));
    job.results.push(name);
  }
}

const remove = async (folder?: string) => {
  if (folder) await rm(folder, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
};

export function moduleJobs() {
  const jobs = new Map<string, Job>();
  let active: Job | undefined;

  function finish(job: Job, error?: string) {
    job.done = true;
    job.error = error;
    if (active === job) active = undefined;
    if (error) void remove(job.folder);
    // Give the browser time to save all clips or retry a dropped download.
    setTimeout(() => {
      jobs.delete(job.key);
      if (!error) void remove(job.folder);
    }, 15 * 60_000).unref();
  }

  async function execute(job: Job, tool: Setup, work?: string, input?: string) {
    let failure;
    try {
      if (work) await run(job, tool, work, input!);
      else await install(job, tool);
      job.ready = true;
      job.stage = work ? 'Finished' : 'Ready';
    } catch (e) {
      failure = e instanceof ModuleError ? e.message : work
        ? 'Check your files and free disk space, then try again.'
        : 'Check your connection and free disk space, then try setup again.';
    } finally {
      await remove(work);
      finish(job, job.control.signal.aborted ? 'Cancelled.' : failure);
    }
  }

  async function request(req: IncomingMessage, res: ServerResponse, url: URL) {
    const route = /^\/api\/modules\/([a-z0-9-]+)\/(status|install|run|cancel|result)$/.exec(url.pathname);
    const id = route?.[1], action = route?.[2];
    if (!id || !Object.hasOwn(modules, id)) throw new ModuleError(404, 'Choose a local studio tool.');
    const key = url.searchParams.get('job');
    if (!(action === 'status' && key === null) && !uuid.test(key ?? ''))
      throw new ModuleError(400, 'Choose a valid job.');
    if (action !== 'run') req.resume();
    if (action === 'status' || action === 'cancel' || action === 'result') {
      const job = key ? jobs.get(key) : active?.id === id ? active : undefined;
      if (key && job?.id !== id) throw new ModuleError(404, 'This job has expired. Start again.');
      if (action === 'status') {
        // Poll the job directly. An install replaces the environment while it runs.
        if (job) return {
          ready: job.ready, job: job.key, stage: job.stage, done: job.done, error: job.error,
          count: job.done && !job.error && job.results.length ? job.results.length : undefined,
        };
        const tool = await setup(id);
        return { ready: tool.ready, error: tool.error };
      }
      if (!job) throw new ModuleError(404, 'This job has expired. Start again.');
      if (action === 'cancel') {
        if (!job.done) job.control.abort();
        return { job: job.key };
      }
      const index = url.searchParams.get('index') ?? '1';
      const file = /^[1-5]$/.test(index) ? job.results[Number(index) - 1] : undefined;
      if (!job.done || job.error || !job.folder || !file) throw new ModuleError(409, job.error ?? 'This result is unavailable.');
      const location = join(job.folder, file);
      const info = await lstat(location).catch(() => undefined);
      if (!info?.isFile()) throw new ModuleError(404, 'This result has expired. Start again.');
      res.writeHead(200, {
        'content-type': file.endsWith('.wav') ? 'audio/wav' : 'video/mp4',
        'content-length': info.size, 'cache-control': 'no-store',
      });
      await pipeline(createReadStream(location), res);
      return;
    }

    if (active) throw new ModuleError(409, 'A local tool is busy. Wait for it to finish or cancel it.');
    if (jobs.has(key!)) throw new ModuleError(409, 'This job already exists. Start a new job.');
    const job: Job = {
      id, key: key!, control: new AbortController(), stage: action === 'run' ? 'Receiving your files' : 'Starting setup',
      ready: false, done: false, results: [],
    };
    active = job;
    jobs.set(job.key, job);

    // Register before checking prerequisites so even an immediate Cancel finds this job.
    // Once accepted, polling and downloads can reconnect.
    const abort = () => job.control.abort();
    const stopUpload = () => { if (!req.complete) req.destroy(); };
    res.once('close', abort);
    job.control.signal.addEventListener('abort', stopUpload);
    try {
      const tool = await setup(id);
      if (res.destroyed) abort();
      job.control.signal.throwIfAborted();
      if (tool.error) throw new ModuleError(409, tool.error);
      job.ready = tool.ready;
      if (action === 'install') {
        if (tool.ready) {
          job.stage = 'Ready';
          finish(job);
        } else void execute(job, tool);
        return { job: job.key };
      }
      if (!tool.ready) throw new ModuleError(409, 'Set up this local tool first.');
      job.folder = await mkdtemp(join(tmpdir(), 'studio-module-'));
      const work = join(job.folder, 'work');
      await mkdir(work);
      const input = await upload(req, work, job.control.signal);
      job.control.signal.throwIfAborted();
      void execute(job, tool, work, input);
      return { job: job.key };
    } catch (e) {
      const error = e instanceof ModuleError ? e : job.control.signal.aborted
        ? new ModuleError(409, 'Cancelled.') : new ModuleError(400, 'Check the files and available disk space, then try again.');
      finish(job, error.message);
      req.resume();
      throw error;
    } finally {
      res.off('close', abort);
      job.control.signal.removeEventListener('abort', stopUpload);
    }
  }

  return {
    request,
    close() {
      active?.control.abort();
      for (const job of jobs.values()) void remove(job.folder);
    },
  };
}
