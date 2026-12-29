/**
 * Adapted from workingprototype/Fuobe src/server/mcp.ts at bad7364c8a70495e61ce4323b824b45e78428db1.
 * Copyright (c) 2026 workingprototype and the Fuobe contributors, MIT (../../../licenses/fuobe.txt).
 * Use the browser's tool catalog and permission groups in place of the server-only registry.
 */
const READ_ONLY = new Set([
  'list_access', 'list_projects', 'read_project', 'list_library', 'list_models', 'check_job',
  'estimate_cost', 'get_result', 'list_memories', 'list_timelines', 'read_timeline',
]);
const remote = new Set(['make_image', 'make_video', 'resume_job', 'estimate_cost']);
export const scopes = ['read', 'edit', 'generate', 'download', 'memory'] as const;
export type Scope = typeof scopes[number];

export function requiredScopes(name: string, args: Record<string, unknown> = {}): Scope[] {
  switch (name) {
    case 'list_access': case 'list_models': return [];
    case 'estimate_cost': return args.from ? ['read'] : [];
    case 'make_image': case 'make_video': case 'resume_job': case 'stop_job': return ['read', 'generate'];
    case 'list_memories': case 'save_memory': case 'delete_memory': return ['memory'];
    case 'get_result': return ['read', 'download'];
    case 'list_projects': case 'read_project': case 'list_library': case 'check_job':
    case 'list_timelines': case 'read_timeline': return ['read'];
    default: return ['read', 'edit'];
  }
}

export function toolList<T extends { name: string; description: string; inputSchema: object }>(tools: T[]) {
  return tools.map(t => ({
    ...t,
    title: t.name.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()),
    annotations: { readOnlyHint: READ_ONLY.has(t.name), openWorldHint: remote.has(t.name) },
  }));
}

export function toolOutput({ text, isError }: { text: string; isError: boolean }) {
  const output = { content: [{ type: 'text', text }], isError };
  if (!isError) {
    try {
      const structuredContent = JSON.parse(text);
      if (structuredContent && typeof structuredContent === 'object' && !Array.isArray(structuredContent)) {
        return { ...output, structuredContent };
      }
    } catch { /* Earlier studio versions can return plain text. */ }
  }
  return output;
}
