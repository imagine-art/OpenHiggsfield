import { strFromU8, unzipSync } from 'fflate';
import { fromCues, type Sound } from './plan.ts';

// Keep remote material inert. A template never enters the document or loads the article's embeds.
const maxBytes=4_000_000;
function check(text:string) {
  if(!text.trim()||text.includes('\0'))throw Error('No readable text found. Paste your script instead.');
  if(text.length>150000)throw Error('Choose a section of up to 150,000 characters.');
  return text.trim();
}
export function article(html:string) {
  const template=document.createElement('template');
  template.innerHTML=html;
  const root=template.content;
  root.querySelectorAll('script,style,nav,aside,header,footer,noscript,iframe,form,svg,[hidden]').forEach(el=>el.remove());
  const body=root.querySelector('article,main')??root;
  body.querySelectorAll('p,div,br,li,section,h1,h2,h3,h4').forEach(el=>el.after('\n'));
  return check((body.textContent??'').split('\n').map(line=>line.trim()).filter(Boolean).join('\n'));
}

export function docx(bytes:Uint8Array) {
  const path='word/document.xml';
  let found=false;
  const xml=unzipSync(bytes,{filter:entry=>{
    if(entry.name!==path)return false;
    if(found||entry.originalSize>maxBytes)throw Error('Choose a shorter Word document.');
    found=true;
    return true;
  }})[path];
  if(!xml||xml.length>maxBytes)throw Error('Save as a Word document or paste the script.');
  const text=strFromU8(xml);
  if(/<!DOCTYPE/i.test(text))throw Error('Paste the text of this document instead.');
  const body=new DOMParser().parseFromString(text,'application/xml');
  if(body.querySelector('parsererror'))throw Error('Could not read this Word document. Paste the text instead.');
  return check(Array.from(body.getElementsByTagNameNS('*','p'),p=>
    Array.from(p.getElementsByTagNameNS('*','t'),t=>t.textContent).join('')).join('\n'));
}

export async function documentText(file:File) {
  if(file.size>maxBytes)throw Error('Choose a document under 4 MB.');
  if(/\.docx$/i.test(file.name)){
    try{return docx(new Uint8Array(await file.arrayBuffer()));}
    catch{throw Error('Could not read this Word document. Save a smaller .docx file or paste the script.');}
  }
  const text=await file.text();
  return /\.html?$/i.test(file.name)?article(text):check(text);
}

export function pageAddress(value:string) {
  try {
    const url=new URL(value.trim());
    if(url.protocol==='https:'&&!url.username&&!url.password)return url;
  } catch { /* Show one actionable message for invalid addresses. */ }
  throw Error('Enter a public https link without sign-in details.');
}

export async function pageText(value:string,signal:AbortSignal) {
  const url=pageAddress(value);
  let response:Response;
  try {
    response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),credentials:'omit',referrerPolicy:'no-referrer'});
  } catch {
    signal.throwIfAborted();
    throw Error('The browser couldn’t read this page. Check your connection and the site permissions under Advanced, or open a saved HTML file or paste the text.');
  }
  if(!response.ok||!response.body)throw Error('This page could not be opened. Check the address or paste its text.');
  const type=response.headers.get('content-type')??'';
  if(!/^text\/(html|plain|markdown)\b/i.test(type))throw Error('Use a link to an article or text file.');
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let size=0,text='';
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>maxBytes){
        await reader.cancel();
        break;
      }
      text+=decoder.decode(value,{stream:true});
    }
  }catch{
    signal.throwIfAborted();
    if(size<=maxBytes)throw Error('Reading the page was interrupted. Try again or paste the text.');
  }finally{reader.releaseLock();}
  if(size>maxBytes)throw Error('This page is too large. Paste a shorter section.');
  text+=decoder.decode();
  return /^text\/html/i.test(type)?article(text):check(text);
}

async function decode(file:Blob) {
  try {
    const context=new OfflineAudioContext(1,1,16000);
    return await context.decodeAudioData(await file.arrayBuffer());
  }catch{throw Error('Could not open this recording. Try a WAV or MP3 file.');}
}
export async function sound(file:Blob,name:string):Promise<Sound>{
  const decoded=await decode(file);
  if(!decoded.duration||decoded.duration>600)throw Error('Choose up to ten minutes of audio.');
  if(!Array.from({length:decoded.numberOfChannels},(_,n)=>decoded.getChannelData(n)).some(samples=>samples.some(n=>Math.abs(n)>.0001)))
    throw Error('This recording is silent. Check your microphone or choose another file.');
  return {name,file,seconds:decoded.duration};
}

export async function listen(audio:Sound,signal:AbortSignal,status:(message:string)=>void){
  const decoded=await decode(audio.file);
  signal.throwIfAborted();
  const mix=new OfflineAudioContext(1,decoded.length,16000);
  const src=mix.createBufferSource();
  src.buffer=decoded;
  src.connect(mix.destination);
  src.start();
  const samples=(await mix.startRendering()).getChannelData(0).slice();
  const {transcribe}=await import('@openhiggsfield/on-device');
  signal.throwIfAborted();
  const lines=await transcribe(samples,(fraction,label)=>status(label+' · '+Math.round(fraction*100)+'%'),signal);
  signal.throwIfAborted();
  return fromCues(lines);
}
