/**
 * Adapted from workingprototype/Fuobe bin/lib/args.mjs at bad7364c8a70495e61ce4323b824b45e78428db1.
 * Copyright (c) 2026 workingprototype and the Fuobe contributors. MIT, see ../../../licenses/fuobe.txt.
 * Only named studio arguments are accepted. Credentials come from the environment.
 */
export class UsageError extends Error {}

type Spec = { type: string; enum?: string[] };

function convert(name: string, spec: Spec, raw: string) {
  if (spec.type === 'number' || spec.type === 'integer') {
    const n = Number(raw);
    if (!raw.trim() || !Number.isFinite(n)) throw new UsageError(`Give --${name} a number.`);
    return n;
  }
  if (spec.enum && !spec.enum.includes(raw)) throw new UsageError(`Choose one of ${spec.enum.join(', ')} for --${name}.`);
  return raw;
}

export function parseArgs(argv: string[], specs: Record<string, Spec>) {
  const values: Record<string, string | number> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith('--')) throw new UsageError('Use --field value for each input.');
    const eq = arg.indexOf('=');
    const name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    const inline = eq === -1 ? undefined : arg.slice(eq + 1);
    const spec = specs[name];
    if (!Object.hasOwn(specs, name) || !spec) throw new UsageError(`Unknown option --${name}. Check --help.`);
    if (Object.hasOwn(values, name)) throw new UsageError(`Give --${name} once.`);
    let raw = inline;
    if (raw === undefined) {
      if (i + 1 >= argv.length || argv[i + 1]!.startsWith('--')) throw new UsageError(`Give --${name} a value.`);
      raw = argv[++i]!;
    }
    values[name] = convert(name, spec, raw);
  }
  return values;
}
