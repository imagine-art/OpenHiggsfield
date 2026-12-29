import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AgentPrompt } from "./agent";
import { AgentConnect } from "./agent-connect";
import { LaunchHeader } from "./launch";
import base from "./launch.module.css";
import css from "./agent.module.css";

export function AgentIntro({ kind }: { kind: "chat" | "studio" | "connection" }) {
  const connect = kind === "connection";
  return <div className={base.page + " " + css.intro} data-kind={kind}>
    <LaunchHeader />
    <div role="main">
      {connect ? <>
        <nav aria-label="Connections"><Link href="/supercomputer">Studio agent</Link><Link href="/mcp" aria-current="page">MCP</Link></nav>
        <AgentConnect />
      </> : <section className={css.hero}>
        <h1>{kind === "studio" ? "Creative agent" : <>Turn your idea <span>into a plan for</span> the next shoot</>}</h1>
        <p>Describe a project. Review the steps, choose your tools and keep each take together.</p>
        <AgentPrompt hero />
        {kind === "chat" && <div className={css.montage} aria-hidden/>}
      </section>}
      <section className={css.next}>
        <h2>{connect ? "What can you do with a connection?" : "Pick up where you left off"}</h2>
        {[
          ["/supercomputer", "Plan a project", "Turn a brief into steps. Check models, inputs and prices before starting."],
          ["/supercomputer/marketplace/skills", "Reuse a process", "Read the steps of an installed skill or open a recipe with a form."],
          ["/library", "Review a result", "Compare the versions you made. Download a file or send it to another tool."],
          connect ? ["/chat/memory", "Review memory", "Check the preferences used for plans and remove anything you no longer need."] : ["/mcp", "Connect an assistant", "See which tools are available to a trusted app on your computer."],
        ].map(([href, title, detail]) => <Link key={href} href={href}><h3>{title} <ArrowRight size={18}/></h3>{detail}</Link>)}
      </section>
    </div>
  </div>;
}
