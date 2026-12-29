// Dev only. Rolldown's bundled Oxc parser is MIT licensed (see node_modules/rolldown/LICENSE).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseSync, Visitor } from 'rolldown/utils';

const root = fileURLToPath(new URL('../apps/web/src/', import.meta.url));
const skipped = /^(?:#\/)?(?:ai-influencer(?:-studio)?|ai-avatar-generator|ai-podcast-generator|ai-video-translator|ai-voice-(?:generator|over)|ai\/video\/(?:edit|reframe)|about|blog(?:\/.*)?|community\/(?:blogs|originals)|effects\/examples\/.*|enterprise|pricing|(?:ads-studio|canvas|chat|drama-ads|epidemic-sfx|explainer|faceless-studio|games|isekai|marketing-studio|mixed-media|playable|short-drama|shorts-studio|soul|supercomputer|talents)-intro)(?:\?|$)/;
const idle = /^(?:undefined|null|false|true|(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>\s*(?:\{\s*\}|undefined|null|false|true|void 0))$/;
const placeholders = /\b(?:coming soon|not implemented|fake (?:progress|result)|placeholder (?:output|result))\b/i;
function inspect(source, path='screen.tsx') {
  const {program, errors} = parseSync(path, source);
  const failures = errors.map(error => error.message);
  const text = node => node ? source.slice(node.start,node.end).trim() : '';
  const fail = (node, reason) => failures.push(relative(root, path)+':'+source.slice(0,node.start).split('\n').length+' '+reason);
  const checkText = node => {
    if (typeof node.value !== 'string') return;
    if (placeholders.test(node.value)) fail(node, 'unfinished screen copy');
    if (node.value.startsWith('#/') && skipped.test(node.value)) fail(node, 'excluded destination '+node.value);
    if (/\b\d+(?:[,.]\d+)?[kKmM]? (?:views|likes|followers|generations today)\b/.test(node.value)) fail(node,'fixed activity count');
  };
  new Visitor({
    JSXOpeningElement(node) {
      const tag = node.name.name;
      const spread = node.attributes.some(a=>a.type==='JSXSpreadAttribute');
      const props = new Map(node.attributes.filter(a=>a.type==='JSXAttribute').map(a=>[a.name.name,a.value?.expression ?? a.value]));
      const literal = key => props.get(key)?.value;
      for (const [key,value] of props) {
        if (/^on(?:Click|Submit|Change|PointerDown|KeyDown)$/.test(key) && idle.test(text(value))) fail(node,'empty '+key);
      }
      if (['a','LinkButton'].includes(tag) && ((!props.has('href') && !spread) ||
          /^(?:|#|javascript:.*)$/i.test(literal('href') ?? 'dynamic'))) fail(node,'empty link');
      if (['button','Button','IconButton','MenuItem'].includes(tag) && !spread) {
        if (props.has('disabled') && (!props.get('disabled') || literal('disabled') === true)) fail(node,'permanently disabled control');
        if (!['submit','reset'].includes(literal('type')) && !['href','onClick','onPointerDown','onMouseDown','onTouchStart','onPointerUp','onMouseUp','onKeyDown','popovertarget','commandFor'].some(k=>props.has(k)))
          fail(node,'control has no action '+text(node).slice(0,90));
      }
      if (tag==='Stub') fail(node,'placeholder tool');
      if (['input','select','textarea'].includes(tag) && props.has('value') && !spread && !['onChange','onInput','readOnly','disabled'].some(key=>props.has(key)))
        fail(node,'controlled field cannot change');
    },
    JSXText:checkText,
    Literal:checkText,
    CallExpression(node) {
      const callee = text(node.callee);
      const first = node.arguments[0];
      if (['go','to'].includes(callee) && first?.type==='Literal' && skipped.test(first.value)) fail(node,'excluded destination '+first.value);
      if (callee.endsWith('.catch') && idle.test(text(first))) fail(node,'discarded error');
      if ((/(?:setInterval|setTimeout)$/.test(callee) && /\b(?:setProgress|fakeProgress|setPercent)\s*\(/i.test(text(first))) ||
          (/(?:progress|percent)$/i.test(callee) && /Math\.random\(/.test(text(first)))) fail(node,'unmeasured progress');
      if (/(?:addCreation|setResult|setOutput)$/.test(callee) && /^(?:(?:fake|mock|sample|canned|demo)(?:Result|Output|Video|Image|Blob)|['"]\.\/(?:reel|examples)\/)/i.test(text(first)))
        fail(node,'example recorded as a result');
    },
    CatchClause(node) { if (/^\{\s*\}$/.test(text(node.body))) fail(node, 'empty error handler'); },
  }).visit(program);
  return failures;
}

test('recognises inactive controls, blocked links and invented results without flagging real actions',()=>{
  for(const source of [
    '<button>Save</button>', '<Button onClick={()=>{}}>Save</Button>', '<a href="#">Start</a>',
    '<span>Coming soon</span>', '<input value={count}/>', "to('ai/video/edit')",
    'upload().catch(()=>{})', 'setInterval(()=>setProgress(n=>n+1),200)',
    'addCreation(sampleVideo)', '<span>12k views</span>',
  ]) assert.ok(inspect(source).length,source);
  assert.deepEqual(inspect('<Button onClick={save}>Save</Button>'),[]);
  assert.deepEqual(inspect('<button type="submit">Save</button>'),[]);
});

test('check every screen, menu and shared tool',()=>{
  const problems=[];
  for(const folder of [root,join(root,'../../../packages/ui/src')]) {
    for(const file of readdirSync(folder,{recursive:true})) {
      if (!/\.tsx?$/.test(file) || /\.(?:test|d)\.tsx?$/.test(file)) continue;
      const path=join(folder,file);
      problems.push(...inspect(readFileSync(path,'utf8'),path));
    }
  }
  assert.deepEqual(problems,[]);
});
