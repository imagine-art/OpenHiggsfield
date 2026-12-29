import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LaunchHeader } from "@/components/launch/launch";
import launch from "@/components/launch/launch.module.css";
import { MotionIntro } from "@/components/kinetic/intro";
import styles from "@/components/kinetic/intro.module.css";
import { MOTION_INTRO_LINK } from "@/lib/motion/intro";

export const metadata = { title: "Motion design" };

export default function Page() {
  return <div className={launch.page}>
    <LaunchHeader />
    <main className={styles.main}>
      <section className={styles.opening}>
        <h1>Motion graphics</h1>
        <p>Animate a number, title or logo. Set the pace and colours, preview the scene and export the finished clip in your browser.</p>
        <Link className={styles.action} href={MOTION_INTRO_LINK}>Edit this scene <ArrowUpRight size={18}/></Link>
        <MotionIntro />
      </section>
      <section className={styles.tools} aria-labelledby="moving-scenes">
        <h2 id="moving-scenes">Choose what moves in your shot</h2>
        <p>Start with a scene. Change the words, colours and timing in the editor.</p>
        <Link href="/kinetic">All scenes <ArrowUpRight size={16}/></Link>
        <div className={styles.choices}>
          {[
            ["kinetic-headline","Title","Bring the words on one letter at a time.","image"],
            ["logo-sting","Logo","Reveal a brand mark in polished metal.","video"],
            ["end-card","Closing card","Finish the cut with a line and a link.","editor"],
          ].map(([id,title,text,art])=><Link href={"/kinetic?scene="+id} key={id}>
            <div style={{backgroundImage:`url(/brand/art/${art}.svg)`}} aria-hidden/>
            <h3>{title}<ArrowUpRight size={20}/></h3>
            <p>{text}</p>
          </Link>)}
        </div>
      </section>
    </main>
  </div>;
}
