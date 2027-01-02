import { strToU8, zipSync } from 'fflate';
import { stagePicture } from '@openhiggsfield/scenes';
import { addCreation } from '@openhiggsfield/studio-core';
import { fileName, save } from '../../../kit/media.ts';
import { bookScript, pagesIn, paper, slots, type Book } from './book.ts';
import { drawPage } from './art.ts';

export type Format = 'Script TXT' | 'Page PNG' | 'PDF' | 'CBZ' | 'Webtoon';
const xml = (text:string) => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const archive = (files:Record<string,Uint8Array>,type:string) =>
  new Blob([Uint8Array.from(zipSync(files,{level:0}))],{type});

async function download(book:Book, canvas:HTMLCanvasElement, suffix:string) {
  const blob = await stagePicture(canvas);
  await addCreation(blob,{from:'studios',modelName:'Comic Studio',prompt:book.title+' · '+suffix,kind:'image'});
  save(blob,fileName(book.title,'image/png').replace(/\.png$/,'')+'-'+suffix+'.png');
}

/** Export each page exactly once. Webtoon crops in story order and splits at
 * panel boundaries before the browser's canvas height limit can erase pixels. */
export async function output(book:Book,current:string,format:Format,signal:AbortSignal,progress:(value:number)=>void) {
  const list = pagesIn(book);
  const stem = fileName(book.title,'image/png').replace(/\.png$/,'');
  if (format === 'Script TXT') {
    signal.throwIfAborted();
    save(new Blob([bookScript(book)], { type: 'text/plain;charset=utf-8' }), stem + '-script.txt');
    return;
  }
  const files:Record<string,Uint8Array> = {};
  const pdf = format==='PDF' ? await (await import('pdf-lib')).PDFDocument.create() : undefined;
  pdf?.setTitle(book.title);
  pdf?.setCreator('OpenHiggsfield Comic Studio');
  if (format==='CBZ') {
    files['ComicInfo.xml'] = strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<ComicInfo><Series>'+xml(book.title)+
      '</Series><PageCount>'+list.length+'</PageCount><Manga>'+(book.direction==='rtl'?'YesAndRightToLeft':'No')+'</Manga></ComicInfo>');
  }
  let strip = document.createElement('canvas');
  const width=800;
  let y=20;
  const finish = async (last:boolean) => {
    const cropped = document.createElement('canvas');
    cropped.width=width;cropped.height=y;
    cropped.getContext('2d')!.drawImage(strip,0,0);
    strip.width=0;strip=document.createElement('canvas');
    y=20;
    if (last && !Object.keys(files).length) return download(book,cropped,'webtoon');
    const key='webtoon-'+String(Object.keys(files).length+1).padStart(3,'0')+'.png';
    files[key] = new Uint8Array(await (await stagePicture(cropped)).arrayBuffer());
  };
  for (const [i,{page,filename}] of list.entries()) {
    if (format==='Page PNG' && page.id!==current) continue;
    signal.throwIfAborted();
    const canvas=await drawPage(page,book.direction,signal);
    if (format==='Page PNG') return download(book,canvas,filename.slice(0,-4));
    if (format==='Webtoon') {
      for (const box of slots(page,book.direction)) {
        const h=Math.round(box.height*width/box.width);
        if(y+h+20>12000) await finish(false);
        if(strip.width!==width) {
          strip.width=width;strip.height=12000;
          const g=strip.getContext('2d')!;g.fillStyle='#fffcf8';g.fillRect(0,0,width,12000);
        }
        strip.getContext('2d')!.drawImage(canvas,box.x,box.y,box.width,box.height,0,y,width,h);
        y+=h+20;
      }
    } else {
      const png=await (await stagePicture(canvas)).arrayBuffer();
      if (pdf) {
        const image=await pdf.embedPng(png);
        const size={width:paper.width/2,height:paper.height/2};
        pdf.addPage([size.width,size.height]).drawImage(image,size);
        await image.embed();
      } else files[filename]=new Uint8Array(png);
    }
    canvas.width=0;
    progress((i+1)/list.length);
  }
  signal.throwIfAborted();
  if (pdf) {
    const bytes = await pdf.save();
    signal.throwIfAborted();
    save(new Blob([Uint8Array.from(bytes)],{type:'application/pdf'}),stem+'.pdf');
  } else if (format==='Webtoon') {
    await finish(true);
    signal.throwIfAborted();
    if(Object.keys(files).length)save(archive(files,'application/zip'),stem+'-webtoon.zip');
  } else save(archive(files,'application/vnd.comicbook+zip'),stem+'.cbz');
}
