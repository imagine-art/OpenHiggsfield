import { useState } from 'react';
import { Compare } from '@openhiggsfield/ui';
import { MediaSlot } from '../../kit/media-pick.tsx';
import type { Media } from '../../kit/media.ts';
import './subject.css';

const cutout = './example-cutout.png';

const steps = [
  ['Select a picture','Pick a product shot or portrait from Library, or drop a file on the button.','./reel/product-shot.jpg'],
  ['Find the edges','Choose Quick and cut out the whole subject. The first run uses up to 5 MB.','./reel/character-sheet.jpg'],
  ['Save a transparent PNG','Check the edges, refine the mask and save the visible layers. The original stays on its own layer.',cutout],
];

const surfaces=[
  ['Seaside','linear-gradient(165deg,#7db7da,#f5efd3 58%,#457489 58%,#193d53)'],
  ['Sunset','linear-gradient(25deg,#902847,#f1a160)'],
  ['Gallery','radial-gradient(ellipse at center,#333432,#080909)'],
] as const;
const nextTools=[
  ['product-shot','Product portrait','Make a studio still for a product page.'],
  ['billboard','Street display','Set the product against a city skyline.'],
  ['poster','Campaign poster','Make space for a headline.'],
  ['product-spin','Turntable film','Show the shape from every side.'],
] as const;

export function SubjectLanding({pick,opening}:{pick:(file?:Media)=>void;opening:boolean}) {
  const [surface,show]=useState(0);
  return <div className="subject-page">
    <nav aria-label="Breadcrumb"><a href="#/apps">Apps</a><span>/</span> Background removal</nav>
    <section className="subject-hero">
      <div>
        <h1>Transparent<br/>backgrounds</h1>
        <p>Keep the subject and clear the space around it. Your picture stays on this device.</p>
      </div>
      <Compare before={<img src="./reel/product-shot.jpg" alt="Orange bottle in the studio"/>}
        after={<div className="checker"><img src={cutout} alt="Bottle cut out with U²-NetP"/></div>}/>
      {opening ? <p>Opening picture…</p> :
        <MediaSlot label="Remove the background" accept="image" value={undefined} onChange={pick} title="Choose a picture"/>}
    </section>
    <section className="subject-guide">
      <h2>Three steps to take a subject out of a photo and save its outline</h2>
      <div>{steps.map(([title,copy,image],i)=><article key={title}>
        <img className={i===2?'checker':''} src={image} alt=""/>
        <h3>{i+1}. {title}</h3><p>{copy}</p>
      </article>)}</div>
      <a href={cutout} className="btn btn-soft" download="studio-bottle.png">Download the example cutout</a>
    </section>
    <section className="subject-scene">
      <h2>Check the cutout against three different backgrounds</h2>
      <div style={{background:surfaces[surface]![1]}}><img src={cutout} alt="Bottle with a transparent background"/></div>
      <div role="group" aria-label="Preview background">{surfaces.map(([name],i)=>
        <button key={name} type="button" className="chip" aria-pressed={i===surface} onClick={()=>show(i)}>{name}</button>)}</div>
      <p>These colors are for checking the edges. The download stays transparent.</p>
    </section>
    <section className="subject-next">
      <h2>Take the finished product into a still or moving campaign</h2>
      <p>Save your transparent PNG first, then pick it from Library in the next tool. Some models require a connected source.</p>
      <div>{nextTools.map(([id,title,description])=><a href={'#/apps/'+id} key={id}>
        <img src={'./reel/'+id+'.jpg'} loading="lazy" alt=""/><h3>{title}</h3><p>{description}</p>
      </a>)}</div>
    </section>
    <section className="subject-faq">
      <h2>Working with transparent files</h2>
      <details><summary>Which tool should I use for the first pass?</summary><p>Try Quick first. Check hair and small details against a dark background. For difficult edges, refine the mask in Layers.</p></details>
      <details><summary>Where can I find the original?</summary><p>In Layers, choose the hidden layer below the cutout. Turn its visibility back on to see both together.</p></details>
      <details><summary>Why did a white rectangle appear?</summary><p>JPEG images lose transparency. Hide the base layer and save a PNG. Check it against another background.</p></details>
    </section>
    <footer className="subject-links"><strong>OpenHiggsfield</strong><a href="#/apps">All tools</a><a href="#/library">Library</a><a href="#/learn">Help</a><a href="./third-party-notices.txt">Licences</a></footer>
  </div>;
}
