import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Flow, FlowNode, FlowEdge } from '@openhiggsfield/contracts';
import { asset, boxOf, canConnect, flows, forget, keep, newId } from '@openhiggsfield/studio-core';
import { inspectSharedMedia } from './duration.ts';
import { ending } from './media.ts';

export type View = { x: number; y: number; k: number };
export type CanvasDocument = Flow & { view?: View };
const fields = new Set(['depth', 'text', 'model', 'move', 'aspect', 'duration', 'resolution', 'what', 'voice', 'speed', 'peak',
  'assetId', 'result', 'answer', 'runState', 'runNote']);
const links = ['assetId', 'result'] as const;
const clean = (node: FlowNode) => Object.fromEntries(Object.entries(node.data)
  .filter(([key, value]) => fields.has(key) && typeof value === 'string'));
const badFile = () => Error('This is not a complete Canvas file. Export a new copy with all its media.');
const format = 'openhiggsfield-canvas/1';

/** The archive is independent of the browser's asset IDs and provider credentials. */
export async function packCanvas(flow: Flow, view: View, read = asset) {
  const files: Record<string, Uint8Array> = {};
  const types: Record<string, string> = {};
  const paths = new Map<string, string>();
  const nodes = [];
  for (const node of flow.nodes) {
    const { id, type, x, y } = node;
    const data = clean(node);
    for (const key of links) {
      const ref = data[key];
      if (!ref) continue;
      let path = paths.get(ref);
      if (!path) {
        const blob = await read(ref);
        if (!blob?.size) throw Error('A file in ' + boxOf(type)?.name + ' is missing. Replace it or run that step again.');
        path = 'media/' + (paths.size + 1) + '.' + ending(blob.type);
        files[path] = new Uint8Array(await blob.arrayBuffer());
        types[path] = blob.type;
        paths.set(ref, path);
      }
      data[key] = path;
    }
    nodes.push({ id, type, x, y, data });
  }
  const edges = flow.edges.map(({ id, from, to, input }) => ({ id, from, to, input }));
  files['canvas.json'] = strToU8(JSON.stringify({ format, name: flow.name, nodes, edges, types, view }, null, 2));
  const zip = zipSync(files, { level: 0 });
  return new Blob([zip], { type: 'application/zip' });
}

export async function readCanvas(file: Blob, inspect = inspectSharedMedia) {
  let files: Record<string, Uint8Array>, data;
  try {
    const entries = new Set<string>();
    let total = 0;
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter(entry) {
      total += entry.originalSize;
      // Our ZIP holds already-compressed media. Reject duplicates, compressed entries and paths outside media.
      if (entry.compression !== 0 || total > file.size || entries.has(entry.name) ||
        !/^(canvas\.json|media\/\d+\.[a-z0-9]+)$/.test(entry.name)) throw badFile();
      entries.add(entry.name);
      return true;
    } });
    data = JSON.parse(strFromU8(files['canvas.json']!));
  } catch { throw badFile(); }
  if (data?.format !== format || typeof data.name !== 'string' || !Array.isArray(data.nodes) ||
    !Array.isArray(data.edges) || !data.types || !data.view ||
    ![data.view.k, data.view.x, data.view.y].every(Number.isFinite) || data.view.k <= 0 || data.view.k > 2) throw badFile();
  const { x, y, k } = data.view;
  const flow: CanvasDocument = { id: newId('flow'), name: data.name, nodes: [], edges: [], view: { x, y, k }, updatedAt: Date.now() };
  const sources = new Map<string, Blob>();
  const seen = new Set<string>();
  for (const node of data.nodes as FlowNode[]) {
    if (!node || typeof node.id !== 'string' || !/^box_[\w-]+$/.test(node.id) || seen.has(node.id) ||
      !boxOf(node.type) || !node.data || !Number.isFinite(node.x) || !Number.isFinite(node.y)) throw badFile();
    const { id, type, x, y } = node;
    seen.add(id);
    const settings = clean(node);
    for (const key of links) {
      const path = settings[key];
      if (!path) continue;
      const kind = key === 'assetId' ? 'image' : boxOf(type)?.output;
      const bytes = files[path], mime = data.types[path];
      if ((key === 'assetId' && type !== 'upload') || !path.startsWith('media/') || !bytes?.length ||
        typeof mime !== 'string' || !mime.startsWith(kind + '/') ||
        !/^(image\/(jpeg|png|gif|avif|webp)|video\/(mp4|webm|quicktime)|audio\/(wav|x-wav|mp4|mpeg|webm|ogg))(;[^\r\n]*)?$/.test(mime)) throw badFile();
      if (!sources.has(path)) {
        const blob = new Blob([new Uint8Array(bytes)], { type: mime });
        await inspect(blob);
        sources.set(path, blob);
      }
    }
    flow.nodes.push({ id, type, x, y, data: settings });
  }
  for (const edge of data.edges as FlowEdge[]) {
    if (!edge || typeof edge.id !== 'string' || !/^line_[\w-]+$/.test(edge.id) || seen.has(edge.id) ||
      canConnect(flow, edge.from, edge.to, edge.input) || flow.edges.some(e => e.to === edge.to && e.input === edge.input)) throw badFile();
    const { id, from, to, input } = edge;
    seen.add(id);
    flow.edges.push({ id, from, to, input });
  }
  return { flow, sources };
}

export async function importCanvas(file: Blob) {
  const { flow, sources } = await readCanvas(file);
  const ids = new Map<string, string>();
  try {
    for (const [path, blob] of sources) ids.set(path, await keep(blob, path));
    for (const { data } of flow.nodes) {
      for (const key of links) if (data[key]) data[key] = ids.get(data[key])!;
    }
    await flows.save(flow);
    return flow;
  } catch (error) {
    if (flows.find(flow.id)) await flows.remove(flow.id);
    await Promise.all(Array.from(ids.values(), id => forget(id)));
    throw error;
  }
}
