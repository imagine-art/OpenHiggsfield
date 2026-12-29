import { get, set, update } from 'idb-keyval';

export type Mode = 'apps' | 'games' | 'ads';
export const templates = {
  orbit: ['Action', 'Prism tide', 'Tap the glowing tokens before they move.', '#88ffcf'],
  lanes: ['Runner', 'Coast relay', 'Tap a lane to catch the falling tokens.', '#ffd374'],
  pairs: ['Puzzle', 'Quiet twins', 'Turn over two cards to uncover a match.', '#aaa2ff'],
  guard: ['Strategy', 'Signal keeper', 'Build a shield on each incoming path.', '#ff9263'],
  maze: ['Maze', 'Fern trail', 'Tap an adjacent open tile to reach the exit.', '#8ded85'],
  chase: ['Shooter', 'Moon signals', 'Shoot the bright targets. Leave the dark ones.', '#ff87ba'],
  clean: ['Simulation', 'Clear skies', 'Tap the clouds to reveal your picture.', '#70d4ff'],
  trail: ['Adventure', 'Outpost', 'Collect the keys before reaching the exit.', '#ffb7a5'],
  list: ['Checklist', 'Film day', 'Check each item before the first take.', '#ffbf72'],
  draw: ['Random picker', 'Where next?', 'Pick a stop for the weekend.', '#7be6c2'],
  cards: ['Study cards', 'At the market', 'Tap to reveal the translation.', '#fc90ec'],
} as const;
export type Template = keyof typeof templates;

export const networks = {
  web: { name: 'Website', limit: 0 },
  mraid: { name: 'MRAID host', limit: 5_000_000 },
  meta: { name: 'Meta', limit: 2_000_000 },
};
export type Network = keyof typeof networks;

export interface Project {
  mode: Mode;
  template: Template;
  title: string;
  line: string;
  color: string;
  style: 'glow' | 'print' | 'blocks';
  seconds: number;
  difficulty: number;
  players: 1 | 2;
  items: string;
  backdrop: string;
  icon: string;
  action: string;
  network: Network;
  destination: string;
  brief: string;
}
const items = {
  list: 'Charge batteries\nFormat cards\nPack mics\nCheck light\nLog the slate',
  draw: 'Hilltop bakery\nRiver walk\nFerry terminal\nHarbour cafe',
  cards: 'Lemon | Limón\nGrapes | Uvas\nApple | Manzana\nBread | Pan',
};
export function choices(mode: Mode) {
  return (Object.keys(templates) as Template[]).filter(id => Object.hasOwn(items, id) === (mode === 'apps'));
}
export function example(mode: Mode, template: Template = mode === 'apps' ? 'list' : 'orbit'): Project {
  const [, title, line, color] = templates[template];
  return { mode, template, title, line, color, style: 'glow', seconds: 20, difficulty: 2, players: 1,
    items: items[template as keyof typeof items] ?? '', icon: '', backdrop: '', action: mode === 'ads' ? 'Get the app' : '',
    network: 'web', destination: '', brief: '' };
}

