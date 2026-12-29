"use client";

import { ArrowRight, ChevronDown, FileText, Frame, GitFork, ImageIcon, Play, Users, Workflow } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useEngineMode, useIsOwner } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CanvasArt, CanvasBackdrop } from "./canvas-art";

const lessons = [
  { icon: FileText, title: "Describe the subject", text: "Open a new canvas. Add a text prompt, then write one clear sentence. You can also bring a picture or clip from the Library." },
  { icon: GitFork, title: "Connect the steps", text: "Drag the dot on the right of the prompt to the description input of a picture step. Connect the picture to a video step, then add an output." },
  { icon: Users, title: "Review a copy", text: "Wait for Saved, then open Share. Send a view or edit invitation to a teammate who can reach your studio. The room keeps its own change history." },
];

const projects = [
  { id: "pixel-film", name: "Pixel art", flow: ["Object", "Sprite", "Title film"], tip: "Describe one object in English. Add a short title and press Run all. Choose the five local files under Advanced or approve up to 63 MB for the first run." },
  { id: "motion-postcard", name: "Postcard", flow: ["Place", "Photo", "Travel film"], tip: "Pick a location and write a greeting. The image step makes the background and the title step adds movement." },
  { id: "compare-image", name: "Comparison", flow: ["Prompt", "Three models", "Results"], tip: "Try one description with three different picture models. Compare the results on the board." },
  { id: "product-angles", name: "Product", flow: ["Photo", "Angles", "Clip"], tip: "Start with a product photo. Make alternate views, then feed them into one video." },
  { id: "lookbook", name: "Wardrobe", flow: ["Portrait", "Looks", "Collection"], tip: "Use a portrait you have permission to edit. Change a single outfit and keep the other variations." },
  { id: "table-film", name: "Batch", flow: ["Rows", "Shots", "Sequence"], tip: "Give each shot its own row. Check your settings before starting the batch." },
  { id: "script-film", name: "Storyboard", flow: ["Scene", "Frames", "Film"], tip: "Describe a scene. Adjust a single shot on the board before joining the clips." },
  { id: "clips-film", name: "Assembly", flow: ["Clips", "Cuts", "Film"], tip: "Add clips in order and check the timing of each cut. Use the last step to export one film." },
];

const questions = [
  ["What can I try without connecting a service?", "The studio owner can make the pixel art film in a current browser. The picture and title animation run locally. Your saved files stay in the studio."],
  ["Can I change one step?", "Yes. Select the step and run it again. On the pixel art board, change just the title and use Run all to reuse the existing sprite."],
  ["Where do I find a project later?", "Open My boards. A studio owner’s canvases live in that studio. A visitor’s unsynced drafts live in that browser and can be lost when browser data is cleared."],
  ["Who can see the files?", "An invitation shares a copy of the prompts, steps and notes for 24 hours. Uploaded files, generated media and private references stay on the original board. Anyone with a valid invitation and studio access can use it, so review the words first."],
  ["How do I stop a run?", "Select Stop all on the current page. Completed work remains on the board. Stopping a request after a provider has started work may still incur charges."],
];

const heading = "font-heading text-[28px] leading-9 font-semibold tracking-tight uppercase md:text-[38px] md:leading-[46px]";
const link = "mt-4 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-brand-text underline-offset-4 hover:underline";

