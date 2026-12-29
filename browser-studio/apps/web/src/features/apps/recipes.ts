import { APPS, type AppData, type AppInput } from '@openhiggsfield/catalog';

// Direct addresses have independent forms, drafts and result histories. File
// roles are declared here so the same model filter can protect every entry.
const image=(label:string,id='photo'):AppInput=>({id,label,type:'image'});
const clip:AppInput={id:'video',label:'Source clip',type:'video'};
const choose=(id:string,label:string,...options:string[]):AppInput=>({id,label,type:'choice',initial:options[0],options});
const text=(id:string,label:string,initial:string):AppInput=>({id,label,type:'text',initial});
const reuse=(id:string,base:string,name:string):AppData=>{
  const app=APPS.find(a=>a.id===base);
  if(!app)throw Error('Missing form '+base);
  return {...app,id,name};
};
const style=choose('finish','Finish','crisp studio lighting','soft late daylight','cool midnight light');
const timing=choose('rhythm','Pacing','one flowing move','a slow reveal','a brisk opening and a quiet finish');
const person=image('Subject photo');
const product=image('Product photo');
const scene=image('Starting picture');
function picture(id:string,name:string,about:string,prompt:string,inputs:AppInput[]=[person,style],group='Enhance & Style'):AppData {
  return {id,name,group,about,inputs,prompt,output:'image',aspect:'1:1'};
}
function movie(id:string,name:string,about:string,prompt:string,inputs:AppInput[]=[scene,timing],group='Video Editing'):AppData {
  return {id,name,group,about,inputs,prompt,output:'video',aspect:'9:16',seconds:'5'};
}
const tools:AppData[]=[
  reuse('ai-headshot-generator','headshot','Studio portrait'),
  picture('ai-stylist','Wardrobe planner','Place two garments on the same subject.',
    'Dress the first person in the garment from the second image and the accessory from the third. Keep fabric, fit and face. Shoot on {set}.',
    [person,image('Garment','garment'),image('Accessory','accessory'),choose('set','Setting','a pale studio sweep','a quiet cobbled lane','a sunlit terrace')],'Face & Identity'),
  reuse('angles','new-angle','Change viewpoint'),
  picture('character-swap','Cast a scene','Change the subject in a still with permission.',
    'In the first still replace the main subject with the character in the second reference. Retain the original location, action, camera and light.',
    [image('Scene to edit'),image('Consenting character','character')],'Face & Identity'),
  picture('color-grading','Color finish','Give a still a controlled film palette.',
    'Regrade this photograph with {tone}. Keep the whites natural and retain the framing and all subjects.',
    [scene,choose('tone','Grade','a warm print and dense blacks','icy blue highlights','muted rose shadows','a silver monochrome range')]),
  reuse('expand-image','expand','Extend the edges'),
  picture('image-background-remover','Isolate a subject','Keep the subject on a transparent layer. Choose a background removal model.',
    'Remove the entire background and keep a transparent alpha layer around the original object.',[scene]),
  picture('meme-generator','Caption card','Give a reaction picture a short caption.',
    'Set the words “{caption}” across the {edge} of this reaction photo in heavy white type with a clean dark border.',
    [scene,text('caption','Caption','Five more minutes'),choose('edge','Caption position','top','bottom')],'Extras'),
  reuse('outfit-swap','outfit','Try on a garment'),
  reuse('recast','video-face','Replace a performer'),
  reuse('skin-enhancer','skin','Natural retouch'),
  reuse('transitions','start-end','Blend two frames'),
  movie('video-background-remover','Separate the subject','Remove one color in this tab or use a matting source.',
    'Extract the moving foreground with transparent edges, retaining the original frame rate and motion.',[clip]),
  picture('whats-next','Continue the scene','Imagine the moment just after this frame.',
    'Show the very next moment from this photograph. Keep the cast, setting and light. The next action is {action}.',
    [scene,text('action','Next action','a small paper boat enters the foreground')],'Professional'),
  picture('shots','Shot list','Explore several compositions from the same still.',
    'Draw a clean {count} contact sheet of this subject. Vary the framing from a wide location shot to an extreme close-up. Keep the lighting and appearance consistent.',
    [scene,choose('count','Frames','2 by 2','3 by 2','3 by 3')],'Professional'),
  picture('zooms','Camera distance','Reframe the same subject at another distance.',
    'Use the same angle and natural perspective. Frame this subject as {distance}, extending the setting only where needed.',
    [scene,choose('distance','Distance','a close portrait','a full-length view','an extremely wide view','a macro study')],'Professional'),
  movie('clipcut','Beat edit','Rework a video into rhythmic cuts.',
    'Recut this shot to a {pulse} pulse with two match cuts, keeping movement continuous and the cast recognizable.',
    [clip,choose('pulse','Beat','slow swinging','steady walking','quick syncopated')]),
  movie('behind-the-scenes','Wider set','Pull back to find the crew behind the picture.',
    'Start on the supplied frame and move backward to reveal flags, a small camera crew and the edge of the set. Use {rhythm}.'),
  movie('urban-cuts','City match cuts','Carry a subject across different city blocks.',
    'Keep the subject sharply defined as the location switches between a tunnel, a crosswalk and a rooftop, with {rhythm}.'),
  movie('sticker-matchcut','Cutout match','Match the center of a decal through three surfaces.',
    'A printed decal of the subject stays centered while the surface changes from paper to a metal cabinet and a bicycle rack with {rhythm}.'),
  picture('game-dump','Arcade album','A contact sheet of a new game world.',
    'Design four different gameplay stills in a neat grid based on the supplied subject. Draw a new world of {world}, with original landmarks and tools.',
    [scene,text('world','Game setting','floating islands and lanterns')],'Games & Characters'),
  reuse('style-snap','match-style','Reference palette'),
  picture('paint-app','Pixel canvas','Repaint a picture with blocky brush marks.',
    'Recreate this composition in a simple bitmap drawing with rough mouse strokes and a small {colors} palette. Keep the subject readable.',
    [scene,choose('colors','Palette','pastel','eight color','high contrast')],'Games & Characters'),
  picture('breakdown','Separate the parts','Lay out the components of a subject.',
    'Make an exploded diagram of the object in this photo. Space the components apart along one axis, with fine guides and {finish}.',
    [scene,style],'Professional'),
  picture('japanese-show','Studio panel','A colorful broadcast set built around one portrait.',
    'Place the subject at the center of a Japanese variety program on an original stage of bright cut paper and geometric signs. Use {finish}.'),
  picture('vending-machine','Display cabinet','Stock a miniature shop with a product.',
    'Stock each shelf of a lit vending cabinet with this exact product, seen through curved glass under {finish}.',[product,style],'Ads & Products'),
  picture('signboard','Street sign','Place a message in the scene.',
    'Add a hand painted shop sign saying “{words}” to the provided scene. Follow its perspective and shadows.',
    [scene,text('words','Sign text','Evening market')],'Ads & Products'),
  picture('glitter-sticker','Foil decal','Create a foil sticker with a bright edge.',
    'Turn the main subject into a printed sticker with a pale die-cut border and fine sparkling foil details. Use {finish}.'),
  picture('plushies','Soft toy','A small fabric version of the subject.',
    'Sew a soft toy inspired by the subject with clear embroidered features, visible seams and {finish}.'),
  picture('surrounded-by-animals','An animal gathering','Bring a small group of animals into the scene.',
    'Place a group of {animals} at different depths surrounding the subject. Match the shadows and keep the face unobstructed.',
    [person,text('animals','Animal type','pale rabbits')]),
  picture('commercial-faces','Campaign portrait','Stage a face and product together.',
    'Show the person in image one with the exact product in image two in a clean campaign portrait. Use {finish}.',
    [person,productWithId(),style],'Ads & Products'),
  reuse('packshot','product-shot','Product on a set'),
  picture('outfit-shot','Fashion stance','Apply an outfit while keeping the subject recognizable.',
    'Style the first person in the supplied outfit on a clean seamless set. Frame as {pose}.',
    [person,image('Outfit','style'),choose('pose','Composition','a waist up editorial','a full-body look','a walking profile')],'Face & Identity'),
  picture('kick-ad','Match day','Design a sports advertisement with the product at the center.',
    'Stage this product at the sideline of a night match, a football arcing in the distance. Preserve all branding and use {finish}.',
    [product,style],'Ads & Products'),
  reuse('sketch-to-real','sketch','Render a sketch'),
  movie('virality-predictor','Opening check','Measure motion and contrast locally. Optionally prepare a new cut.',
    'Rework the opening of the supplied clip around {topic}. Begin with a clear gesture, retain the original setting, then move into the existing action.',
    [clip,text('topic','Story focus','an unexpected discovery')],'Extras'),
];
function productWithId():AppInput{return image('Product photo','product')}

