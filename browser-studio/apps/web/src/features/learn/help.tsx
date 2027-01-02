import {useState} from 'react';
import {Button, LinkButton} from '@openhiggsfield/ui';
import {useStoredValue} from '../../kit/live.ts';
import {save} from '../../kit/media.ts';

type Guide = readonly [category:string,name:string,advice:string,destination:string,button:string];
export const guides:Guide[] = [
  ['getting-started','Start with a photo','Choose a photo you have rights to. Try a camera move, preview it, then download the clip. No account or key is needed.','#/learn?lesson=move','Try a lesson'],
  ['getting-started','Choose a model','Open GPU. Choose Use API to compare provider prices or Run on your own GPU to set up a local image or video model. Check the licence and download size before running the setup command.','#/gpu','Check my options'],
  ['getting-started','Write a prompt','Describe the subject, one action and the light. Compare a second take with only one detail changed. For video add the camera direction and keep other movement simple.','#/learn?lesson=prompt','Practice with a picture'],
  ['account','Profile, login and recovery','The name in this browser is a local label. It does not create an online identity. Use the original device and browser profile to recover local work. Import copies you downloaded if you cleared the site.','#/profile','Open profile'],
  ['account','Privacy and deletion','Download a backup before clearing site data. Disconnect saved providers in Sources. Clear site storage in your browser to remove local records. Contact any provider you used separately about its records.','#/sources','Review sources'],
  ['account','Rights and commercial use','Use inputs you have permission to use. Check the licence for each model and any service terms before publishing or selling an output. The application licence alone cannot grant rights to third-party material.','#/gpu','Review model files'],
  ['plans','Plans and renewals','Browser tools run locally. For a team subscription, ask the workspace owner to check Account and billing. For a separate provider or Google plan, check renewal dates and capacity with that service.','#/sources','Review providers'],
  ['credits','Credits and auto-refill','The studio does not issue credits or sell packs. Your provider controls balances, expiry and automatic refill. Set a spending cap there. Set a separate approval limit for this tab in GPU.','#/gpu','Review usage'],
  ['billing','Bills, invoices and payment issues','Check the service shown on your receipt. Team owners can review invoices in Account and billing. For calls billed to a personal key, open the provider’s billing history.','#/gpu','Review provider usage'],
  ['refunds','Cancel a subscription or dispute a charge','For a team payment, the owner can request a refund from a paid invoice. Cancellation is separate. Contact the service on your receipt for external charges. Keep card details and keys private.','#/sources','Find your provider'],
  ['integrations','Connect another tool','Use MCP for a client you trust. Review the connection and the requested action. Stop the connection when finished. For a local workflow, inspect ComfyUI in GPU.','#/mcp','Open MCP'],
  ['troubleshooting','A job is stuck or failed','Check Library for an error or a saved job before submitting again. Reconnect the same source. Check device memory or provider history. An accepted request might still be running after you stop waiting.','#/assets','Check Library'],
  ['troubleshooting','A provider blocked content','Review the source’s usage policy. Remove any material you lack rights to use, or ask the service to review its decision. Do not submit private footage in a support report.','#/sources','Find the source'],
  ['tools','Make a film with Cinema','Create a project, describe the sequence, then edit the shot order and attach your own images or clips. Preview the cut before exporting.','#/cinema','Open Cinema'],
  ['tools','Create a reusable Canvas','Place an input and connect it to a compatible tool. Check the output, then save your work. Share a room only with collaborators you trust.','#/canvas','Open Canvas'],
  ['tools','Edit and export a clip','Import a clip, choose a range, make a short test cut and inspect the result before exporting. Keep the original file.','#/editor','Open Editing Room'],
  ['tools','Plan tasks with Agent','Connect a chat source. Describe your task and review proposed work before sending it. Check Jobs to stop a pending task or return to a conversation.','#/supercomputer','Open Agent'],
  ['tools','Work in layers','Import your source. Separate the subject, adjust placement and opacity, then export a flattened copy. Keep the original and editable layers.','#/layers','Open Layers'],
  ['tools','Upscale a still','Start with a sharp photo. Compare the enlarged version at actual size before saving. Resize locally or use the Colab notebook for a model pass.','#/upscale','Open Upscale'],
  ['tools','Plan a product or character series','Reuse the same subject description and reference images. Vary one background or camera angle at a time and review continuity across shots.','#/learn?lesson=same','Study consistency'],
  ['tools','Make a comic or short drama','Begin with a small cast and one plot turn. Draft panels or scenes and check the reading order. Save a project copy before trying different takes.','#/studios','Choose a studio'],
  ['tools','Edit a picture','Choose an image and mark only the part you want to change. Check the edges and compare the result before saving a new version.','#/ai/image/edit','Open Edit image'],
  ['tools','Match cuts to a video','Choose a reference video and add your pictures. Scan the cuts, check each interval and adjust which picture appears before sending the sequence to Editing Room.','#/katana','Open Match cuts'],
  ['ai-models','Model selection and availability','Choose a model by its required inputs, licence, resolution and memory. Check the live list for your connected source. A model name in a guide does not guarantee access in your account.','#/sources','Check sources'],
  ['ai-models','Try a video model','Choose a model that accepts your input. Match the starting frame to your intended aspect ratio. Describe one action and one camera move. Start with a short duration.','#/ai/video','Open Video'],
  ['ai-models','Choose a voice or dub','Use a voice you have permission to use. Try one sentence first. Confirm the language and timing before translating a longer clip. A hosted dub sends the clip to a provider.','#/audio','Open Audio'],
  ['business','Partnerships and legal requests','This local installation does not run an affiliate program. Contact the operator of the relevant site about a published work, partnership or takedown. Keep a record of the URL and supporting evidence.','#/learn/help/support','Prepare a note'],
  ['community','Name your profile and find projects','Choose a display name on this device. Open recent projects there. Sharing a project is separate from saving it locally. Back up the project and assets.','#/profile','Open profile'],
  ['community','Contests and achievements','Host a private contest for a group sharing one device, or connect a community account with a verified email to enter a hosted contest. Check the rules and dates before submitting.','#/contests','View contests'],
  ['manage-account','Team access and roles','Use a private room to collaborate. Keep a separate copy of the project. Choose Host private room. Approve each tab as a viewer or editor. Use Access to revoke a tab. Saved copies share this profile. No organization directory or SSO is configured.','#/team-plan','Plan a session'],
  ['platform','Plan an end-to-end workflow','Begin with a shot list. Collect reusable references and create a storyboard. Assemble the approved material in Editing Room and export a test version.','#/learn?lesson=film','Study the workflow'],
  ['manage-account','Directory and identity access','This self-hosted studio uses the browser profile for local storage. SSO, SAML and SCIM are unavailable in local rooms. Connect a team workspace for managed access. Do not paste directory or organization credentials here. Start a private local room to review a project together.','#/team-plan','Review room options'],
  ['manage-account','Storage, limits and usage','Back up important files in Library. Set an approval limit on the GPU page and check actual costs in the account of the provider you used. Other devices and tabs have separate approval counts.','#/gpu','Review usage controls'],
  ['credits','Watermarks and licences','Check the licence and output terms of your chosen model or provider. Keep any required mark or attribution. Local exports have separate terms from third-party results.','#/creator-hub/help-center/account/rights','Review permissions'],
  ['tools','Edit short social videos','Use the original footage or a clip you have permission to use. Make a short cut, check the opening frame and adjust the aspect for its destination before export.','#/editor','Start a cut'],
  ['tools','Choose an image app','Pick an app by its input type and expected output. Review any source or upload prompt. Check whether the operation is local before continuing.','#/apps','Browse apps'],
  ['tools','Plan an interactive story','Start a sequence with one clear objective. Draw a new shot for each player choice. Use the storyboard to preview the branches. This workflow exports a planning document and does not deploy a game.','#/storyboard','Create a storyboard'],
  ['platform','Connect a workflow','Open the connection screen, select a tool and review its inputs. Keep provider keys private. A connected client can ask the studio to run work. Verify each request before approving it.','#/mcp','Review available connections'],
  ['account','Local storage and site data','The browser stores the profile name, language, settings and local project records. Clear site data in the browser after exporting a copy. Removing browser storage does not close provider accounts.','#/profile','Manage this profile'],
  ['support','Prepare a support request','Include the browser version, tool and shortest steps that reproduce the problem. Omit prompts, personal files, account details, access links and keys. Save a draft below to review privately.','#/learn/changes','See recent changes'],
];
function choose(category:string, slug:string) {
  const topics:Array<[RegExp,string]> = [
    [/watermark/,'Watermarks'],[/sso|scim|directory|organization|workspaces/,'Directory and'],[/usage-analytics|limits|^assets$/,'Storage, limits'],
    [/^apps$/,'Choose an image'],[/^games$/,'Plan an interactive'],[/shorts|faceless|genjutsu/,'Edit short social'],[/cookie/,'Local storage'],
    [/commercial|rights/,'Rights'],[/delete|privacy|gdpr/,'Privacy'],[/write-a-good|prompt/,'Write a prompt'],
    [/model-should|select|first-generation|^intro$/,'Choose a model'],[/nsfw|copyright/,'A provider blocked'],
    [/refund|dispute/,'Cancel a subscription'],[/payment|invoice|tax|billing/,'Bills'],[/credit|analytics|limits/,'Credits'],[/assets|projects|profile/,'Name your'],
    [/contact|report|issues/,'Prepare a support'],[/cinema|script-to/,'Make a film'],[/canvas/,'Create a reusable'],
    [/layers/,'Work in layers'],[/editing-room/,'Edit and export'],[/katana/,'Match cuts'],[/image-edit/,'Edit a picture'],[/agent|supercomputer/,'Plan tasks'],
    [/upscale/,'Upscale'],[/wan|seedance|kling|dop|magi/,'Try a video'],[/voice|lip|intone/,'Choose a voice'],
    [/series|character|consistent|influencer|marketing|product|ads-studio/,'Plan a product'],
    [/mangaka|isekai|drama|anime|shorts|faceless/,'Make a comic'],[/contest|achievements/,'Contests'],
    [/plugins|integrations/,'Connect a workflow'],[/claude/,'Connect another'],
  ];
  const title = topics.find(([pattern])=>pattern.test(slug))?.[1];
  return (category==='troubleshooting'&&slug.includes('stuck') ? guides.find(g=>g[1].includes('stuck')) : undefined) ??
    (title && guides.find(g=>g[1].startsWith(title))) ?? guides.find(g=>g[0]===category);
}
// Alternate headings and page layouts for direct links to an existing guide.
const presentations=new Map<string,readonly [string,string,string]>([
  ['#/affiliate/terms-of-use-agreement',['notice','partners','Partner requests and sharing your work']],
  ['#/cookie-notice',['notice','storage','Site storage']],
  ['#/privacy-policy',['notice','privacy','Privacy']],
  ['#/terms-of-use-agreement',['notice','terms','Using your studio work']],
  ['#/enterprise-help-center',['directory','team','Team guides']],
  ['#/enterprise-help-center/getting-started',['topics','start','Start a project']],
  ['#/enterprise-help-center/manage-account',['topics','accounts','Account']],
  ['#/enterprise-help-center/platform',['topics','tools','Studio workflows']],
  ['#/enterprise-help-center/support',['topics','help','Get help']],
]);
function SupportDraft() {
  const [stored,persist] = useStoredValue('help.draft','');
  const [note,edit] = useState(stored);
  const [failed,warn] = useState(false);
  function change(value:string) {
    edit(value);
    if (!failed) warn(!persist(value));
  }
  return <div className="panel stack">
    <label className="stack">Private support draft<textarea className="input" rows={5} maxLength={4000} value={note} onChange={e=>change(e.target.value)}/></label>
    {failed && <p role="alert">This change could not be saved. Download a copy before leaving. A previous draft may still be stored here.</p>}
    <p className="small dim">{!failed && stored && 'Saved in this browser. '}Review before sharing with your installation’s operator. Nothing is sent here.</p>
    <div className="row wrap">
      <Button disabled={!note.trim()} tone="lime" onClick={()=>save(new Blob([note],{type:'text/plain'}),'support-draft.txt')}>Download draft</Button>
      <Button onClick={()=>change('')} disabled={!note}>Clear draft</Button>
      {failed && <Button onClick={()=>warn(!persist(note))}>Retry save</Button>}
    </div>
  </div>;
}
export function Help({category='',slug=''}:{category?:string;slug?:string}) {
  const [query,search]=useState('');
  const primary=choose(category,slug);
  const visible=guides.filter(g=>query.trim()?query.trim().toLowerCase().split(/\s+/).every(w=>g.slice(0,3).join(' ').toLowerCase().includes(w)):!category||g[0]===category||g===primary);
  if(primary&&!query.trim()) visible.sort((a,b)=>Number(b===primary)-Number(a===primary));
  const path=globalThis.location?.hash.split('?')[0]??'';
  const [presentation,variant,title]=presentations.get(path)??[];
  const layout=variant??(category==='support'?'support':slug==='who-owns-my-generations-and-can-i-use-them-commercially'?'rights':
    path==='#/creator-hub'?'hub':'center');
  const trail=category&&<a className="guide-trail" href="#/creator-hub/help-center"><u>All topics</u></a>;
  const controls=<>
    <div className="row wrap"><LinkButton href="#/academy">Lessons</LinkButton><LinkButton href="#/learn/changes">What’s new</LinkButton><LinkButton href="#/contact">Support</LinkButton></div>
    <label className="stack small">Search help<input className="input" type="search" value={query} placeholder={presentation==='notice'?'Try storage or rights':'Try a tool, task or billing question'} onChange={e=>search(e.target.value)}/></label>
  </>;
  return <div className="page page-narrow stack local-help" data-guide={layout} data-presentation={presentation}>
    {presentation==='topics'&&trail}
    <h1 className="display page-title">{title??(layout==='support'?'Support':layout==='rights'?'What can I do with the work I make?':'Help center')}</h1>
    {presentation==='notice'?<div className="guide-nav stack">{trail}{controls}</div>:presentation!=='topics'&&controls}
    {!presentation&&trail}
    {presentation==='directory'&&<h2>{query?'Search results':'Local topics'}</h2>}
    {!visible.length&&<div className="panel stack"><p>No matching articles.</p>{query.trim()?<Button onClick={()=>search('')}>Clear search</Button>:<LinkButton href="#/creator-hub/help-center">Browse all topics</LinkButton>}</div>}
    {visible.map(([area,name,advice,href,button],index)=><details key={name} open={index===0} className="panel">
      <summary style={{cursor:'pointer'}}>{name}</summary>
      <p style={{marginBlock:16}} className="dim">{advice}</p><LinkButton href={href}>{button}</LinkButton>
      {name==='Directory and identity access'&&<LinkButton href="#/team">Team workspace</LinkButton>}
      {['plans','billing','refunds'].includes(area)&&<LinkButton href="#/team/account">Team account and billing</LinkButton>}
    </details>)}
    {presentation==='topics'&&controls}
    {(category==='support'||primary?.[0]==='support')&&<SupportDraft/>}
  </div>;
}
