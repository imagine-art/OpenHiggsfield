/** Original card artwork. The preview and the movie exporter call the same painter. */
export const papers = {
  apricot: ['#ffe0ba','#fb996f','#42262f','#ffe472','#b53445'],
  night: ['#16316b','#090e2a','#fff4d8','#fed867','#8aafe9'],
  garden: ['#d9f8ce','#92cc98','#1d3e32','#fcad86','#347768'],
} as const;
export interface Greeting {
  occasion:string; recipient:string; message:string; sender:string; theme:keyof typeof papers;
}
export function readGreeting(card:Greeting) {
  return [card.occasion.trim()+', '+card.recipient.trim()+'!',card.message.trim(),card.sender.trim()?'From '+card.sender.trim()+'.':''].filter(Boolean).join(' ');
}

export function wrapMessage(text:string, max:number, width:(value:string)=>number) {
  let line='';
  const output:string[]=[];
  for (const word of text.trim().split(/\s+/)) {
    if (line && width(line+' '+word)>max) {output.push(line);line='';}
    if (line)line+=' ';
    for (const letter of word) {
      if (line && width(line+letter)>max) {output.push(line);line='';}
      line+=letter;
    }
  }
  if (line)output.push(line);
  return output;
}

export function paintCard(canvas:HTMLCanvasElement, card:Greeting, seconds:number, picture?:ImageBitmap) {
  const c=canvas.getContext('2d');
  if (!c)throw Error('This browser cannot draw a card. Try a recent browser.');
  const [top,bottom,ink,sun,accent]=papers[card.theme];
  c.save();
  c.scale(canvas.width/960,canvas.height/1200);
  const gradient=c.createLinearGradient(0,0,250,1200);
  gradient.addColorStop(0,top);gradient.addColorStop(1,bottom);
  c.fillStyle=gradient;c.fillRect(0,0,960,1200);
  c.strokeStyle=ink;c.lineWidth=3;c.globalAlpha=.26;
  c.beginPath();c.roundRect(32,32,896,1136,44);c.stroke();c.globalAlpha=1;
  // Ribbon pieces fall along the margins, with a small lateral drift.
  for(let i=0;i<42;i++){
    const y=(i*173+seconds*(40+i%6*13))%1280-40;
    const margin=55+(i*23%56)+Math.sin(i+seconds)*14;
    c.save();c.translate(i%2?margin:960-margin,y);c.rotate(i*15+seconds*.8);
    c.fillStyle=i%3===0?accent:i%3===1?'#fff4d8':sun;
    c.fillRect(-5,-11,10,22);c.restore();
  }
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;
  c.font='600 52px sans-serif';c.fillText(card.occasion,480,138,710);
  c.font='bold 104px serif';c.fillText(card.recipient,480,239,738);
  c.save();c.translate(480,537+Math.sin(seconds*2.1)*11);
  c.rotate(Math.sin(seconds*1.9)*.08);
  const circle=(x:number,y:number,r:number,fill:string)=>{
    c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  };
  for(let i=0;i<16;i++){
    c.save();c.rotate(i*Math.PI/8+seconds*.14);
    circle(0,-158,40+Math.sin(i+seconds*3)*4,accent);
    c.restore();
  }
  circle(0,0,159,sun);
  if(picture){
    c.clip();
    const side=Math.min(picture.width,picture.height);
    c.drawImage(picture,(picture.width-side)/2,(picture.height-side)/2,side,side,-159,-159,318,318);
  }else{
    const blink=seconds%3.2>3.04;
    for(const sign of [-1,1]){
      circle(sign*82,30,20,'#f38373');
      c.beginPath();c.ellipse(sign*51,-26,10,blink?2:17,0,0,2*Math.PI);c.fillStyle='#45242a';c.fill();
    }
    c.beginPath();c.arc(0,4,49,.35,Math.PI-.35);
    c.lineCap='round';c.lineWidth=10;c.strokeStyle='#45242a';c.stroke();
  }
  c.restore();
  c.fillStyle=ink;
  let size=44, lines:string[]=[];
  do {
    c.font='500 '+size+'px sans-serif';
    lines=wrapMessage(card.message,686,word=>c.measureText(word).width);
    if(lines.length*size*1.26<=270)break;
    size-=2;
  }while(size>=16);
  lines.forEach((line,i)=>c.fillText(line,480,905+(i-(lines.length-1)/2)*size*1.26,690));
  c.font='italic 46px serif';
  if(card.sender.trim())c.fillText('From '+card.sender.trim(),480,1090,710);
  c.restore();
}
