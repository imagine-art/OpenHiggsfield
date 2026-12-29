// Adapted from workingprototype/Fuobe bad7364c, MIT (licenses/fuobe.txt).
/** Click to Ad's voiceover script while its settings change, and the per-product draft kept for this tab. */

/** A setting changed (presenter, style, instructions): a script the person edited stays; a written one is written again. */
export function scriptAfterChange(script: string | null, edited: boolean): string | null {
  return edited ? script : null;
}
