import { expect, it } from 'vitest';
import { movePauses, readConversation, turns } from './dialogue-script.ts';

const before = turns('Host: What did you hear?\nGuest: The last train.\nHost: Listen.');
const moved = (script: string) => movePauses(before, turns(script), [300, 2500, 100]);

it.each([
  ['a new first line', 'Guest: Welcome back.\nHost: What did you hear?\nGuest: The last train.\nHost: Listen.', [300, 300, 2500, 100]],
  ['a line in the middle', 'Host: What did you hear?\nGuest: Hm.\nHost: Well?\nGuest: The last train.\nHost: Listen.', [300, 300, 300, 2500, 100]],
  ['a removed line', 'Guest: The last train.\nHost: Listen.', [2500, 100]],
  ['new words in the same line', 'Host: What did you hear?\nGuest: The very last train.\nHost: Listen.', [300, 2500, 100]],
  ['no change', 'Host: What did you hear?\nGuest: The last train.\nHost: Listen.', [300, 2500, 100]],
])('a pause stays with its line after %s', (_, script, pauses) => {
  expect(moved(script)).toEqual(pauses);
});

it('imports UTF-8 scripts with both speakers and keeps continuation lines', async () => {
  const text = await readConversation(new Blob(['\ufeffHost: Hello\r\nAgain\r\nGuest: Café']));
  expect(text).toBe('Host: Hello\nAgain\nGuest: Café');
  expect(turns(text)[0]!.text).toBe('Hello Again');
  for (const value of ['Unlabelled\nGuest: Hello', 'Host: Hello', 'Host: Hi\nGuest: ' + 'a'.repeat(5000)])
    await expect(readConversation(new Blob([value]))).rejects.toThrow();
  await expect(readConversation(new Blob([new Uint8Array([255])]))).rejects.toThrow(/UTF-8/);
});
