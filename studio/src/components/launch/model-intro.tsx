import Link from "next/link";
import type { CSSProperties } from "react";
import { LaunchHeader } from "./launch";
import { Scene } from "./art";
import { ModelStart, ShotIdeas } from "./model-start";
import { localChoice, modelPages, type ModelLayout, type ModelEntry } from "./model-pages";
import launch from "./launch.module.css";
import css from "./model.module.css";

function dimensions([x,y,w,h,size,ax,ay,aw,ah,as,r]:ModelLayout, phone=false) {
  const reference = phone ? 390 : 1440;
  const left = (a:number, b:number) => (a / (reference-b)).toFixed(5);
  const values = {
    x:left(x,w), tx:w+"px", title:h+"px", font:(size===16?(phone?32:52):size)+"px", top:y+"px",
    offset:left(ax,aw), width:aw+"px", height:ah+"px", fs:as+"px", radius:r+"px",
    gap:(ay-y-h)+"px", align:x<32 && w<1000?"left":"center",
  };
  return Object.fromEntries(Object.entries(values).map(([k,v])=>["--"+(phone?"m-":"")+k,v]));
}
export function ModelIntro({ page }: { page: ModelEntry }) {
  const choice = localChoice(page.mode);
  const direct = page.desktop[7]<600;
  const styles = {...dimensions(page.desktop), ...dimensions(page.mobile,true),
    "--tone":(modelPages.indexOf(page)*43%330)+"deg"} as CSSProperties;
  const missing = page.missing === "Claude" ? "Use a description you wrote with a writing assistant." :
    page.missing ? page.missing+" is unavailable in this catalog." : "";
  return <div className={launch.page}>
    <LaunchHeader/>
    <div role="main" data-model-intro={page.slug}>
      <section className={css.hero} style={styles}>
        <Scene mode={page.mode} tag="model-entry"/>
        <h1>{page.title}</h1>
        <ModelStart page={page} direct={direct}/>
        {page.slug==="seedance/2-5" && <ShotIdeas sample={page.sample}/>}
      </section>
      <section className={css.info}>
        <h2>Plan your {page.mode==="video"?"shot":page.mode==="edit"?"edit":"picture"}</h2>
        <p>{missing} Start on your computer with {choice.name}. {page.model ? page.cloudName+" needs your own provider connection and can incur charges." : ""} You can review the prompt and settings in the studio before running.</p>
        {direct && <ModelStart page={page} direct={false}/>}
        <div className={css.links}>
          <Link href="/connect">Connect your computer</Link>
          <Link href="/settings#cloud">Provider settings</Link>
          <Link href="/canvas">Build a workflow</Link>
          {page.missing==="Claude" && <Link href="/chat?kind=write">Writing space</Link>}
        </div>
        <h2>More model guides</h2>
        <nav className={css.links} aria-label="Model guides">{modelPages.filter(item=>item.mode===page.mode && item!==page).map(item=>
          <Link key={item.slug} href={"/"+item.slug} prefetch={false}>{item.title}</Link>)}</nav>
      </section>
    </div>
  </div>;
}
