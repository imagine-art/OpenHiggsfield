/** Read only the data literal embedded by the notebook builder. Never run Python in the page. */
export function notebookTasks(raw: string) {
  const doc = JSON.parse(raw);
  if (doc?.nbformat !== 4 || !Array.isArray(doc.cells)) throw new Error('Missing notebook');
  const setup: unknown = doc.cells[1]?.source;
  if (!Array.isArray(setup) || !setup.every(line => typeof line === 'string')) throw new Error('Missing setup step');
  const source = setup as string[];
  const table = source.find(line => line.startsWith('tasks = json.loads('))?.trim();
  const selected = source.findIndex(line => line.startsWith('model = "'));
  if (!table?.endsWith(')') || selected < 0) throw new Error('Missing model list');
  const literal = JSON.parse(table.slice('tasks = json.loads('.length, -1));
  const tasks: Record<string, {files: Record<string, {sizeBytes:number;sha256:string}>;kind:string;licence:string;vram:number}> = JSON.parse(literal);
  const models = Object.entries(tasks).map(([name, task]) => {
    const files = Object.values(task.files);
    if (!name || !['image', 'upscale', 'video'].includes(task.kind) || typeof task.licence !== 'string' ||
      !Number.isInteger(task.vram) || task.vram <= 0 || !files.length ||
      files.some(f => !Number.isSafeInteger(f.sizeBytes) || f.sizeBytes <= 0 || !/^[a-f0-9]{64}$/.test(f.sha256))) {
      throw new Error('Invalid model details');
    }
    return {name, kind: task.kind, licence: task.licence, vram: task.vram, bytes: files.reduce((sum, file) => sum + file.sizeBytes, 0)};
  });
  const line = source[selected]!;
  const initial = models.find(task => line.startsWith('model = ' + JSON.stringify(task.name) + ' # @param '));
  if (!initial) throw new Error('Unknown initial model');
  return {
    models, initial,
    withModel(name: string) {
      if (!models.some(model => model.name === name)) throw new Error('Unknown model');
      source[selected] = 'model = ' + JSON.stringify(name) + line.slice(('model = ' + JSON.stringify(initial.name)).length);
      return JSON.stringify(doc, null, 1) + '\n';
    },
  };
}
