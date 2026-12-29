export type Curve = [number,number,number,number];
export const curves: Record<string,Curve> = { Quick: [.16,1,.3,1], Smooth: [.42,0,.58,1], Linear: [0,0,1,1], Accelerate: [.42,0,1,1] };
export interface Pose { x:number; y:number; size:number; rotation:number; opacity:number }
export interface Key extends Pose { time:number }
export interface Layer {
  id: string; kind: 'eyebrow'|'title'|'graphic'|'line'|'text'; name: string;
  x: number; y: number; size: number; opacity: number; start: number; end:number; hidden?:boolean; text?: string;
  rotation?:number; keys?:Key[];
}
export const makeLayer = (kind: Layer['kind'], name:string):Layer => ({
  id: crypto.randomUUID(), kind, name, x: 0, y: 0, size: 100, opacity: 100, start: 0, end: 100,
});
export const stack = () => [
  makeLayer('eyebrow', 'Eyebrow'), makeLayer('title', 'Headline'), makeLayer('graphic', 'Chart or logo'), makeLayer('line','Progress line'),
];

export interface Design {
  layers?: Layer[];
  curve?: Curve;
  mode: 'type' | 'chart' | 'logo';
  text: string;
  label: string;
  rows: string;
  accent: string;
  ink: string;
  background: string;
  aspect: string;
  seconds: number;
  speed: number;
  fps: number;
}

export const first: Design = {
  mode:'type', text:'A new\nperspective.', label:'01   /   STUDIO NOTES',
  rows:'January,32\nFebruary,61\nMarch,48\nApril,85',
  accent:'#d1fe17', ink:'#f4f3f9', background:'#19181f',
  aspect:'16:9', seconds:5, speed:1, fps:24
};

export function bars(text:string) {
  const rows = text.split(/\r?\n/).filter(r=>r.trim());
  if (!rows.length || rows.length>8) throw Error('Enter one to eight rows.');
  return rows.map((row,i)=>{
    const [name,value,extra] = row.split(',').map(t=>t.trim());
    const n = Number(value);
    if (!name || !value || extra!==undefined || !Number.isFinite(n) || n<0 || n>1e9) throw Error('Row '+(i+1)+' needs a label, a comma and a nonnegative number.');
    return {name, value:n};
  });
}

export function pose(layer:Layer, values?:Record<string,number>):Pose {
  return {
    x:values?.x ?? layer.x, y:values?.y ?? layer.y, size:values?.size ?? layer.size,
    opacity:values?.opacity ?? layer.opacity, rotation:values?.rotation ?? layer.rotation ?? 0,
  };
}

export function paint(canvas:HTMLCanvasElement,d:Design,time:number,layers:Record<string,number>[],logo?:ImageBitmap) {
  const g=canvas.getContext('2d');
  if (!g) throw Error('Canvas drawing is unavailable.');
  const w=canvas.width, h=canvas.height, unit=Math.min(w,h);
  const text=(value:string,x:number,y:number,size:number,width:number,color=d.ink,weight=650)=>{
    g.font=weight+' '+size+'px "Inter Variable", sans-serif';
    g.fillStyle=color;
    g.fillText(value,x,y,width);
  };
  g.fillStyle=d.background; g.fillRect(0,0,w,h);
  for(const [index,item] of d.layers!.entries()) {
    if (item.hidden || time * 100 < item.start || time * 100 > item.end) continue;
    const state=layers[index]!;
    const transform=pose(item,state);
    const opacity=transform.opacity/100;
    g.save(); g.textBaseline='middle'; g.globalAlpha=opacity;
    g.translate(w*(.5+transform.x/100),h*(.5+transform.y/100));
    g.rotate(transform.rotation*Math.PI/180);
    g.scale(transform.size/100,transform.size/100); g.translate(-w/2,-h/2);
    if (item.kind==='eyebrow') {
      g.globalAlpha=opacity*state.enter0!;
      g.fillStyle=d.accent; g.fillRect(w*.066,h*.085,unit*.025,unit*.025);
      text(d.label,w*.066+unit*.05,h*.085+unit*.0125,unit*.03,w*.76,d.ink,550);
    } else if (item.kind==='title') {
      if (d.mode==='chart') {
        g.globalAlpha=opacity*state.enter0!;
        text(d.text.replaceAll('\n',' '),w*.066,h*.21,unit*.078,w*.85);
      } else if (d.mode==='logo') {
        g.textAlign='center';g.globalAlpha=opacity*state.enter0!;
        text(d.text.replaceAll('\n',' '),w*.5,h*.75,unit*.08,w*.82);
      } else {
        const lines=d.text.split('\n');
        const size=Math.min(unit*.195,h*.61/lines.length);
        lines.forEach((line,i)=>{
          const p=state['enter'+i]!;
          const y=h*.5 + (i-(lines.length-1)/2)*size*1.06;
          g.save();g.beginPath();g.rect(w*.065,y-size*.54,w*.87,size*1.08);g.clip();
          text(line,w*.068,y+(1-p)*size*1.14,size,w*.85,i===lines.length-1?d.accent:d.ink,800);
          g.restore();
        });
      }
    } else if (item.kind==='graphic' && d.mode==='chart') {
      const data=bars(d.rows);
      const max=Math.max(...data.map(row=>row.value),1);
      const step=h*.58/data.length;
      data.forEach(({name,value},i)=>{
        const p=state['enter'+i]!;
        const y=h*.33+(i+.5)*step;
        const size=Math.min(step*.45,unit*.044);
        g.globalAlpha=opacity;
        text(name,w*.066,y,size,w*.22);
        g.fillStyle=d.ink;g.globalAlpha=.12*opacity;g.fillRect(w*.31,y-step*.2,w*.48,step*.4);
        g.globalAlpha=opacity;g.fillStyle=d.accent;g.fillRect(w*.31,y-step*.2,w*.48*p*value/max,step*.4);
        text((value*p).toLocaleString(undefined,{maximumFractionDigits:2}),w*.81,y,size,w*.14);
      });
    } else if (item.kind==='graphic' && d.mode==='logo') {
      const p=state.enter0!;
      const scale=logo ? Math.min(w*.64/logo.width,h*.36/logo.height)*(.7+.3*p) : 1;
      g.beginPath();g.rect(0,h*.27,w,h*.38*p);g.clip();
      if (logo) g.drawImage(logo,(w-logo.width*scale)/2,h*.46-logo.height*scale/2,logo.width*scale,logo.height*scale);
      else {
        g.textAlign='center';
        text(d.text.trim()[0]?.toUpperCase() ?? 'A',w*.5,h*.46,unit*.35,w*.63,d.accent,900);
      }
    } else if (item.kind==='text') {
      g.textAlign='center'; g.globalAlpha=opacity*state.enter0!;
      text(item.text ?? '',w*.5,h*.5 + unit*.12*(1-state.enter0!),unit*.07,w*.9);
    } else if (item.kind==='line') {
      g.fillStyle=d.accent;g.fillRect(w*.066,h*.94,w*.868*state.progress!,Math.max(2,unit*.006));
    }
    g.restore();
  }
}
