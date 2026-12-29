// Figma frame creation adapted from figma/plugin-samples barchart/code.ts at
// 03131bef561eb25ee2b704e3b39e40acc70330e0, MIT, see vendor/figma.LICENSE.txt.
// The offline plugin accepts no requests and inserts one new frame only.
import type { Artwork } from './render.ts';
import figmaLicence from './vendor/figma.LICENSE.txt?raw';

export function colour(value:string) {
  const n = parseInt(value.slice(1),16);
  return {r:n>>16,g:(n>>8)&255,b:n&255};
}
const literal = (value: unknown) => JSON.stringify(value).replace(/[<>\u2028\u2029]/g,
  c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));

export function figmaCode(art: Artwork) {
  const {width, height, source, x, y, fontSize} = art;
  const {r,g,b} = colour(source.ink);
  const layers = art.layers.filter(l=>l.name!=='Caption').map(l=>({
    name:l.name, data:l.canvas.toDataURL('image/png').split(',')[1],
  }));
  return `/* ${figmaLicence} */
(async function(){
  const selection = figma.currentPage.selection;
  const target = selection.length === 1 && selection[0].type === "FRAME" ? selection[0] : null;
  const width = ${width}, height = ${height};
  const font = {family:"Inter",style:"Bold"};
  const title = ${literal(source.title.trim() ? source.title : '')};
  if (title) await figma.loadFontAsync(font);
  const layers = ${literal(layers)}.map(layer=>({
    name:layer.name, hash:figma.createImage(figma.base64Decode(layer.data)).hash
  }));
  const frame = figma.createFrame();
  try {
    frame.name = "Studio artwork";
    frame.resizeWithoutConstraints(width,height);
    if (target) {
      target.appendChild(frame);
      frame.x = 0;
      frame.y = 0;
    } else {
      frame.x = figma.viewport.center.x-width/2;
      frame.y = figma.viewport.center.y-height/2;
    }
    for (const layer of layers) {
      const rect = figma.createRectangle();
      frame.appendChild(rect);
      rect.name = layer.name;
      rect.resizeWithoutConstraints(width,height);
      rect.x = 0;
      rect.y = 0;
      rect.fills = [{type:"IMAGE",scaleMode:"FILL",imageHash:layer.hash}];
    }
    if (title) {
      const label = figma.createText();
      frame.appendChild(label);
      label.fontName = font;
      label.fontSize = ${fontSize};
      label.characters = title;
      if (label.width > width - ${2*x}) label.fontSize *= (width - ${2*x})/label.width;
      label.x = ${x};
      label.y = ${y} - label.height/2;
      label.fills=[{type:"SOLID",color:{r:${r/255},g:${g/255},b:${b/255}}}];
    }
    figma.currentPage.selection=[frame];
    figma.viewport.scrollAndZoomIntoView([frame]);
    figma.closePlugin("Artwork added.");
  } catch (e) { frame.remove(); throw e; }
})().catch(function(e){ figma.closePlugin("Could not import artwork. " + e.message); });
`;
}

// Only the fixed layer names and numeric dimensions go into the script.
// PNG layers are also included so the package remains usable without scripting.
export function afterEffects(art: Artwork) {
  return `#target aftereffects
(function(){
  var path = new File($.fileName).parent.fsName;
  var names = ${literal(art.layers.map(l=>l.name+'.png'))};
  var files = [], i;
  for(i=0;i<names.length;i++) {
    var file = new File(path+"/"+names[i]);
    if (!file.exists) {alert("Keep the script and images in the same folder.");return;}
    files.push(file);
  }
  if (!app.project) {alert("Open a project before importing.");return;}
  app.beginUndoGroup("Import Studio artwork");
  try {
    var folder=app.project.items.addFolder("Studio artwork");
    var comp=folder.items.addComp("Studio artwork",${art.width},${art.height},1,${art.source.seconds},30);
    for(i=0;i<files.length;i++) {
      var opts=new ImportOptions(files[i]);
      opts.sequence=false;
      var footage=app.project.importFile(opts);
      footage.parentFolder=folder;
      var layer=comp.layers.add(footage,comp.duration);
      layer.startTime=0;
      layer.inPoint=0;
      layer.outPoint=comp.duration;
    }
    comp.openInViewer();
  } catch (e) { alert("Import stopped. Undo to remove imported layers. "+e.toString()); }
  finally {app.endUndoGroup();}
})();
`;
}
