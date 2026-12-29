import { expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { reorder, sheetZip } from './sheet.tsx';

it('exports the originals in visible order, all notes, settings and palette with untrusted text escaped', async () => {
  const ids = ['A', 'B', 'C'];
  const settings = { wardrobe: 'Linen', kind: 'character' };
  const sheet = { name: 'Ticket <script>', details: 'A & B\nC', imageIds: reorder(ids, 1, 0), palette: ['#Aabbcc'], settings };
  const archive = await sheetZip(sheet, async id => new Blob([id], { type: 'image/jpeg' }));
  const files = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const text = (file: string) => strFromU8(files[file]!);
  expect(ids).toEqual(['A','B','C']);
  expect(['01','02','03'].map(n => text('pictures/' + n + '.jpg'))).toEqual(['B','A','C']);
  expect(text('index.html')).toContain('Ticket &lt;script&gt;');
  expect(text('index.html')).toContain('A &amp; B\nC');
  expect(text('index.html')).toContain('border-color:#Aabbcc');
  expect(JSON.parse(text('details.json'))).toEqual({ ...sheet, imageIds: undefined, files: ['pictures/01.jpg','pictures/02.jpg','pictures/03.jpg'] });
});

it('refuses a partial export if the picture is missing', async () => {
  await expect(sheetZip({ name: 'Test', details: '', imageIds: ['unknown'] }, async () => { throw Error('Missing'); })).rejects.toThrow('Missing');
});

it('retains the uploaded motion source and camera choice with the portrait', async () => {
  const clip = new Blob(['movie'], {type:'video/mp4'});
  const sheet = { name:'Studio pose', details:'Motion', imageIds:['portrait'], settings:{move:'arc-left'} };
  const archive = await sheetZip(sheet, async id => new Blob([id], {type:'image/png'}), clip);
  const files = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  expect(strFromU8(files['motion.mp4']!)).toBe('movie');
  expect(strFromU8(files['index.html']!)).toContain('src="motion.mp4"');
  expect(JSON.parse(strFromU8(files['details.json']!)).settings.move).toBe('arc-left');
});
