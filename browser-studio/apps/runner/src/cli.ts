/** Command line for the same local tools and permissions used by the MCP bridge. */
import { open, unlink } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs, UsageError } from './cli-args.ts';
import { object, tools, validInput } from './mcp.ts';

type Request = (name: string, args: Record<string, unknown>) => Promise<unknown>;

const request: Request = async (name, args) => {
  const token = process.env.STUDIO_HELPER_TOKEN;
  const port = Number(process.env.STUDIO_HELPER_PORT ?? 4747);
  if (!token || !Number.isInteger(port) || port < 1 || port > 65535) throw new UsageError('Open MCP in the local studio and copy the command line setup.');
  const url = 'http://127.0.0.1:' + port + '/api/v1/tools' + (name === 'tools' ? '' : '/' + name);
  const response = await fetch(url, {
    method: 'POST', redirect: 'error', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  }).catch(() => { throw Error('Cannot reach the local helper. Check the library before trying again.'); });
  if (response.status === 401) throw Error('Access expired. Copy the current setup from the MCP page.');
  const result = await response.json();
  if (!response.ok) throw Error(typeof result?.error === 'string' ? result.error : 'Check the local helper and try again.');
  return result;
};

export async function downloadResult(jobId: string, dest: string, send: Request) {
  const output = await open(dest, 'wx', 0o600);
  let offset = 0;
  let size: number | undefined;
  let complete = false;
  try {
    do {
      const chunk = await send('get_result', { jobId, offset });
      if (!object(chunk) || chunk.jobId !== jobId || chunk.offset !== offset || typeof chunk.data !== 'string' ||
          typeof chunk.size !== 'number' || !Number.isSafeInteger(chunk.size) || chunk.size <= 0 ||
          (size !== undefined && size !== chunk.size)) throw Error('The result changed during download. Try again.');
      size = chunk.size;
      const bytes = Buffer.from(chunk.data, 'base64');
      offset += bytes.length;
      if (!bytes.length || offset > size || bytes.toString('base64') !== chunk.data ||
          chunk.nextOffset !== (offset < size ? offset : undefined)) throw Error('The result was incomplete. Try again.');
      await output.writeFile(bytes);
    } while (offset < size);
    complete = true;
    return { file: dest, bytes: offset };
  } finally {
    await output.close();
    if (!complete) await unlink(dest);
  }
}

export async function cli(argv: string[], send = request) {
  const [name, ...rest] = argv;
  const spec = tools.find(t => t.name === name);
  if (!name || name === '--help' || name === '-h') {
    return 'OpenHiggsfield · Start with tools to check available permissions.\n' +
      'Run <tool> --help for its inputs. Use download --jobId ID --output FILE to save a finished file.\n' +
      tools.map(t => t.name).join('  ');
  }
  if (name === 'tools' && !rest.length) return send(name, {});
  if (name === 'download') {
    const { jobId, output } = parseArgs(rest, { jobId: { type: 'string' }, output: { type: 'string' } });
    if (typeof jobId !== 'string' || !jobId.trim() || typeof output !== 'string' || !output) throw new UsageError('Use download --jobId ID --output FILE.');
    return downloadResult(jobId, output, send);
  }
  if (!spec) throw new UsageError('Use --help to see available commands.');
  if (rest[0] === '--help' || rest[0] === '-h') return spec;
  const args = parseArgs(rest, spec.inputSchema.properties);
  if (!validInput(spec, args)) throw new UsageError(`Check the required fields and values with ${spec.name} --help.`);
  return send(spec.name, args);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await cli(process.argv.slice(2));
    console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'The command failed.');
    process.exitCode = error instanceof UsageError ? 2 : 1;
  }
}
