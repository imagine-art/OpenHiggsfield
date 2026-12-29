import { strToU8, zipSync } from 'fflate';
import engine from './vendor/engine.js?raw';
import license from './vendor/reybits-LICENSE.txt?raw';
import runtime from './runtime.js?raw';
import engineUrl from './vendor/engine.js?url&no-inline';
import runtimeUrl from './runtime.js?url&no-inline';
import recordUrl from './record.js?url&no-inline';
import { networks, problem, readProject, type Project } from './project.ts';

// Adapted from ReyBits playable-ads src/engine/cta.ts, MIT. Embed only the
// chosen bridge. Meta does not allow redirect code, even in an unused branch.
const bridge = {
  web: "if (p.destination) window.open(p.destination,'_blank','noopener,noreferrer');",
  mraid: "if (typeof mraid !== 'undefined') mraid.open(p.destination); else unavailable();",
  meta: "if (typeof FbPlayableAd !== 'undefined') FbPlayableAd.onCTAClick(); else unavailable();",
};
const header = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`;
const surface = `<title>Play</title><style>*{margin:0}body{background:#111321;color:white;display:grid;place-items:center;height:100vh;overflow:hidden}canvas{width:min(100vw,56.25vh);height:min(100vh,177.77778vw);touch-action:none}</style></head><body><canvas width="720" height="1280"></canvas>`;
function data(project: Project, preview = false) {
  const p = readProject(project);
  // Never include private prompts or dormant destination fields.
  p.brief = '';
  if (preview || p.network === 'meta' || p.mode !== 'ads') p.destination = '';
  if (preview) p.network = 'web';
  return '<script type="application/json" id="design">'+JSON.stringify(p).replaceAll('<','\\u003c')+'</script>';
}

export function previewPage(project: Project) {
  const scripts = [engineUrl, recordUrl, runtimeUrl].map(path => new URL(path,document.baseURI));
  const allowed = scripts.map(url => url.href).join(' ');
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; script-src ${allowed}`;
  return header + '<meta http-equiv="Content-Security-Policy" content="'+csp+'">'+surface+data(project,true)+
    scripts.map(url => '<script src="'+url.href+'"></script>').join('')+'</body></html>';
}
export function packageDesign(project: Project) {
  const p = readProject(project);
  const {limit} = networks[p.network];
  const policy = "default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
  const html = header + '<meta http-equiv="Content-Security-Policy" content="'+policy+'">'+surface+data(p)+
    '<script>/*'+license+'*/\n'+engine+'\nfunction unavailable(){document.title="Open this ad inside its network";}'+
    '\nfunction triggerCta(p){'+bridge[p.network]+'}\n'+runtime+'\n</script></body></html>';
  const bytes = strToU8(html).byteLength;
  const error = problem(p) || (limit && bytes >= limit ? 'This file is too large. Use smaller pictures or remove the backdrop.' : '');
  return {html, bytes, limit, error};
}
export function downloadPackage(project: Project, zip = false) {
  const {html, error} = packageDesign(project);
  if (error) throw Error(error);
  if (zip && project.network !== 'web') throw Error('This ad format needs one HTML file.');
  if (zip) {
    const packed = zipSync({'index.html':strToU8(html)}, {level:1});
    return new File([new Uint8Array(packed)], 'play.zip', {type:'application/zip'});
  }
  return new File([html], 'index.html', {type:'text/html'});
}
export function editable(project: Project) {
  return new File([JSON.stringify({playable:1,project:readProject(project)})], 'playable.json', {type:'application/json'});
}
export function fromFile(text: string) {
  const file = JSON.parse(text);
  if (file?.playable !== 1) throw Error('Choose an editable Playables project.');
  return readProject(file.project);
}
