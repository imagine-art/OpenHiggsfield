import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { Scene } from "./art";
import { Deck } from "./deck";
import { Brief } from "./brief";
import { LaunchHeader } from "./launch";
import { groups } from "./tools";
import type { HeroMetrics, ToolPage } from "./tools/types";
import launch from "./launch.module.css";
import css from "./tool.module.css";

function geometry([top, title, copy, action, width, height, size]: HeroMetrics, mobile = false) {
  const line = title / Math.max(1, Math.round(title / (size * 1.15)));
  const gap = Math.max(8, action - top - title - copy);
  const first = Math.min(gap, size < 36 ? 20 : 8);
  const dimensions = { top, title, copy, size, line, first, after: gap - first, width, height };
  return Object.fromEntries(Object.entries(dimensions).map(([key, value]) => ["--" + (mobile ? "phone-" : "") + key, value + "px"]));
}

export function Tool({ tool }: { tool: ToolPage }) {
  const group = Object.keys(groups).find(key => groups[key].includes(tool))!;
  const collection = groups[group];
  const sequence = collection.indexOf(tool);
  const theme = {
    ...geometry(tool.desktop), ...geometry(tool.mobile, true),
    "--color-shift": ((sequence * 43) % 320) + "deg",
  } as CSSProperties;
  const related = [1,2,3].map(offset => collection[(sequence + offset) % collection.length]);
  return <div className={launch.page}>
    <LaunchHeader />
    <div role="main" data-tool={tool.slug}>
      <section className={css.hero} style={theme} aria-labelledby="tool-title">
        <Scene tag="start" mode={tool.mode} />
        <h1 id="tool-title">{tool.title}</h1>
        <p className={css.summary}>{tool.detail}</p>
        {tool.href
          ? <Link href={tool.href} className={css.action} prefetch={false}>{tool.label} <ArrowUpRight size={17} /></Link>
          : tool.slug === "ai-presentation-maker" ? <Deck /> : <Brief mode={tool.mode} example={tool.example}
              starter={{ clip: tool.clip, aspect: tool.aspect, model: tool.mode === "video" ? "oss-wan21-compact" : undefined }} />}
        <a href="#more" className={css.more}>Try another idea <ChevronDown size={17} /></a>
      </section>
      <section id="more" className={css.continue}>
        <h2>Start with a detail</h2>
        <p>{tool.example}</p>
        <div className={css.related}>{related.map(other =>
          <Link key={other.slug} href={"/" + other.slug} prefetch={false}>
            {other.title} <ArrowUpRight size={20} aria-hidden />
          </Link>)}</div>
        <Link href="/library">Your Library <ArrowUpRight size={15} /></Link>
      </section>
    </div>
  </div>;
}
