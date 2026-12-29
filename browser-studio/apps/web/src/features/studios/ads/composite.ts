import { picture } from '../../../kit/media.ts';
import { productAddress, productText, words, type Variant } from './document.ts';
import { planAd, themeFrom, coverCrop, type AdContent, type Measure } from './fuobe/layout.ts';
import { drawPlan, measureText } from './fuobe/render.ts';

type Size = {w:number; h:number};
const clean = (s?: string) => (s ?? '').replace(/\s+/gu,'');
export function layoutCard(v: Variant, closing:boolean, image:Size, logo:Size|null, measure:Measure) {
  const copy = words(v);
  const product = productText(v).name.trim();
  const line = [!copy.hook.includes(product) && !closing ? product : '', copy.offer].filter(Boolean).join(' · ');
  const site = productAddress(v.product.link)?.hostname.replace(/^www\./,'') ?? '';
  const font = v.kit.font==='Inter' ? 'Inter Variable' : v.kit.font==='monospace' ? 'Courier New' : v.kit.font;
  const content: AdContent = {
    headline: closing ? product : copy.hook, brand:v.kit.name,
    body:[line,closing ? '' : copy.details,closing || v.format==='picture' ? site : ''].filter(Boolean).join('  •  '),
    cta:copy.action,
  };
  const plan = planAd({ratio:v.ratio, layout:closing ? 'frame' : v.layout, image, logo, measure, content,
    theme:themeFrom({colors:[v.kit.accent], fonts:{heading:font,body:font}})});
  const labels = [
    [content.headline,plan.headline,'opening line'],[content.body,plan.body,'product details'],
    [content.cta,plan.cta?.text,'button text'],[!logo && content.brand?.toUpperCase() || '',plan.brand,'brand name'],
  ] as const;
  for (const [text,box,field] of labels) {
    if (clean(text) !== clean(box?.lines.join(''))) throw Error('Shorten the '+field+' to fit '+v.ratio+'.');
  }
  const last = plan.body ?? plan.headline;
  if (plan.headline.y + plan.headline.lines.length * plan.headline.lineHeight > (plan.body?.y ?? plan.h) ||
      last.y + last.lines.length * last.lineHeight > (plan.cta?.y ?? plan.h)) throw Error('Shorten your text to fit '+v.ratio+'.');
  return plan;
}

const size = (image: ImageBitmap) => ({w:image.width,h:image.height});
function card(v: Variant, closing: boolean, product: ImageBitmap, presenter: ImageBitmap|null, logo: ImageBitmap|null) {
  const main = v.format === 'video' && !closing && presenter ? presenter : product;
  const plan = layoutCard(v,closing,size(main),logo ? size(logo) : null,measureText);
  const canvas = document.createElement('canvas');
  canvas.width = plan.w;
  canvas.height = plan.h;
  const ctx = canvas.getContext('2d',{alpha:false});
  if (!ctx) throw Error('Open this ad in a browser that supports drawing.');
  drawPlan(ctx,plan,main,logo);
  if (presenter && v.format === 'picture' && plan.image) {
    const r = plan.image;
    const side = Math.min(r.w,r.h)*0.30;
    const x = r.x+r.w-side-r.w*0.055;
    const y = r.y+r.h*0.075;
    const crop = coverCrop(presenter.width,presenter.height,side,side);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x+side/2,y+side/2,side/2,0,Math.PI*2);
    ctx.lineWidth = 12;
    ctx.strokeStyle = v.kit.accent;
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(presenter,crop.sx,crop.sy,crop.sw,crop.sh,x,y,side,side);
    ctx.restore();
  }
  return canvas;
}

export async function drawCards(v: Variant) {
  if (!v.product.photo) throw Error('Add a product photo first.');
  const opened: ImageBitmap[] = [];
  const open = async (b:Blob) => {
    const bitmap = await picture(b);
    opened.push(bitmap);
    return bitmap;
  };
  try {
    const product = await open(v.product.photo.blob);
    const presenter = v.presenter ? await open(v.presenter.blob) : null;
    const logo = v.kit.logo ? await open(v.kit.logo.blob) : null;
    await document.fonts?.ready;
    return {
      first: card(v,false,product,presenter,logo),
      last: v.format === 'video' ? card(v,true,product,presenter,logo) : undefined,
    };
  } finally { opened.forEach(img=>img.close()); }
}

export async function render(v:Variant, signal:AbortSignal, onProgress:(p:number)=>void) {
  signal.throwIfAborted();
  const {first,last} = await drawCards(v);
  signal.throwIfAborted();
  if (!last) return new Promise<Blob>((resolve,reject)=>first.toBlob(file=>file?.size ? resolve(file) : reject(Error('The browser could not save a picture.')), 'image/png'));
  const {writeMovie} = await import('@openhiggsfield/on-device');
  const canvas = document.createElement('canvas');
  canvas.width = first.width;
  canvas.height = first.height;
  const ctx = canvas.getContext('2d',{alpha:false})!;
  const sound = v.narration ? await new OfflineAudioContext(2,1,48000).decodeAudioData(await v.narration.blob.arrayBuffer())
    .catch(()=>{ throw Error('Choose a different voice recording. This browser could not play it.'); }) : undefined;
  signal.throwIfAborted();
  return writeMovie({canvas, signal, onProgress, seconds:v.seconds, sound, draw(t) {
    ctx.globalAlpha = 1;
    ctx.drawImage(first,0,0);
    // Leave a steady end card for the final two seconds.
    const fade = (t*v.seconds - (v.seconds-2.5))*2;
    if (fade > 0) {
      ctx.globalAlpha = Math.min(1,fade);
      ctx.drawImage(last,0,0);
    }
  }});
}