export function CanvasGuide() {
  const owner = useIsOwner();
  const mode = useEngineMode();
  const [current, setCurrent] = useState(projects[0]);
  return (
    <>
      <section className="relative isolate -mx-4 -mt-4 min-h-[576px] px-4 pt-11 text-center sm:-mx-6 md:-mt-12 md:min-h-[811px] md:pt-[63px]" aria-labelledby="canvas-guide">
        <CanvasBackdrop guide />
        <h1 id="canvas-guide" className="font-heading text-[32px] leading-[38px] font-semibold tracking-tight text-white uppercase md:text-[48px] md:leading-[56px]">Plan a shot.<br />Build a film.</h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-5 text-sky-100 md:text-base">Connect a description, a picture and a moving title on one board.</p>
        <Button asChild className="mt-7 h-12 min-w-[178px] rounded-xl bg-white text-base text-slate-950 hover:bg-sky-100">
          <Link href="/canvas"><Workflow /> Open Canvas</Link>
        </Button>
        <div className="mx-auto mt-14 flex max-w-4xl items-center justify-center gap-2 sm:gap-5 md:mt-24" aria-label="Illustration of a picture becoming a titled clip">
          <div className="hidden w-56 -rotate-3 rounded-xl border bg-card p-4 text-left shadow-xl md:block">
            <p className="mb-3 flex items-center gap-2 text-sm"><FileText className="size-4 text-brand-text" /> Description</p>
            <p className="text-sm leading-relaxed text-muted-foreground">An orange sun setting behind violet hills. Two birds cross the evening sky.</p>
          </div>
          <ArrowRight className="hidden size-5 shrink-0 text-muted-foreground md:block" />
          {[false, true].map(film => (
            <div key={String(film)} className="contents">
              {film && <ArrowRight className="size-4 shrink-0 text-muted-foreground" />}
              <div className={cn("min-w-0 flex-1 rounded-xl border bg-card p-2 text-left shadow-xl md:p-3", film ? "rotate-3" : "-rotate-2")}>
                <p className="mb-2 flex items-center gap-2 text-xs sm:text-sm">{film ? <Play className="size-4 text-brand-text" /> : <ImageIcon className="size-4 text-brand-text" />}{film ? "Title film" : "Picture"}</p>
                <div className="relative overflow-hidden rounded-md">
                  <CanvasArt />
                  {film && <span className="absolute inset-x-0 bottom-2 text-center font-heading text-sm font-semibold text-white uppercase drop-shadow-md md:bottom-6 md:text-2xl">Day&apos;s end</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="mx-auto max-w-[1184px] space-y-20 pt-10">
        <section aria-labelledby="first-canvas">
          <h2 id="first-canvas" className={cn(heading, "text-center")}>Your first board</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {lessons.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="rounded-2xl border bg-card p-5 sm:p-7">
                <div className="mb-7 flex items-center justify-between font-mono text-sm text-muted-foreground">
                  <span>0{i + 1}</span><Icon className="size-7 text-brand-text" />
                </div>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="canvas-projects">
          <h2 id="canvas-projects" className={heading}>Choose a project</h2>
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Project examples">
            {projects.map(p => (
              <Button type="button" key={p.id} variant={current.id === p.id ? "default" : "outline"} className="h-10 rounded-full px-4" aria-pressed={current.id === p.id} onClick={() => setCurrent(p)}>{p.name}</Button>
            ))}
          </div>
          <div className="mt-5 grid items-center gap-6 rounded-2xl border bg-card p-5 md:grid-cols-2 md:p-8" data-canvas-example={current.id}>
            <ol className="flex items-center justify-center gap-1.5 sm:gap-3" aria-label="Steps">
              {current.flow.map((word, i) => (
                <li key={word} className="flex min-w-0 items-center gap-1.5 text-center text-[13px] sm:gap-3">
                  {i > 0 && <ArrowRight className="size-4 shrink-0 text-brand-text" />}
                  <span className="flex min-h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-xl border bg-background px-2 sm:px-4">
                    {i === 1 && current.id === "pixel-film" ? <CanvasArt sprite className="size-9 rounded-md" /> : <Frame className="size-4 text-muted-foreground" />}
                    {word}
                  </span>
                </li>
              ))}
            </ol>
            <div>
              <p className="text-[15px] leading-6" aria-live="polite">{current.tip}</p>
              <Link className={link} href={owner ? "/canvas/start/" + current.id : "/canvas?tab=templates"}>{owner ? "See this template" : "Browse available templates"} <ArrowRight className="size-4" /></Link>
            </div>
          </div>
        </section>

        {owner && (
          <section aria-labelledby="canvas-models">
            <h2 id="canvas-models" className={heading}>Where steps run</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { name: "This browser", text: "Draw a 16 × 16 character with Mini Pixel Art, then animate a title. No graphics card needed.", href: "/canvas/start/pixel-film" },
                ...(mode === "cloud" ? [] : [
                  { name: "Your computer", text: "Connect a local image model such as Z-Image Turbo and check memory requirements.", href: "/settings#get-started" },
                  { name: "Google Colab", text: "Use the notebook to create a picture, import it to your Library and add it to a board.", href: "/settings#colab" },
                ]),
                ...(mode === "open" ? [] : [{ name: "Your provider", text: "Configure your own account and review pricing before submitting a generation.", href: "/settings#cloud" }]),
              ].map(({ name, text, href }) => (
                <Link key={href} href={href} className="rounded-2xl border bg-card p-5 hover:border-border-strong">
                  <span className="flex items-center justify-between font-medium">{name} <ArrowRight className="size-4" /></span>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
                </Link>
              ))}
            </div>
            <Link href="/settings/models" className={link}>Manage available models <ArrowRight className="size-4" /></Link>
          </section>
        )}

        <section aria-labelledby="canvas-questions">
          <h2 id="canvas-questions" className={cn(heading, "mb-6")}>Using Canvas</h2>
          {questions.map(([q, a]) => (
            <details key={q} className="group border-t py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-4 font-medium">{q}<ChevronDown className="size-4 shrink-0 group-open:rotate-180" /></summary>
              <p className="max-w-3xl pb-5 text-[15px] leading-6 text-muted-foreground">{a}</p>
            </details>
          ))}
          <Link href="/canvas?tab=templates" className={link}>Browse templates <ArrowRight className="size-4" /></Link>
        </section>
      </div>
    </>
  );
}
