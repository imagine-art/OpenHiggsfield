import Link from "next/link";
import { ArrowUpRight, ChevronDown, Menu } from "lucide-react";
import { BRAND } from "@/lib/brand";
import type { LaunchMode } from "@/lib/launch-draft";
import { Scene } from "./art";
import { Brief } from "./brief";
import css from "./launch.module.css";

const routes = [
  ["/ai-image", "Image"], ["/ai-video", "Video"], ["/image-editing", "Edit"], ["/cinema", "Cinema"],
  ["/canvas", "Canvas"], ["/audio", "Audio"], ["/kinetic", "Motion"], ["/influencer", "Characters"],
  ["/storyboard", "Storyboard"], ["/marketing", "Marketing"], ["/chat", "Agent"], ["/apps", "Apps"], ["/library", "Library"],
];
const content = {
  image: {
    title: ["From a few words", "to a world of", "your own"],
    intro: "Describe a scene, choose a shape and review the shot in Image. Bring a picture to change the light or the setting. You can start with an open model on your computer and keep each version in your Library.",
    example: "A mirrored moon rising over an alpine lake at dusk",
    follow: "Find the right way to start an image",
    detail: "Choose a quick drawing in the browser, a high-resolution image on your own GPU or a precise change to a picture you already have.",
    steps: [
      ["/image/pixel-art", "Pixel art", "Make a small transparent image in this browser. No graphics card needed."],
      ["/image", "Full resolution", "Compose a still in Z-Image Turbo. Set the size, seed and number of variations."],
      ["/inpaint", "Paint a selection", "Mark the area that should change, then describe the replacement."],
    ],
  },
  video: {
    title: ["A moving picture", "starts with a scene"],
    intro: "Describe where the camera goes and what happens in the frame. Use a picture for the opening shot, set the length and shape, then review the model and motion controls. Keep a take you like, add a voice and cut it together with the next shot.",
    example: "A sailboat crosses a copper sky, camera gliding beside it",
    follow: "Take a single shot into a finished cut",
    detail: "Start from a photograph or plan a sequence. Choose a camera movement and add a voice to the scene. Bring the takes together in the editor and share the finished film.",
    steps: [
      ["/video", "Set the shot", "Choose the opening frame, describe the action and adjust motion."],
      ["/cinema", "Plan a sequence", "Save framing and light for each shot, then compare alternate takes."],
      ["/editor", "Assemble a cut", "Trim and reorder shots, add captions and sound, then export an MP4."],
    ],
  },
  edit: {
    title: ["Give a familiar", "photo a new light"],
    intro: "Start with your own picture. Change a detail, replace a background or move the light across the frame. Review each change and keep the original in your Library.",
    example: "Turn the afternoon light into soft violet twilight",
    follow: "Make a change, then check the details",
    detail: "Use a selection to restrict a change, keep your brush strokes on separate layers or finish with a larger export.",
    steps: [
      ["/inpaint", "Edit a region", "Brush over the part to replace and tell the model what belongs there."],
      ["/layers", "Work in layers", "Draw, mask and rotate separate elements. Save an editable OpenRaster project."],
      ["/upscale", "Enlarge a picture", "Choose the output size and an upscaling model for the final image."],
    ],
  },
};

export function LaunchHeader() {
  return <header className={css.header}>
    <Link href="/" className={css.wordmark} aria-label={BRAND.name} title={BRAND.name}><span aria-hidden /><strong>{BRAND.name}</strong></Link>
    <nav className={css.links} aria-label="Creative tools">
      {routes.map(([href, name]) => <Link key={href} href={href}>{name}</Link>)}
    </nav>
    <Link href="/connect" className={css.setup}>Set up <ArrowUpRight size={14} /></Link>
    <details className={css.menu}>
      <summary aria-label="Show tools"><Menu size={19} /></summary>
      <nav aria-label="Creative tools">
        {routes.map(([href, name]) => <Link key={href} href={href}>{name}<ArrowUpRight size={15} /></Link>)}
      </nav>
    </details>
  </header>;
}

export function Launch({ mode }: { mode: LaunchMode }) {
  const item = content[mode];
  return <div className={css.page} data-launch={mode}>
    <LaunchHeader />
    <div role="main">
      <section className={css.hero}>
        <Scene mode={mode} tag="hero" />
        <div className={css.content}>
          <h1>{item.title.map(line => <span key={line}>{line}</span>)}</h1>
          <p>{item.intro}</p>
          <Brief mode={mode} example={item.example} />
        </div>
      </section>
      <section className={css.next}>
        <h2>{item.follow}</h2>
        <p>{item.detail}</p>
        <div className={css.cards}>
          {item.steps.map(([href,title,description], index) => <Link key={href} href={href}>
            <div className={css.thumb}><Scene mode={index === 1 ? "video" : index === 2 ? "edit" : "image"} tag={"card"+index}/></div>
            <h3>{title}<ArrowUpRight size={18} /></h3>
            <p>{description}</p>
          </Link>)}
        </div>
        <nav className="mx-auto mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm" aria-label="Ideas and tools">
          <Link className="py-3 hover:underline" href="/blog">Studio journal</Link>
          <Link className="py-3 hover:underline" href="/creators">Creator projects</Link>
          <Link className="py-3 hover:underline" href={mode==="video"?"/wan":mode==="edit"?"/recraft-v4-styles":"/nano-banana"}>Model guides</Link>
          <Link className="py-3 hover:underline" href={mode==="video"?"/text-to-video-ai":mode==="edit"?"/ai-image-editor":"/ai-art-generator"}>More ways to start</Link>
          <Link className="py-3 hover:underline" href="/ai-presentation-maker">Make slides</Link>
        </nav>
        <div className={css.faq}>
          <h2>Before you start</h2>
          {[
            ["What runs on this computer?", "The browser can draw pixel art and make English speech. For large images and video, open Set up and connect a local GPU or a Google notebook."],
            ["When does a job start?", "Opening a studio fills the draft. Review your model and settings before you choose Generate. A connected paid provider requires approval."],
            ["Where are my pictures stored?", "When you continue with a picture, it is saved to this studio’s Library. A model running on a separate machine receives the inputs it needs to make the result."],
          ].map(([question,answer]) => <details key={question}>
            <summary>{question}<ChevronDown size={18}/></summary><p>{answer}</p>
          </details>)}
        </div>
      </section>
    </div>
  </div>;
}