export const entries = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean);
export const maximumImage = 4_000_000;
export const maximumProject = maximumImage * 2 + 20_000;
function isImage(value: string) {
  return value === '' || (value.length <= maximumImage && /^data:image\/(png|jpeg|webp);base64,[\w+/]+=*$/.test(value));
}
export function readProject(value: unknown): Project {
  const bad = () => new Error('Open an editable project saved by Playables.');
  if (!value || typeof value !== 'object') throw bad();
  const p = value as Project;
  if (!['apps', 'games', 'ads'].includes(p.mode) || !choices(p.mode).includes(p.template)
      || !['glow', 'print', 'blocks'].includes(p.style) || !Object.hasOwn(networks, p.network)
      || (p.mode !== 'ads' && p.network !== 'web') || ![1, 2].includes(p.players) || (p.players === 2 && p.mode !== 'games')
      || !Number.isInteger(p.seconds) || p.seconds < 10 || p.seconds > 60
      || !Number.isInteger(p.difficulty) || p.difficulty < 1 || p.difficulty > 4) throw bad();
  const clean = example(p.mode, p.template);
  for (const k of Object.keys(clean) as (keyof Project)[]) {
    if (typeof p[k] !== typeof clean[k]) throw bad();
    Object.assign(clean, { [k]: p[k] });
  }
  if (!/^#[\da-f]{6}$/i.test(clean.color) || clean.title.length > 48 || clean.line.length > 120 ||
      clean.items.length > 900 || clean.brief.length > 1200 || clean.action.length > 36 || clean.destination.length > 1500 ||
      !isImage(clean.icon) || !isImage(clean.backdrop)) throw bad();
  return clean;
}
export function problem(p: Project) {
  if (!p.title.trim() || !p.line.trim()) return 'Add a title and one line of instructions.';
  if (p.mode === 'apps') {
    const rows = entries(p.items);
    if (!rows.length || rows.length > 12 || rows.some(r => r.length > 64)) return 'Use 1 to 12 rows, up to 64 letters each.';
    if (p.template === 'cards' && rows.some(r => r.split('|').length !== 2 || !r.split('|').every(s => s.trim())))
      return 'Separate each question and answer with a vertical bar ( | ).';
  } else if (p.mode === 'ads') {
    if (!p.action.trim()) return 'Give the end button a label.';
    if (p.network !== 'meta') {
      const help = 'Use a destination starting with https:// and leave out sign-in details.';
      try {
        const url = new URL(p.destination.trim());
        if (url.protocol !== 'https:' || url.username || url.password || !/^https:\/\//i.test(p.destination.trim())) return help;
      } catch { return help; }
    }
  }
  return '';
}

// Text models may propose plain fields only. Keep user assets and outbound links on this device.
export function directions(p: Project) {
  const rules = p.mode === 'apps' ?
    'Set items to a newline-separated list of up to 12 rows, 64 characters each. For cards each row must be question | answer.' :
    'Set difficulty to an integer 1–4, seconds to an integer 10–60.';
  const options = choices(p.mode).map(t => t + ': ' + templates[t][2]).join('\n');
  return [
    'Make original settings for this interactive template. Return a single JSON object, without code or markup.',
    'Use template (one of the following keys), title (1–48 characters), line (instructions, 1–120 characters), color (#rrggbb), style (glow, print or blocks).',
    options, rules,
    JSON.stringify({ template: p.template, title: p.title, line: p.line, color: p.color, style: p.style,
      ...(p.mode === 'apps' ? { items: p.items } : { difficulty: p.difficulty, seconds: p.seconds }) }),
  ].join('\n');
}
export function suggestion(p: Project, text: string) {
  try {
    const raw = JSON.parse(text.trim().replace(/^```(?:json)?/i,'').replace(/```$/,''));
    const patch: Record<string, unknown> = {};
    for (const key of ['template', 'title', 'line', 'color', 'style', ...(p.mode === 'apps' ? ['items'] : ['difficulty','seconds'])]) {
      if (Object.hasOwn(raw,key)) patch[key] = raw[key];
    }
    if (!Object.keys(patch).length) throw Error();
    const next = readProject({ ...p, ...patch });
    if (problem({ ...next, network: 'web', destination: 'https://example.org' })) throw Error();
    return next;
  } catch {
    throw Error('The text model returned unusable settings. Try a shorter request or edit the controls directly.');
  }
}

export interface Version { id: string; time: number; project: Project }
const draftKey = (mode: Mode) => 'playable.editor.v1.' + mode;
const listKey = (mode: Mode) => 'playable.versions.v1.' + mode;
export const saveDraft = (project: Project) => set(draftKey(project.mode), project);
export const openDraft = async (mode: Mode) => {
  const value = await get<Project>(draftKey(mode));
  return value ? readProject(value) : example(mode);
};
export const versions = async (mode: Mode) => await get<Version[]>(listKey(mode)) ?? [];
export async function keep(project: Project) {
  const version: Version = { id: crypto.randomUUID(), time: Date.now(), project };
  await update<Version[]>(listKey(project.mode), prior => [version, ...prior ?? []]);
  return versions(project.mode);
}
export async function remove(mode: Mode, id: string) {
  await update<Version[]>(listKey(mode), rows => (rows ?? []).filter(row => row.id !== id));
  return versions(mode);
}
export interface History { before: Project[]; now: Project; after: Project[] }
export const start = (now: Project): History => ({ before: [], now, after: [] });
export function edit(h: History, action: Project | 'undo' | 'redo' | {open:Project}): History {
  const { before, now, after } = h;
  if (action === 'undo') return before.length ? {before: before.slice(0,-1), now: before.at(-1)!, after: [now,...after]} : h;
  if (action === 'redo') return after.length ? {before: [...before,now], now: after[0]!, after: after.slice(1)} : h;
  if ('open' in action) return start(action.open);
  return { before: [...before.slice(-59), now], now: action, after: [] };
}
