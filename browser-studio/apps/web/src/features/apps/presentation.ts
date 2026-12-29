import {APPS,type AppData} from '@openhiggsfield/catalog';

// Group by controls and purpose. The grid adjusts to longer names and additional fields.
const includes=(keys:string,id:string)=>keys.split(' ').includes(id);
// Native tools can change the intended output while keeping the same input layout.
const families:Readonly<Record<string,string>>={
  'headshot':'ai-headshot-generator',
  'nine-angles':'shots', 'character-sheet':'shots',
  'new-angle':'angles',
  'storyboard-sheet':'whats-next',
  'interior':'style-snap', 'restyle':'style-snap', 'match-style':'style-snap',
  'sketch':'sketch-to-real',
  'skin':'skin-enhancer', 'repair':'skin-enhancer', 'older':'skin-enhancer',
  'colourise':'color-grading', 'season':'color-grading',
  'expand':'expand-image',
  'outfit':'outfit-swap',
  'hair':'ai-stylist',
  'pose':'outfit-shot',
  'together':'character-swap',
  'animate':'behind-the-scenes',
  'start-end':'transitions',
  'video-face':'recast', 'talking':'recast',
  'video-restyle':'clipcut',
  'video-scene':'video-background-remover', 'video-clean':'video-background-remover',
  'product-shot':'packshot', 'packshots':'packshot',
  'in-hand':'commercial-faces',
  'product-spin':'3d-rotation', 'seamless':'3d-rotation',
  'pour':'bullet-time-splash',
  'unbox':'asmr-classic',
  'ugc':'asmr-host',
  'figurine':'plushies',
  'voxel':'brick-cube',
  'retro-3d':'3d-render',
  'trading-card':'victory-card',
  'comic':'comic-book',
  'game-intro':'pixel-game',
  'sticker':'glitter-sticker',
  'cover':'signboard',
  'emoji':'social-media-icon',
  'miniature':'3d-figure',
};
export function presentation({id:key,output,group}:AppData){
  const id=families[key]??key;
  const illustrated=includes('3d-figure 3d-render brick-cube comic-book ghoulgao giallo-horror idol latex mascot melting-doodle mugshot mukbang pixel-game rapgod renaissance roller-coaster skibidi social-media-icon storm-creature this-is-fine victory-card 60s-cafe billboard j-poster burning-sunset gtai cloud-surf j-magazine sketch-to-real yes-kiss',id);
  const large=includes('bullet-time-scene giant-product volcano-ad burning-sunset gtai',id);
  const extended=includes('character-swap banana-eating 3d-rotation bullet-time-splash bullet-time-white graffiti-ad poster sand-worm asmr-add-on asmr-classic asmr-host asmr-promo breakdown chameleon commercial-faces face-swap fridge-ad magic-button game-dump kick-ad outfit-shot packshot macroshot-scene outfit-swap recast truck-ad video-background-remover',id);
  const title=large?3:illustrated||extended?2:1;
  const mobileTitle=includes('cloud-surf j-magazine macroshot-scene chameleon',id)?3:id==='behind-the-scenes'?2:title;
  const direct=includes('character-swap face-swap game-dump plushies recast sticker-matchcut style-snap surrounded-by-animals transitions video-background-remover',id);
  const settings=(illustrated||large||includes('banana-eating 3d-rotation bullet-time-splash bullet-time-white graffiti-ad poster sand-worm behind-the-scenes chameleon fridge-ad magic-button kick-ad outfit-shot packshot macroshot-scene macroshot-product nano-strike nano-theft simlife plushies truck-ad',id));
  const short=includes('character-swap chameleon game-dump nano-strike outfit-swap sketch-to-real sticker-matchcut',id);
  const detail=includes('face-swap recast',id)?3:short?1:id==='macroshot-product'?0:2;
  const phoneDetail=id==='face-swap'?6:includes('asmr-host asmr-promo breakdown fridge-ad magic-button recast simlife transitions vending-machine video-background-remover burning-sunset gtai',id)?4:includes('character-swap ai-headshot-generator signboard surrounded-by-animals 60s-cafe chameleon game-dump nano-strike sticker-matchcut',id)?2:includes('outfit-swap sketch-to-real',id)?1:!detail?0:3;
  const field=includes('asmr-add-on asmr-promo',id)?208:includes('kick-ad outfit-shot packshot macroshot-scene chameleon',id)?148:includes('nano-strike simlife',id)?142:id==='outfit-swap'?184:124;
  const dock=includes('angles relight',id)?'focus':includes('shots zooms ai-stylist whats-next',id)?'compact':includes('clipcut urban-cuts virality-predictor',id)?'guide':id==='color-grading'?'color':id==='skin-enhancer'?'retouch':id==='meme-generator'?'wide':'standard';
  const scope=output==='video'?'Motion study':output==='audio'?'Sound design':group==='Ads & Products'?'Product image':'Photo studio';
  return {family:id,illustrated,title,mobileTitle,direct,settings,detail,phoneDetail,field,dock,scope};
}

// The studio ships one rendered still per native tool. It stays underneath
// the live canvas on devices where drawing is slow or unavailable.
export function coverFor(app:AppData){
  const original=APPS.find(item=>item.id===app.id);
  const related=APPS.find(item=>families[item.id]===app.id);
  const sameGroup=APPS.find(item=>item.group===app.group&&item.output===app.output);
  const id=(original??related??sameGroup)?.id??'product-shot';
  return './reel/'+id+'.jpg';
}