type Treatment=[id:string,name:string,action:string];
const productFilms:Treatment[]=[
  ['asmr-add-on','Texture detail','a fingertip traces the edge of the packaging in close-up'],
  ['asmr-classic','Quiet unpacking','hands carefully lift the lid and unfold thin tissue paper'],
  ['bullet-time-scene','Suspended shot','the product hangs motionless while the camera arcs past suspended dust'],
  ['chameleon','Color drift','the surface shifts through three colors in a band of light'],
  ['asmr-host','Tabletop presenter','a presenter brings the item close to the lens and taps the packaging'],
  ['asmr-promo','Quiet commercial','a soft brush passes across the product, revealing clean lettering'],
  ['macroshot-scene','Tabletop lens','a low camera drifts past the product and focuses on fine reflections in its surroundings'],
  ['magic-button','Switch reveal','a finger presses a large illuminated button and the plinth opens to reveal the item'],
  ['truck-ad','Moving display','a delivery truck turns a corner carrying an oversized display of the product'],
  ['giant-product','City scale','a monumental product rises above a plaza while pedestrians pass below'],
  ['bullet-time-white','White sweep','a camera travels in a fast arc around the object frozen against a bright seamless white backdrop'],
  ['graffiti-ad','Painted wall','a street mural takes shape in layers until it reveals the package'],
  ['bullet-time-splash','Suspended water','a narrow arc of water wraps the object and freezes as the camera travels past it'],
  ['fridge-ad','Cold shelf','a frosted cabinet slides open and mist lifts from a shelf of the products'],
  ['volcano-ad','Lava reveal','glowing stone parts and the intact product emerges on a dark basalt pedestal'],
  ['macroshot-product','Surface study','the lens follows a bevel into an extreme close-up of the label'],
];
const clips:Treatment[]=[
  ['nano-strike','Night patrol','the subject joins a futuristic patrol under violet work lights'],
  ['nano-theft','Neon getaway','the camera follows the subject into a tiny electric roadster on a wet boulevard'],
  ['simlife','Little neighborhood','the subject becomes a stylized neighbor planting flowers in an isometric village'],
  ['3d-render','Clay render','a clay sculpture of the subject slowly turns as its modeled surface becomes glossy enamel'],
  ['3d-figure','Shelf model','a miniature likeness stands on a turntable beside a hand-painted box'],
  ['yes-kiss','A greeting','two consenting adults greet one another with a quick kiss on the cheek in a bright garden'],
  ['latex','Glossy finish','a glossy rubber coating flows across an inanimate model of the subject and settles into a smooth finish'],
  ['pixel-game','Pocket platformer','a small original pixel hero based on the subject hops across rooftops collecting paper stars'],
  ['gtai','Open roads','a third-person game camera follows the subject exploring a new terraced city by scooter'],
  ['j-magazine','Newsstand cover','a fashion magazine opens on a moving cover featuring the subject under neon signs'],
  ['roller-coaster','High track','a ride crests a tall curved track with the subject facing the camera'],
  ['brick-cube','Brick assembly','small colorful toy blocks fly in from the sides to build a sculpture of the subject'],
  ['60s-cafe','Chrome counter','the camera glides across a vintage diner toward the subject'],
  ['victory-card','Winning hand','the subject steps into an embossed victory card as ribbons sweep past the lens'],
  ['sand-worm','Dune giant','a huge segmented creature curves over a distant sand ridge behind the subject'],
  ['skibidi','Odd reflection','a tiny singing reflection of the subject pops out of a washroom mirror and follows the beat'],
  ['j-poster','Theater print','the subject moves inside a layered Japanese theater playbill with hand-printed textures'],
  ['mascot','Team mascot','a round plush mascot inspired by the subject waves to a cheering crowd'],
  ['storm-creature','Cloud giant','thunderclouds form an enormous animal above the subject and break into rain'],
  ['3d-rotation','Object turn','a complete smooth turn reveals the subject from all sides in neutral light'],
  ['burning-sunset','Copper horizon','a low evening sun breaks through dark clouds and silhouettes the subject'],
  ['this-is-fine','Untroubled','the subject calmly reads as a comic gust of wind sends loose papers spinning around the room'],
  ['comic-book','Moving panels','an inked panel of the subject splits into three frames and then rejoins in a burst of color'],
  ['cloud-surf','Sky ride','the subject rides a broad glowing board through a soft ocean of clouds'],
  ['mukbang','Kitchen tasting','the subject tastes a small bowl of fresh noodles at a tidy kitchen counter'],
  ['melting-doodle','Liquid lines','a sketch of the subject drips like watercolor before the pen lines return to their original places'],
  ['giallo-horror','Suspense lighting','the subject turns toward a sound as saturated red and green light alternate across a doorway'],
  ['renaissance','Gallery portrait','the subject becomes the sitter in an old oil portrait and shifts slightly in the painted light'],
  ['rapgod','Spoken verse','the subject performs an energetic spoken verse in a small club with rhythmic gestures'],
  ['mugshot','Lineup flash','the subject holds a blank prop board on a movie set as two still cameras flash'],
  ['ghoulgao','Midnight mask','a translucent paper mask forms above the face and floats away into the moonlight'],
  ['social-media-icon','Profile loop','a circular badge of the subject animates with one wink and a bright border'],
  ['idol','Stage entrance','the subject steps onto a theater stage as a curtain rises and a spotlight follows'],
  ['banana-eating','Fruit break','the subject peels a banana at a picnic table and takes one bite'],
];
function treatment([id,name,action]:Treatment,ad:boolean):AppData{
  const subject=ad?'product':'subject';
  const description=action[0]!.toUpperCase()+action.slice(1)+'.';
  if(id.startsWith('asmr-')) {
    const pair=id==='asmr-add-on'||id==='asmr-promo';
    const source=pair?'The first picture is the product and the second is its setting.':'Use the supplied product.';
    return movie(id,name,description,source+' Show a tactile close-up. {direction}. Move with {rhythm}.',
      [product,...(pair?[image('Setting photo','setting')]:[]),text('direction','Action',action),timing],'Ads & Products');
  }
  if(id==='truck-ad'||id==='j-poster') {
    return movie(id,name,description,'Keep the '+subject+' recognizable as '+action+'. Letter the words “{caption}” clearly. Use {rhythm}.',
      [ad?product:scene,text('caption','Headline','Find a different view'),timing],ad?'Ads & Products':'Games & Characters');
  }
  return movie(id,name,description,'Start from the supplied '+subject+'. '+description+' Use {rhythm}. Keep the '+subject+' recognizable throughout.',
    [ad?product:scene,timing],ad?'Ads & Products':'Games & Characters');
}
export const recipes=[...tools,...productFilms.map(t=>treatment(t,true)),...clips.map(t=>treatment(t,false))];
export function resolveApp(slug:string|undefined){
  return APPS.find(app=>app.id===slug)??recipes.find(app=>app.id===slug);
}
