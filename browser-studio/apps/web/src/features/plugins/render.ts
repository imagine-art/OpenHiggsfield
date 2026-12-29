import { sample, type Tiles } from './blocks.ts';
import { usesTiles, type Card, type Host } from './desk.ts';

export type Artwork = {
  source:Card; host:Host; layers: {name:string;canvas:HTMLCanvasElement}[]; preview:HTMLCanvasElement;
  width:number; height:number; fontSize:number; x:number; y:number; tiles?:Tiles;
};
function canvas(width:number,height:number) {
  return Object.assign(document.createElement('canvas'),{width,height});
}
export function draw(card:Card,host:Host,picture:ImageBitmap): Artwork {
  const [width,height] = card.shape === 'wide' ? [1280,720] : card.shape === 'tall' ? [720,1280] : [1080,1080];
  const image = canvas(width,height);
  const bg = image.getContext('2d')!;
  const scale = Math.max(width/picture.width,height/picture.height) * card.zoom/100;
  const w=picture.width*scale, h=picture.height*scale;
  bg.fillStyle=card.paper;
  bg.fillRect(0,0,width,height);
  bg.drawImage(picture,(width-w)/2,(height-h)/2,w,h);
  const layers = [{name:'Picture',canvas:image}];
  const x = Math.round(width*.064);
  const y = Math.round(height * ({top:.16,middle:.50,bottom:.84}[card.placement]));
  let fontSize = Math.round(Math.min(width,height)*.124);
  if (card.title.trim()) {
    const title = canvas(width,height);
    const pen = title.getContext('2d')!;
    pen.font='bold '+fontSize+'px Arial, sans-serif';
    fontSize = Math.min(fontSize,Math.floor((width-2*x)*fontSize/pen.measureText(card.title).width));
    pen.font='bold '+fontSize+'px Arial, sans-serif';
    pen.fillStyle=card.ink;
    pen.textBaseline='alphabetic';
    pen.fillText(card.title,x,y+Math.round(fontSize*.35));
    const backing = canvas(width,height);
    const strip = backing.getContext('2d')!;
    strip.fillStyle=card.paper;
    strip.fillRect(0, Math.round(y-fontSize*.88),width,Math.round(fontSize*1.76));
    layers.push({name:'Backing',canvas:backing},{name:'Caption',canvas:title});
  }
  const composite = canvas(width,height);
  const flat = composite.getContext('2d')!;
  layers.forEach(layer=>flat.drawImage(layer.canvas,0,0));
  const art:Artwork={source:card,host,layers,preview:composite,width,height,fontSize,x,y};
  if (!usesTiles(host)) return art;
  const columns = card.columns, rows = Math.round(height*columns/width);
  const preview = canvas(columns,rows);
  const pen = preview.getContext('2d')!;
  pen.imageSmoothingQuality='high';
  pen.drawImage(composite,0,0,columns,rows);
  const imageData = pen.getImageData(0,0,columns,rows);
  const tiles = sample(columns,rows,imageData.data,host==='minecraft');
  tiles.colours.forEach((value,i)=>{
    imageData.data[4*i]=value>>16;
    imageData.data[4*i+1]=(value>>8)&255;
    imageData.data[4*i+2]=value&255;
  });
  pen.putImageData(imageData,0,0);
  return {...art,tiles,preview};
}
export const png = (layer:HTMLCanvasElement) => new Promise<Blob>((resolve,reject)=>{
  layer.toBlob(file=>file ? resolve(file) : reject(Error('The picture could not be saved. Try a smaller image.')),'image/png');
});
