const versions: Record<string, string> = import.meta.env.STUDIO_CLIP_VERSIONS ?? {};

export function sampleClip(id: string) {
  const file = id + '.mp4';
  const version = versions[file];
  return './reel/' + file + (version ? '?v=' + version : '');
}
