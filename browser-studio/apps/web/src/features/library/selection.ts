export function selectRange(visible: string[], selected: string[], anchor: string, end: string) {
  const a = visible.indexOf(anchor);
  const b = visible.indexOf(end);
  if (a < 0 || b < 0) return selected;
  const range = visible.slice(Math.min(a, b), Math.max(a, b) + 1);
  if (a > b) range.reverse();
  return [...new Set([...selected, ...range])];
}
