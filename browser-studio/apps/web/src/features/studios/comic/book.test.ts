import 'fake-indexeddb/auto';
import { expect,it } from 'vitest';
import { bookScript, begin, bookDraft, chapter, margin, page, pagesIn, panel, paper, slots } from './book.ts';

it('keeps all panels on the page, in reading order, with no cropping or overlap',()=>{
  for(const layout of ['opening','grid','strip'] as const) {
    for(let count=1;count<=6;count++){
      const p={...page(Array.from({length:count},()=>panel())),layout};
      const left=slots(p,'ltr'),right=slots(p,'rtl');
      expect(left).toHaveLength(count);
      expect(left.at(-1)!.y+left.at(-1)!.height).toBe(paper.height-margin);
      for(const [i,box] of left.entries()) {
        expect(right[i]).toEqual({...box,x:paper.width-box.x-box.width});
        expect(box.x).toBeGreaterThanOrEqual(margin);
        expect(box.y).toBeGreaterThanOrEqual(margin);
        for(const other of left.slice(i+1)) {
          expect(box.x+box.width<other.x || box.y+box.height<other.y).toBe(true);
        }
      }
    }
  }
});

it('preserves uploaded art in a separately saved edition and orders the whole book',async()=>{
  const book=begin();
  const frame=book.chapters[0]!.pages[0]!.panels[0]!;
  frame.image={name:'picture',blob:new Blob(['saved'])};
  book.chapters.push(chapter('Second',[page(),page()]));
  await bookDraft().save(book);
  frame.image=undefined;
  const copy=(await bookDraft().load())!;
  expect(await copy.chapters[0]!.pages[0]!.panels[0]!.image?.blob.text()).toBe('saved');
  expect(pagesIn(copy).map(p=>p.filename)).toEqual(['ch001-p001.png','ch002-p001.png','ch002-p002.png']);
});

it('exports the script in reading order and restarts page numbers in each chapter', () => {
  const book = begin();
  book.direction = 'rtl';
  book.chapters.push(chapter('Day', [page([panel('Sea', 'First\nlight', 'Hello')])]));
  const script = bookScript(book);
  expect(script).toContain('Panel 2\nScene: An old car\nUma: No timetable?\nPanel 3');
  expect(script).toContain('Chapter 2 · Day\n\nPage 1\nPanel 1\nScene: Sea\nCaption: First\nlight\nDialogue: Hello\n');
  expect(script).not.toContain('undefined');
});
